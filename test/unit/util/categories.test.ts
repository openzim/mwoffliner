import domino from 'domino'
import MediaWiki from '../../../src/MediaWiki.js'
import { buildCategoryMemberList } from '../../../src/util/categories.js'

describe('category file gallery', () => {
  beforeAll(() => {
    MediaWiki.reset()
    MediaWiki.base = 'https://en.wikipedia.org'
  })

  afterAll(() => {
    MediaWiki.reset()
  })

  test('thumbnails point at Special:FilePath with an unencoded width query', () => {
    const doc = domino.createDocument()
    const dump = { t: (key: string) => key } as any
    const members = [
      { title: 'File:Tour Eiffel.jpg', sortkeyprefix: 'T' },
      { title: 'File:A&B?.png', sortkeyprefix: 'A' },
    ] as CategoryMember[]
    const section = buildCategoryMemberList('files', members, { files: 2 } as CategoryInfo, { title: 'Category:Paris' } as PageDetail, doc, dump, false, 1, true, 'Category:Paris')
    const srcs = Array.from(section.querySelectorAll('img')).map((img) => img.getAttribute('src'))
    expect(srcs).toEqual(['/wiki/Special:FilePath/Tour_Eiffel.jpg?width=120', '/wiki/Special:FilePath/A%26B%3F.png?width=120'])
  })
})
