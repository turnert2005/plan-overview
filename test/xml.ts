// Checks for the tests that a part is well-formed XML the way a strict reader needs it: one declaration,
// every tag closed in order, every attribute quoted and every ampersand an entity.
import { expect } from "vitest"

export function expectWellFormed(xml: string, name = "part"): void {
  expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'), `${name} declaration`).toBe(true)
  const body = xml.slice(xml.indexOf("?>") + 2)
  expect(body.includes("<?"), `${name} has a second declaration`).toBe(false)
  expect(/&(?!(amp|lt|gt|quot|apos);)/.test(body), `${name} has a bare ampersand`).toBe(false)
  const stack: string[] = []
  const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|<|>/g
  let roots = 0
  for (let m = tag.exec(body); m; m = tag.exec(body)) {
    expect(m[2], `${name} has a stray "${m[0]}" at ${m.index}`).toBeDefined()
    if (m[1]) {
      expect(stack.pop(), `${name} closes ${m[2]} at ${m.index}`).toBe(m[2])
    } else if (!m[4]) {
      if (stack.length === 0) roots++
      stack.push(m[2])
    } else if (stack.length === 0) roots++
  }
  expect(stack, `${name} leaves tags open`).toEqual([])
  expect(roots, `${name} root elements`).toBe(1)
}
