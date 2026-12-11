import domino from 'domino'
import MediaWiki from '../../src/MediaWiki.js'
import { Dump } from '../../src/Dump.js'
import { rewriteUrls } from '../../src/util/rewriteUrls.js'
import { DownloadRes, ProcessHtmlOpts, Renderer } from '../../src/renderers/abstract.renderer.js'
import { createTranslator } from '../../src/i18n.js'
import { makeLink } from '../util.js'

describe('Kartographer maps', () => {
  beforeAll(() => {
    MediaWiki.reset()
    MediaWiki.base = 'https://de.wikivoyage.org'
  })

  afterAll(() => {
    MediaWiki.reset()
  })

  // Kartographer builds maplink hrefs with the wiki's localized Special namespace
  test.each([
    ['/wiki/Special:Map/17/52.362247222222/13.500672222222/en', 'geo:52.362247222222,13.500672222222'],
    ['/wiki/Spezial:Map/17/52.362247222222/13.500672222222/de', 'geo:52.362247222222,13.500672222222'],
    ['/wiki/Sp%C3%A9cial:Map/11/52.5/13.42/fr', 'geo:52.5,13.42'],
    ['/wiki/%D0%A1%D0%BB%D1%83%D0%B6%D0%B5%D0%B1%D0%BD%D0%B0%D1%8F:Map/13/52.51695/13.38924', 'geo:52.51695,13.38924'],
  ])('rewrites %s to a geo: link', async (href, expectedHref) => {
    const $doc = domino.createDocument()
    const $mapLink = makeLink($doc, href, '', '', '🌍', { class: 'mw-kartographer-maplink', 'data-mw-kartographer': 'maplink' })

    await rewriteUrls('Berlin' as ZimPath, {} as Dump, [$mapLink])

    expect($mapLink.nodeName).toEqual('A')
    expect($mapLink.getAttribute('href')).toEqual(expectedHref)
  })

  test('keeps a mapframe without href and its static map image', async () => {
    const $doc = domino.createDocument()
    const $wrapper = $doc.createElement('div')
    $wrapper.innerHTML =
      '<a class="mw-kartographer-map mw-file-description" data-mw-kartographer="mapframe">' +
      '<img src="https://maps.wikimedia.org/img/osm-intl,13,a,a,280x280.png?lang=fr" alt="Carte" />' +
      '</a>'
    $doc.body.appendChild($wrapper)
    const $mapFrame = $wrapper.querySelector('a') as DominoElement

    await rewriteUrls('Berlin' as ZimPath, {} as Dump, [$mapFrame])

    expect($mapFrame.parentElement).not.toBeNull()
    expect($mapFrame.getAttribute('href')).toBeFalsy()
    expect($wrapper.querySelector('img')).not.toBeNull()
  })

  test('keeps a localized mapframe with href', async () => {
    const $doc = domino.createDocument()
    const $wrapper = $doc.createElement('div')
    $wrapper.innerHTML =
      '<a class="mw-kartographer-map mw-file-description" data-mw-kartographer="mapframe" href="/wiki/Spezial:Map/11/52.52/13.38/de">' +
      '<img src="https://maps.wikimedia.org/img/osm-intl,11,52.52,13.38,422x420.png?lang=de" alt="Karte" />' +
      '</a>'
    $doc.body.appendChild($wrapper)
    const $mapFrame = $wrapper.querySelector('a') as DominoElement

    await rewriteUrls('Berlin' as ZimPath, {} as Dump, [$mapFrame])

    expect($mapFrame.parentElement).not.toBeNull()
    expect($mapFrame.getAttribute('href')).toEqual('geo:52.52,13.38')
    expect($wrapper.querySelector('img')).not.toBeNull()
  })

  describe('processHtml', () => {
    class TestRender extends Renderer {
      download(): Promise<DownloadRes> {
        throw new Error('Method not implemented.')
      }
      render(): Promise<any> {
        throw new Error('Method not implemented.')
      }
      getStaticFilesList(): Set<string> {
        throw new Error('Method not implemented.')
      }
    }

    const testRenderer = new TestRender()

    async function testProcessHtml(html: string) {
      MediaWiki.webUrl = new URL('https://de.wikivoyage.org')
      MediaWiki.baseUrl = MediaWiki.webUrl
      MediaWiki.metaData = { mainPage: 'Hauptseite' } as any
      const t = await createTranslator('de')
      const pageTitle = 'Berlin' as PageTitle
      const opts: ProcessHtmlOpts = {
        html,
        dump: new Dump('', '', {} as any, MediaWiki.metaData, undefined, t),
        pageTitle,
        pageDetail: { title: pageTitle, timestamp: '2023-09-10T17:36:04Z' },
        moduleDependencies: {},
        callback: () => domino.createDocument('<html><head><title></title></head><body><div id="mw-content-text"></div></body></html>'),
      }
      return testRenderer.processHtml(opts)
    }

    test('downloads the static map image and preserves the mapframe', async () => {
      const mapSrc = 'https://maps.wikimedia.org/img/osm-intl,13,a,a,280x280.png?lang=fr&amp;domain=fr.wikipedia.org'
      const result = await testProcessHtml(
        `<figure class="mw-kartographer-container"><a class="mw-kartographer-map mw-file-description" data-mw-kartographer="mapframe">` +
          `<img src="${mapSrc}" width="280" height="280" alt="Carte" /></a></figure>`,
      )

      expect(result.imageDependencies).toHaveLength(1)
      expect(result.imageDependencies[0].url).toContain('maps.wikimedia.org')
      const finalDoc = domino.createDocument(result.items[0].htmlContent)
      expect(finalDoc.querySelector('figure.mw-kartographer-container')).not.toBeNull()
      expect(finalDoc.querySelector('.mw-kartographer-map img').getAttribute('src')).toContain('_assets_')
    })
  })
})
