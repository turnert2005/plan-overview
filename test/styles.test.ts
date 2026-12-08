// The stylesheet's own colors, read from the file the extension ships, against the page they sit on.
import { describe, expect, it } from "vitest"

// Node reads the file, through a name the type check does not resolve, as the project has no Node
// types. Vitest gives a stylesheet it imports as empty text.
const { readFileSync } = await import("node:fs" as string)
const css: string = readFileSync(new URL("../static/styles.css", import.meta.url), "utf8").replace(/\r\n/g, "\n")

// The declarations of the first rule whose selector is the one given, by name.
function rule(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`No rule for ${selector}.`)
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start))
  const pairs = body.replace(/\/\*[\s\S]*?\*\//g, "").split(";").map(d => d.split(/:(.*)/s).map(p => p.trim()))
  return Object.fromEntries(pairs.filter(p => p[0] && p[1]).map(p => [p[0], p[1]]))
}

// A color as red, green and blue: a hex, or a theme variable's own fallback, as a light page gives it.
function rgb(value: string): number[] {
  const hex = /^#([0-9a-f]{6})$/i.exec(value)
  if (hex) return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16))
  const fallback = /var\(--[\w-]+,\s*(\d+),\s*(\d+),\s*(\d+)\)/.exec(value)
  if (fallback) return fallback.slice(1, 4).map(Number)
  throw new Error(`No color in ${value}.`)
}

const luminance = (color: number[]) => {
  const [r, g, b] = color.map(c => c / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string) => {
  const [dark, light] = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

const light = rule("body,\n.po-theme")
const dark = rule(".po-dark")
const WHITE = "#ffffff"

describe("the outcome colors", () => {
  it("each reach 3 to 1 against a light page, so every part of a bar can be seen", () => {
    const outcomes = ["--po-passed", "--po-failed", "--po-blocked", "--po-notrun", "--po-na"]
    const short = outcomes.filter(name => contrast(light[name], WHITE) < 3).map(name => `${name} ${contrast(light[name], WHITE).toFixed(2)}`)
    expect(short).toEqual([])
  })

  it("keep not run and not applicable apart from each other", () => {
    expect(contrast(light["--po-notrun"], light["--po-na"])).toBeGreaterThanOrEqual(1.5)
  })

  it("keep the chip of days past end in its own amber, under dark text that reads at 4.5 to 1 or more", () => {
    expect(rule(".po-chip").background).toBe("var(--po-warn)")
    expect(contrast(light["--po-warn"], "#1f1f1f")).toBeGreaterThanOrEqual(4.5)
    expect(contrast(dark["--po-warn"], "#1f1f1f")).toBeGreaterThanOrEqual(4.5)
  })
})
