// The content security policy of the hub page, read from the file the extension ships.
import { describe, expect, it } from "vitest"

// Node reads the file, through a name the type check does not resolve, as the project has no Node
// types.
const { readFileSync } = await import("node:fs" as string)
const page: string = readFileSync(new URL("../static/hub.html", import.meta.url), "utf8").replace(/\r\n/g, "\n")

// The policy's directives, by name, each with its sources.
function policy(): Map<string, string[]> {
  const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(page)
  if (!meta) throw new Error("The hub page sets no content security policy.")
  return new Map(meta[1].split(";").map(d => d.trim().split(/\s+/)).filter(d => d[0]).map(([name, ...sources]) => [name, sources]))
}

describe("the hub page's content security policy", () => {
  it("allows nothing it does not name", () => {
    const p = policy()
    expect(p.get("default-src")).toEqual(["'none'"])
    expect(p.get("object-src")).toEqual(["'none'"])
    expect(p.get("base-uri")).toEqual(["'none'"])
    expect(p.get("form-action")).toEqual(["'none'"])
  })

  it("runs only the extension's own script, with no inline script or eval", () => {
    expect(policy().get("script-src")).toEqual(["'self'"])
  })

  it("talks only to Azure DevOps", () => {
    expect(policy().get("connect-src")).toEqual(["https://dev.azure.com", "https://*.dev.azure.com", "https://*.visualstudio.com"])
  })

  // The SDK writes the theme's colors into a style element of its own, so inline style is allowed.
  it("loads only the extension's own stylesheet, and the theme's colors the SDK writes", () => {
    expect(policy().get("style-src")).toEqual(["'self'", "'unsafe-inline'"])
  })

  it("is set before the page loads its stylesheet or script", () => {
    const at = page.indexOf("Content-Security-Policy")
    expect(at).toBeGreaterThan(0)
    expect(at).toBeLessThan(page.indexOf("<link"))
    expect(at).toBeLessThan(page.indexOf("<script"))
  })
})
