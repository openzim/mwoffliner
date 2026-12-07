import sharp from 'sharp'
import * as FileType from 'file-type'
import Downloader from '../../src/Downloader.js'
import MediaWiki from '../../src/MediaWiki.js'
import { config } from '../../src/config.js'

/**
 * Build a small animated GIF
 */
async function buildAnimatedGif(): Promise<Buffer> {
  const frames = await Promise.all(
    ['#ff0000', '#00ff00', '#0000ff'].map((background) =>
      sharp({ create: { width: 40, height: 30, channels: 3, background } })
        .png()
        .toBuffer(),
    ),
  )
  return sharp(frames, { join: { animated: true } })
    .gif()
    .toBuffer()
}

/**
 * Build an animated GIF with a comment block followed by trailer and garbage data, like some GIFs found online
 * (e.g. https://terraria.wiki.gg/images/Staff_of_Regrowth_Weapon_Rack.gif). Browsers display such GIFs properly,
 * but libvips fails to decode them by default with "Invalid frame data".
 */
async function buildGifWithGarbageAfterTrailer(): Promise<Buffer> {
  const gif = await buildAnimatedGif()
  const comment = 'Made with some tool'
  return Buffer.concat([
    gif.subarray(0, gif.length - 1), // GIF without its trailer
    Buffer.from([0x21, 0xfe, comment.length]), // comment extension
    Buffer.from(comment),
    Buffer.from([0x00, 0x3b]), // end of comment extension + trailer
    Buffer.alloc(64, 0x42), // garbage data after trailer
  ])
}

describe('Image compression', () => {
  const compress = (data: Buffer, displayWidth?: number): Promise<Buffer> => (Downloader as any).getCompressedBody({ data, context: 'test.gif' }, displayWidth)

  for (const webp of [true, false]) {
    describe(`webp: ${webp}`, () => {
      beforeAll(() => {
        MediaWiki.reset()
        MediaWiki.base = 'https://en.wikipedia.org'
        Downloader.init = { uaString: `${config.userAgent} (contact@kiwix.org)`, workers: 1, reqTimeout: 1000 * 60, webp, optimisationCacheUrl: '' }
      })

      test('animated GIF with garbage data after trailer is decoded and compressed', async () => {
        const input = await buildGifWithGarbageAfterTrailer()
        // ensure test data is reproducing the issue
        await expect(sharp(input, { animated: true }).metadata()).rejects.toThrow('Invalid frame data')

        const output = await compress(input, 20)
        expect((await FileType.fileTypeFromBuffer(output))?.mime).toEqual(webp ? 'image/webp' : 'image/gif')
        const metadata = await sharp(output, { animated: true }).metadata()
        expect(metadata.pages).toEqual(3)
        expect(metadata.width).toEqual(20)
      })

      test('regular animated GIF is still decoded and compressed', async () => {
        const output = await compress(await buildAnimatedGif())
        expect((await FileType.fileTypeFromBuffer(output))?.mime).toEqual(webp ? 'image/webp' : 'image/gif')
        expect((await sharp(output, { animated: true }).metadata()).pages).toEqual(3)
      })
    })
  }
})
