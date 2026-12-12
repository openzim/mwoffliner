import { jest } from '@jest/globals'
import domino from 'domino'
import { rewriteUrls } from '../../../src/util/rewriteUrls.js'
import MediaWiki from '../../../src/MediaWiki.js'
import { Dump } from '../../../src/Dump.js'
import RedisStore from '../../../src/RedisStore.js'
import { makeLink } from '../../util.js'

describe('rewriteUrls Kartographer maplinks', () => {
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

  test('does not turn a page named Map in another namespace into a geo: link', async () => {
    const existsMany = async (titles: string[]) => Object.fromEntries(titles.map((title) => [title, false]))
    jest.spyOn(RedisStore, 'pagesStore', 'get').mockReturnValue({ existsMany } as any)
    jest.spyOn(RedisStore, 'redirectsStore', 'get').mockReturnValue({ existsMany } as any)
    const $doc = domino.createDocument()
    const $link = makeLink($doc, '/wiki/Legends:Map/1/2/3', '', 'Legends:Map/1/2/3', 'Legends map')

    await rewriteUrls('Berlin' as ZimPath, {} as Dump, [$link])

    expect($link.getAttribute('href')).not.toMatch(/^geo:/)
    jest.restoreAllMocks()
  })
})
