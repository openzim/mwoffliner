import { jest } from '@jest/globals'
import { ActionParseRenderer } from '../../src/renderers/action-parse.renderer.js'
import MediaWiki from '../../src/MediaWiki.js'

jest.setTimeout(10000)

describe('saveStaticFiles', () => {
  beforeEach(() => {
    MediaWiki.reset()
  })

  afterEach(() => {
    MediaWiki.reset()
  })

  for (const skin of ['vector', 'vector-2022', 'citizen', 'fandomdesktop']) {
    test(`Compare ${skin} skin static files list`, async () => {
      MediaWiki.skin = skin
      const desktopAndCommonStaticFiles = new Set([
        'script.js',
        'page_list_home.js',
        'style.css',
        'mobile_main_page.css',
        'footer.css',
        ...(skin === 'vector' ? ['vector.css'] : []),
        ...(skin === 'vector-2022' ? ['vector-2022.css'] : []),
        ...(skin === 'citizen' ? ['citizen.css'] : []),
        'external-link.svg',
      ])

      const actionParseRenderer = new ActionParseRenderer()
      const staticFilesFromRenderer = actionParseRenderer.getStaticFilesList()

      expect(desktopAndCommonStaticFiles).toEqual(staticFilesFromRenderer)
    })
  }
})
