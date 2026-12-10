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

// The text of the @media block with the condition given, from its first rule to its last.
function media(condition: string): string {
  const head = `@media ${condition} {`
  const start = css.indexOf(head)
  if (start < 0) throw new Error(`No @media ${condition} block.`)
  let depth = 1
  for (let i = start + head.length; i < css.length; i++) {
    if (css[i] === "{") depth++
    if (css[i] === "}" && --depth === 0) return css.slice(start + head.length, i)
  }
  throw new Error(`The @media ${condition} block does not close.`)
}

// The declarations of the rule in a block of flat rules whose selectors include the one given.
function ruleIn(block: string, selector: string): Record<string, string> {
  for (const m of block.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(",").map(s => s.trim()).includes(selector)) continue
    const pairs = m[2].split(";").map(d => d.split(/:(.*)/s).map(p => p.trim()))
    return Object.fromEntries(pairs.filter(p => p[0] && p[1]).map(p => [p[0], p[1]]))
  }
  throw new Error(`No rule for ${selector}.`)
}

describe("Windows high contrast", () => {
  const OUTCOMES = ["--po-passed", "--po-failed", "--po-blocked", "--po-notrun", "--po-na"]

  it("keeps each part of a bar, each swatch of a legend and each icon in the color of its outcome", () => {
    const forced = media("(forced-colors: active)")
    for (const selector of [".po-bar", ".po-minibar", ".po-swatch", ".po-icon"]) {
      expect(ruleIn(forced, selector)["forced-color-adjust"], selector).toBe("none")
    }
  })

  it("gives the outcomes five colors, in a light theme or a dark one, each reaching 3 to 1 on a black or a white page", () => {
    const forced = media("(forced-colors: active)")
    for (const selector of ["body", ".po-theme", ".po-dark"]) {
      const colors = OUTCOMES.map(name => ruleIn(forced, selector)[name])
      expect(new Set(colors).size, selector).toBe(5)
      const short = colors.filter(c => contrast(c, WHITE) < 3 || contrast(c, "#000000") < 3)
      expect(short, selector).toEqual([])
    }
  })

  it("draws a border round the chip of days past end, whose fill high contrast takes away", () => {
    expect(ruleIn(media("(forced-colors: active)"), ".po-chip").border).toBe("1px solid CanvasText")
  })
})

describe("the exit criteria editor", () => {
  it("lets a criterion's choice grow past the 360 px cap of other selects, so its longest label is not cut", () => {
    expect(rule(".po-row select")["max-width"]).toBe("100%")
  })

  it("lets a criterion's field narrow below its choice, so on a narrow page the choice fits the form", () => {
    expect(rule(".po-row .po-field")["min-width"]).toBe("0")
  })
})
