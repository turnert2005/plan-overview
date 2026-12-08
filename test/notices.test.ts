// The notices of the third-party code the extension's script includes, read from the file the
// extension ships, against the licences the packages ship.
import { describe, expect, it } from "vitest"

// Node reads the files, through a name the type check does not resolve, as the project has no Node
// types.
const { readFileSync } = await import("node:fs" as string)
const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n")

// Every package the script can include, by name: the project's dependencies and theirs.
function runtimePackages(): string[] {
  const seen = new Set<string>()
  const visit = (name: string) => {
    if (seen.has(name)) return
    seen.add(name)
    for (const dep of Object.keys(JSON.parse(read(`node_modules/${name}/package.json`)).dependencies ?? {})) visit(dep)
  }
  for (const dep of Object.keys(JSON.parse(read("package.json")).dependencies ?? {})) visit(dep)
  return [...seen].sort()
}

// Text with its line breaks and indents made single spaces, since a notice keeps the words of a
// licence, not its layout.
const squash = (text: string) => text.replace(/\s+/g, " ").trim()

describe("the third-party notices", () => {
  it("carry the licence of each package the script can include, as the package ships it", () => {
    const notices = read("THIRD-PARTY-NOTICES.txt")
    const packages = runtimePackages()
    expect(packages.length).toBeGreaterThanOrEqual(3)
    for (const name of packages) {
      expect(notices).toContain(`\n${name}\n`)
      expect(squash(notices)).toContain(squash(read(`node_modules/${name}/LICENSE`)))
    }
  })

  it("ship in the extension's package", () => {
    const files: { path: string }[] = JSON.parse(read("vss-extension.json")).files
    expect(files.map(f => f.path)).toContain("THIRD-PARTY-NOTICES.txt")
  })
})
