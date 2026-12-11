#!/usr/bin/env -S node --enable-source-maps

'use strict'

import yargs from 'yargs'
import { hideBin } from 'yargs/helpers'
import { parameterDescriptions, requiredParams } from './parameterList.js'
import * as logger from './Logger.js'
import { AxiosError } from 'axios'
import { cleanupAxiosError } from './util/misc.js'
import { getMaxOldSpaceSizeMb, getStackSizeKb } from './limits.js'
import v8 from 'v8'

import * as mwofflinerLib from './mwoffliner.lib.js'

/** **********************************/
/* Command Parsing ******************/
/** **********************************/
const argv: any = yargs(hideBin(process.argv))
  .help('help')
  .usage(
    `Create a look-alike HTML - ZIM file based - snapshot of a remote MediaWiki instance.

Usage: npm run mwoffliner -- --help`,
  )
  .describe(parameterDescriptions)
  .demandOption(requiredParams)
  .strict().argv

// Set log level as early as possible so sanitize errors and fatal errors are visible.
// If the value is not a valid level, default to 'info' and let sanitize_all report it.
const earlyLogLevel = argv.logLevel
logger.setLogLevel(logger.logLevels.includes(earlyLogLevel) ? earlyLogLevel : 'info')

/* ***********************************/
/* MEMORY LIMITS HAVE BEEN SET WHEN  */
/* THIS PROCESS STARTED, CHECK THEM  */
/* ***********************************/

// V8 reads its memory limits when the process starts, so --maxMemoryPercent and --maxStackPercent can
// only be honored by whoever launches node, which the container wrapper does (see docker/mwoffliner.sh).
// Warn when they have been asked for but did not make it through, instead of silently ignoring them.
if (argv.maxMemoryPercent !== undefined) {
  const requestedHeapMb = getMaxOldSpaceSizeMb(Number(argv.maxMemoryPercent))
  // Nota: heap_size_limit is slightly above --max-old-space-size, which only sizes the old space
  const actualHeapMb = Math.round(v8.getHeapStatistics().heap_size_limit / 1024 / 1024)
  if (actualHeapMb < requestedHeapMb * 0.9) {
    logger.warn(
      `--maxMemoryPercent asks for a [${requestedHeapMb} MiB] heap but this node process has been started with a [${actualHeapMb} MiB] one. ` +
        `Run mwoffliner from its container image, or set NODE_OPTIONS=--max-old-space-size=${requestedHeapMb} yourself.`,
    )
  }
}

if (argv.maxStackPercent !== undefined && !process.execArgv.some((execArg) => execArg.startsWith('--stack-size'))) {
  const requestedStackKb = getStackSizeKb(Number(argv.maxStackPercent))
  if (requestedStackKb !== null) {
    logger.warn(
      `--maxStackPercent has been given but this node process has not been started with --stack-size. ` +
        `Run mwoffliner from its container image, or start node with --stack-size=${requestedStackKb} yourself ` +
        `(--stack-size is not allowed in NODE_OPTIONS).`,
    )
  }
}

/* ***********************************/
/* TMPDIR OVERRIDE HAS TO BE HANDLED */
/* AT THE REALLY BEGIN               */
/* ***********************************/

import fs from 'fs'

if (argv.osTmpDir) {
  const osTmpDir = argv.osTmpDir as string

  try {
    if (fs.statSync(osTmpDir)) {
      process.env.TMPDIR = osTmpDir
    } else {
      throw new Error()
    }
  } catch {
    logger.error(`--osTmpDir value [${osTmpDir}] is not valid`)
    process.exit(2)
  }
}

/* ***********************************/
/* PERFORMING STATIC ARGUMENTS TESTS */
/* ***********************************/

import { sanitize_all } from './sanitize-argument.js'
const execStartTime = Date.now()
sanitize_all(argv)
  .then(() => {
    /* ***********************************/
    /* GO THROUGH ENTRY POINT            */
    /* ***********************************/

    mwofflinerLib
      .execute(argv)
      .then(() => {
        logger.debug(`Finished running mwoffliner after [${Math.round((Date.now() - execStartTime) / 1000)}s]`)
        process.exit(0)
      })
      .catch((err) => {
        errorHandler(err)
      })
  })
  .catch((err) => {
    errorHandler(err)
  })

// Hack to allow serializing of Errors
// https://stackoverflow.com/questions/18391212/is-it-not-possible-to-stringify-an-error-using-json-stringify
if (!('toJSON' in Error.prototype)) {
  Object.defineProperty(Error.prototype, 'toJSON', {
    value() {
      const alt = {} as any

      Object.getOwnPropertyNames(this).forEach((key) => {
        alt[key] = (this as any)[key]
      })

      return alt
    },
    configurable: true,
    writable: true,
  })
}

function errorHandler(err: any) {
  if (err instanceof AxiosError) {
    err = cleanupAxiosError(err)
  }
  logger.error(`Failed to run mwoffliner after [${Math.round((Date.now() - execStartTime) / 1000)}s]:\n`, err)
  process.exit(2)
}
