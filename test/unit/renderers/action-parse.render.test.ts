import domino from 'domino'
import { ActionParseRenderer } from '../../../src/renderers/action-parse.renderer.js'
import { RenderOpts } from '../../../src/renderers/abstract.renderer.js'
import MediaWiki from '../../../src/MediaWiki.js'
import { Dump } from '../../../src/Dump.js'
import { createTranslator } from '../../../src/i18n.js'

describe('ActionParseRenderer.render', () => {
  const renderer = new ActionParseRenderer()
  const pageTitle = 'Arsenic_GFP' as PageTitle
  let dump: Dump

  beforeAll(async () => {
    MediaWiki.webUrl = new URL('https://www.hackteria.org/wiki/')
    MediaWiki.baseUrl = MediaWiki.webUrl
    MediaWiki.metaData = { mainPage: 'Main_Page', langMw: 'en', textDir: 'ltr' } as any
    dump = new Dump('', '', {} as any, MediaWiki.metaData, undefined, await createTranslator('en'))
  })

  function renderOpts(data: string): RenderOpts {
    return {
      data,
      pageTitle,
      pageDetail: { title: pageTitle, timestamp: '2023-09-10T17:36:04Z' },
      moduleDependencies: { jsConfigVars: {}, jsDependenciesList: [], styleDependenciesList: [] },
      displayTitle: 'Arsenic GFP',
      subtitle: '',
      categoryMembers: { categoryinfo: undefined, subcats: [], pages: [], files: [] },
      categoriesHtml: '',
      bodyCssClass: 'mediawiki ltr page-Arsenic_GFP',
      htmlCssClass: '',
      dump,
    } as RenderOpts
  }

  it('renders a page whose parse output is empty', async () => {
    // MediaWiki returns an empty string as text of a page without content
    const { items } = await renderer.render(renderOpts(''))
    expect(items.length).toBe(1)
    expect(items[0].zimPath).toBe('Arsenic_GFP')
    const doc = domino.createDocument(items[0].htmlContent)
    expect(doc.title).toBe('Arsenic GFP')
    expect(doc.getElementById('firstHeading').textContent).toBe('Arsenic GFP')
    expect(doc.getElementById('mw-content-text')).not.toBeNull()
  })

  it('throws when there is no parse output at all', async () => {
    await expect(renderer.render(renderOpts(undefined))).rejects.toThrow('Cannot render missing data into a page')
  })
})
