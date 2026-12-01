import type { RedisClientType } from 'redis'
import { withRedisRetry } from './redisRetry.js'

export default class RedisKvs<T> implements RKVS<T> {
  private redisClient: RedisClientType
  private readonly dbName: string
  private readonly dehydratedKeys?: string[]
  private readonly hydratedKeys?: string[]

  constructor(redisClient: RedisClientType, dbName: string, keyMapping?: KVS<string>) {
    this.redisClient = redisClient
    this.dbName = dbName
    if (keyMapping) {
      this.hydratedKeys = Object.values(keyMapping)
      this.dehydratedKeys = Object.keys(keyMapping)
    }
  }

  public async get(prop: string): Promise<T> {
    const val = await withRedisRetry(this.redisClient, () => this.redisClient.hGet(this.dbName, prop))
    return this.hydrateObject(val as string)
  }

  public async getMany(prop: string[]): Promise<KVS<T>> {
    const replies = await withRedisRetry(this.redisClient, () => this.redisClient.hmGet(this.dbName, prop))
    const result: KVS<T> = {}
    for (let u = 0; u < prop.length; u += 1) {
      result[prop[u]] = this.hydrateObject(replies[u] as string)
    }
    return result
  }

  public exists(prop: string): Promise<boolean> {
    return withRedisRetry(this.redisClient, () => this.redisClient.hExists(this.dbName, prop)).then((v) => v === 1)
  }

  public async existsMany(prop: string[], blocking = false): Promise<KVS<boolean>> {
    // array of keys
    const replies: any[] = await withRedisRetry(this.redisClient, () => {
      const multi = this.redisClient.multi()
      prop.forEach((index) => {
        multi.hExists(this.dbName, index)
      })
      return multi.exec(!blocking)
    })
    const result: KVS<boolean> = {}
    for (let u = 0; u < prop.length; u += 1) {
      result[prop[u]] = replies[u]
    }
    return result
  }

  public set(prop: string, val: T): Promise<number> {
    return withRedisRetry(this.redisClient, () => this.redisClient.hSet(this.dbName, prop, this.dehydrateObject(val)))
  }

  public async setMany(val: KVS<T>): Promise<number> {
    const keys = Object.keys(val)
    if (!keys.length) {
      return 0
    }
    const data: KVS<string> = {}
    for (const key of keys) {
      data[key] = this.dehydrateObject(val[key])
    }
    return withRedisRetry(this.redisClient, () => this.redisClient.hSet(this.dbName, data))
  }

  public delete(prop: string): Promise<number> {
    return withRedisRetry(this.redisClient, () => this.redisClient.hDel(this.dbName, prop))
  }

  public deleteMany(prop: string[]): Promise<number> {
    return withRedisRetry(this.redisClient, () => this.redisClient.hDel(this.dbName, prop))
  }

  public keys(): Promise<string[]> {
    return withRedisRetry(this.redisClient, () => this.redisClient.hKeys(this.dbName))
  }

  public len(): Promise<number> {
    return withRedisRetry(this.redisClient, () => this.redisClient.hLen(this.dbName))
  }

  /**
   * Iteratively call function passed with batches of items from the underlying KVS hash, with a given number of workers
   * working in parallel.
   *
   * This function scans the underlying KVS hash for items to batch. Batch size is "around" 10 items (Redis does
   * not garantee exact batch size for SCAN operation). For every batch retrieved, passed "func" is called with the
   * "items" retrieved.
   *
   * "numWorkers" are started in parallel, each processing a batch of items. Number of "runningWorkers" is passed to
   * "func" called, mostly useful for logging / debugging purposes.
   *
   * This function returns when all items have been batched and passed to processing function.
   *
   * Redis only guarantees that HSCAN returns every element present for the whole iteration, but an element may
   * be returned more than once (e.g. when the hash is rehashed during iteration, which might happen when items
   * are added / deleted while iterating). Keys already passed to "func" are hence tracked and skipped, so that
   * every item is processed exactly once.
   */
  public iterateItems(numWorkers: number, func: (items: KVS<T>, runningWorkers: number) => Promise<void>): Promise<void> {
    return new Promise((resolve, reject) => {
      let runningWorkers = 0
      let isScanning = false
      let done = false
      let isResolved = false
      let scanCursor = 0
      const seenKeys = new Set<string>()

      const scan = async () => {
        if (runningWorkers >= numWorkers || isScanning || isResolved) {
          return
        }
        if (done) {
          if (!runningWorkers) {
            isResolved = true
            seenKeys.clear()
            resolve(null)
          }
          return
        }
        isScanning = true

        try {
          runningWorkers += 1
          const { cursor, items } = await this.scan(scanCursor)
          scanCursor = cursor
          if (scanCursor === 0) {
            done = true
          }
          const newItems: KVS<T> = {}
          let hasNewItems = false
          for (const key of Object.keys(items)) {
            if (!seenKeys.has(key)) {
              seenKeys.add(key)
              newItems[key] = items[key]
              hasNewItems = true
            }
          }
          if (hasNewItems) {
            setImmediate(workerFunc, newItems)
          } else {
            // nothing new to process in this batch, release the worker slot
            runningWorkers -= 1
          }
        } catch (err) {
          if (!isResolved) {
            isResolved = true
            reject(err)
          }
        }
        isScanning = false
        setImmediate(scan)
      }

      const workerFunc = async (items: KVS<T>) => {
        try {
          await func(items, runningWorkers)
          runningWorkers -= 1
          setImmediate(scan)
        } catch (err) {
          if (!isResolved) {
            isResolved = true
            reject(err)
          }
        }
      }

      scan()
    })
  }

  public async scan(scanCursor: number): Promise<{
    cursor: number
    items: KVS<T>
  }> {
    const { cursor, entries } = await withRedisRetry(this.redisClient, () => this.redisClient.hScan(this.dbName, String(scanCursor)))
    const items: KVS<T> = {}
    for (const { field, value } of entries) {
      items[field] = this.hydrateObject(value)
    }
    return {
      cursor: Number(cursor),
      items,
    }
  }

  public flush(): Promise<number> {
    return withRedisRetry(this.redisClient, () => this.redisClient.del(this.dbName))
  }

  private hydrateObject(value: string): any {
    if (!value) {
      return value
    }
    const obj = JSON.parse(value)
    if (this.hydratedKeys && typeof obj === 'object') {
      const mappedVal: any = {}
      for (const key of Object.keys(obj)) {
        const mapIndex = this.dehydratedKeys.indexOf(key)
        if (mapIndex !== -1) {
          mappedVal[this.hydratedKeys[mapIndex]] = obj[key]
        } else {
          mappedVal[key] = obj[key]
        }
      }
      return mappedVal
    }
    return obj
  }

  private dehydrateObject(obj: any): string {
    let mappedVal = obj
    if (obj && this.dehydratedKeys && typeof obj === 'object') {
      mappedVal = {}
      for (const key of Object.keys(obj)) {
        const mapIndex = this.hydratedKeys.indexOf(key)
        if (mapIndex !== -1) {
          mappedVal[this.dehydratedKeys[mapIndex]] = obj[key]
        } else {
          mappedVal[key] = obj[key]
        }
      }
    }
    return typeof mappedVal === 'string' ? mappedVal : JSON.stringify(mappedVal)
  }
}
