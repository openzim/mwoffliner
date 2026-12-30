import { jest } from '@jest/globals'
import Downloader, { DownloadError } from '../../../src/Downloader.js'
import { ActionParseRenderer } from '../../../src/renderers/action-parse.renderer.js'
import MediaWiki from '../../../src/MediaWiki.js'
import { config } from '../../../src/config.js'

jest.setTimeout(10000)

describe('Renderers', () => {
  describe('test ActionParse renderer', () => {
    const actionParseRenderer = new ActionParseRenderer()

    beforeAll(async () => {
      MediaWiki.base = 'https://zh.wikipedia.org'
      Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp: true, optimisationCacheUrl: '' }
      await MediaWiki.getMwMetaData()
      await MediaWiki.hasActionParseApi()
      Downloader.setUrlsDirectors(actionParseRenderer)
    })

    it('regular page has content', async () => {
      const pageTitle = '荷蘭Floriade世界園藝博覽會' as PageTitle
      const downloadRes = await actionParseRenderer.download({ pageTitle: pageTitle, pageUrl: Downloader.getPageUrl(pageTitle), pageDetail: { title: 'foo' as PageTitle } })
      expect(downloadRes.data).toBeDefined()
    })

    it('moved page has content retrieved from fallback logic', async () => {
      const pageTitle = '荷兰Floriade世界園藝博覽會' as PageTitle
      const downloadRes = await actionParseRenderer.download({ pageTitle: pageTitle, pageUrl: Downloader.getPageUrl(pageTitle), pageDetail: { title: 'foo' as PageTitle } })
      expect(downloadRes.data).toBeDefined()
    })

    it('missing page throws a download error', async () => {
      const pageTitle = 'foo-foo-foo' as PageTitle
      expect(actionParseRenderer.download({ pageTitle: pageTitle, pageUrl: Downloader.getPageUrl(pageTitle), pageDetail: { title: 'foo' as PageTitle } })).rejects.toThrow(
        DownloadError,
      )
    })
  })

  describe('test ActionParse renderer with Citizen skin', () => {
    const initialSkin = MediaWiki.skin

    beforeAll(() => {
      MediaWiki.skin = 'citizen'
    })

    afterAll(() => {
      MediaWiki.skin = initialSkin
      jest.restoreAllMocks()
    })

    it('adds color tokens which are not returned by the API', async () => {
      jest.spyOn(Downloader, 'getJSON').mockResolvedValue({
        parse: { text: '', headhtml: '', modules: [], modulestyles: ['skins.citizen.styles'], jsconfigvars: {}, redirects: [] },
      })
      const pageTitle = 'foo' as PageTitle
      const { moduleDependencies } = await new ActionParseRenderer().download({ pageTitle, pageUrl: 'https://localhost', pageDetail: { title: pageTitle } })
      expect(moduleDependencies.styleDependenciesList).toEqual(expect.arrayContaining(['skins.citizen.styles', 'skins.citizen.tokens']))
    })

    it('uses Citizen page structure', () => {
      const moduleDependencies = { jsConfigVars: {}, jsDependenciesList: [], styleDependenciesList: [], needsMathJax: false }
      const page = new ActionParseRenderer().templatePage('skin-citizen', '', false, moduleDependencies, 'foo' as ZimPath)
      expect(page.querySelector('.citizen-page-container .citizen-page-header #firstHeading')).toBeTruthy()
      expect(page.querySelector('.citizen-page-container .citizen-body-container .citizen-body #mw-content-text')).toBeTruthy()
    })
  })
})
