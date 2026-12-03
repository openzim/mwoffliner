import domino from 'domino'
import { jest } from '@jest/globals'
import MediaWiki from '../../src/MediaWiki.js'
import RedisStore from '../../src/RedisStore.js'
import { getMyLanguageTarget, rewriteUrls } from '../../src/util/rewriteUrls.js'

/**
 * Links to Special:MyLanguage, added by Translate extension (#2902, #2528)
 */
describe('Special:MyLanguage links', () => {
  // Pages in the ZIM, like on a wiki using Translate extension (e.g. https://userbase.kde.org)
  const mirroredPages = new Set(['Plasma', 'Plasma/de', 'Plasma/en', 'Dolphin', 'Welcome/de'])
  const dump = { opts: {} } as any

  beforeAll(() => {
    MediaWiki.reset()
    MediaWiki.base = 'https://userbase.kde.org'
    MediaWiki.wikiPath = '/'
    MediaWiki.setNamespaces(
      {
        namespaces: {
          '-1': { id: -1, name: 'Spezial', canonical: 'Special' },
          '0': { id: 0, name: '', content: true },
          '12': { id: 12, name: 'Help', canonical: 'Help' },
        },
        namespacealiases: [],
      } as any,
      [],
      [],
    )
    // Like on a German wiki: localized special page name and namespace, canonical names still work
    MediaWiki.setSpecialPageAliases([
      { realname: 'MyLanguage', aliases: ['Meine_Sprache', 'MyLanguage'] },
      { realname: 'Search', aliases: ['Suche', 'Search'] },
    ])
    MediaWiki.metaData = { langMw: 'en' } as any

    const existsMany = async (titles: string[]) => Object.fromEntries(titles.map((title) => [title, mirroredPages.has(title)]))
    jest.spyOn(RedisStore, 'pagesStore', 'get').mockReturnValue({ existsMany } as any)
    jest.spyOn(RedisStore, 'redirectsStore', 'get').mockReturnValue({ existsMany: async (titles: string[]) => Object.fromEntries(titles.map((t) => [t, false])) } as any)
  })

  afterAll(() => {
    jest.restoreAllMocks()
    MediaWiki.reset()
  })

  const rewriteLink = async (href: string, pageLang?: string, pagePath = 'Welcome') => {
    const doc = domino.createDocument(`<p><a href="${href}" title="Some title">link text</a></p>`)
    await rewriteUrls(pagePath as ZimPath, dump, Array.from(doc.getElementsByTagName('a')), pageLang)
    return doc.querySelector('p').innerHTML
  }

  test('detects links to Special:MyLanguage, using canonical or localized special namespace name', () => {
    expect(getMyLanguageTarget('Special:MyLanguage/Plasma')).toBe('Plasma')
    expect(getMyLanguageTarget('Spezial:MyLanguage/Plasma/Tips')).toBe('Plasma/Tips')
    expect(getMyLanguageTarget('Special:Mylanguage/Plasma')).toBe('Plasma')
    expect(getMyLanguageTarget('Special:Search/Plasma')).toBeNull()
    expect(getMyLanguageTarget('Special:MyLanguage')).toBeNull()
    expect(getMyLanguageTarget('Help:MyLanguage/Plasma')).toBeNull()
    expect(getMyLanguageTarget('MyLanguage/Plasma')).toBeNull()
    expect(getMyLanguageTarget('Plasma')).toBeNull()
  })

  test('detects links to Special:MyLanguage using localized special page name', () => {
    expect(getMyLanguageTarget('Spezial:Meine Sprache/Plasma')).toBe('Plasma')
    expect(getMyLanguageTarget('Special:Meine Sprache/Plasma/Tips')).toBe('Plasma/Tips')
    expect(getMyLanguageTarget('Spezial:Meine_Sprache/Plasma')).toBe('Plasma')
    expect(getMyLanguageTarget('Spezial:meine sprache/Plasma')).toBe('Plasma')
    expect(getMyLanguageTarget('Spezial:Suche/Plasma')).toBeNull()
  })

  test('links to translation in current page language when it is in the ZIM', async () => {
    expect(await rewriteLink('/Special:MyLanguage/Plasma', 'de')).toBe('<a href="Plasma/de" title="Some title">link text</a>')
  })

  test('rewrites links using localized special page name', async () => {
    expect(await rewriteLink('/Spezial:Meine_Sprache/Plasma', 'de')).toBe('<a href="Plasma/de" title="Some title">link text</a>')
    expect(await rewriteLink('/Spezial:Meine_Sprache/Dolphin', 'de')).toBe('<a href="Dolphin" title="Some title">link text</a>')
  })

  test('links to target page when translation in current page language is not in the ZIM', async () => {
    expect(await rewriteLink('/Special:MyLanguage/Dolphin', 'de')).toBe('<a href="Dolphin" title="Some title">link text</a>')
  })

  test('links to target page when current page is in wiki language', async () => {
    expect(await rewriteLink('/Special:MyLanguage/Plasma', 'en')).toBe('<a href="Plasma" title="Some title">link text</a>')
    expect(await rewriteLink('/Special:MyLanguage/Plasma')).toBe('<a href="Plasma" title="Some title">link text</a>')
  })

  test('keeps anchor and makes link relative to current page path', async () => {
    expect(await rewriteLink('/Special:MyLanguage/Plasma#Tips', 'de', 'Welcome/de')).toBe('<a href="../Plasma/de#Tips" title="Some title">link text</a>')
  })

  test('removes link when target page is not in the ZIM', async () => {
    expect(await rewriteLink('/Special:MyLanguage/Konqueror', 'de')).toBe('link text')
  })
})
