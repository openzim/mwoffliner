import Downloader from '../../src/Downloader.js'
import MediaWiki from '../../src/MediaWiki.js'
import { jest } from '@jest/globals'
import { config } from '../../src/config.js'


describe('Checking Mediawiki capabilities', () => {
  let requestSpy: ReturnType<typeof jest.spyOn>
  beforeEach(() => {
    MediaWiki.reset()
    requestSpy = (jest.spyOn(Downloader as any, 'request') as any).mockResolvedValue({
      status: 200,
      headers: {},
    })
  })

  afterEach(() => {
    requestSpy.mockRestore()
    MediaWiki.reset()
  })

  test('test capabilities of en.wikipedia.org', async () => {
    MediaWiki.base = 'https://en.wikipedia.org'
    Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
    expect(await MediaWiki.hasActionParseApi()).toBe(true)
    expect(await MediaWiki.hasModuleApi()).toBe(true)

    expect(requestSpy).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('en.wikipedia.org') }))
  })

  test('test capabilities of wiki.openstreetmap.org', async () => {
    MediaWiki.base = 'https://wiki.openstreetmap.org'
    Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
    expect(await MediaWiki.hasActionParseApi()).toBe(true)
    expect(await MediaWiki.hasModuleApi()).toBe(true)

    expect(requestSpy).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('wiki.openstreetmap.org') }))
  })

  test('test capabilities of fo.wikisource.org', async () => {
    MediaWiki.base = 'https://fo.wikisource.org'
    Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
    expect(await MediaWiki.hasActionParseApi()).toBe(true)
    expect(await MediaWiki.hasModuleApi()).toBe(true)

    expect(requestSpy).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('fo.wikisource.org') }))
  })

  test('test capabilities of minecraft.wiki', async () => {
    MediaWiki.base = 'https://minecraft.wiki'
    MediaWiki.actionApiPath = '/api.php'
    MediaWiki.modulePathOpt = '/load.php'
    Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
    expect(await MediaWiki.hasActionParseApi()).toBe(true)
    expect(await MediaWiki.hasModuleApi()).toBe(true)

    expect(requestSpy).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('minecraft.wiki/api.php') }))
  })

  test('test capabilities of pokemon.fandom.com', async () => {
    MediaWiki.base = 'https://pokemon.fandom.com'
    MediaWiki.actionApiPath = '/api.php'
    MediaWiki.modulePathOpt = '/load.php'
    MediaWiki.apiCheckPageTitle = 'Volcarona' as PageTitle // MediaWiki:Sidebar does not exist in pokemon.fandom.com
    MediaWiki.skin = 'fandomdesktop' // vector skin does not exist in pokemon.fandom.com
    Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
    expect(await MediaWiki.hasActionParseApi()).toBe(true)

    expect(requestSpy).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringContaining('pokemon.fandom.com') }))
  })

  test('return false when API responds with HTTP error', async () => {
    MediaWiki.base = 'https://en.wikipedia.org'
    Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
    requestSpy.mockResolvedValue({ status: 404, headers: {} })

    expect(await MediaWiki.hasActionParseApi()).toBe(false)
    expect(await MediaWiki.hasModuleApi()).toBe(false)
  })

  test('return false when mediawiki-api-error header is set', async () => {
    MediaWiki.base = 'https://en.wikipedia.org'
    Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
    requestSpy.mockResolvedValue({ status: 200, headers: { 'mediawiki-api-error': 'some-error' } })

    expect(await MediaWiki.hasActionParseApi()).toBe(false)
    expect(await MediaWiki.hasModuleApi()).toBe(false)
  })
})
