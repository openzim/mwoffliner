import { footerTemplate, downloadErrorPlaceholderTemplate } from '../../src/Templates.js'

describe('Templates', () => {
  describe('footerTemplate', () => {
    it('outputs the disclaimer as raw HTML', () => {
      const html = footerTemplate({ disclaimer: 'From <a class="external text" href="https://en.wikipedia.org/">Wikipedia</a> & co' })
      expect(html).toContain('<div class="zim-footer">')
      expect(html).toContain('From <a class="external text" href="https://en.wikipedia.org/">Wikipedia</a> & co')
    })
  })

  describe('downloadErrorPlaceholderTemplate', () => {
    const data = {
      heading: 'Oops',
      relative_file_path: '../',
      message: 'Page <script>alert("x")</script> & \'friends\' failed',
      advice_line1: 'Line 1',
      advice_line2: 'Line 2',
      advice_line3: 'Line 3',
    }

    it('fills in all values', () => {
      const html = downloadErrorPlaceholderTemplate({ ...data, display_third_line: true })
      expect(html).toContain('<link type="text/css" href="../download_error_placeholder.css" rel="stylesheet" />')
      expect(html).toContain('<img src="../page_not_found.svg"')
      expect(html).toContain('<h1>Oops</h1>')
      expect(html).toContain('<p>Line 1</p>')
      expect(html).toContain('<p>Line 2</p>')
      expect(html).toContain('<p>Line 3</p>')
      expect(html).not.toMatch(/{{|{%|<%/)
    })

    it('escapes HTML in values', () => {
      const html = downloadErrorPlaceholderTemplate({ ...data, display_third_line: true })
      expect(html).not.toContain('<script>')
      expect(html).toContain('<p>Page &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;friends&#39; failed</p>')
    })

    it('omits the third line when not requested', () => {
      const html = downloadErrorPlaceholderTemplate({ ...data, display_third_line: false })
      expect(html).toContain('<p>Line 2</p>')
      expect(html).not.toContain('Line 3')
    })
  })
})
