/** ECC Custom Tool: package.json dependency inventory. */
import { tool, type ToolDefinition } from "./tool.ts"
import * as path from "path"
import * as fs from "fs"

const dependencyGroups = [
  ["dependencies", "production"],
  ["devDependencies", "development"],
  ["peerDependencies", "peer"],
] as const

const dependencyAnalyzerTool: ToolDefinition = tool({
  description:
    "List direct production, development and peer dependencies declared in package.json. Inventory only; no audits or fixes.",
  args: {
    type: tool.schema
      .enum(["all", "outdated", "security", "unused"])
      .optional()
      .describe("Legacy option; inventory only"),
    fix: tool.schema.boolean().optional().describe("Ignored; read-only inventory"),
    depth: tool.schema.number().optional().describe("Ignored; direct dependencies only"),
  },
  async execute(args, context): Promise<string> {
    try {
      const cwd = context.worktree || context.directory
      const dependencies = readDependencies(cwd)
      return JSON.stringify({
        success: true,
        packageManager: detectPackageManager(cwd),
        dependencies: dependencies.slice(0, 50),
        summary: { total: dependencies.length, outdated: null, vulnerable: null, unused: null },
        checks: { outdated: "not_run", security: "not_run", unused: "not_run" },
        recommendations: [],
        analysisType: "inventory",
        fixMode: false,
        platform: process.platform,
      })
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : String(error)
      return JSON.stringify({
        success: false,
        error: `Failed to analyze dependencies: ${errorMessage}`,
        type: args.type,
      })
    }
  },
})

export default dependencyAnalyzerTool

function detectPackageManager(cwd: string): string {
  if (fs.existsSync(path.join(cwd, "bun.lockb"))) return "bun"
  if (fs.existsSync(path.join(cwd, "pnpm-lock.yaml"))) return "pnpm"
  if (fs.existsSync(path.join(cwd, "yarn.lock"))) return "yarn"
  return "npm"
}

function readDependencies(cwd: string) {
  const manifest = path.join(cwd, "package.json")
  if (!fs.existsSync(manifest)) throw new Error("package.json not found")
  const pkg = JSON.parse(fs.readFileSync(manifest, "utf-8"))
  return dependencyGroups.flatMap(([field, type]) =>
    Object.entries(pkg[field] ?? {}).map(([name, current]) => ({ name, current, type, outdated: null }))
  )
}
