import domino from 'domino'
import MediaWiki from '../../../src/MediaWiki.js'
import { buildCategoryMemberList } from '../../../src/util/categories.js'

describe('Category pagination links', () => {
  beforeAll(() => {
    MediaWiki.reset()
    MediaWiki.base = 'https://en.wikipedia.org' // Mandatory setting for proper initialization
  })

  const buildNextLink = (pagePath: string): HTMLAnchorElement => {
    const doc = domino.createDocument()
    const section = buildCategoryMemberList(
      'pages',
      [{ title: 'A page', sortkeyprefix: 'A' }] as any,
      { pages: 2 } as any,
      { title: pagePath.replace(/_/g, ' '), pagelang: 'en', pagedir: 'ltr' } as any,
      doc,
      { t: (key: string) => key } as any,
      false,
      1,
      false,
      pagePath,
    )
    return section.querySelector('a.mwo-norewrite')
  }

  test.each([
    ['Category:Physics', './', '_categories_partials_Category:Physics_pages_2'],
    ["Category:Women's_rights", './', "_categories_partials_Category:Women's_rights_pages_2"],
    ['Category:Who?', './', '_categories_partials_Category:Who?_pages_2'],
    ['Category:100%', './', '_categories_partials_Category:100%_pages_2'],
    ['Category:AC/DC', '../', '_categories_partials_Category:AC/DC_pages_2'],
  ])('fetches the partial of %s', (pagePath, prefix, expectedPath) => {
    const link = buildNextLink(pagePath)
    for (const attribute of ['onclick', 'onkeydown']) {
      const calls: string[][] = []
      new Function('displayCategoryPartial', 'event', link.getAttribute(attribute))((...args: string[]) => calls.push(args), { key: 'Enter' })
      expect(calls).toHaveLength(1)
      const [target, url] = calls[0]
      expect(target).toBe('mw-pages')
      expect(url.startsWith(prefix)).toBe(true)
      // What is requested once the browser has split the query string and fragment from the path
      expect(decodeURIComponent(url.slice(prefix.length).split(/[?#]/)[0])).toBe(expectedPath)
    }
  })
})
