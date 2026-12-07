import { DownloaderClass } from '../../src/Downloader.js'
import MediaWiki from '../../src/MediaWiki.js'
import { config } from '../../src/config.js'
import { deepFreeze } from '../../src/util/freeze.js'

/**
 * Objects shared by the whole scraper must not be modified in place by mistake (#2832, see #2810)
 */
describe('Protection of shared objects', () => {
  describe('deepFreeze', () => {
    test('freezes nested objects and arrays', () => {
      const obj = deepFreeze({ a: 1, nested: { list: ['x', { y: 2 }] } })
      expect(Object.isFrozen(obj)).toBe(true)
      expect(Object.isFrozen(obj.nested)).toBe(true)
      expect(Object.isFrozen(obj.nested.list)).toBe(true)
      expect(Object.isFrozen(obj.nested.list[1])).toBe(true)
    })

    test('throws on modification', () => {
      const obj: any = deepFreeze({ a: 1, nested: { list: ['x'] } })
      expect(() => {
        obj.a = 2
      }).toThrow(TypeError)
      expect(() => {
        obj.nested.b = 2
      }).toThrow(TypeError)
      expect(() => obj.nested.list.push('y')).toThrow(TypeError)
      expect(obj).toEqual({ a: 1, nested: { list: ['x'] } })
    })

    test('keeps primitive values and null as is', () => {
      expect(deepFreeze(1)).toBe(1)
      expect(deepFreeze('a')).toBe('a')
      expect(deepFreeze(null)).toBeNull()
      expect(deepFreeze(undefined)).toBeUndefined()
    })
  })

  test('config cannot be modified', () => {
    const anyConfig = config as any
    expect(() => {
      anyConfig.defaults.maxlag = '10'
    }).toThrow(TypeError)
    expect(() => anyConfig.filters.cssClassBlackList.push('foo')).toThrow(TypeError)
    expect(config.defaults.maxlag).toBe('5')
    expect(config.filters.cssClassBlackList).not.toContain('foo')
  })

  test('MediaWiki query options cannot be modified', () => {
    MediaWiki.reset()
    expect(() => {
      ;(MediaWiki.queryOpts as any).prop = 'info'
    }).toThrow(TypeError)
  })

  describe('Downloader request options', () => {
    let downloader: DownloaderClass

    beforeAll(() => {
      MediaWiki.reset()
      MediaWiki.base = 'https://example.org'
      downloader = new DownloaderClass()
      downloader.init = {
        uaString: 'mwoffliner-test-agent',
        workers: 1,
        reqTimeout: 1000,
        optimisationCacheUrl: '',
        webp: false,
      }
    })

    afterAll(async () => {
      await downloader.destroy()
      MediaWiki.reset()
    })

    const allRequestOptions = () => [downloader.basicRequestOptions, downloader.arrayBufferRequestOptions, downloader.jsonRequestOptions, downloader.streamRequestOptions]

    test('cannot be modified, including headers', () => {
      for (const options of allRequestOptions() as any[]) {
        expect(() => {
          options.timeout = 1
        }).toThrow(TypeError)
        expect(() => {
          options.headers['If-None-Match'] = 'etag'
        }).toThrow(TypeError)
        expect(options.headers['If-None-Match']).toBeUndefined()
      }
    })

    test('each have their own headers', () => {
      const headers = allRequestOptions().map(({ headers }) => headers)
      expect(new Set(headers).size).toBe(headers.length)
      expect(downloader.arrayBufferRequestOptions.headers['user-agent']).toBe('mwoffliner-test-agent')
      expect(downloader.jsonRequestOptions.headers.accept).toBe('application/json')
    })

    test('keep HTTP agents usable', () => {
      expect(Object.isFrozen(downloader.basicRequestOptions.httpAgent)).toBe(false)
      expect(downloader.arrayBufferRequestOptions.httpsAgent).toBe(downloader.basicRequestOptions.httpsAgent)
    })
  })
})
