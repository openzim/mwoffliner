import { Eta } from 'eta'
import pathParser from 'path'
import { config } from './config.js'
import { readFileSync } from 'fs'
import * as path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function readTemplate(t: string): string {
  return readFileSync(pathParser.resolve(__dirname, '../res', t), 'utf-8')
}

/* Compile templates; values are HTML-escaped unless output with `<%~ %>` */
const eta = new Eta({ autoEscape: true, autoTrim: false })

function compileTemplate(t: string): (data: object) => string {
  const templateFunction = eta.compile(readTemplate(t))
  return (data: object) => eta.render(templateFunction, data)
}

const footerTemplate = compileTemplate(config.output.templates.footer)
const downloadErrorPlaceholderTemplate = compileTemplate(config.output.templates.downloadErrorPlaceholder)

const htmlVectorLegacyTemplateCode = () => {
  return readTemplate(config.output.templates.pageVectorLegacy)
}

const htmlVector2022TemplateCode = () => {
  return readTemplate(config.output.templates.pageVector2022)
}

const htmlMinervaTemplateCode = () => {
  return readTemplate(config.output.templates.pageMinerva)
}

const htmlFallbackTemplateCode = () => {
  return readTemplate(config.output.templates.pageFallback)
}

const htmlRedirectTemplateCode = () => {
  return readTemplate(config.output.templates.htmlRedirect)
}

const javaScriptTemplateCode = () => {
  return readTemplate(config.output.templates.javaScript)
}

const pageListHomeTemplate = readTemplate(config.output.templates.pageListHomeTemplate)

export {
  footerTemplate,
  htmlVectorLegacyTemplateCode,
  htmlVector2022TemplateCode,
  htmlMinervaTemplateCode,
  htmlFallbackTemplateCode,
  htmlRedirectTemplateCode,
  javaScriptTemplateCode,
  pageListHomeTemplate,
  downloadErrorPlaceholderTemplate,
}
