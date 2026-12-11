import { rimraf } from 'rimraf'
import { testAllRenders } from '../testRenders.js'
import { jest } from '@jest/globals'
import 'dotenv/config.js'

jest.setTimeout(200000)

const parameters = {
  mwUrl: 'https://en.wikipedia.org',
  adminEmail: 'test@kiwix.org',
  pageList: 'https://download.openzim.org/wp1/enwiki/tops/10.tsv',
  redis: process.env.REDIS,
  format: ['nopic', 'novid', 'nopdf', 'nodet'],
}

await testAllRenders('en10-wikipedia', parameters, async (outFiles) => {
  describe('en10', () => {
    test(`Simple pageList for ${outFiles[0]?.renderer} renderer`, async () => {
      // Created 2 outputs
      expect(outFiles).toHaveLength(4)

      for (const dump of outFiles) {
        // Numbers below are just an estimate and can change with time, as the wiki changes. Lower
        // bounds sit just below what these pages currently need, so that content going missing is
        // caught, while upper bounds leave room for the wiki to grow.
        // Measured on 2026-12-11: nopic 132, novid 697, nopdf 701, nodet 152 files.
        if (dump.nopic) {
          // has enough files
          expect(dump.status.files.success).toBeGreaterThan(125)
          expect(dump.status.files.success).toBeLessThan(150)
        } else if (dump.nodet) {
          expect(dump.status.files.success).toBeGreaterThan(145)
          expect(dump.status.files.success).toBeLessThan(170)
        } else {
          // novid, nopdf
          expect(dump.status.files.success).toBeGreaterThan(685)
          expect(dump.status.files.success).toBeLessThan(780)
        }
        // has enough redirects
        // Measured on 2026-12-11: 619 written without nodet, 437 written and 182 ignored with nodet.
        if (dump.nodet) {
          expect(dump.status.redirects.written).toBeGreaterThan(425)
          expect(dump.status.redirects.written).toBeLessThan(490)
          expect(dump.status.redirects.ignored).toBeGreaterThan(175)
          expect(dump.status.redirects.ignored).toBeLessThan(210)
        } else {
          expect(dump.status.redirects.written).toBeGreaterThan(605)
          expect(dump.status.redirects.written).toBeLessThan(680)
          expect(dump.status.redirects.ignored).toBe(0)
        }
        // has 10 pages
        expect(dump.status.pages.success).toEqual(10)
        // No page and files error
        expect(dump.status.pages.hardFail).toEqual(0)
        expect(dump.status.pages.softFail).toEqual(0)
        expect(dump.status.files.fail).toEqual(0)
      }
    })

    afterAll(() => {
      if (!process.env.KEEP_ZIMS) {
        rimraf.sync(`./${outFiles[0].testId}`)
      }
    })
  })
})
