# OpenCode ECC Plugin

The `ecc-hooks` plugin registers hooks and two tools: `changed-files` and `dependency-analyzer`.
Agents, commands, skills and instructions are separate assets.

## Installation

### OpenCode V2 package

The registry's `ecc-universal@2.2.3` exports a V1 factory. The [fork](https://github.com/hoshiyomiX/ECC)
uses the same version but exports a V2 definition. From a clean, reviewed fork checkout,
run these commands at the repository root. Keep the commit and checksum with the release.

```bash
sha=$(git rev-parse HEAD)
out=$(mktemp -d)
npm ci --no-audit --no-fund
npm run build:opencode
npm pack --json --pack-destination "$out" > "$out/pack.json"
file=$(node -p 'Object.values(require(process.argv[1]))[0].filename' "$out/pack.json")
archive="$out/$file"
echo "$sha"
sha256sum "$archive"
node tests/ci/opencode-v2-package.js "$archive"
```

After `PASS`, install into a fresh release directory outside plugin discovery paths:

```bash
release="$HOME/.local/share/ecc/releases/$sha"
npm install --prefix "$release" --ignore-scripts --omit=dev --no-audit --no-fund "$archive"
echo "$release/node_modules/ecc-universal"
```

Test the printed absolute directory in a sandbox first. Example sandbox `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/release/node_modules/ecc-universal"]
}
```

The archive is for npm. OpenCode loads the installed package directory, not a `.tgz`,
individual JS file or `plugins/index.ts` (an inactive stub).

### Host verification and rollback

The package probe runs both tools against a fixture and checks session isolation and
cleanup. To verify discovery and reloads on the host:

1. Use a temporary project outside the checkout with a small `package.json`. Set fresh
   `HOME`, `XDG_{CONFIG,CACHE,DATA,STATE}_HOME`, `OPENCODE_CONFIG_DIR` and
   `ECC_AGENT_DATA_HOME` directories. Put the sandbox config in `OPENCODE_CONFIG_DIR`.
   Start `opencode --standalone` there with a local mock model and no credentials.
2. After initialization, use the plugin panel or `opencode api get /api/plugin` **on
   that same private server**. Check `location` and require exactly one `data[]` entry
   with `id: ecc-hooks`, `state.status: active` and `source.path` matching the installed
   package. Reject any failed ECC entry. Check the host tool list for both tools.
3. Run `dependency-analyzer` and compare the inventory to the manifest. Write and
   patch `sample.txt` in session A. `changed-files` should report it once as `added`;
   in session B expect `changed: false` in JSON. Run `/reload` twice, checking for a
   single active plugin and one of each tool after each reload. Remove the entry and
   reload to verify both tools disappear. Repeat with existing plugins in their usual order.

**Termux result:** OpenCode 2.4.4 with a local mock model passed these checks on the
packed fork at `8fe0b6ec`, including coexistence with Superpowers, Git Creds and Smart Compact.

**Activation:** Append only the tested directory to the existing `plugins` array,
preserving plugin order. Reload and verify in an ordinary project outside the checkout.
**Rollback:** If ECC fails, appears twice or interferes with another plugin, remove
only the new entry or restore its previous release path. Run `/reload` and confirm
the previous plugin and tool lists are restored.

### Project discovery and managed assets

Alternatively, run `opencode` in the prepared checkout for project discovery of
`.opencode/` assets and local plugins. Use only one source for `ecc-hooks` per project.

If you also want to apply the ECC home install
(`node scripts/install-apply.js --target opencode --profile full`), build the
plugin first so the compiled payload at `.opencode/dist/` exists:

```bash
node scripts/build-opencode.js   # or: npm run build:opencode
node scripts/install-apply.js --target opencode --profile full
```

Without `.opencode/dist/index.js`, OpenCode will detect the slash commands
but silently skip plugin hooks and tools. The installer now fails fast with
a pointer to this command if the build step is missing.

## Features

### Agents (26)

| Agent | Description |
|-------|-------------|
| build | Primary coding agent for development work |
| planner | Implementation planning |
| architect | System design |
| code-reviewer | Code review |
| security-reviewer | Security analysis |
| tdd-guide | Test-driven development |
| build-error-resolver | Build error fixes |
| e2e-runner | E2E testing |
| doc-updater | Documentation |
| refactor-cleaner | Dead code cleanup |
| go-reviewer | Go code review |
| go-build-resolver | Go build errors |
| database-reviewer | Database optimization |
| docs-lookup | Documentation lookup via Context7 |
| harness-optimizer | Harness config tuning |
| java-reviewer | Java code review |
| java-build-resolver | Java build errors |
| kotlin-reviewer | Kotlin code review |
| kotlin-build-resolver | Kotlin build errors |
| loop-operator | Autonomous loop execution |
| php-reviewer | PHP code review |
| python-reviewer | Python code review |
| rust-reviewer | Rust code review |
| rust-build-resolver | Rust build errors |
| cpp-reviewer | C++ code review |
| cpp-build-resolver | C++ build errors |

### Commands (26)

| Command | Description |
|---------|-------------|
| `/plan` | Create implementation plan |
| `/tdd` | TDD workflow |
| `/code-review` | Review code changes |
| `/security` | Security review |
| `/build-fix` | Fix build errors |
| `/e2e` | E2E tests |
| `/refactor-clean` | Remove dead code |
| `/orchestrate` | Multi-agent workflow |
| `/learn` | Extract patterns |
| `/checkpoint` | Save progress |
| `/verify` | Verification loop |
| `/eval` | Evaluation |
| `/update-docs` | Update docs |
| `/update-codemaps` | Update codemaps |
| `/test-coverage` | Coverage analysis |
| `/setup-pm` | Package manager |
| `/go-review` | Go code review |
| `/go-test` | Go TDD |
| `/go-build` | Go build fix |
| `/skill-create` | Generate skills |
| `/instinct-status` | View instincts |
| `/instinct-import` | Import instincts |
| `/instinct-export` | Export instincts |
| `/evolve` | Cluster instincts |
| `/promote` | Promote project instincts |
| `/projects` | List known projects |

### Historical V1 hook names

| Hook | Event | Purpose |
|------|-------|---------|
| Prettier | `file.edited` | Auto-format JS/TS |
| TypeScript | `tool.execute.after` | Check for type errors |
| console.log | `file.edited` | Warn about debug statements |
| Notification | `session.idle` | Desktop notification (cross-platform) |
| Tool reminders | `tool.execute.before` | Track writes and suggest review before pushing |
| Git Push Reminder | `tool.execute.before` | Remind to review before pushing |
| Doc File Warning | `tool.execute.before` | Warn about unnecessary documentation |
| Long Command Reminder | `tool.execute.before` | Remind about long-running commands |
| Session Context | `session.created` | Load project context |
| Console Log Audit | `session.idle` | Audit edited files for console.log |
| File Watcher | `file.watcher.updated` | Track file system changes |
| Todo Progress | `todo.updated` | Log task completion progress |
| Shell Environment | `shell.env` | Inject environment variables |
| Session Compacting | `experimental.session.compacting` | Preserve context across compaction |
| Permission Auto-Approve | `permission.ask` | Auto-approve safe operations |

The tool-before callbacks provide bookkeeping and advisory reminders. They do
not run ECC's canonical Bash guards or reject commands such as
`git commit --no-verify`. Native OpenCode permission rules remain the execution
boundary; configured native denies take precedence over ECC read suggestions.

### Custom Tools in V2

The transform registers only these two tools, regardless of other exports in `tools/index.ts`.

| Tool | Description |
|------|-------------|
| changed-files | List files changed in session as a navigable tree |
| dependency-analyzer | Inventory dependencies declared in project manifests |

## Historical V1 Hook Event Mapping

OpenCode's plugin system maps to Claude Code hooks:

| Claude Code | OpenCode |
|-------------|----------|
| PreToolUse | `tool.execute.before` |
| PostToolUse | `tool.execute.after` |
| Stop | `session.idle` |
| SessionStart | `session.created` |
| SessionEnd | `session.deleted` |

OpenCode has 20+ additional events not available in Claude Code.

### Hook Runtime Controls

OpenCode plugin hooks honor the same runtime controls used by Claude Code/Cursor:

```bash
export ECC_HOOK_PROFILE=standard
export ECC_DISABLED_HOOKS="pre:bash:tmux-reminder,post:edit:typecheck"
```

- `ECC_HOOK_PROFILE`: `minimal`, `standard` (default), `strict`
- `ECC_DISABLED_HOOKS`: comma-separated hook IDs to disable

## Skills

The default OpenCode config loads 11 curated ECC skills via the `instructions` array:

- coding-standards
- backend-patterns
- frontend-patterns
- frontend-slides
- security-review
- tdd-workflow
- strategic-compact
- eval-harness
- verification-loop
- api-design
- e2e-testing

Additional specialized skills are shipped in `skills/` but not loaded by default to keep OpenCode sessions lean:

- article-writing
- content-engine
- market-research
- investor-materials
- investor-outreach

## Configuration

Full configuration in `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "instructions": [
    "skills/tdd-workflow/SKILL.md",
    "skills/security-review/SKILL.md"
  ],
  "agent": { /* 12 agents */ },
  "command": { /* 24 commands */ }
}
```

The reference config intentionally leaves model selection to OpenCode. Connect a
provider and select a model in OpenCode; ECC's primary agent uses that global
selection, and its subagents inherit the invoking primary agent's model.

## Loader compatibility

Home-target installations keep `plugins/index.ts` inert even with hooks enabled.
The default plugin entry targets OpenCode 2.x. OpenCode 1.x's function-only
loader cannot load this entry; the retained named V1 factory is a migration
surface, not automatic V1 package compatibility.

OpenCode 2.x loads plugins by scanning every root-level file in a plugins
directory; it does **not** accept configured file paths — an entry like
`"./plugins/ecc-hooks.ts"` in the `plugins` array logs
"configured plugin path must be a directory" and is skipped, so the config ships
without any `plugins` entry and `plugins/ecc-hooks.ts` is discovered from the
directory. The barrel stays a distinct-id stub (`ecc-hooks-entry`) because
re-exporting the real definition from `index.ts` would register the id
`ecc-hooks` twice — once per discovered entry — and OpenCode marks every entry
after the first as failed (`Duplicate plugin ID`). The source and published
package barrel remain available for module imports; the package `./plugins`
subpath maps to the live `dist/plugins/ecc-hooks.js` entry point.

## License

MIT
