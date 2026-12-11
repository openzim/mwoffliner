#!/usr/bin/env node

/*
 * Computation of the V8 memory limits mwoffliner should run with.
 *
 * V8 reads --max-old-space-size and --stack-size when the process starts, so these cannot be set
 * from the CLI itself once mwoffliner is running: they have to be on the command line of the node
 * process. This module computes them as a share of the memory and stack budgets the process actually
 * has, and is also usable as a script printing the resulting node flags, so that whoever starts
 * mwoffliner can pass them along (this is what the container wrapper does, see docker/mwoffliner.sh).
 */

import fs from 'fs'
import os from 'os'

/*
 * Share of the memory budget V8 is allowed to use for its heap.
 *
 * The heap is only one of the consumers of that budget: libzim and its fulltext index allocate
 * outside the JS heap, and in the container Redis runs alongside the scraper and its data counts as
 * well, so the heap can never be given the whole budget.
 */
export const DEFAULT_MAX_MEMORY_PERCENT = 50

/*
 * Share of the stack budget V8 is allowed to use.
 *
 * V8 only checks its own limit, so claiming the whole stack means deep recursion overflows the real
 * stack and crashes the process with SIGSEGV instead of raising a catchable RangeError. The margin
 * left here is for the native frames (libzim, domino, ...) living below the frames V8 accounts for.
 */
export const DEFAULT_MAX_STACK_PERCENT = 80

const MIN_MAX_OLD_SPACE_SIZE_MB = 512
const PROC_LIMITS_FILE = '/proc/self/limits'

/**
 * Amount of memory the process is allowed to use, in bytes.
 *
 * This is the cgroup limit when running in a container (which is what the Zimfarm sets as the task
 * memory), and the memory of the machine otherwise.
 */
export function getMemoryBudget(): number {
  const totalMemory = os.totalmem()
  // Nota: process.constrainedMemory() does not return 0 but UINT64_MAX when the process is not
  // constrained, hence the comparison with total memory rather than a check for a falsy value
  const constrainedMemory = process.constrainedMemory()
  return constrainedMemory > 0 && constrainedMemory < totalMemory ? constrainedMemory : totalMemory
}

/**
 * Soft stack limit of the process (`ulimit -s`), in bytes, or null when it is unknown (not Linux)
 * or unlimited (nothing meaningful to take a share of).
 */
export function getStackBudget(): number | null {
  let limits: string
  try {
    limits = fs.readFileSync(PROC_LIMITS_FILE, 'utf8')
  } catch {
    return null
  }
  const softLimit = limits
    .split('\n')
    .find((line) => line.startsWith('Max stack size'))
    ?.substring('Max stack size'.length)
    .trim()
    .split(/\s+/)[0]
  return softLimit && /^\d+$/.test(softLimit) ? Number(softLimit) : null
}

/**
 * Value to pass to --max-old-space-size, in MiB.
 */
export function getMaxOldSpaceSizeMb(memoryPercent: number = DEFAULT_MAX_MEMORY_PERCENT): number {
  const sizeMb = Math.floor((getMemoryBudget() * memoryPercent) / 100 / 1024 / 1024)
  return Math.max(MIN_MAX_OLD_SPACE_SIZE_MB, sizeMb)
}

/**
 * Value to pass to --stack-size, in KiB, or null when the stack budget is unknown.
 */
export function getStackSizeKb(stackPercent: number = DEFAULT_MAX_STACK_PERCENT): number | null {
  const stackBudget = getStackBudget()
  return stackBudget === null ? null : Math.floor((stackBudget * stackPercent) / 100 / 1024)
}

/**
 * Read a percentage CLI argument out of raw arguments, falling back to the given default when it is
 * missing or not usable.
 *
 * Arguments are parsed here without yargs because this runs before mwoffliner itself; invalid values
 * are ignored rather than rejected, since the CLI will report them properly afterwards.
 */
export function readPercentArgument(args: string[], name: string, defaultValue: number): number {
  // yargs accepts both the camelCase and the kebab-case spelling of every parameter
  const names = [name, name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)]
  let rawValue: string | undefined
  for (let index = 0; index < args.length; index += 1) {
    const matchedName = names.find((candidate) => args[index] === `--${candidate}` || args[index].startsWith(`--${candidate}=`))
    if (matchedName) {
      // last occurrence wins, as yargs does
      rawValue = args[index] === `--${matchedName}` ? args[index + 1] : args[index].substring(matchedName.length + 3)
    }
  }
  const value = Number(rawValue)
  return Number.isInteger(value) && value > 0 && value <= 100 ? value : defaultValue
}

/**
 * Node flags mwoffliner should be started with, given its own CLI arguments.
 */
export function getNodeFlags(args: string[] = []): string[] {
  const flags = [`--max-old-space-size=${getMaxOldSpaceSizeMb(readPercentArgument(args, 'maxMemoryPercent', DEFAULT_MAX_MEMORY_PERCENT))}`]
  const stackSizeKb = getStackSizeKb(readPercentArgument(args, 'maxStackPercent', DEFAULT_MAX_STACK_PERCENT))
  if (stackSizeKb !== null) {
    flags.push(`--stack-size=${stackSizeKb}`)
  }
  return flags
}

/* Print the flags when called as a script, so that a launcher can pass them to node */
if (import.meta.main) {
  process.stdout.write(`${getNodeFlags(process.argv.slice(2)).join(' ')}\n`)
}
