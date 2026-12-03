import * as pathParser from 'path'
import * as logger from './Logger.js'
import * as util from './util/index.js'
import Downloader from './Downloader.js'
import Gadgets, { Gadget } from './Gadgets.js'
import qs from 'querystring'
import semver from 'semver'
import basicURLDirector from './util/builders/url/basic.director.js'
import BaseURLDirector from './util/builders/url/base.director.js'
import ApiURLDirector from './util/builders/url/api.director.js'
import ActionParseURLDirector from './util/builders/url/action-parse.director.js'
import { checkApiAvailability } from './util/mw-api.js'
import { BLACKLISTED_NS } from './util/const.js'
import { config } from './config.js'

export interface QueryOpts {
  action: string
  format: string
  prop: string
  rdlimit: string
  rdprop: string
  ppprop: string
  clprop: string
  cllimit: string
  redirects?: boolean
  formatversion: string
  maxlag: string
}

export interface SiteInfoResponse {
  batchcomplete: boolean
  query: SiteInfoQueryResponse
  warnings?: {
    [key: string]: {
      [key: string]: string
    }
  }
}

export interface SiteInfoQueryResponse {
  general: SiteInfoGeneral
  skins: SiteInfoSkin[]
  rightsinfo: {
    url: string
    text: string
  }
  namespaces: {
    [key: string]: {
      id: number
      name: string
      canonical: string
      content: boolean
      subpages: boolean
    }
  }
  namespacealiases: {
    id: number
    alias: string
  }[]
  allmessages: {
    name: string
    content: string
  }[]
  gadgets?: Gadget[]
}

export interface SiteInfoGeneral {
  generator: string
  mainpage: string
  mainpageisdomainroot: boolean
  sitename: string
  logo: string
  lang: string
  rtl: boolean
  articlepath: string
  script: string
  scriptpath: string
  fallback: {
    code: string
  }[]
  variants?: {
    code: string
  }[]
  categorycollation: string
}

export interface SiteInfoSkin {
  code: string
  name: string
  default?: boolean
  unusable?: boolean
}

/**
 * Article path is supported when it is either a path prefix (e.g. "/wiki/$1") or a query parameter
 * (e.g. "/index.php?title=$1"), with "$1" appearing only once, at the end
 */
function isArticlePathSupported(articlepath: string): boolean {
  if (articlepath.split('$1').length !== 2 || !articlepath.endsWith('$1')) {
    return false
  }
  return !articlepath.includes('?') || /[?&][^?&=]+=\$1$/.test(articlepath)
}

class MediaWiki {
  private static instance: MediaWiki

  public static getInstance(): MediaWiki {
    if (!MediaWiki.instance) {
      MediaWiki.instance = new MediaWiki()
    }
    return MediaWiki.instance
  }

  public metaData: MWMetaData
  public baseUrl: URL
  public getCategories: boolean
  public categoriesPageSize: number
  public namespaces: MWNamespaces = {}
  public namespacesToMirror: string[] = []
  public apiCheckPageTitle: PageTitle
  public queryOpts: QueryOpts
  public urlDirector: BaseURLDirector
  public skin = 'vector' // Default fallback

  #wikiPath: string
  #indexPhpPath: string
  #actionApiPath: string
  #modulePathOpt: string
  #username: string
  #password: string
  #domain: string

  public actionParseUrlDirector: ActionParseURLDirector

  public actionApiUrl: URL
  public webUrl: URL

  public modulePath: string // only for reading

  #apiUrlDirector: ApiURLDirector
  #hasActionParseApi: boolean | null
  #hasCoordinates: boolean | null
  #hasModuleApi: boolean | null
  #hasFlaggedRevs: boolean | null

  set username(value: string) {
    this.#username = value
  }

  set password(value: string) {
    this.#password = value
  }

  get actionApiPath() {
    return this.#actionApiPath
  }

  set actionApiPath(value: string) {
    if (value) {
      this.#actionApiPath = value
      this.actionApiUrl = this.urlDirector.buildURL(this.#actionApiPath)
      this.#apiUrlDirector = new ApiURLDirector(this.actionApiUrl.href)
    }
  }

  set domain(value: string) {
    this.#domain = value
  }

  set wikiPath(value: string) {
    if (value) {
      this.#wikiPath = value
      this.webUrl = this.urlDirector.buildURL(this.#wikiPath)
      logger.info(`webUrl: ${this.webUrl}`)
    }
  }

  set indexPhpPath(value: string) {
    if (value) {
      this.#indexPhpPath = value
    }
  }

  /**
   * Name of the query parameter holding the page title when the wiki article path
   * uses query parameters (e.g. `title` for `/index.php?title=$1`), null otherwise
   */
  get articlePathTitleParam(): string | null {
    if (!this.webUrl?.search) {
      return null
    }
    return Array.from(this.webUrl.searchParams.keys()).pop() ?? null
  }

  /**
   * Server-relative URL of a page on the online wiki, honoring the wiki article path, with optional
   * extra query parameters, e.g. `/wiki/Blue_whale?width=120` or `/index.php?title=Blue_whale&width=120`
   */
  public getPageHref(title: string, query: Record<string, string> = {}): string {
    const href = this.webUrl.pathname + this.webUrl.search + encodeURIComponent(title.replace(/ /g, '_'))
    const queryString = new URLSearchParams(query).toString()
    if (!queryString) {
      return href
    }
    return href + (this.articlePathTitleParam ? '&' : '?') + queryString
  }

  /**
   * Absolute URL of a given revision of a page on the online wiki
   */
  public getPageRevisionUrl(title: string, revisionId: number): string {
    const url = new URL(this.#indexPhpPath, this.webUrl)
    url.searchParams.set('title', title.replace(/ /g, '_'))
    url.searchParams.set('oldid', String(revisionId))
    return url.href
  }

  set base(value: string) {
    if (value) {
      this.baseUrl = basicURLDirector.buildMediawikiBaseURL(value)
      this.urlDirector = new BaseURLDirector(this.baseUrl.href)
      this.webUrl = this.urlDirector.buildURL(this.#wikiPath)
      this.actionApiUrl = this.urlDirector.buildURL(this.#actionApiPath)
      this.#apiUrlDirector = new ApiURLDirector(this.actionApiUrl.href)
      this.setModuleURL()
    }
  }

  set modulePathOpt(value: string) {
    if (value !== undefined) {
      this.#modulePathOpt = value
    }

    if (this.urlDirector) {
      this.setModuleURL()
    } else if (value) {
      logger.error('Base url director should be specified first')
    }
  }

  private initializeMediaWikiDefaults(): void {
    this.#domain = ''
    this.#username = ''
    this.#password = ''
    this.getCategories = false

    this.#actionApiPath = '/w/api.php'
    this.#wikiPath = '/wiki/'
    this.#indexPhpPath = '/w/index.php'
    this.#modulePathOpt = '/w/load.php'

    this.namespaces = {}
    this.namespacesToMirror = []
    this.apiCheckPageTitle = 'MediaWiki:Sidebar' as PageTitle

    this.queryOpts = {
      action: 'query',
      format: 'json',
      prop: 'info|redirects|revisions|categoryinfo|pageprops|categories',
      rdlimit: 'max',
      // pageid in rdprop is not mandatory in general, but required for proper
      // mdwiki API operation
      rdprop: 'pageid|title|fragment',
      ppprop: 'nogallery',
      clprop: 'hidden',
      cllimit: 'max',
      redirects: false,
      formatversion: '2',
      maxlag: config.defaults.maxlag,
    }

    this.#hasActionParseApi = null
    this.#hasCoordinates = null
    this.#hasModuleApi = null
    this.#hasFlaggedRevs = null
    this.metaData = null
  }

  private constructor() {
    this.initializeMediaWikiDefaults()
  }

  public async hasActionParseApi(): Promise<boolean> {
    if (this.#hasActionParseApi === null) {
      this.actionParseUrlDirector = new ActionParseURLDirector(this.actionApiUrl.href, this.skin)
      const checkUrl = this.actionParseUrlDirector.buildPageUrl(this.apiCheckPageTitle)
      this.#hasActionParseApi = await checkApiAvailability(checkUrl)
      logger.info(`Checked for ActionParseApi at ${checkUrl} -- result is: ${this.#hasActionParseApi}`)
    }
    return this.#hasActionParseApi
  }

  public async hasCoordinates(): Promise<boolean> {
    if (this.#hasCoordinates === null) {
      const reqOpts = {
        ...this.queryOpts,
        prop: this.queryOpts.prop + '|coordinates', // add coordinates for this call to get proper warning if not supported
      }

      const resp = await Downloader.getJSON<MwApiResponse>(this.#apiUrlDirector.buildQueryURL(reqOpts))
      const isCoordinateWarning = JSON.stringify(resp?.warnings?.query ?? '').includes('coordinates')
      if (isCoordinateWarning) {
        logger.info('Coordinates not available on this wiki')
        return (this.#hasCoordinates = false)
      }
      logger.info('Coordinates available on this wiki')
      return (this.#hasCoordinates = true)
    }
    return this.#hasCoordinates
  }

  public async hasModuleApi(): Promise<boolean> {
    if (this.#hasModuleApi === null) {
      // startup JS module is supposed to be available on all Mediawikis
      const checkUrl = `${this.modulePath}lang=en&modules=startup&only=scripts`
      this.#hasModuleApi = await checkApiAvailability(checkUrl)
      logger.info('Checked for Module API at', checkUrl, '-- result is: ', this.#hasModuleApi)
    }
    return this.#hasModuleApi
  }

  public async hasFlaggedRevs(): Promise<boolean> {
    if (this.#hasFlaggedRevs === null) {
      const reqOpts = {
        ...this.queryOpts,
        prop: 'info|flagged',
        titles: this.apiCheckPageTitle,
      }
      const resp = await Downloader.getJSON<MwApiResponse>(this.#apiUrlDirector.buildQueryURL(reqOpts))
      const isFlaggedWarning = JSON.stringify(resp?.warnings?.query ?? '').includes('flagged')
      if (isFlaggedWarning) {
        logger.info('FlaggedRevs not available on this wiki')
        return (this.#hasFlaggedRevs = false)
      }
      logger.info('FlaggedRevs available on this wiki')
      return (this.#hasFlaggedRevs = true)
    }
    return this.#hasFlaggedRevs
  }

  private setModuleURL() {
    this.modulePath = this.urlDirector.buildModuleURL(this.#modulePathOpt)
  }

  public async login(mightBeAlreadyLoggedIn: boolean = false) {
    if (this.#username && this.#password) {
      let url = this.actionApiUrl.href + '?'

      // Add domain if configured
      if (this.#domain) {
        url = `${url}lgdomain=${this.#domain}&`
      }

      // Getting token to login.
      const { content } = await Downloader.downloadContent(url + 'action=query&meta=tokens&type=login&format=json&formatversion=2&maxlag=' + config.defaults.maxlag, 'data')

      // Logging in
      await Downloader.request({
        url: this.actionApiUrl.href,
        data: qs.stringify({
          action: 'login',
          format: 'json',
          lgname: this.#username,
          lgpassword: this.#password,
          lgtoken: JSON.parse(content.toString()).query.tokens.logintoken,
        }),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        method: 'POST',
      }).then(async (resp) => {
        if (resp.data.login?.result !== 'Success') {
          const reason = resp.data.login?.reason
          if (reason) {
            if (mightBeAlreadyLoggedIn && reason.includes('Cannot log in when using MediaWiki\\Session\\BotPasswordSessionProvider sessions')) {
              logger.info('Already logged in')
            } else {
              logger.error(reason)
              throw new Error('Login Failed')
            }
          } else {
            throw new Error('Login Failed')
          }
        } else {
          logger.info('Login Success')
        }
      })
    }
  }

  public setNamespaces(json: SiteInfoQueryResponse, addNamespaces: number[], onlyNamespaces: number[]) {
    ;['namespaces', 'namespacealiases'].forEach((type) => {
      const entries = json[type]
      Object.keys(entries).forEach((key) => {
        const entry = entries[key]
        const name = type === 'namespaces' ? entry.name : entry.alias
        const num = entry.id
        const allowedSubpages = 'subpages' in entry
        const canonical = entry.canonical ? entry.canonical : ''
        const details: MWNamespaceData = { num, allowedSubpages }

        /* Namespaces in local language */
        this.namespaces[util.lcFirst(name)] = details
        this.namespaces[util.ucFirst(name)] = details

        /* Namespaces in English (if available) */
        if (canonical) {
          this.namespaces[util.lcFirst(canonical)] = details
          this.namespaces[util.ucFirst(canonical)] = details
        }

        /* Is namespace to mirror */
        if (onlyNamespaces.length) {
          if (util.contains(onlyNamespaces, num)) {
            this.namespacesToMirror.push(name)
          }
        } else {
          const isContent = type === 'namespaces' ? !!entry.content : !!(entry.content !== undefined)
          const isBlacklisted = BLACKLISTED_NS.includes(name)
          if ((isContent || util.contains(addNamespaces, num)) && !isBlacklisted) {
            this.namespacesToMirror.push(name)
          }
        }
      })
    })
  }

  public extractPageTitleFromHref(href: any): PageTitle {
    const extractPageTitleOrIdFromHref = (href: any): string => {
      try {
        const pathname = new URL(href, this.baseUrl).pathname

        // Link to domain root when main page is domain root
        if (href === '/' && this.metaData.mainPageIsDomainRoot) {
          return this.metaData.mainPage
        }

        // Link to index.php with query parameters like "/w/index.php?title=Blue_whale"
        if (pathname === this.#indexPhpPath) {
          const queryString = href.split('?')[1]
          const params = new URLSearchParams(queryString)
          return params.get('title')
        }

        // Link using an article path with query parameters, like "/view.php?page=Blue_whale" for "/view.php?page=$1"
        const titleParam = this.articlePathTitleParam
        if (titleParam && pathname === this.webUrl.pathname) {
          const queryString = href.split('#')[0].split('?')[1]
          const params = new URLSearchParams(queryString)
          return params.get(titleParam)
        }

        // Local relative URL
        if (href.indexOf('./') === 0) {
          return util.decodeURIComponent(pathname.substr(1))
        }

        // Absolute path
        if (!titleParam && pathname.startsWith(this.webUrl.pathname)) {
          return util.decodeURIComponent(pathname.substr(this.webUrl.pathname.length))
        }

        const isPaginatedRegExp = /\/[0-9]+(\.|$)/
        const isPaginated = isPaginatedRegExp.test(href)
        if (isPaginated) {
          const withoutDotHtml = href.split('.').slice(0, -1).join('.')
          const lastTwoSlashes = withoutDotHtml.split('/').slice(-2).join('/')
          return lastTwoSlashes
        }
        if (pathParser.parse(href).dir.includes('../')) {
          return pathParser.parse(href).name
        }

        return null /* Interwiki link? -- return null */
      } catch {
        logger.warn(`Unable to parse href ${href}`)
        return null
      }
    }
    const pageLink = extractPageTitleOrIdFromHref(href)
    return pageLink && (pageLink.replace(/_/g, ' ') as PageTitle)
  }

  public getCreatorName() {
    /*
     * Find a suitable name to use for ZIM (content) creator
     * Heuristic: Use basename of the domain unless
     * - it happens to be a wikimedia project OR
     * - some domain where the second part of the hostname is longer than the first part
     */
    const hostParts = this.baseUrl.hostname.split('.')
    let creator = hostParts[0]
    if (hostParts.length > 1) {
      const wmProjects = new Set(['wikipedia', 'wikisource', 'wikibooks', 'wikiquote', 'wikivoyage', 'wikiversity', 'wikinews', 'wiktionary'])

      if (wmProjects.has(hostParts[1]) || hostParts[0].length < hostParts[1].length) {
        creator = hostParts[1] // Name of the wikimedia project
      }
    }
    creator = creator.charAt(0).toUpperCase() + creator.substr(1)
    return creator
  }

  public getDefaultSkin(skins: SiteInfoSkin[]) {
    const defaultSkins = skins.filter((skin) => skin.default).map((skin) => skin.code)
    if (defaultSkins.length === 0) {
      throw new Error(`This wiki has no default skin:\n${JSON.stringify(skins)}`)
    }
    if (defaultSkins.length > 1) {
      logger.warn('Multiple default skins found, defaulting to first default one')
    }
    return defaultSkins[0]
  }

  public async getSiteInfo({ addNamespaces, onlyNamespaces, mwModulePath, forceSkin, langVariants }: GetSiteInfoArgv = {}) {
    logger.info('Getting site info...')
    const body = await Downloader.querySiteInfo()

    const generalEntries = body.query.general

    // Checking mediawiki version
    const mwVersion = semver.coerce(generalEntries.generator).raw
    const mwMinimalVersion = 1.27
    if (!generalEntries.generator || !semver.satisfies(mwVersion, `>=${mwMinimalVersion}`)) {
      throw new Error(`Mediawiki version ${mwVersion} not supported should be >=${mwMinimalVersion}`)
    }

    this.setNamespaces(body.query, addNamespaces || [], onlyNamespaces || [])
    Gadgets.setGadgets(body.query.gadgets)

    const { url: licenseUrl, text: licenseName } = body.query.rightsinfo
    const subTitle = body.query.allmessages[0].content || ''
    const mainPage = generalEntries.mainpage
    const mainPageIsDomainRoot = generalEntries.mainpageisdomainroot
    const siteName = generalEntries.sitename
    const categoryCollation = generalEntries.categorycollation
    const logo = generalEntries.logo
    const langMw = generalEntries.lang
    const textDir = generalEntries.rtl ? 'rtl' : 'ltr'
    logger.info(`Text direction is [${textDir}]`)

    // Gather languages codes (en remove the 'dialect' part)
    const langs: string[] = [langMw].concat(generalEntries.fallback.map((e: any) => e.code)).map(function (e) {
      return e.replace(/-.*/, '')
    })

    const [langIso2, langIso3] = await Promise.all(
      langs.map(async (lang: string) => {
        let langIso3
        try {
          langIso3 = await util.getIso3(lang)
        } catch {
          langIso3 = lang
        }
        try {
          return [lang, langIso3]
        } catch {
          return false
        }
      }),
    ).then((possibleLangPairs) => {
      possibleLangPairs = possibleLangPairs.filter((a) => a)
      return possibleLangPairs[0] || ['en', 'eng']
    })

    // Use CLI parameter and set MediaWiki config
    const articlepath = generalEntries.articlepath
    if (!isArticlePathSupported(articlepath)) {
      throw new Error(`Article path [${articlepath}] is not supported`)
    }
    this.wikiPath = articlepath.replace('$1', '')
    this.indexPhpPath = generalEntries.script
    this.modulePathOpt = mwModulePath || generalEntries.scriptpath + '/load.php'

    const skins: SiteInfoSkin[] = body.query.skins.filter((skin) => !skin.unusable)
    if (forceSkin && !skins.map((skin) => skin.code).includes(forceSkin)) {
      throw new Error(`Skin [${forceSkin}] is not usable on the wiki`)
    }
    this.skin = forceSkin || this.getDefaultSkin(skins)

    if (langVariants) {
      const validLangVars = (generalEntries.variants || []).map((e: any) => e.code)
      const invalidLangVars = langVariants.filter((langVariant) => langVariant && !validLangVars.includes(langVariant))
      if (invalidLangVars.length) {
        throw new Error(`Language variants [${invalidLangVars.join(', ')}] is not available on the wiki`)
      }
    }

    return {
      mainPage,
      mainPageIsDomainRoot,
      siteName,
      textDir,
      langMw,
      langIso2,
      langIso3,
      logo,
      licenseName,
      licenseUrl,
      subTitle,
      categoryCollation,
      versionMw: mwVersion,
    }
  }

  public async getMwMetaData(argvOpts: GetSiteInfoArgv = {}): Promise<MWMetaData> {
    if (this.metaData) {
      return this.metaData
    }

    const creator = this.getCreatorName() || 'Kiwix'

    const { langIso2, langIso3, mainPage, mainPageIsDomainRoot, siteName, logo, langMw, textDir, licenseName, licenseUrl, subTitle, categoryCollation, versionMw } =
      await this.getSiteInfo(argvOpts)

    const mwMetaData: MWMetaData = {
      webUrl: this.webUrl.href,
      actionApiUrl: this.actionApiUrl.href,
      modulePathOpt: this.#modulePathOpt,
      modulePath: this.modulePath,
      webUrlPath: this.webUrl.pathname,
      wikiPath: this.#wikiPath,
      indexPhpPath: this.#indexPhpPath,
      baseUrl: this.baseUrl.href,
      actionApiPath: this.#actionApiPath,
      domain: this.#domain,

      textDir: textDir as TextDirection,
      langMw,
      langIso2,
      langIso3,
      title: siteName,
      subTitle,
      creator,
      mainPage,
      mainPageIsDomainRoot,
      logo,
      licenseName,
      licenseUrl,
      categoryCollation,
      versionMw,
    }

    this.metaData = mwMetaData

    return mwMetaData
  }

  public reset(): void {
    this.initializeMediaWikiDefaults()
  }
}

const mw = MediaWiki.getInstance()
export default mw as MediaWiki
