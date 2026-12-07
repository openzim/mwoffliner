import { renderDownloadError, findFirstMatchingRule } from '../../../src/error.manager.js'
import { Dump } from '../../../src/Dump.js'
import MediaWiki from '../../../src/MediaWiki.js'
import { createTranslator, type Translator } from '../../../src/i18n.js'

let translator: Translator
beforeAll(async () => {
  translator = await createTranslator('en')
})

describe('ErrorRenderer', () => {
  describe('findFirstMatchingRule', () => {
    it('should not handle 200 return code', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.acme.com/api.php?action=parse&format=json&tile=page',
        errorCode: 'FOO',
        httpReturnCode: 200,
        responseContentType: 'application/json',
        responseData: 'upstream request timeout',
      })
      expect(matchingRule).toBeNull()
    })
    it('should handle ActionParse upstream timeout error', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.acme.com/api.php?action=parse&format=json&tile=page',
        errorCode: 'FOO',
        httpReturnCode: 504,
        responseContentType: 'application/json',
        responseData: {
          error: {
            code: 'internal_api_error_Wikimedia\\RequestTimeout\\RequestTimeoutException',
          },
        },
      })
      expect(matchingRule).not.toBeNull()
      expect(matchingRule.name).toBe('ActionParse API - JSON Upstream Request Timeout')
      expect(matchingRule.detailsMessageKey).toBe('ACTION_PARSE_UPSTREAM_TIMEOUT')
    })
    it('should handle general 404', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.acme.com/api.php?action=parse&format=json&tile=page',
        errorCode: 'FOO',
        httpReturnCode: 404,
        responseContentType: 'any/content_type',
        responseData: 'any response data',
      })
      expect(matchingRule).not.toBeNull()
      expect(matchingRule.name).toBe('404 return code')
      expect(matchingRule.detailsMessageKey).toBe('DELETED_PAGE')
    })
    it('should handle invalid title error as a soft failure', async () => {
      // e.g. "MAG: Massive Action Game" on nl.wikipedia, after "mag" became an interwiki prefix (#2973)
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://nl.wikipedia.org/w/api.php?action=parse&format=json&prop=modules%7Cjsconfigvars&page=MAG%3A+Massive+Action+Game&formatversion=2',
        errorCode: null,
        httpReturnCode: 200,
        responseContentType: 'application/json; charset=utf-8',
        responseData: {
          error: {
            code: 'invalidtitle',
            info: 'Bad title "MAG:_Massive_Action_Game".',
          },
        },
      })
      expect(matchingRule).not.toBeNull()
      expect(matchingRule.name).toBe('invalid title error')
      expect(matchingRule.detailsMessageKey).toBe('INVALID_TITLE')
      expect(matchingRule.isHardFailure).toBe(false)
      MediaWiki.base = 'https://nl.wikipedia.org'
      const rendererError = renderDownloadError(matchingRule, new Dump('', '', {} as any, {} as any, undefined, translator), 'MAG: Massive Action Game' as PageTitle)
      expect(rendererError).toContain('The title of this page is not valid anymore on nl.wikipedia.org server')
    })
    it('should handle delete page message', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.acme.com/api.php?action=parse&format=json&tile=page',
        errorCode: 'FOO',
        httpReturnCode: 200,
        responseContentType: 'any/content_type',
        responseData: '--- Page has been deleted. ---',
      })
      expect(matchingRule).not.toBeNull()
      expect(matchingRule.name).toBe('deleted page error')
      expect(matchingRule.detailsMessageKey).toBe('DELETED_PAGE')
    })
    it('should handle ActionParse truncated response', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://ru.wikipedia.org/w/api.php?action=parse&format=json&prop=modules%7Cjsconfigvars&page=Foo&formatversion=2',
        errorCode: null,
        httpReturnCode: null,
        responseContentType: null,
        responseData: {
          warnings: { result: { warnings: 'This result was truncated because it would otherwise be larger than the limit of 12,582,912 bytes.' } },
        },
      })
      expect(matchingRule).not.toBeNull()
      expect(matchingRule.name).toBe('ActionParse API - Truncated Response')
      expect(matchingRule.detailsMessageKey).toBe('ACTION_PARSE_TRUNCATED_RESPONSE')
      expect(matchingRule.isHardFailure).toBe(true)
    })
  })
  describe('renderDownloadError', () => {
    beforeAll(async () => {
      MediaWiki.base = 'https://fr.wikipedia.org'
    })

    it('should not handle 200 return code', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.acme.com/api.php?action=parse&format=json&tile=page',
        errorCode: 'FOO',
        httpReturnCode: 200,
        responseContentType: 'application/json',
        responseData: 'upstream request timeout',
      })
      expect(matchingRule).toBeNull()
    })
    it('should handle ActionParse upstream timeout error', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.acme.com/api.php?action=parse&format=json&tile=page',
        errorCode: 'FOO',
        httpReturnCode: 504,
        responseContentType: 'application/json',
        responseData: {
          error: {
            code: 'internal_api_error_Wikimedia\\RequestTimeout\\RequestTimeoutException',
          },
        },
      })
      expect(matchingRule).not.toBeNull()
      const rendererError = renderDownloadError(matchingRule, new Dump('', '', {} as any, {} as any, undefined, translator), 'My Page Title' as PageTitle)
      expect(rendererError).toBeTruthy()
      expect(rendererError).toContain('<title></title>')
      expect(rendererError).toContain('fr.wikipedia.org')
      expect(rendererError).toContain('ActionParse API timed-out')
      expect(rendererError).not.toContain('{server}')
      expect(rendererError).not.toContain('{pageTitle}')
      expect(rendererError).toContain('My Page Title')
      expect(rendererError).toContain('hope the issue will be solved')
      expect(rendererError).toContain('"./page_not_found.svg"')
    })
    it('should handle 404 error', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.acme.com/api.php?action=parse&format=json&tile=page',
        errorCode: 'FOO',
        httpReturnCode: 404,
        responseContentType: 'any/content_type',
        responseData: 'any response data',
      })
      expect(matchingRule).not.toBeNull()
      const rendererError = renderDownloadError(matchingRule, new Dump('', '', {} as any, {} as any, undefined, translator), 'My/Page/Title' as PageTitle)
      expect(rendererError).toBeTruthy()
      expect(rendererError).toContain('<title></title>')
      expect(rendererError).toContain('fr.wikipedia.org')
      expect(rendererError).toContain('page was deleted after we compiled')
      expect(rendererError).not.toContain('{server}')
      expect(rendererError).not.toContain('{pageTitle}')
      expect(rendererError).toContain('My/Page/Title')
      expect(rendererError).not.toContain('hope the issue will be solved')
      expect(rendererError).toContain('"../../page_not_found.svg"')
    })
    it('should handle permission denied error', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://wikem.org/w/api.php?action=parse&format=json&page=HarborUCLA%3AEKG_screening',
        errorCode: null,
        httpReturnCode: 200,
        responseContentType: 'application/json',
        responseData: {
          error: {
            code: 'permissiondenied',
            info: 'The action you have requested is limited to users in the group: .',
          },
        },
      })
      expect(matchingRule).not.toBeNull()
      expect(matchingRule.name).toBe('permission denied error')
      expect(matchingRule.detailsMessageKey).toBe('PERMISSION_DENIED')
      expect(matchingRule.isHardFailure).toBe(false)
    })
    it('should handle category lockdown error', async () => {
      const matchingRule = findFirstMatchingRule({
        urlCalled: 'https://www.appropedia.org/w/api.php?action=parse&format=json&page=Osteomyelitis',
        errorCode: null,
        httpReturnCode: 200,
        responseContentType: 'application/json',
        responseData: {
          error: {
            code: 'categorylockdown-error',
            info: 'You need the "categorylockdown-read" right to view pages in this category.',
          },
        },
      })
      expect(matchingRule).not.toBeNull()
      expect(matchingRule.name).toBe('category lockdown error')
      expect(matchingRule.detailsMessageKey).toBe('CATEGORY_LOCKDOWN')
      expect(matchingRule.isHardFailure).toBe(false)
    })
  })
})
