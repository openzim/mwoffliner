import fs from 'fs'
import os from 'os'
import path from 'path'
import { jest } from '@jest/globals'
import Downloader from '../../src/Downloader.js'
import MediaWiki from '../../src/MediaWiki.js'
import RedisStore from '../../src/RedisStore.js'
import RenderingContext from '../../src/renderers/rendering.context.js'

const getPages = jest.fn<() => Promise<void>>()
const actualMwApi = await import('../../src/util/mw-api.js')
jest.unstable_mockModule('../../src/util/mw-api.js', () => ({ ...actualMwApi, getPages }))
const { execute } = await import('../../src/mwoffliner.lib.js')

describe('Resume', () => {
  let outputDirectory: string
  let redisCloseSpy: jest.SpiedFunction<typeof RedisStore.close>

  beforeEach(() => {
    outputDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'mwo-test-resume-'))
    // Stop right after pages listing, dumping is not the purpose of these tests
    getPages.mockReset().mockRejectedValue(new Error('pages are listed'))

    // Do not depend on a live wiki nor on Redis
    jest.spyOn(Downloader, 'get').mockResolvedValue({ headers: { 'content-type': 'application/json' } } as any)
    jest.spyOn(MediaWiki, 'login').mockResolvedValue(undefined)
    jest.spyOn(MediaWiki, 'getMwMetaData').mockResolvedValue({
      creator: 'Wikipedia',
      title: 'Wikipedia',
      subTitle: 'The free encyclopedia',
      mainPage: 'Main Page',
      baseUrl: 'https://en.wikipedia.org/',
      webUrl: 'https://en.wikipedia.org/wiki/',
      langIso2: 'en',
      langIso3: 'eng',
    } as any)
    jest.spyOn(MediaWiki, 'hasCoordinates').mockResolvedValue(true)
    jest.spyOn(MediaWiki, 'hasActionParseApi').mockResolvedValue(true)
    jest.spyOn(MediaWiki, 'hasModuleApi').mockResolvedValue(true)
    jest.spyOn(RenderingContext, 'createRenderers').mockResolvedValue(undefined)
    jest.spyOn(RedisStore, 'connect').mockResolvedValue(undefined)
    redisCloseSpy = jest.spyOn(RedisStore, 'close').mockResolvedValue(undefined)
  })

  afterEach(() => {
    jest.restoreAllMocks()
    fs.rmSync(outputDirectory, { recursive: true })
  })

  const run = (resume: boolean, existingZims: string[]) => {
    existingZims.forEach((zim) => fs.writeFileSync(path.join(outputDirectory, zim), ''))
    return execute({
      mwUrl: 'https://en.wikipedia.org',
      adminEmail: 'test@kiwix.org',
      format: ['nopic', 'nodet'],
      customZimFilename: 'test_{flavour}.zim',
      customZimFavicon: 'test/unit/mock/1x1.png',
      outputDirectory,
      resume,
    })
  }

  test('pages are not listed when all ZIMs already exist', async () => {
    const dumps = await run(true, ['test_nopic.zim', 'test_nodet.zim'])

    expect(getPages).not.toHaveBeenCalled()
    expect(dumps.map((dump) => path.basename(dump.outFile))).toEqual(['test_nopic.zim', 'test_nodet.zim'])
    // once when checking Redis availability, once at the end of the run
    expect(redisCloseSpy).toHaveBeenCalledTimes(2)
  })

  test('pages are listed when only some ZIMs already exist', async () => {
    await expect(run(true, ['test_nopic.zim'])).rejects.toThrow('pages are listed')
  })

  test('pages are listed when resume is not set', async () => {
    await expect(run(false, ['test_nopic.zim', 'test_nodet.zim'])).rejects.toThrow('pages are listed')
  })
})
