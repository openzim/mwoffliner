import MediaWiki from '../../src/MediaWiki.js'
import { filterPages } from '../../src/util/mw-api.js'

const page = (title: string, ns = 0) => ({ title, ns, contentmodel: 'wikitext', revisions: [{ revid: 1 }] }) as any

describe('Pages shadowed by an interwiki prefix (#2973)', () => {
  beforeEach(() => {
    MediaWiki.reset()
    MediaWiki.setInterwikiPrefixes({ interwikimap: [{ prefix: 'mag' }, { prefix: 'c' }, { prefix: 'wikt' }] } as any)
  })

  afterAll(() => {
    MediaWiki.reset()
  })

  describe('isShadowedByInterwiki', () => {
    test('detects titles starting with an interwiki prefix, whatever its case and surrounding spaces', () => {
      expect(MediaWiki.isShadowedByInterwiki('MAG: Massive Action Game')).toBe(true)
      expect(MediaWiki.isShadowedByInterwiki('mag:Massive Action Game')).toBe(true)
      expect(MediaWiki.isShadowedByInterwiki('Wikt :Something')).toBe(true)
    })

    test('ignores other titles', () => {
      expect(MediaWiki.isShadowedByInterwiki('MAG')).toBe(false)
      expect(MediaWiki.isShadowedByInterwiki('MAGIX: Music Maker')).toBe(false)
      expect(MediaWiki.isShadowedByInterwiki('Star Wars: A New Hope')).toBe(false)
      expect(MediaWiki.isShadowedByInterwiki(':mag')).toBe(false)
    })

    test('detects nothing when wiki has no interwiki map', () => {
      MediaWiki.setInterwikiPrefixes({} as any)
      expect(MediaWiki.isShadowedByInterwiki('MAG: Massive Action Game')).toBe(false)
    })
  })

  describe('filterPages', () => {
    test('removes main namespace pages shadowed by an interwiki prefix', () => {
      const pages = [page('MAG'), page('MAG: Massive Action Game'), page('Star Wars: A New Hope')]
      expect(filterPages(pages, [], ['wikitext']).map((p) => p.title)).toEqual(['MAG', 'Star Wars: A New Hope'])
    })

    test('keeps pages of other namespaces, whose prefix is a namespace and not an interwiki', () => {
      const pages = [page('C: Something', 14)]
      expect(filterPages(pages, [], ['wikitext']).map((p) => p.title)).toEqual(['C: Something'])
    })
  })
})
