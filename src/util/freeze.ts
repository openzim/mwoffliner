export type DeepReadonly<T> = T extends (...args: any[]) => any ? T : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T

/**
 * Recursively freeze an object made of plain objects and arrays, so that it behaves like a real constant: any attempt
 * to modify it, even deep inside, throws a TypeError (all our modules run in strict mode) instead of silently changing
 * a value shared with the rest of the scraper.
 */
export function deepFreeze<T>(obj: T): DeepReadonly<T> {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj)
    for (const value of Object.values(obj)) {
      deepFreeze(value)
    }
  }
  return obj as DeepReadonly<T>
}
