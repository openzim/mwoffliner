import { walkUpCategoryTree } from '../../src/util/mw-api.js'
import { sanitizeCategoriesParentDepth } from '../../src/sanitize-argument.js'

// Category -> its parent categories
const tree: Record<string, string[]> = {
  'Category:Ray Charles': ['Category:American musicians', 'Category:1930 births'],
  'Category:American musicians': ['Category:Musicians by nationality'],
  'Category:1930 births': ['Category:Births by year'],
  'Category:Musicians by nationality': ['Category:Musicians'],
  'Category:Births by year': ['Category:People'],
  'Category:Musicians': ['Category:People'],
  // Loop back to an already processed category
  'Category:People': ['Category:Ray Charles'],
}

async function walk(start: string[], parentDepth: number, pagesToIgnore: string[] = []) {
  const fetchedBatches: string[][] = []
  await walkUpCategoryTree(start as PageTitle[], parentDepth, pagesToIgnore as PageTitle[], async (categoriesToFetch, parentCategorySet) => {
    fetchedBatches.push([...categoriesToFetch])
    for (const category of categoriesToFetch) {
      for (const parent of tree[category] || []) {
        parentCategorySet.add(parent as PageTitle)
      }
    }
  })
  return fetchedBatches
}

describe('walkUpCategoryTree', () => {
  it('only fetches the categories of included pages with depth 0', async () => {
    expect(await walk(['Category:Ray Charles'], 0)).toEqual([['Category:Ray Charles']])
  })

  it('walks up at most the given number of parent levels', async () => {
    expect(await walk(['Category:Ray Charles'], 2)).toEqual([
      ['Category:Ray Charles'],
      ['Category:American musicians', 'Category:1930 births'],
      ['Category:Musicians by nationality', 'Category:Births by year'],
    ])
  })

  it('fetches each category only once and stops on loops', async () => {
    const fetched = (await walk(['Category:Ray Charles'], 100)).flat()
    expect(fetched).toEqual([...new Set(fetched)])
    expect(fetched).toHaveLength(Object.keys(tree).length)
  })

  it('does not fetch ignored categories nor walk up through them', async () => {
    expect(await walk(['Category:Ray Charles', 'Category:1930 births'], 2, ['Category:1930 births'])).toEqual([
      ['Category:Ray Charles'],
      ['Category:American musicians'],
      ['Category:Musicians by nationality'],
    ])
  })

  it('does nothing without categories', async () => {
    expect(await walk([], 2)).toEqual([])
  })
})

describe('sanitizeCategoriesParentDepth', () => {
  it.each([undefined, null, 0, 2, '3'])('accepts %p', (value) => {
    expect(() => sanitizeCategoriesParentDepth(value)).not.toThrow()
  })

  it.each([-1, 1.5, 'abc'])('rejects %p', (value) => {
    expect(() => sanitizeCategoriesParentDepth(value)).toThrow('categoriesParentDepth must be a non-negative integer.')
  })
})
