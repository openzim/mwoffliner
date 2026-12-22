import os from 'os'
import {
  DEFAULT_MAX_MEMORY_PERCENT,
  DEFAULT_MAX_STACK_PERCENT,
  getMaxOldSpaceSizeMb,
  getMemoryBudget,
  getNodeFlags,
  getStackBudget,
  getStackSizeKb,
  readPercentArgument,
} from '../../src/limits.js'

describe('limits', () => {
  describe('getMemoryBudget', () => {
    test('is a usable amount of memory, never more than the machine has', () => {
      const budget = getMemoryBudget()
      expect(budget).toBeGreaterThan(0)
      // process.constrainedMemory() returns UINT64_MAX when unconstrained, which must not leak through
      expect(budget).toBeLessThanOrEqual(os.totalmem())
    })
  })

  describe('getStackBudget', () => {
    test('is either unknown or a usable stack size', () => {
      const budget = getStackBudget()
      if (budget !== null) {
        expect(budget).toBeGreaterThan(0)
        expect(Number.isInteger(budget)).toBe(true)
      }
    })
  })

  describe('getMaxOldSpaceSizeMb', () => {
    test('defaults to half of the memory budget', () => {
      expect(getMaxOldSpaceSizeMb()).toBe(getMaxOldSpaceSizeMb(DEFAULT_MAX_MEMORY_PERCENT))
      expect(getMaxOldSpaceSizeMb()).toBeCloseTo(Math.floor(getMemoryBudget() / 2 / 1024 / 1024), -1)
    })

    test('grows with the requested percentage', () => {
      expect(getMaxOldSpaceSizeMb(80)).toBeGreaterThan(getMaxOldSpaceSizeMb(40))
    })

    test('never goes below a heap V8 can work with', () => {
      expect(getMaxOldSpaceSizeMb(1)).toBeGreaterThanOrEqual(512)
    })
  })

  describe('getStackSizeKb', () => {
    test('leaves room below the stack the process really has', () => {
      const stackSizeKb = getStackSizeKb()
      const stackBudget = getStackBudget()
      if (stackBudget === null) {
        expect(stackSizeKb).toBeNull()
        return
      }
      expect(stackSizeKb).toBe(getStackSizeKb(DEFAULT_MAX_STACK_PERCENT))
      // claiming the whole stack makes deep recursion crash the process instead of raising RangeError
      expect(stackSizeKb).toBeLessThan(stackBudget / 1024)
    })
  })

  describe('readPercentArgument', () => {
    test('defaults when the argument is absent', () => {
      expect(readPercentArgument([], 'maxMemoryPercent', 50)).toBe(50)
      expect(readPercentArgument(['--speed=10'], 'maxMemoryPercent', 50)).toBe(50)
    })

    test('reads both argument syntaxes', () => {
      expect(readPercentArgument(['--maxMemoryPercent=40'], 'maxMemoryPercent', 50)).toBe(40)
      expect(readPercentArgument(['--maxMemoryPercent', '40'], 'maxMemoryPercent', 50)).toBe(40)
    })

    test('reads the kebab-case spelling yargs also accepts', () => {
      expect(readPercentArgument(['--max-memory-percent=40'], 'maxMemoryPercent', 50)).toBe(40)
      expect(readPercentArgument(['--max-memory-percent', '40'], 'maxMemoryPercent', 50)).toBe(40)
    })

    test('is not confused by other arguments', () => {
      expect(readPercentArgument(['--speed=10', '--maxMemoryPercent=40', '--webp'], 'maxMemoryPercent', 50)).toBe(40)
      expect(readPercentArgument(['--maxStackPercent=90'], 'maxMemoryPercent', 50)).toBe(50)
    })

    test('keeps the last occurrence, as yargs does', () => {
      expect(readPercentArgument(['--maxMemoryPercent=40', '--maxMemoryPercent=30'], 'maxMemoryPercent', 50)).toBe(30)
    })

    test('ignores values which are not a percentage, the CLI reports them afterwards', () => {
      for (const value of ['0', '101', '-10', 'abc', '12.5', '']) {
        expect(readPercentArgument([`--maxMemoryPercent=${value}`], 'maxMemoryPercent', 50)).toBe(50)
      }
      expect(readPercentArgument(['--maxMemoryPercent'], 'maxMemoryPercent', 50)).toBe(50)
    })
  })

  describe('getNodeFlags', () => {
    test('always sizes the heap, and the stack whenever its budget is known', () => {
      const flags = getNodeFlags()
      expect(flags).toContain(`--max-old-space-size=${getMaxOldSpaceSizeMb()}`)
      expect(flags).toHaveLength(getStackBudget() === null ? 1 : 2)
    })

    test('honors the percentages given on the command line', () => {
      expect(getNodeFlags(['--maxMemoryPercent=25'])).toContain(`--max-old-space-size=${getMaxOldSpaceSizeMb(25)}`)
      if (getStackBudget() !== null) {
        expect(getNodeFlags(['--maxStackPercent=50'])).toContain(`--stack-size=${getStackSizeKb(50)}`)
      }
    })
  })
})
