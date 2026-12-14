export const requiredParams = ['mwUrl', 'adminEmail']

export const parameterDescriptions = {
  mwUrl: 'MediaWiki base URL (any URL paths appending)',
  adminEmail: 'Email of the MWoffliner operator. Will be put in the HTTP user-agent string for information only',
  pageList: 'List of pages to include. Comma separated list of titles or a local path or HTTP(S) URL to a file with one title (in UTF8) per line',
  pageListToIgnore: 'List of pages to ignore. Comma separated list of titles or local path or HTTP(S) URL to a file with one title (in UTF8) per line',
  customZimFavicon: 'Local path or HTTP(S) URL to a PNG favicon (will be resized to 48x48). Default to MediaWiki if not set',
  customZimCreator: 'ZIM custom creator metadata',
  customZimTitle: 'ZIM custom title metadata (30 characters max)',
  customZimDescription: 'ZIM custom description (80 characters max)',
  customZimLongDescription: 'ZIM custom long description (4000 characters max)',
  customZimTags: 'ZIM tags metadata (semi-colon separated)',
  customZimLanguage: 'ZIM ISO 639-3 content language code',
  customZimName: 'Custom ZIM Name template. Placeholders: {domain}, {lang}, {lang_or_variant}, {selection}.',
  customZimFilename: 'Custom ZIM filename template, with the .zim extension. Placeholders: {zim_name}, {domain}, {lang}, {lang_or_variant}, {selection}, {flavour}, {period}.',
  customMainPage: 'Custom page to be used as welcome page.',
  format:
    'Flavour for the scraping. If missing, scrape all page contents ("full" flavour). Each --format argument will cause a new ZIM file to be created but options can be combined. Supported options are:\n * novid: no video & audio content\n * nopic: no pictures (implies "novid")\n * nopdf: no PDF files\n * nodet: only the first/head paragraph (implies "novid")\nFlavour can be named (and corresponding ZIM metadata will be created) using a ":":\nExample: "--format=nopic,nodet:mini"',
  getCategories: 'Include the categories of all included pages.',
  categoriesPageSize: 'Number of items (subcategories, pages, files) to display per page on category pages (default: 200)',
  keepEmptySections: 'Keep all sections, even empty ones typically used as placeholders in wikis to outline expected page structure.',
  mwActionApiPath: 'MediaWiki API path (by default "/w/api.php")',
  mwModulePath: 'MediaWiki module load path ($wgLoadScript), automatically chosen based on script path otherwise.',
  mwDomain: 'MediaWiki user domain (for private wikis)',
  mwUsername: 'MediaWiki username (for private wikis)',
  mwPassword: 'MediaWiki user password (for private wikis)',
  minifyHtml: 'Try to reduce the size of the HTML',
  outputDirectory: 'Directory to write the downloaded content',
  publisher: "ZIM publisher meta data, by default 'Kiwix'",
  redis: 'Redis path (redis:// URL or path to UNIX socket)',
  requestTimeout: 'Request timeout in seconds (default is 120s)',
  resume: 'Skip already existing/created ZIM files',
  maxMemoryPercent:
    'Percentage of the memory available to the process (container limit when running in a container) that the JS heap is allowed to use (default: 50). Only honored when mwoffliner is started by its container wrapper, since V8 reads this limit before mwoffliner runs.',
  maxStackPercent:
    'Percentage of the stack available to the process (`ulimit -s`) that V8 is allowed to use (default: 80). Only honored when mwoffliner is started by its container wrapper, since V8 reads this limit before mwoffliner runs.',
  speed: 'Controls scraping speed. 1 is the default, 0.1 makes it ten times slower, 10 makes it ten times faster. Values above 1 must be integers (number of parallel workers).',
  logLevel: 'Set the log level. One of: "debug", "info", "warn", "error", "silent" (default: "info"). All messages at the given level and above are printed.',
  withoutZimFullTextIndex: "Don't include a fulltext search index to the ZIM",
  webp: 'Convert all jpeg, png and gif images to webp format',
  addNamespaces: 'Force additional namespace (comma separated numbers)',
  addContentModels: 'Include additional content models besides wikitext (comma separated, e.g. "Scribunto,json"). By default, only wikitext pages are scraped.',
  keepPageLanguages: 'Include only pages whose MediaWiki page language matches (comma separated ISO codes, e.g. "en,simple"). By default, pages of every language are scraped.',
  onlyNamespaces: 'Include only pages of provided namespaces (comma separated numbers)',
  javaScript: 'Amount of JavaScript being allowed in pages, one of the following values can be given: "none", "trusted" or "all" (default being "trusted").',
  addModules: 'Add additional ResourceLoader modules for dynamic loading (comma separated list)',
  osTmpDir: 'Override default operating system temporary directory path environment variable',
  optimisationCacheUrl: 'Object Storage URL (including credentials and bucket name) to cache optimised media files',
  forceRender: 'Force the usage of a specific API end-point/render, automatically chosen otherwise. Accepted values: [ ActionParse ]',
  forceSkin: 'Force the usage of a skin (must be available on wiki), default skin automatically chosen otherwise',
  langVariant: 'Use a specific language variant, only for wikis supporting language conversion. Each --langVariant argument will cause a new ZIM file to be created.',
  insecure: 'Skip HTTPS server authenticity verification step',
  customCss: 'Comma-separated list of CSS URLs to inject into all rendered pages',
  customJs: 'Comma-separated list of JS URLs to inject into all rendered pages',
  userAgent: 'Custom User-Agent header for all HTTP requests. Defaults to "MWOffliner/<version> (<adminEmail>)"',
  stableRevision: 'Prefer stable pages revisions when available, based on FlaggedRevs extension (which needs to be active on the wiki).',
  customFlavour: 'A custom processor that can filter and process articles (see extensions/*.js)',
  mathJaxSource:
    'UNSTABLE: Local path or HTTP(S) URL to a MathJax ZIP archive to extract and push to the ZIM. Enables math rendering on wikis using MathJax. Pages are detected automatically by their JS module list.',
  mathJaxConfig:
    'UNSTABLE: Local path or HTTP(S) URL to a MathJax configuration HTML <script>. Its content is injected inline in pages that need MathJax, before the MathJax library.',
  mathJaxEntryPoint:
    'UNSTABLE: Relative path inside the extracted MathJax archive to the main entry-point script. Defaults to "MathJax.js" (MathJax 2). For MathJax 3 use e.g. "es5/tex-chtml.js".',
  mathJaxAllPages:
    'UNSTABLE: Inject MathJax config/entry-point scripts on all pages, instead of only on pages whose JS module list mentions MathJax. Useful for wikis which do not list MathJax in their page modules. Requires --mathJaxSource to also be set.',
}

// TODO: Add an interface based on the object above
