/*
 * Lay out alt text inside a nopic placeholder SVG.
 *
 * SVG <text> never wraps, so long alt text used to be rendered on a single centered line and
 * clipped on both sides (see https://github.com/openzim/mwoffliner/issues/3004). Text metrics
 * are not available at scrape time, so glyph widths are estimated: this is good enough to wrap
 * text reasonably, and the placeholder keeps a clip path as a safety net.
 */

export const ALT_TEXT_MAX_FONT_SIZE = 16
export const ALT_TEXT_MIN_FONT_SIZE = 10
export const ALT_TEXT_LINE_HEIGHT = 1.2
export const ALT_TEXT_HORIZONTAL_PADDING = 4
export const ALT_TEXT_VERTICAL_PADDING = 2

const ELLIPSIS = '…'
// average advance of a sans-serif glyph, in em ; slightly generous to avoid overflowing
const NARROW_CHAR_WIDTH = 0.55
// CJK ideographs, kana, hangul, fullwidth forms, emoji, ... are roughly square
const WIDE_CHAR_WIDTH = 1

export interface AltTextLayout {
  fontSize: number
  lineHeight: number
  lines: string[]
}

// East Asian wide / fullwidth ranges (simplified from Unicode EastAsianWidth W and F) + emoji
const WIDE_CHAR_RANGES: [number, number][] = [
  [0x1100, 0x115f], // Hangul Jamo initials
  [0x2e80, 0xa4cf], // CJK radicals, punctuation, kana, CJK ideographs, Yi
  [0xac00, 0xd7a3], // Hangul syllables
  [0xf900, 0xfaff], // CJK compatibility ideographs
  [0xfe30, 0xfe4f], // CJK compatibility forms
  [0xff00, 0xff60], // Fullwidth forms
  [0xffe0, 0xffe6], // Fullwidth signs
  [0x1f300, 0x1faff], // Emoji & pictographs
  [0x20000, 0x3fffd], // CJK ideographs extensions
]

function charWidth(char: string): number {
  const codePoint = char.codePointAt(0)
  return WIDE_CHAR_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end) ? WIDE_CHAR_WIDTH : NARROW_CHAR_WIDTH
}

export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0
  for (const char of text) {
    width += charWidth(char)
  }
  return width * fontSize
}

/* Split a word which does not fit on a line on its own into chunks which do */
function breakWord(word: string, maxWidth: number, fontSize: number): string[] {
  const chunks: string[] = []
  let chunk = ''
  for (const char of word) {
    if (chunk && estimateTextWidth(chunk + char, fontSize) > maxWidth) {
      chunks.push(chunk)
      chunk = ''
    }
    chunk += char
  }
  if (chunk) {
    chunks.push(chunk)
  }
  return chunks
}

export function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (estimateTextWidth(candidate, fontSize) <= maxWidth) {
      line = candidate
      continue
    }
    if (line) {
      lines.push(line)
    }
    if (estimateTextWidth(word, fontSize) <= maxWidth) {
      line = word
    } else {
      const chunks = breakWord(word, maxWidth, fontSize)
      line = chunks.pop()
      lines.push(...chunks)
    }
  }
  if (line) {
    lines.push(line)
  }
  return lines
}

function truncateWithEllipsis(text: string, maxWidth: number, fontSize: number): string {
  const chars = Array.from(text)
  while (chars.length && estimateTextWidth(chars.join('').trimEnd() + ELLIPSIS, fontSize) > maxWidth) {
    chars.pop()
  }
  return chars.join('').trimEnd() + ELLIPSIS
}

/*
 * Find the biggest font size (between min and max) at which the whole text fits in the box,
 * wrapping it on multiple lines. If it does not fit even at the minimum font size, keep as many
 * lines as possible and end the last one with an ellipsis.
 */
export function layoutAltText(text: string, width: number, height: number): AltTextLayout {
  const maxWidth = Math.max(1, width - 2 * ALT_TEXT_HORIZONTAL_PADDING)
  const maxHeight = Math.max(1, height - 2 * ALT_TEXT_VERTICAL_PADDING)
  const startFontSize = Math.max(ALT_TEXT_MIN_FONT_SIZE, Math.min(ALT_TEXT_MAX_FONT_SIZE, Math.floor(height / 3)))

  for (let fontSize = startFontSize; fontSize >= ALT_TEXT_MIN_FONT_SIZE; fontSize--) {
    const lineHeight = fontSize * ALT_TEXT_LINE_HEIGHT
    const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight))
    const lines = wrapText(text, maxWidth, fontSize)
    if (lines.length <= maxLines) {
      return { fontSize, lineHeight, lines }
    }
  }

  const fontSize = ALT_TEXT_MIN_FONT_SIZE
  const lineHeight = fontSize * ALT_TEXT_LINE_HEIGHT
  const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight))
  const lines = wrapText(text, maxWidth, fontSize).slice(0, maxLines)
  lines[lines.length - 1] = truncateWithEllipsis(lines[lines.length - 1], maxWidth, fontSize)
  return { fontSize, lineHeight, lines }
}
