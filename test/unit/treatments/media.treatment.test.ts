import domino from 'domino'
import { Dump } from '../../../src/Dump.js'
import { Renderer } from '../../../src/renderers/abstract.renderer.js'
import { convertWikicodeToHtml, setupScrapeClasses, testHtmlRewritingE2e } from '../../util.js'
import { startRedis, stopRedis } from '../bootstrap.js'

describe('MediaTreatment', () => {
  class TestableRenderer extends Renderer {
    public download() {
      return null
    }
    public render() {
      return null
    }
    getStaticFilesList(): Set<string> {
      return new Set()
    }
    public async testTreatVideo(dump: Dump, srcCache: KVS<boolean>, zimPath: string, videoEl: DominoElement) {
      return this.treatAudioVideo(dump, srcCache, zimPath as ZimPath, videoEl)
    }
    public async testTreatSubtitle(trackEle: DominoElement, zimPath: string) {
      return this.treatSubtitle(trackEle, zimPath as ZimPath)
    }
    public async testTreatMedias(parsoidDoc: DominoElement, dump: Dump, zimPath: string) {
      return this.treatMedias(parsoidDoc, dump, zimPath as ZimPath)
    }
  }

  const testableRenderer = new TestableRenderer()

  const html = `
    <img src="//upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Dendritic_cell_revealed.jpg/250px-Dendritic_cell_revealed.jpg" data-file-width="3000" data-file-height="2250" data-file-type="bitmap" height="188" width="250" srcset="//upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Dendritic_cell_revealed.jpg/500px-Dendritic_cell_revealed.jpg 2x, //upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Dendritic_cell_revealed.jpg/375px-Dendritic_cell_revealed.jpg 1.5x">
    <video poster="//upload.wikimedia.org/wikipedia/commons/thumb/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/120px--S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.jpg" preload="none" height="115" width="120" resource="./File:S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv"><source src="https://upload.wikimedia.org/wikipedia/commons/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv" type="video/ogg; codecs=&quot;theora&quot;" data-file-width="264" data-file-height="254" data-title="Original Ogg file, 264 × 254 (501 kbps)" data-shorttitle="Ogg source"><source src="https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.120p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="124" data-height="120" data-title="Lowest bandwidth VP9 (120P)" data-shorttitle="VP9 120P"><source src="https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.160p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="166" data-height="160" data-title="Low bandwidth WebM (160P)" data-shorttitle="WebM 160P"><source src="https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.180p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="188" data-height="180" data-title="Low bandwidth VP9 (180P)" data-shorttitle="VP9 180P"><source src="https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.240p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="250" data-height="240" data-title="Small VP9 (240P)" data-shorttitle="VP9 240P"><source src="https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.240p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="250" data-height="240" data-title="Small WebM (240P)" data-shorttitle="WebM 240P"></video>
`

  describe('treatSubtitle', () => {
    test('treat one subtitle', async () => {
      const { dump } = await setupScrapeClasses()

      // Wikicode is taken from page "Mechanical energy" which has a video with subtitle
      const wikicode =
        '[[File:Physicsworks.ogv|thumb|200px|alt="Lecture demonstrating conservation of mechanical energy"|MIT professor [[Walter Lewin]] demonstrating conservation of mechanical energy]]'
      const htmlStr = await convertWikicodeToHtml(wikicode, dump.mwMetaData.baseUrl)

      const htmlDoc = domino.createDocument(htmlStr.data)
      const contentRes = await testableRenderer.testTreatSubtitle(htmlDoc.querySelector('track'), 'Mechanical energy')
      // Converted wikicode to HTML for one subtitle
      await testHtmlRewritingE2e(wikicode, htmlStr.data)
      // Video subtitle rewriting matches
      expect(contentRes).toEqual('https://commons.wikimedia.org/w/api.php?action=timedtext&title=File%3APhysicsworks.ogv&lang=en&trackformat=vtt&origin=*')
    })
  })

  describe('treatVideo', () => {
    test('treat multiple subtitles in one video', async () => {
      const { dump } = await setupScrapeClasses({ format: '' })

      // Wikicode is taken from page "User:Charliechlorine/sandbox" which has multiple(4) subtitles in this video
      const wikicode = '[[File:Videoonwikipedia.ogv|thumb|thumbtime=0:58|left|320px|Video about kola nuts ]]'
      const htmlStr = await convertWikicodeToHtml(wikicode, dump.mwMetaData.baseUrl)

      const htmlDoc = domino.createDocument(htmlStr.data)
      const contentRes = await testableRenderer.testTreatVideo(dump, {}, 'User:Charliechlorine/sandbox', htmlDoc.querySelector('video'))
      // Converted wikicode to HTML for multiple subtitle
      await testHtmlRewritingE2e(wikicode, htmlStr.data)
      // Video multiple subtitles rewriting matches
      expect(contentRes.subtitles).toEqual([
        'https://commons.wikimedia.org/w/api.php?action=timedtext&title=File%3AVideoonwikipedia.ogv&lang=en&trackformat=vtt&origin=*',
        'https://commons.wikimedia.org/w/api.php?action=timedtext&title=File%3AVideoonwikipedia.ogv&lang=eu&trackformat=vtt&origin=*',
        'https://commons.wikimedia.org/w/api.php?action=timedtext&title=File%3AVideoonwikipedia.ogv&lang=fa&trackformat=vtt&origin=*',
        'https://commons.wikimedia.org/w/api.php?action=timedtext&title=File%3AVideoonwikipedia.ogv&lang=fr&trackformat=vtt&origin=*',
        'https://commons.wikimedia.org/w/api.php?action=timedtext&title=File%3AVideoonwikipedia.ogv&lang=sv&trackformat=vtt&origin=*',
      ])
      // All subtitles are found for this video
      expect(contentRes.subtitles).toHaveLength(5)
    })

    test('correct resolution retrieval', async () => {
      const { dump } = await setupScrapeClasses({ format: '' })

      let htmlStr = `<video poster="https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg" controls="" preload="none" height="169" width="300" resource="./File:Gout.webm">
        <source src="//upload.wikimedia.org/wikipedia/commons/3/3d/Gout.webm" type="video/webm; codecs=&quot;vp9, vorbis&quot;" data-file-width="1920" data-file-height="1080" data-title="Original WebM file, 1,920 × 1,080 (735 kbps)" data-shorttitle="WebM source">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.120p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="214" data-height="120" data-title="Lowest bandwidth VP9 (120P)" data-shorttitle="VP9 120P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.160p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="284" data-height="160" data-title="Low bandwidth WebM (160P)" data-shorttitle="WebM 160P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.180p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="320" data-height="180" data-title="Low bandwidth VP9 (180P)" data-shorttitle="VP9 180P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.240p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="426" data-height="240" data-title="Small VP9 (240P)" data-shorttitle="VP9 240P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.240p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="426" data-height="240" data-title="Small WebM (240P)" data-shorttitle="WebM 240P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="640" data-height="360" data-title="VP9 (360P)" data-shorttitle="VP9 360P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="640" data-height="360" data-title="WebM (360P)" data-shorttitle="WebM 360P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.480p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="854" data-height="480" data-title="SD VP9 (480P)" data-shorttitle="VP9 480P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.480p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="854" data-height="480" data-title="SD WebM (480P)" data-shorttitle="WebM 480P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.720p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="1280" data-height="720" data-title="HD VP9 (720P)" data-shorttitle="VP9 720P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.720p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="1280" data-height="720" data-title="HD WebM (720P)" data-shorttitle="WebM 720P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.1080p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="1920" data-height="1080" data-title="Full HD VP9 (1080P)" data-shorttitle="VP9 1080P">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.1080p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="1920" data-height="1080" data-title="Full HD WebM (1080P)" data-shorttitle="WebM 1080P">
        <track kind="subtitles" type="text/x-srt" src="//commons.wikimedia.org/w/api.php?action=timedtext&amp;title=File%3AGout.webm&amp;lang=ar&amp;trackformat=srt&amp;origin=%2A" srclang="ar" label="العربية (ar)" data-mwtitle="" data-dir="rtl">
        <track kind="subtitles" type="text/vtt" src="//commons.wikimedia.org/w/api.php?action=timedtext&amp;title=File%3AGout.webm&amp;lang=ar&amp;trackformat=vtt&amp;origin=%2A" srclang="ar" label="العربية (ar)" data-mwtitle="" data-dir="rtl"></video>`
      let htmlDoc = domino.createDocument(htmlStr)
      let ret = await testableRenderer.testTreatVideo(dump, {}, 'Gout', htmlDoc.querySelector('video'))
      // Correct video resolution for width greater than videoEl
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.180p.vp9.webm'])
      expect(ret.imageDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg'])

      htmlStr = `<video poster="https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg" controls="" preload="none" height="169" width="800" resource="./File:Gout.webm">
    <source src="//upload.wikimedia.org/wikipedia/commons/3/3d/Gout.webm" type="video/webm; codecs=&quot;vp9, vorbis&quot;" data-file-width="700" data-file-height="1080" data-title="Original WebM file, 1,920 × 1,080 (735 kbps)" data-shorttitle="WebM source">
    <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.700p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="214" data-height="120" data-title="Lowest bandwidth VP9 (120P)" data-shorttitle="VP9 120P">
    <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.780p.webm" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="780" data-height="160" data-title="Low bandwidth WebM (160P)" data-shorttitle="WebM 160P">
    <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.320p.vp9.webm" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="320" data-height="180" data-title="Low bandwidth VP9 (180P)" data-shorttitle="VP9 180P">
    <track kind="subtitles" type="text/x-srt" src="//commons.wikimedia.org/w/api.php?action=timedtext&amp;title=File%3AGout.webm&amp;lang=ar&amp;trackformat=srt&amp;origin=%2A" srclang="ar" label="العربية (ar)" data-mwtitle="" data-dir="rtl">
    <track kind="subtitles" type="text/vtt" src="//commons.wikimedia.org/w/api.php?action=timedtext&amp;title=File%3AGout.webm&amp;lang=ar&amp;trackformat=vtt&amp;origin=%2A" srclang="ar" label="العربية (ar)" data-mwtitle="" data-dir="rtl"></video>`
      htmlDoc = domino.createDocument(htmlStr)
      ret = await testableRenderer.testTreatVideo(dump, {}, 'Gout', htmlDoc.querySelector('video'))
      // Correct video resolution for all widths less than videoEl
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.780p.webm'])
      expect(ret.imageDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg'])

      htmlStr = `<video poster="//upload.wikimedia.org/wikipedia/commons/thumb/2/23/Apollo_13_Houston%2C_We%27ve_Got_a_Problem.ogv/220px--Apollo_13_Houston%2C_We%27ve_Got_a_Problem.ogv.jpg" preload="none" height="165" width="220" resource="./File:Apollo_13_Houston,_We've_Got_a_Problem.ogv" controls="40">
    <source src="//upload.wikimedia.org/wikipedia/commons/2/23/Apollo_13_Houston%2C_We%27ve_Got_a_Problem.ogv" type="video/ogg; codecs=&quot;theora, vorbis&quot;" data-file-width="400" data-file-height="300" data-title="Original Ogg file, 400 × 300 (616 kbps)" data-shorttitle="Ogg source"></video>`
      htmlDoc = domino.createDocument(htmlStr)
      ret = await testableRenderer.testTreatVideo(dump, {}, 'Appolo_13', htmlDoc.querySelector('video'))
      // Remove video if no appropriate video/audio source
      expect(ret.videoDependencies).toHaveLength(0)
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('Sources carrying tracking query parameters are kept', async () => {
      const { dump } = await setupScrapeClasses({ format: '' })

      // Mediawiki appends utm_* parameters to the media URLs it returns, which must not prevent
      // sources from being recognized by their extension
      let htmlStr = `<video poster="//thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg?utm_source=en.wikipedia.org&amp;utm_campaign=parser" controls="" preload="none" height="169" width="300" resource="./File:Gout.webm">
        <source src="//upload.wikimedia.org/wikipedia/commons/3/3d/Gout.webm?utm_source=en.wikipedia.org&amp;utm_campaign=api&amp;utm_content=original" type="video/webm; codecs=&quot;vp9, vorbis&quot;" data-width="1920" data-height="1080"></video>`
      let htmlDoc = domino.createDocument(htmlStr)
      let ret = await testableRenderer.testTreatVideo(dump, {}, 'Gout', htmlDoc.querySelector('video'))
      // Video is kept even though its only source is the original file
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/3/3d/Gout.webm?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=original'])
      expect(ret.imageDependencies).toEqual([
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg?utm_source=en.wikipedia.org&utm_campaign=parser',
      ])

      // VP9 is still preferred over other transcodes of the same resolution
      htmlStr = `<video poster="//thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg?utm_campaign=parser" controls="" preload="none" height="169" width="300" resource="./File:Gout.webm">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.webm?utm_campaign=api" type="video/webm; codecs=&quot;vp8, vorbis&quot;" data-width="640" data-height="360">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.vp9.webm?utm_campaign=api" type="video/webm; codecs=&quot;vp9, opus&quot;" data-width="640" data-height="360"></video>`
      htmlDoc = domino.createDocument(htmlStr)
      ret = await testableRenderer.testTreatVideo(dump, {}, 'Gout', htmlDoc.querySelector('video'))
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.vp9.webm?utm_campaign=api'])

      // Non-webm sources are still ignored, tracking parameters or not
      htmlStr = `<video poster="//thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Apollo_13.ogv/220px--Apollo_13.ogv.jpg?utm_campaign=parser" preload="none" height="165" width="220" resource="./File:Apollo_13.ogv" controls="40">
        <source src="//upload.wikimedia.org/wikipedia/commons/2/23/Apollo_13.ogv?utm_campaign=api&amp;utm_content=original" type="video/ogg; codecs=&quot;theora, vorbis&quot;" data-file-width="400" data-file-height="300"></video>`
      htmlDoc = domino.createDocument(htmlStr)
      ret = await testableRenderer.testTreatVideo(dump, {}, 'Apollo_13', htmlDoc.querySelector('video'))
      expect(ret.videoDependencies).toHaveLength(0)
      expect(ret.imageDependencies).toHaveLength(0)

      // Audio sources are recognized by their extension too, without relying on their type attribute
      htmlStr = `<audio controls="" preload="none" height="32" width="200" resource="./File:Spoken.ogg">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/a/a1/Spoken.ogg/Spoken.ogg.mp3?utm_campaign=api" data-title="MP3" data-shorttitle="MP3">
        <source src="//upload.wikimedia.org/wikipedia/commons/a/a1/Spoken.ogg?utm_campaign=api&amp;utm_content=original" data-title="Original Ogg file" data-shorttitle="Ogg source"></audio>`
      htmlDoc = domino.createDocument(htmlStr)
      ret = await testableRenderer.testTreatVideo(dump, {}, 'Spoken', htmlDoc.querySelector('audio'))
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/a/a1/Spoken.ogg?utm_campaign=api&utm_content=original'])
    })

    test('Source is chosen from the video src attribute when there is no source element', async () => {
      const { dump } = await setupScrapeClasses({ format: '' })

      // A webm src on the video element itself is an acceptable source
      let htmlStr = `<video poster="//thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/120px--Gout.webm.jpg?utm_campaign=parser" preload="none" height="68" width="120" src="//upload.wikimedia.org/wikipedia/commons/3/3d/Gout.webm?utm_campaign=api&amp;utm_content=original"></video>`
      let htmlDoc = domino.createDocument(htmlStr)
      let ret = await testableRenderer.testTreatVideo(dump, {}, 'Gout', htmlDoc.querySelector('video'))
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/3/3d/Gout.webm?utm_campaign=api&utm_content=original'])
      expect(ret.imageDependencies).toEqual(['https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/120px--Gout.webm.jpg?utm_campaign=parser'])

      // A non-webm one is not, and the video is then dropped
      htmlStr = `<video poster="//thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Apollo_13.ogv/220px--Apollo_13.ogv.jpg?utm_campaign=parser" preload="none" height="165" width="220" src="//upload.wikimedia.org/wikipedia/commons/2/23/Apollo_13.ogv?utm_campaign=api&amp;utm_content=original"></video>`
      htmlDoc = domino.createDocument(htmlStr)
      ret = await testableRenderer.testTreatVideo(dump, {}, 'Apollo_13', htmlDoc.querySelector('video'))
      expect(ret.videoDependencies).toHaveLength(0)
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('Best source is chosen whatever the width the video is displayed at', async () => {
      const { dump } = await setupScrapeClasses({ format: '' })

      // Without a displayed width, the highest resolution is taken, VP9 winning ties
      let htmlStr = `<video poster="//thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg?utm_campaign=parser" preload="none" resource="./File:Gout.webm">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.240p.vp9.webm?utm_campaign=api" data-width="426" data-height="240">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.webm?utm_campaign=api" data-width="640" data-height="360">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.vp9.webm?utm_campaign=api" data-width="640" data-height="360"></video>`
      let htmlDoc = domino.createDocument(htmlStr)
      let ret = await testableRenderer.testTreatVideo(dump, {}, 'Gout', htmlDoc.querySelector('video'))
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.vp9.webm?utm_campaign=api'])

      // When every source is smaller than the displayed width, the closest one is taken, VP9 winning ties
      htmlStr = `<video poster="//thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Gout.webm/300px--Gout.webm.jpg?utm_campaign=parser" preload="none" height="450" width="800" resource="./File:Gout.webm">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.240p.vp9.webm?utm_campaign=api" data-width="426" data-height="240">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.webm?utm_campaign=api" data-width="640" data-height="360">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.vp9.webm?utm_campaign=api" data-width="640" data-height="360"></video>`
      htmlDoc = domino.createDocument(htmlStr)
      ret = await testableRenderer.testTreatVideo(dump, {}, 'Gout', htmlDoc.querySelector('video'))
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/transcoded/3/3d/Gout.webm/Gout.webm.360p.vp9.webm?utm_campaign=api'])
    })

    test('Ogg audio retrival', async () => {
      const { dump } = await setupScrapeClasses({ format: '' })
      const htmlStr = `<audio controls="" preload="none" height="32" width="200" resource="./File:William_Shakespeare_(Spoken_Article).ogg">
        <source src="//upload.wikimedia.org/wikipedia/commons/a/a1/William_Shakespeare_%28Spoken_Article%29.ogg" type="audio/ogg; codecs=&quot;vorbis&quot;" data-title="Original Ogg file (54 kbps)" data-shorttitle="Ogg source">
        <source src="//upload.wikimedia.org/wikipedia/commons/transcoded/a/a1/William_Shakespeare_%28Spoken_Article%29.ogg/William_Shakespeare_%28Spoken_Article%29.ogg.mp3" type="audio/mpeg" data-title="MP3" data-shorttitle="MP3">
        </audio>`
      const htmlDoc = domino.createDocument(htmlStr)
      const ret = await testableRenderer.testTreatVideo(dump, {}, 'Michael_Jackson', htmlDoc.querySelector('audio'))
      // Correct audio file
      expect(ret.videoDependencies).toEqual(['https://upload.wikimedia.org/wikipedia/commons/a/a1/William_Shakespeare_%28Spoken_Article%29.ogg'])
      expect(ret.imageDependencies).toHaveLength(0)
    })
  })

  describe('treatMedias', () => {
    beforeAll(startRedis)
    afterAll(stopRedis)

    test('treatMedias format=""', async () => {
      const { dump } = await setupScrapeClasses({ format: '' }) // en wikipedia

      const doc = domino.createDocument(html)

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'Dendritic_cell')
      expect(ret.imageDependencies).toEqual([
        'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/120px--S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.jpg',
        'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fa/Dendritic_cell_revealed.jpg/250px-Dendritic_cell_revealed.jpg',
      ])
      expect(ret.videoDependencies).toEqual([
        'https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b7/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.120p.vp9.webm',
      ])

      const videoEl = ret.doc.querySelector('video')
      const videoPosterUrl = videoEl.getAttribute('poster')
      const sources: any[] = Array.from(videoEl.querySelectorAll('source'))
      const sourceUrl = sources[0].getAttribute('src')

      expect(videoEl.getAttribute('resource')).toBe('./File:S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv')
      // Video poster correctly re-written
      expect(videoPosterUrl).toEqual('./_assets_/0c70a452f799bfe840676ee341124611/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.jpg')
      // Source src correctly re-written
      expect(sourceUrl).toEqual('./_assets_/0c70a452f799bfe840676ee341124611/S6-Dendritic_Cells_with_Conidia_in_Collagen.ogv.120p.vp9.webm')

      const imgEl = ret.doc.querySelector('img')
      const imgSrc = imgEl.getAttribute('src')

      // Img src correctly re-written
      expect(imgSrc).toEqual('./_assets_/0c70a452f799bfe840676ee341124611/Dendritic_cell_revealed.jpg')
    })

    test('treatMedias format="nopic"', async () => {
      const { dump } = await setupScrapeClasses({ format: 'nopic' }) // en wikipedia

      const doc = domino.createDocument(html)

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'Dendritic_cell')

      const videoEl = ret.doc.querySelector('video')
      const imgEl = ret.doc.querySelector('img')

      // Video element removed in nopic
      expect(videoEl).toBeUndefined()
      // Img element replaced by placeholder in nopic
      expect(imgEl).toBeDefined()
      expect(imgEl.getAttribute('src')).toMatch(/^data:image\/svg\+xml/)
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('treatMedias format="novid"', async () => {
      const { dump } = await setupScrapeClasses({ format: 'novid' }) // en wikipedia

      const doc = domino.createDocument(html)

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'Dendritic_cell')

      const videoEl = ret.doc.querySelector('video')
      const imgEl = ret.doc.querySelector('img')

      // Video element removed in novid
      expect(videoEl).toBeUndefined()
      // Img element not removed in novid
      expect(imgEl).toBeDefined()
    })

    test('treatMedias format="nopic" preserves filename-like alt text as-is in placeholder title', async () => {
      const { dump } = await setupScrapeClasses({ format: 'nopic' }) // en wikipedia
      const doc = domino.createDocument('<img src="//upload.wikimedia.org/fake.png" width="250" height="25" alt="Heavyrespawns.png">')

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'Mechanical_energy')
      const imgEl = ret.doc.querySelector('img')
      const imgSrc = imgEl.getAttribute('src')
      const encodedSvg = imgSrc.split(',')[1]
      const svg = decodeURIComponent(encodedSvg)

      expect(imgSrc).toMatch(/^data:image\/svg\+xml/)
      expect(svg).toContain('<title>Heavyrespawns.png</title>')
      expect(svg).toContain('>Heavyrespawns.png</text>')
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('treatMedias format="nopic" uses style-only image dimensions in placeholder', async () => {
      const { dump } = await setupScrapeClasses({ format: 'nopic' }) // en wikipedia
      const doc = domino.createDocument('<img src="//upload.wikimedia.org/fake.png" style="width:100px;height:80px">')

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'style_dimensions')
      const imgEl = ret.doc.querySelector('img')
      const imgSrc = imgEl.getAttribute('src')
      const encodedSvg = imgSrc.split(',')[1]
      const svg = decodeURIComponent(encodedSvg)

      expect(imgEl.getAttribute('width')).toEqual('100')
      expect(imgEl.getAttribute('height')).toEqual('80')
      expect(svg).toContain('width="100"')
      expect(svg).toContain('height="80"')
      expect(svg).toContain('viewBox="0 0 100 80"')
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('treatMedias format="nopic" hides visible text for small placeholders but keeps title metadata', async () => {
      const { dump } = await setupScrapeClasses({ format: 'nopic' }) // en wikipedia
      const doc = domino.createDocument('<img src="//upload.wikimedia.org/fake.png" width="16" height="16" alt="Heavyrespawns.png">')

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'small_placeholder')
      const imgEl = ret.doc.querySelector('img')
      const imgSrc = imgEl.getAttribute('src')
      const encodedSvg = imgSrc.split(',')[1]
      const svg = decodeURIComponent(encodedSvg)

      expect(svg).toContain('<title>Heavyrespawns.png</title>')
      expect(svg).not.toContain('<text ')
      expect(svg).not.toContain('<clipPath')
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('treatMedias format="nopic" clips long visible alt text inside the placeholder box', async () => {
      const { dump } = await setupScrapeClasses({ format: 'nopic' }) // en wikipedia
      const doc = domino.createDocument('<img src="//upload.wikimedia.org/fake.png" width="250" height="25" alt="Lecture demonstrating conservation of mechanical energy">')

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'long_alt')
      const imgEl = ret.doc.querySelector('img')
      const imgSrc = imgEl.getAttribute('src')
      const encodedSvg = imgSrc.split(',')[1]
      const svg = decodeURIComponent(encodedSvg)

      expect(svg).toContain('<title>Lecture demonstrating conservation of mechanical energy</title>')
      expect(svg).toContain('<clipPath id="alt-text-clip">')
      expect(svg).toContain('<g clip-path="url(#alt-text-clip)">')
      expect(svg).toContain('>Lecture demonstrating conservation of mechanical energy</text>')
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('treatMedias format="nopic" uses 1x1 fallback when dimensions are missing', async () => {
      const { dump } = await setupScrapeClasses({ format: 'nopic' }) // en wikipedia
      const doc = domino.createDocument('<img src="//upload.wikimedia.org/fake.png" alt="No dimensions">')

      const ret = await testableRenderer.testTreatMedias(doc, dump, 'missing_dimensions')
      const imgEl = ret.doc.querySelector('img')
      const imgSrc = imgEl.getAttribute('src')
      const encodedSvg = imgSrc.split(',')[1]
      const svg = decodeURIComponent(encodedSvg)

      expect(imgEl.getAttribute('width')).toBeNull()
      expect(imgEl.getAttribute('height')).toBeNull()
      expect(svg).toContain('width="1"')
      expect(svg).toContain('height="1"')
      expect(svg).toContain('viewBox="0 0 1 1"')
      expect(svg).toContain('<title>No dimensions</title>')
      expect(svg).not.toContain('<text ')
      expect(ret.imageDependencies).toHaveLength(0)
    })

    test('data: URL images are preserved as-is', async () => {
      const { dump } = await setupScrapeClasses({ format: '' })
      const dataUrl = 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjMwIiB3aWR0aD0iMzAiPjwvc3ZnPg=='
      const testHtml = `<img src="${dataUrl}">`
      const doc = domino.createDocument(testHtml)
      const ret = await testableRenderer.testTreatMedias(doc, dump, 'Test_Page')

      const imgEl = doc.querySelector('img')
      expect(imgEl).not.toBeNull()
      expect(imgEl.getAttribute('src')).toEqual(dataUrl)
      expect(imgEl.getAttribute('loading')).toEqual('lazy')
      expect(ret.imageDependencies.length).toEqual(0)
    })
  })
})
