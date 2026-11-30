import { hasClshowContinuationBug } from '../../../src/util/mwVersion.js'

describe('hasClshowContinuationBug', () => {
  test.each(['1.39.0', '1.43.5', '1.45.3', '1.46.1', '1.46.4', '1.47.0', '1.48.0'])('MediaWiki %s is not affected', (version) => {
    expect(hasClshowContinuationBug(version)).toBe(false)
  })

  test('MediaWiki 1.46.0 is affected', () => {
    expect(hasClshowContinuationBug('1.46.0')).toBe(true)
  })
})
