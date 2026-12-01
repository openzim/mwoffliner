import { ALT_TEXT_HORIZONTAL_PADDING, ALT_TEXT_MIN_FONT_SIZE, estimateTextWidth, layoutAltText, wrapText } from '../../../src/util/altTextLayout.js'

describe('altTextLayout', () => {
  describe('wrapText', () => {
    test('keeps short text on a single line', () => {
      expect(wrapText('Short alt', 200, 16)).toEqual(['Short alt'])
    })

    test('wraps on word boundaries without exceeding max width', () => {
      const lines = wrapText('Photograph of the US delegation signing the Antarctic Treaty', 120, 12)
      expect(lines.length).toBeGreaterThan(1)
      expect(lines.join(' ')).toEqual('Photograph of the US delegation signing the Antarctic Treaty')
      for (const line of lines) {
        expect(estimateTextWidth(line, 12)).toBeLessThanOrEqual(120)
      }
    })

    test('breaks words which are too long to fit on a line', () => {
      const lines = wrapText('Supercalifragilisticexpialidocious', 50, 10)
      expect(lines.length).toBeGreaterThan(1)
      expect(lines.join('')).toEqual('Supercalifragilisticexpialidocious')
      for (const line of lines) {
        expect(estimateTextWidth(line, 10)).toBeLessThanOrEqual(50)
      }
    })

    test('counts CJK characters as wide', () => {
      expect(estimateTextWidth('南極', 10)).toBeGreaterThan(estimateTextWidth('ab', 10))
    })
  })

  describe('layoutAltText', () => {
    test('uses biggest font size when text fits', () => {
      expect(layoutAltText('Map', 250, 167)).toEqual({ fontSize: 16, lineHeight: 16 * 1.2, lines: ['Map'] })
    })

    test('wraps long text on multiple lines inside a big box (#3004)', () => {
      const alt = 'Photograph of the US delegation signing the Antarctic Treaty in Washington in 1959'
      const { fontSize, lineHeight, lines } = layoutAltText(alt, 250, 167)
      expect(lines.length).toBeGreaterThan(1)
      expect(lines.join(' ')).toEqual(alt)
      expect(lines.length * lineHeight).toBeLessThanOrEqual(167)
      for (const line of lines) {
        expect(estimateTextWidth(line, fontSize)).toBeLessThanOrEqual(250 - 2 * ALT_TEXT_HORIZONTAL_PADDING)
      }
    })

    test('shrinks font size before truncating', () => {
      const alt = 'Lecture demonstrating conservation of mechanical energy'
      const { fontSize, lines } = layoutAltText(alt, 160, 40)
      expect(fontSize).toBeLessThan(13)
      expect(lines.join(' ')).toEqual(alt)
    })

    test('truncates with an ellipsis when text cannot fit at minimum font size', () => {
      const alt = 'Lecture demonstrating conservation of mechanical energy'
      const { fontSize, lines } = layoutAltText(alt, 250, 25)
      expect(fontSize).toEqual(ALT_TEXT_MIN_FONT_SIZE)
      expect(lines).toEqual(['Lecture demonstrating conservation of…'])
    })
  })
})
