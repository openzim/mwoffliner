import { execa } from 'execa'
import { testAllRenders } from '../testRenders.js'
import { rimraf } from 'rimraf'
import { zimdump, zimcheck } from '../util.js'
import 'dotenv/config'
import { jest } from '@jest/globals'

jest.setTimeout(60000)

const parameters = {
  mwUrl: 'https://en.wikipedia.org',
  adminEmail: 'test@kiwix.org',
  pageList: 'User:Kelson/MWoffliner_CI_reference',
  redis: process.env.REDIS,
  customZimDescription: 'Example of the description',
}

await testAllRenders('ci-reference', parameters, async (outFiles) => {
  describe('Redirects', () => {
    test(`check redirect is present for ${outFiles[0]?.renderer} renderer`, async () => {
      const allFiles = await zimdump(`list ${outFiles[0].outFile}`)
      const allFilesArr = allFiles.split('\n')
      // even if we are in a non-content namespace, we do have redirects in same namespace as currently asked-for article
      expect(allFilesArr).toContain('User:Kelson/MWoffliner_CI_reference')
      expect(allFilesArr).toContain('User:B-root/MWoffliner_CI_reference')
    })
  })

  describe('Multimedia', () => {
    test(`check multimedia content from wikipedia test page for ${outFiles[0]?.renderer} renderer`, async () => {
      await execa('redis-cli flushall', { shell: true })

      expect(outFiles[0].status.pages.success).toEqual(1)
      expect(outFiles[0].status.pages.hardFail).toEqual(0)
      expect(outFiles[0].status.pages.softFail).toEqual(0)
      const allFiles = await zimdump(`list ${outFiles[0].outFile}`)
      const allFilesArr = allFiles.split('\n')
      const mediaFiles = allFilesArr.filter((elem) => elem.endsWith('pdf') || elem.endsWith('png') || elem.endsWith('jpg') || elem.endsWith('webm') || elem.endsWith('ogg')).sort()
      const kiwixVideo = mediaFiles.filter((f) => /Kiwix_Hackathon_2017_Florence_WikiFundi\.webm(\..+\.webm)?$/.test(f))

      expect(kiwixVideo).toHaveLength(1)
      expect(mediaFiles.filter((f) => !/Kiwix_Hackathon_2017_Florence_WikiFundi\.webm(\..+\.webm)?$/.test(f))).toEqual(
        [
          '_assets_/0c70a452f799bfe840676ee341124611/Checker-16x16.png',
          '_assets_/0c70a452f799bfe840676ee341124611/Icon_pdf_file.png',
          '_assets_/0c70a452f799bfe840676ee341124611/Kiwix_-_WikiArabia_Cairo_2017.pdf',
          '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_Hackathon_2017_Florence_WikiFundi.webm.jpg',
          '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_icon.svg.png',
          '_assets_/0c70a452f799bfe840676ee341124611/Local_Forecast_-_Elevator_(ISRC_USUAN1300012).mp3.ogg',
          '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-120px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
          '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-1280px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
          '_res_/favicon.png',
        ].sort(),
      )
    })
    afterAll(() => {
      if (!process.env.KEEP_ZIMS) {
        rimraf.sync(`./${outFiles[0].testId}`)
      }
    })
  })
})

await testAllRenders('multimedia-content', { ...parameters, format: ['nopic', 'novid', 'nopdf', 'nodet'] }, async (outFiles) => {
  describe('Multimedia for different formats', () => {
    test(`check multimedia content from wikipedia test page with different formats for ${outFiles[0]?.renderer} renderer`, async () => {
      await execa('redis-cli flushall', { shell: true })

      expect(outFiles).toHaveLength(4)

      for (const dump of outFiles) {
        expect(dump.status.pages.success).toEqual(1)
        expect(dump.status.pages.hardFail).toEqual(0)
        expect(dump.status.pages.softFail).toEqual(0)

        await expect(zimcheck(dump.outFile)).resolves.not.toThrow()

        const allFiles = await zimdump(`list ${dump.outFile}`)
        const allFilesArr = allFiles.split('\n')
        const mediaFiles = allFilesArr
          .filter((elem) => elem.endsWith('pdf') || elem.endsWith('png') || elem.endsWith('jpg') || elem.endsWith('webm') || elem.endsWith('ogg'))
          .sort()
        if (dump.nopic) {
          expect(mediaFiles).toEqual(
            [
              '_assets_/0c70a452f799bfe840676ee341124611/Checker-16x16.png',
              '_assets_/0c70a452f799bfe840676ee341124611/Icon_pdf_file.png',
              '_assets_/0c70a452f799bfe840676ee341124611/Kiwix_-_WikiArabia_Cairo_2017.pdf',
              // '_assets_/0c70a452f799bfe840676ee341124611/Kiwix_Hackathon_2017_Florence_WikiFundi.webm', // these files were omitted by nopic parameter
              // '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_Hackathon_2017_Florence_WikiFundi.webm.jpg',
              // '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_icon.svg.png',
              // '_assets_/0c70a452f799bfe840676ee341124611/Local_Forecast_-_Elevator_(ISRC_USUAN1300012).mp3.ogg',
              // '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-120px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
              // '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-1280px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
              '_res_/favicon.png',
            ].sort(),
          )
        } else if (dump.novid) {
          expect(mediaFiles).toEqual(
            [
              '_assets_/0c70a452f799bfe840676ee341124611/Checker-16x16.png',
              '_assets_/0c70a452f799bfe840676ee341124611/Icon_pdf_file.png',
              '_assets_/0c70a452f799bfe840676ee341124611/Kiwix_-_WikiArabia_Cairo_2017.pdf',
              // '_assets_/0c70a452f799bfe840676ee341124611/Kiwix_Hackathon_2017_Florence_WikiFundi.webm', // these files were omitted by novid parameter
              // '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_Hackathon_2017_Florence_WikiFundi.webm.jpg',
              '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_icon.svg.png',
              // '_assets_/0c70a452f799bfe840676ee341124611/Local_Forecast_-_Elevator_(ISRC_USUAN1300012).mp3.ogg',
              '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-120px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
              '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-1280px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
              '_res_/favicon.png',
            ].sort(),
          )
        } else if (dump.nopdf) {
          const kiwixVideo = mediaFiles.filter((f) => /Kiwix_Hackathon_2017_Florence_WikiFundi\.webm(\..+\.webm)?$/.test(f))
          expect(kiwixVideo).toHaveLength(1)
          expect(mediaFiles.filter((f) => !/Kiwix_Hackathon_2017_Florence_WikiFundi\.webm(\..+\.webm)?$/.test(f))).toEqual(
            [
              '_assets_/0c70a452f799bfe840676ee341124611/Checker-16x16.png',
              '_assets_/0c70a452f799bfe840676ee341124611/Icon_pdf_file.png',
              // '_assets_/0c70a452f799bfe840676ee341124611/Kiwix_-_WikiArabia_Cairo_2017.pdf',  // this file was omitted by nopdf parameter
              '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_Hackathon_2017_Florence_WikiFundi.webm.jpg',
              '_assets_/d1f33b1cb42dc60ec0e42c6954875701/Kiwix_icon.svg.png',
              '_assets_/0c70a452f799bfe840676ee341124611/Local_Forecast_-_Elevator_(ISRC_USUAN1300012).mp3.ogg',
              '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-120px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
              '_assets_/d1f33b1cb42dc60ec0e42c6954875701/page1-1280px-Kiwix_-_WikiArabia_Cairo_2017.pdf.jpg',
              '_res_/favicon.png',
            ].sort(),
          )
        }
      }
    })
    afterAll(() => {
      if (!process.env.KEEP_ZIMS) {
        rimraf.sync(`./${outFiles[0].testId}`)
      }
    })
  })
})
