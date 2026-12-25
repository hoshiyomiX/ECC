/**
 * ECC Plugin for OpenCode
 *
 * The fork's root package exports the V2 `ecc-hooks` definition. Its tool
 * transform registers `changed-files` and `dependency-analyzer` only.
 * Use the installed directory in `plugins` or project discovery, once.
 * Registry 2.2.3 predates this entry. See .opencode/README.md for setup.
 *
 * @packageDocumentation
 */

// Export the main plugin
// The default package export targets OpenCode 2.x's definition loader.
// OpenCode 1.x's function-only loader cannot load this package entry. The
// named V1 factory in plugins/ecc-hooks.ts is retained for migration only.
export { default } from "./plugins/ecc-hooks.ts"
