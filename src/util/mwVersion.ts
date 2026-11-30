import semver from 'semver'

/**
 * MediaWiki 1.46.0 drops the `continue` element of `prop=categories` when `clshow` is set,
 * so filtering hidden categories at API level silently truncates category lists.
 * See https://phabricator.wikimedia.org/T419563 and https://github.com/openzim/mwoffliner/issues/2819
 *
 * Fixed in 1.46.1 (REL1_46 backport) and in 1.47.0-wmf.13 (master). `versionMw` is coerced by
 * semver and hence loses its `-wmf.N` suffix: 1.47.0-wmf.0 to 1.47.0-wmf.12 builds (only deployed
 * on Wikimedia wikis in July 2026, long replaced since) cannot be told apart and are considered fixed.
 */
export function hasClshowContinuationBug(versionMw: string): boolean {
  return semver.satisfies(versionMw, '>=1.46.0 <1.46.1')
}
