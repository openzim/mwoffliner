import crypto from 'crypto'
import domino from 'domino'
import Downloader from '../Downloader.js'
import countryLanguage from '@ladjs/country-language'
import fs from 'fs'
import path from 'path'
import { mkdirp } from 'mkdirp'
import os from 'os'
import pathParser from 'path'
import { Creator, StringItem } from '@openzim/libzim'
import { Config, config } from '../config.js'
import * as logger from '../Logger.js'
import {
  LATEX_IMAGE_URL_REGEX,
  FANDOM_IMAGE_URL_REGEX,
  IMAGE_THUMB_URL_REGEX,
  FIND_HTTP_REGEX,
  BITMAP_IMAGE_MIME_REGEX,
  IMAGE_MIME_REGEX,
  WEBP_CANDIDATE_IMAGE_MIME_TYPE,
} from './const.js'
import { fileURLToPath } from 'url'
import { AxiosError } from 'axios'
import { zimCreatorMutex } from '../mutex.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

let tmpDirectory = ''

export function isValidEmail(email: string) {
  const emailRegex = /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/
  return emailRegex.test(email)
}

export function lcFirst(str: string) {
  str += ''
  const f = str.charAt(0).toLowerCase()
  return f + str.substr(1)
}

export function ucFirst(str: string) {
  str += ''
  const f = str.charAt(0).toUpperCase()
  return f + str.substr(1)
}

/**
 * Chainable wrapper around String.replace() which treats the replacement value as a plain string,
 * ignoring special patterns like $&, $`, $', $$ and $<n> which String.replace would otherwise interpret.
 * Use this whenever the replacement value is external/dynamic content (wiki text, downloaded JS/CSS, ...)
 * which we do not control and must not be given any special meaning.
 */
class SafeStringReplacer {
  constructor(private value: string) {}

  replace(pattern: string | RegExp, replacement: string): this {
    this.value = this.value.replace(pattern, () => replacement)
    return this
  }

  toString(): string {
    return this.value
  }
}

export function replaceSafe(str: string): SafeStringReplacer {
  return new SafeStringReplacer(str)
}

function _decodeURIComponent(uri: string) {
  try {
    return decodeURIComponent(uri)
  } catch (error) {
    logger.warn(`Failed to decode URI component: ${uri}`, error)
    return uri
  }
}
export { _decodeURIComponent as decodeURIComponent }

export function touch(paths: string[] | string) {
  const currentDate = Date.now()
  paths = paths instanceof Array ? paths : [paths]
  paths.forEach((path) => {
    fs.utimes(path, currentDate, currentDate, () => null)
  })
}

export function getFullUrl(url: string, baseUrl: URL | string) {
  return new URL(url, baseUrl).toString()
}

/**
 * Check that the path of a URL ends with a given suffix, ignoring its query string and fragment.
 *
 * Mediawiki appends tracking parameters (utm_source, utm_campaign, ...) to the media URLs it returns,
 * so the suffix can not be looked for in the URL as-is.
 */
export function urlPathEndsWith(url: string, suffix: string): boolean {
  return !!url && url.split(/[?#]/)[0].endsWith(suffix)
}

export function getSizeFromUrl(url: string) {
  let mult
  let width
  const widthMatches = [...url.matchAll(/[/-]([0-9]+)px-/g)]
  if (widthMatches.length) {
    width = Number(widthMatches[widthMatches.length - 1][1])
  } else {
    const multMatch = url.match(/-([0-9.]+)x\./)
    if (multMatch) {
      mult = Number(multMatch[1])
    }
  }
  return { mult, width }
}

export function randomString(len: number) {
  let str = ''
  const charSet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  for (let i = 0; i < len; i += 1) {
    const randomPoz = Math.floor(Math.random() * charSet.length)
    str += charSet.substring(randomPoz, randomPoz + 1)
  }
  return str
}

export function mkdirPromise(path: string) {
  try {
    return mkdirp(path, { recursive: true })
  } catch (err) {
    return err
  }
}

export function writeFilePromise(path: string, content: string | Buffer, encoding: fs.EncodingOption = 'utf8') {
  return new Promise((resolve, reject) => {
    fs.writeFile(path, content, encoding, (err) => {
      if (err) {
        reject(err)
      } else {
        resolve(null)
      }
    })
  })
}

export function readFilePromise(path: string, encoding: fs.EncodingOption = 'utf8') {
  return new Promise<string | Buffer>((resolve, reject) => {
    fs.readFile(path, encoding, (err, content) => {
      if (err) {
        reject(err)
      } else {
        resolve(content)
      }
    })
  })
}

export function contains(arr: any[], value: any) {
  return arr.some((v) => v === value)
}

export async function saveStaticFiles(staticFiles: Set<string>, zimCreator: Creator) {
  try {
    await Promise.all(
      Array.from(staticFiles).map(async (file) => {
        const staticFilesContent = await readFilePromise(pathParser.resolve(__dirname, `../../res/${file}`))

        let zimPath: string
        let mimetype: string
        if (file.endsWith('.ttf')) {
          zimPath = anyPath('ttf', file)
          mimetype = 'font/ttf'
        } else if (file.endsWith('.svg')) {
          zimPath = anyPath('svg', file)
          mimetype = 'image/svg+xml'
        } else if (file.endsWith('.css')) {
          zimPath = cssPath(file)
          mimetype = 'text/css'
        } else {
          zimPath = jsPath(file)
          mimetype = 'application/javascript'
        }

        const page = new StringItem(`${config.output.dirs.res}/${zimPath}`, mimetype, '', { FRONT_ARTICLE: 0 }, staticFilesContent)
        await zimCreatorMutex.runExclusive(() => zimCreator.addItem(page))
      }),
    )
  } catch (err) {
    logger.error('Failed to save static files to ZIM', err)
  }
}

export function anyPath(ext: string, path: string, subDirectory = '') {
  const regex = new RegExp(`(\\.${ext})?$`)
  return `${subDirectory ? `${subDirectory}/` : ''}${path.replace(regex, '')}.${ext}`
}
export function cssPath(css: string, subDirectory = '') {
  return anyPath('css', css, subDirectory)
}
export function jsPath(js: string, subDirectory = '') {
  const path = isNodeModule(js) ? normalizeModule(js) : js
  return `${subDirectory ? `${subDirectory}/` : ''}${path.replace(/(\.js)?$/, '')}.js`
}
export function genHeaderCSSLink(config: Config, css: string, pagePath: ZimPath, subDirectory = '') {
  return `<link href="${getRelativeFilePath(pagePath, cssPath(css, subDirectory))}" rel="stylesheet" type="text/css"/>`
}
export function genHeaderScript(config: Config, js: string, pagePath: ZimPath, subDirectory = '', attributes = '') {
  const path = isNodeModule(js) ? normalizeModule(js) : js
  return `<script ${attributes} src="${getRelativeFilePath(pagePath, jsPath(path, subDirectory))}"></script>`
}
export function genCanonicalLink(config: Config, webUrl: string, pagePath: ZimPath) {
  return `<link rel="canonical" href="${webUrl}${encodeURIComponent(pagePath)}" />`
}

export function getDumps(format: boolean | boolean[]) {
  let dumps: any[]
  if (format) {
    if (format instanceof Array) {
      dumps = []
      format.forEach((value) => {
        dumps.push(value === true ? '' : value)
      })
    } else if (format !== true) {
      dumps = [format]
    }
  } else {
    dumps = ['']
  }
  return dumps
}

export function getIso3(langIso2: string): Promise<string> {
  return new Promise((resolve, reject) => {
    countryLanguage.getLanguage(langIso2, (error: any, language: KVS<any>) => {
      if (error || !language.iso639_3) {
        reject(error)
      } else {
        resolve(language.iso639_3 as string)
      }
    })
  })
}

/* Internal path/url functions */
export function getMediaBase(url: string, escape: boolean) {
  const decodedUrl = decodeURI(url)
  let parts
  let filename
  let filedir = ''

  // Image thumbs
  if ((parts = IMAGE_THUMB_URL_REGEX.exec(decodedUrl)) !== null) {
    // Remove trailing / in parts[4] if possible
    parts[4] = parts[4] ? parts[4].substring(0, parts[4].length - 1) : ''

    // Most common case
    if (!parts[4] || parts[4].length <= parts[6].length) {
      filename = parts[6]
    }

    // To handle /...px-thumbnail.jpg use case
    else {
      filename = parts[4] + (parts[7] || '')
    }

    filedir = parts[1]
  }

  // Latex (equations)
  else if ((parts = LATEX_IMAGE_URL_REGEX.exec(decodedUrl)) !== null) {
    filename = parts[2] + '.svg'
    filedir = parts[1]
  }

  // Fandom has even an other URL scheme
  else if ((parts = FANDOM_IMAGE_URL_REGEX.exec(decodedUrl)) !== null) {
    filename = parts[2]
    filedir = parts[1]
  }

  // Default behaviour (make a hash of the URL)
  else {
    const { pathname, searchParams } = new URL(url)
    filename = crypto.createHash('md5').update(decodedUrl).digest('hex') + '_'
    if (pathname.endsWith('/load.php') && searchParams.has('modules') && searchParams.has('image')) {
      const variant = searchParams.has('variant') ? '_' + searchParams.get('variant') : ''
      filename += 'load.php_' + searchParams.get('modules') + '_' + searchParams.get('image') + variant + '.svg'
    } else {
      filename += path.basename(pathname)
    }
  }

  if (filedir) {
    filedir = crypto.createHash('md5').update(filedir).digest('hex') + '/'
  }

  if (escape) {
    filename = encodeURIComponent(filename)
  }

  return `${config.output.dirs.assets}/${filedir}${filename}`
}

/**
 * This function extracts the title from an HTML string and returns it stripped of any HTML tags.
 *
 * @param {string} html - The `html` parameter is a string that represents an HTML document. The
 * function extracts the title of the document from this HTML string.
 *
 * @returns a string that represents the title of an HTML document with all HTML tags removed. If the
 * title cannot be found in the input HTML string, an empty string is returned.
 */
export function getStrippedTitleFromHtml(html: string) {
  let [, , title = ''] = html.match(/<title( [^>]*)?>(.*)<[/]title>/i) || []

  if (!title) {
    const doc = domino.createDocument(html)
    const titleEl = doc.querySelector('title')
    title = titleEl ? titleEl.textContent : ''
  }

  return title.replace(/<[^>]*>?/gm, '')
}

export function zip(...args: any[][]) {
  const len = Math.max(...args.map((arr) => arr.length))
  return ','
    .repeat(len)
    .split(',')
    .map((_, i) => {
      return args.map((arr) => arr[i])
    })
}

export function deDup<T>(_arr: T[], getter: (o: T) => any) {
  const arr = _arr.sort((a, b) => (getter(a) < getter(b) ? -1 : 1))
  return arr.filter((item, index, arr) => {
    if (index + 1 === arr.length) {
      return true
    }
    return getter(item) !== getter(arr[index + 1])
  })
}

export function getRelativeFilePath(parentPagePath: ZimPath, fileBase: string) {
  // leading slashes carry no subfolder (nothing precedes the first segment), and consecutive
  // slashes must count as a single subfolder separator, not one per slash
  const slashesInUrl = (parentPagePath.replace(/^\/+/, '').match(/\/+/g) || []).length
  const upStr = slashesInUrl ? '../'.repeat(slashesInUrl) : './'
  return upStr + fileBase
}

export function normalizeModule(path: string) {
  return path.replace('../node_modules', 'node_module')
}

export function isNodeModule(path: string) {
  return path.startsWith('../node_module')
}

export function objToQueryString(obj: KVS<any>): string {
  const str = []
  for (const p in obj) {
    // eslint-disable-next-line no-prototype-builtins
    if (obj.hasOwnProperty(p) && typeof obj[p] !== 'undefined') {
      str.push(encodeURIComponent(p) + '=' + encodeURIComponent(obj[p]))
    }
  }
  return str.join('&')
}

export function sanitizeString(str: string) {
  return str.replace(/[&<>"'*=//]/g, ' ')
}

const unsafeJsCharMap = {
  '<': '\\u003C',
  '>': '\\u003E',
  '&': '\\u0026',
  '\\': '\\\\',
  '\b': '\\b',
  '\f': '\\f',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
  '\0': '\\0',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
}
/** Escaped JSON.stringify for usage in inline scripts */
export function jsonStringify(data: any) {
  return JSON.stringify(data).replace(/[<>&\\\b\f\n\r\t\0\u2028\u2029]/g, (char) => unsafeJsCharMap[char] || char)
}

// We will need the encoded URL on page load so that we can set the hrefs of anchor tag correctly,
// but we must not encode the '/' character or else relative links may fail
export function encodePageTitleForZimHtmlUrl(pageTitle: PageTitle) {
  const pageLink = pageTitle && pageTitle.replace(/ /g, '_')
  return pageLink && encodeURIComponent(pageLink.startsWith('/') ? `./${pageLink}` : pageLink).replace(/%2F/g, '/')
}

export function ensureTrailingChar(input: string, trailingChar: string) {
  const pattern = `([^\\${trailingChar}])$`
  const rx = new RegExp(pattern)
  return input.replace(rx, '$1' + trailingChar)
}

export function stripHttpFromUrl(url: string): string {
  return url.replace(FIND_HTTP_REGEX, '')
}

export function isImageMimeType(mimeType: string): boolean {
  return IMAGE_MIME_REGEX.test(mimeType)
}

export function isBitmapImageMimeType(mimeType: string): boolean {
  return BITMAP_IMAGE_MIME_REGEX.test(mimeType)
}

export function isWebpCandidateImageMimeType(content_type: string) {
  return WEBP_CANDIDATE_IMAGE_MIME_TYPE.test(content_type)
}

export function cleanupAxiosError(err: AxiosError) {
  return { name: err.name, message: err.message, url: err.config?.url, status: err.response?.status, responseType: err.config?.responseType, data: err.response?.data }
}

async function downloadListByUrl(url: string): Promise<string> {
  const fileName = url.split('/').slice(-1)[0]
  const { data: contentStream } = await Downloader.request({ url, method: 'GET', ...Downloader.streamRequestOptions })
  const filePath = path.join(await getTmpDirectory(), fileName)
  const writeStream = fs.createWriteStream(filePath)
  await new Promise((resolve, reject) => {
    contentStream
      .pipe(writeStream)
      .on('error', (err: any) => reject(err))
      .on('close', resolve)
  })
  return filePath
}

export async function extractPageList(pageList: string): Promise<PageTitle[]> {
  const list = await Promise.all(
    pageList
      .split(',')
      .filter((n) => n)
      .map(async (part) => {
        let item: string | string[] = part.trim()
        if (item.indexOf('http') === 0) {
          let url: URL
          try {
            url = new URL(item)
          } catch {
            // URL is not valid. Continue processing
          }
          if (url && url.href) {
            try {
              item = await downloadListByUrl(url.href)
            } catch {
              throw new Error(`Failed to read pageList from URL: ${url.href}`)
            }
          }
        }
        if (fs.existsSync(item)) {
          item = fs
            .readFileSync(item)
            .toString()
            .split('\n')
            .map((a) => a.replace(/\r/gm, ''))
            .filter((a) => a)
        }
        return item
      }),
  )
  return list.flat(1).map((page) => page.replace(/_/g, ' ') as PageTitle)
}

export async function getTmpDirectory() {
  if (!tmpDirectory) {
    tmpDirectory = path.resolve(os.tmpdir(), `mwoffliner-${Date.now()}`)
    try {
      logger.debug(`Creating temporary directory [${tmpDirectory}]`)
      await mkdirPromise(tmpDirectory)
    } catch (err) {
      logger.error('Failed to create temporary directory, exiting', err)
      throw err
    }
  }
  return tmpDirectory
}

export function truncateZimEntryTitleWords(title: string) {
  // Truncate each title words to 240 bytes, as mandated by libzim since 9.4.0
  // - 240 bytes = MAX_INDEXABLE_TITLE_WORD_SIZE in libzim src/constants.h
  // - https://github.com/openzim/libzim/pull/1004
  // - https://github.com/openzim/libzim/issues/1033
  return title
    .split(' ')
    .map((word: string) => truncateUtf8Bytes(word, 240))
    .join(' ')
}

export function truncateUtf8Bytes(text: string, maxBytes: number) {
  // Truncate text to maxBytes bytes once encoded to UTF-8 ; takes into account multi-bytes characters, avoiding to split
  // in the middle of a character, trying to do this in an efficient manner with binary search
  const encoder = new TextEncoder()
  const encoded = encoder.encode(text)

  if (encoded.length <= maxBytes) {
    return text
  }

  // Binary search to find the maximum substring that fits in maxBytes
  let low = 0
  let high = text.length

  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const slice = text.slice(0, mid)
    const sliceBytes = encoder.encode(slice).length

    if (sliceBytes <= maxBytes) {
      low = mid + 1
    } else {
      high = mid
    }
  }

  let end = low - 1
  // Do not cut a character outside the BMP (e.g. an emoji) in half: a lone high surrogate
  // would be written as U+FFFD
  if (end > 0 && isHighSurrogate(text.charCodeAt(end - 1))) {
    end--
  }

  return text.slice(0, end)
}

function isHighSurrogate(charCode: number) {
  return charCode >= 0xd800 && charCode <= 0xdbff
}

/**
 * Parse a Retry-After header into a timestamp (ms since epoch).
 * @param {string} headerValue The value of the Retry-After header.
 * @returns {number|null} Epoch time in ms at which you can retry, or null if invalid.
 */
export function parseRetryAfterHeader(headerValue: string) {
  if (!headerValue) return null

  // Trim whitespace just in case
  const value = headerValue.trim()

  // Case 1: delta-seconds (numeric)
  if (/^\d+$/.test(value)) {
    const seconds = parseInt(value, 10)
    if (isNaN(seconds)) return null
    return Date.now() + seconds * 1000
  }

  // Case 2: HTTP-date
  const date = Date.parse(value)
  if (!isNaN(date)) {
    return date
  }

  // Could not parse
  return null
}

export function makeZimPath(pageTitle: PageTitle): ZimPath {
  return (pageTitle as string).replace(/ /g, '_') as ZimPath
}
