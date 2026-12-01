import MediaWiki from '../MediaWiki.js'
import Downloader from '../Downloader.js'
import * as logger from '../Logger.js'
import * as domino from 'domino'
import { Dump } from '../Dump.js'

/**
 * Check if a given page title is the main page of the upstream MediaWiki
 */
export function isMainPage(pageTitle: PageTitle): boolean {
  return MediaWiki.metaData.mainPage === pageTitle
}

/**
 * Check if a given page title is the main page of the target ZIM
 */
export function isZimMainPage(pageTitle: PageTitle, dump: Dump): boolean {
  return dump.opts.mainPage === pageTitle
}

/**
 * Check if a given page title is the landing page of the target ZIM, i.e. the wiki main page or the
 * custom main page ; the page used as ZIM main page only because it is alone in the page list is not
 * a landing page
 */
export function isZimLandingPage(pageTitle: PageTitle, dump: Dump): boolean {
  return !!dump.opts.landingPage && dump.opts.landingPage === pageTitle
}

/**
 * Check if all sections of a given page must be kept, even when only lead section of pages is kept (nodet
 * flavour). This is the case of the ZIM landing page, and of disambiguation pages since they are mostly made
 * of links located outside the lead section and are useless without them.
 */
export function shouldKeepAllSections(pageTitle: PageTitle, pageDetail: PageDetail | undefined, dump: Dump): boolean {
  return isZimLandingPage(pageTitle, dump) || !!pageDetail?.disambiguation
}

/**
 * Check if a given page title or id is a subpage or not
 *
 * A given is a subpage if subpages are activated on its namespace and it contains a / in its title/id
 */
export function isSubpage(pageTitleOrId: string) {
  if (pageTitleOrId && pageTitleOrId.indexOf('/') >= 0) {
    if (pageTitleOrId.indexOf(':') < 0) {
      // namespace 0 never allows subpages
      return false
    }
    const namespace = pageTitleOrId.substring(0, pageTitleOrId.indexOf(':'))
    const ns = MediaWiki.namespaces[namespace]
    if (ns !== undefined) {
      return ns.allowedSubpages
    }
  }
  return false
}

/**
 * For a given namespace number, get the namespace name
 */
export function getNamespaceName(namespace: number) {
  return Object.entries(MediaWiki.namespaces).find(([, data]) => data.num === namespace)?.[0]
}

/**
 * Extract the JS config variables from its headHtml, typically returned by MW API call when fetching page content
 */
export function extractJsConfigVars(headHtml: string, extraJsConfigVars: KVS<any> = {}): KVS<any> {
  const match = headHtml.match(/;RLCONF=({".*?});\s?RLSTATE=/s) || headHtml.match(/{mw\.config\.set\(({".*?})\);mw\.loader\.state\(/s)
  let jsConfigVars: KVS<any> = {}
  if (match) {
    try {
      let jsonString = match[1]
      if (/"\s*:\s*![01]/.test(jsonString)) {
        jsonString = jsonString.replace(/"\s*:\s*!0\s*([,}])/g, '":true$1').replace(/"\s*:\s*!1\s*([,}])/g, '":false$1')
      }
      jsConfigVars = JSON.parse(jsonString)
    } catch (e) {
      logger.warn('Unable to parse jsConfigVars', e)
    }
  } else {
    logger.warn('Unable to get jsConfigVars')
  }
  delete jsConfigVars.wgRequestId
  delete jsConfigVars.wgTempUserName
  delete jsConfigVars.wgUserId
  delete jsConfigVars.wgUserIsTemp
  delete jsConfigVars.wgUserEditCount
  delete jsConfigVars.wgUserRegistration
  delete jsConfigVars.wgUserFirstRegistration
  if (jsConfigVars.wgAction === 'nosuchaction') jsConfigVars.wgAction = 'view'
  return Object.assign(jsConfigVars, extraJsConfigVars, {
    wgBreakFrames: false,
    wgUserName: null,
    wgUserGroups: ['*'],
    wgIsProbablyEditable: false,
    wgRelevantPageIsProbablyEditable: false,
  })
}

/**
 * Extract the CSS class to apply on page <body> tag from its headHtml, typically returned by MW API call when fetching page content
 */
export function extractBodyCssClass(headHtml: string): string {
  const document = domino.createDocument(headHtml)
  let cssClass = document.body.className
  // replace some known classes which do not makes sense in a ZIM
  for (const [oldClass, newClass] of [
    // fix action class from API output in older MW versions
    ['action-nosuchaction', 'action-view'],
    // drop some known classes which do not makes sense in a ZIM
    ['mw-editable', ''],
  ]) {
    cssClass = cssClass.replace(oldClass, newClass)
  }
  // drop repetitions of two spaces
  return cssClass
    .split(' ')
    .filter((cssClass) => cssClass)
    .join(' ')
}

/**
 * Extract the CSS class to apply on page <html> tag from its headHtml, typically returned by MW API call when fetching page content
 */
export function extractHtmlCssClass(headHtml: string): string {
  const document = domino.createDocument(headHtml)
  let cssClass = document.documentElement.className
  // replace some known classes which do not makes sense in a ZIM
  for (const [oldClass, newClass] of [
    // don't reserve space for elements that don't exist
    ['vector-toc-available', 'vector-toc-not-available'],
    ['vector-feature-toc-pinned-clientpref-1', 'vector-feature-toc-pinned-clientpref-0 vector-toc-not-available'],
    ['vector-feature-appearance-pinned-clientpref-1', 'vector-feature-appearance-pinned-clientpref-0'],
    ['vector-feature-page-tools-pinned-enabled', 'vector-feature-page-tools-pinned-disabled'],
    ['vector-feature-main-menu-pinned-enabled', 'vector-feature-main-menu-pinned-disabled'],
    // if vector2022 night mode is enabled, use the preferred color scheme
    ['skin-theme-clientpref-day', 'skin-theme-clientpref-os'],
    ['skin-theme-clientpref-night', 'skin-theme-clientpref-os'],
  ]) {
    cssClass = cssClass.replace(oldClass, newClass)
  }
  // drop repetitions of two spaces
  return cssClass
    .split(' ')
    .filter((cssClass) => cssClass)
    .join(' ')
}

/**
 * Get the special display title for the main page
 */
export async function getMainpageTitle(): Promise<string> {
  const checkUrl = Downloader.apiUrlDirector.buildQueryURL({
    action: 'query',
    meta: 'allmessages',
    ammessages: 'mainpage-title',
    amenableparser: '1',
    format: 'json',
    formatversion: '2',
  })
  let data: any
  try {
    data = await Downloader.getJSON<any>(checkUrl)
    const message = data.query.allmessages[0]
    if (!message || message.missing) {
      return '-'
    }
    return message.content
  } catch {
    return '-'
  }
}
