import { Archive } from '@openzim/libzim'
import { rimraf } from 'rimraf'
import 'dotenv/config.js'
import { jest } from '@jest/globals'
import { testAllRenders } from '../testRenders.js'
import { zimcheck } from '../util.js'

jest.setTimeout(200000)

const expectPage = (zimFile: Archive, path: string) => {
  expect(zimFile.hasEntryByPath(path)).toBe(true)
  expect(zimFile.getEntryByPath(path).isRedirect).toBe(false)
}

const expectRedirect = (zimFile: Archive, from: string, to: string) => {
  expect(zimFile.hasEntryByPath(from)).toBe(true)
  const entry = zimFile.getEntryByPath(from)
  expect(entry.isRedirect).toBe(true)
  expect(entry.redirectEntry.path).toBe(to)
}

const expectFragmentRedirect = (zimFile: Archive, from: string, targetHref: string) => {
  expect(zimFile.hasEntryByPath(from)).toBe(true)
  const entry = zimFile.getEntryByPath(from)
  // Fragment redirects are written as HTML redirect items rather than native libzim redirects
  expect(entry.isRedirect).toBe(false)
  expect(entry.item.data.toString()).toContain(targetHref)
}

const pagePrefix = 'User:Leo768/mwoffliner/'

await testAllRenders(
  'lang-variant-redirects-pagelist',
  {
    mwUrl: 'https://zh.minecraft.wiki',
    mwActionApiPath: '/api.php',
    adminEmail: 'test@kiwix.org',
    pageList: [
      `${pagePrefix}變體測試A`,
      // Intentionally pass a non-existent simplified variant to test converttitles=1
      `${pagePrefix}测试B`,
      `${pagePrefix}測試C`,
      `${pagePrefix}测试C`,
      `${pagePrefix}測試D`,
      `${pagePrefix}NoVariant123`,
    ].join(','),
    langVariant: ['zh-cn', 'zh-tw'],
    format: ['nopic'],
    redis: process.env.REDIS,
  },
  async (outFiles) => {
    describe('Language variant redirects (pageList mode)', () => {
      test(`creates valid ZIMs for all requested variants with variant redirects for ${outFiles[0]?.renderer} renderer`, async () => {
        expect(outFiles).toHaveLength(2)

        for (const dump of outFiles) {
          expect(dump.status.pages.success).toEqual(6)
          expect(dump.status.pages.hardFail).toEqual(0)
          expect(dump.status.pages.softFail).toEqual(0)
          await expect(zimcheck(dump.outFile)).resolves.not.toThrow()

          const zimFile = new Archive(dump.outFile)

          // Canonical pages remain non-redirect pages
          expectPage(zimFile, `${pagePrefix}變體測試A`)
          expectPage(zimFile, `${pagePrefix}測試B`)
          expectPage(zimFile, `${pagePrefix}測試C`)
          expectPage(zimFile, `${pagePrefix}测试C`)
          expectPage(zimFile, `${pagePrefix}測試D`)
          expectPage(zimFile, `${pagePrefix}NoVariant123`)

          // Page variant redirects
          expectRedirect(zimFile, `${pagePrefix}变体测试A`, `${pagePrefix}變體測試A`)
          expectRedirect(zimFile, '用户:Leo768/mwoffliner/变体测试A', `${pagePrefix}變體測試A`)
          expectRedirect(zimFile, '使用者:Leo768/mwoffliner/變體測試A', `${pagePrefix}變體測試A`)
          expectRedirect(zimFile, '用戶:Leo768/mwoffliner/變體測試A', `${pagePrefix}變體測試A`)
          // Regular redirect and its variants
          expectRedirect(zimFile, `${pagePrefix}重新導向A`, `${pagePrefix}變體測試A`)
          expectRedirect(zimFile, `${pagePrefix}重新导向A`, `${pagePrefix}變體測試A`)
          expectRedirect(zimFile, `${pagePrefix}重定向A`, `${pagePrefix}變體測試A`)
          expectRedirect(zimFile, '用户:Leo768/mwoffliner/重定向A', `${pagePrefix}變體測試A`)
          // Variant redirect for the converttitles=1 input
          expectRedirect(zimFile, `${pagePrefix}测试B`, `${pagePrefix}測試B`)
          // Existing regular redirect to 測試B must not be overwritten by 測試D's variant redirect
          expectRedirect(zimFile, `${pagePrefix}测试D`, `${pagePrefix}測試B`)
          // Regular redirect with no variant differences
          expectRedirect(zimFile, `${pagePrefix}NoVariantRedirect`, `${pagePrefix}NoVariant123`)

          // Fragment redirect and its variants
          expectFragmentRedirect(zimFile, `${pagePrefix}章節重新導向A`, `${pagePrefix}變體測試A#Section_1`)
          expectFragmentRedirect(zimFile, `${pagePrefix}章节重新导向A`, `${pagePrefix}變體測試A#Section_1`)
          expectFragmentRedirect(zimFile, `${pagePrefix}章节重定向A`, `${pagePrefix}變體測試A#Section_1`)
        }
      })

      afterAll(() => {
        if (!process.env.KEEP_ZIMS) {
          rimraf.sync(`./${outFiles[0].testId}`)
        }
      })
    })
  },
)

await testAllRenders(
  'lang-variant-redirects-namespace',
  {
    mwUrl: 'https://zh.wiktionary.org/',
    adminEmail: 'test@kiwix.org',
    onlyNamespaces: 5,
    // Omit langVariant to verify variant redirects are also generated without --langVariant
    format: ['nopic,nodet'],
    redis: process.env.REDIS,
  },
  async (outFiles) => {
    describe('Language variant redirects (namespace mode)', () => {
      test(`creates variant redirects and filters cross-namespace redirects for ${outFiles[0]?.renderer} renderer`, async () => {
        expect(outFiles).toHaveLength(1)
        expect(outFiles[0].status.pages.hardFail).toEqual(0)
        expect(outFiles[0].status.pages.softFail).toEqual(0)
        await expect(zimcheck(outFiles[0].outFile)).resolves.not.toThrow()

        const zimFile = new Archive(outFiles[0].outFile)

        // Canonical page and its variant redirects
        expectPage(zimFile, 'Wiktionary_talk:其他语言')
        expectRedirect(zimFile, 'Wiktionary_talk:其他語言', 'Wiktionary_talk:其他语言')
        expectRedirect(zimFile, '維基詞典討論:其他語言', 'Wiktionary_talk:其他语言')
        expectRedirect(zimFile, '维基词典讨论:其他语言', 'Wiktionary_talk:其他语言')
        // Regular redirect in namespace 5 and its variant redirects
        expectRedirect(zimFile, 'Wiktionary_talk:其它语言', 'Wiktionary_talk:其他语言')
        expectRedirect(zimFile, 'Wiktionary_talk:其它語言', 'Wiktionary_talk:其他语言')
        expectRedirect(zimFile, '維基詞典討論:其它語言', 'Wiktionary_talk:其他语言')
        // Cross-namespace redirect (targeting ns 4) and its variants must be filtered out
        expect(zimFile.hasEntryByPath('Wiktionary_talk:啤酒馆')).toBe(false)
        expect(zimFile.hasEntryByPath('Wiktionary_talk:啤酒館')).toBe(false)
        expect(zimFile.hasEntryByPath('維基詞典討論:啤酒館')).toBe(false)
      })

      afterAll(() => {
        if (!process.env.KEEP_ZIMS) {
          rimraf.sync(`./${outFiles[0].testId}`)
        }
      })
    })
  },
)
