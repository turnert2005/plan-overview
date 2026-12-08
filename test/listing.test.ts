// The Marketplace listing and the manifest, read from the files the extension ships.
import { describe, expect, it } from "vitest"

// Node reads the files, through a name the type check does not resolve, as the project has no Node
// types.
const { readFileSync } = await import("node:fs" as string)
const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n")
const listing = read("overview.md")
const manifest = JSON.parse(read("vss-extension.json"))

describe("the listing", () => {
  it("says how far the work item scope reaches, and what the extension writes with it", () => {
    expect(manifest.scopes).toContain("vso.work_write")
    expect(listing).toContain("Azure DevOps grants the scope **Work items (read and write)** for every work item you can edit, not only the plan's.")
    expect(listing).toContain("It writes to work items only to add those Discussion entries to the plan's own work item.")
  })

  it("says the extension runs on Azure DevOps Services only, as the manifest targets", () => {
    expect(manifest.targets).toEqual([{ id: "Microsoft.VisualStudio.Services.Cloud" }])
    expect(listing).toContain("It runs on Azure DevOps Services only, not on Azure DevOps Server.")
  })
})
