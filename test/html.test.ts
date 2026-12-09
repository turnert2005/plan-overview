// The plan's description as the page shows it: only plain structure and safe links pass, every text is
// escaped, and every tag that opens is closed. Every description here is invented.

import { describe, expect, it } from "vitest"

import { safeHtml } from "../src/html"

describe("a description made safe", () => {
  it("keeps paragraphs, lists, tables, bold and italic, and heads under the page's own", () => {
    expect(safeHtml("<h1>Scope</h1><p>Pay by <b>card</b> and <em>gift card</em>.</p>")).toBe("<h3>Scope</h3><p>Pay by <b>card</b> and <em>gift card</em>.</p>")
    expect(safeHtml("<h2>A</h2><h3>B</h3><h6>C</h6>")).toBe("<h3>A</h3><h4>B</h4><h4>C</h4>")
    expect(safeHtml("<ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol>")).toBe("<ul><li>One</li><li>Two</li></ul><ol><li>First</li></ol>")
    expect(safeHtml('<table border="1"><tbody><tr><th colspan="2">Area</th></tr><tr><td rowspan="3">Pay</td><td>Card</td></tr></tbody></table>'))
      .toBe('<table><tbody><tr><th colspan="2">Area</th></tr><tr><td rowspan="3">Pay</td><td>Card</td></tr></tbody></table>')
    expect(safeHtml("<div>Line one<br/>Line two<br>three</div>")).toBe("<div>Line one<br>Line two<br>three</div>")
    expect(safeHtml("<strike>gone</strike> <strong>kept</strong>")).toBe("<s>gone</s> <strong>kept</strong>")
  })

  it("opens a web or mail link in a new tab, and keeps only the words of any other", () => {
    expect(safeHtml('<a href="https://example.test/spec?a=1&amp;b=2" class="x" onclick="steal()">The spec</a>'))
      .toBe('<a href="https://example.test/spec?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">The spec</a>')
    expect(safeHtml('<a href="mailto:team@example.test">Mail</a>')).toContain('href="mailto:team@example.test"')
    expect(safeHtml('<a href="HTTP://example.test/x>y">Odd</a>')).toBe('<a href="HTTP://example.test/x&gt;y" target="_blank" rel="noopener noreferrer">Odd</a>')
    for (const bad of ["javascript:alert(1)", " javascript:alert(1)", "java&#x09;script:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,hi", "vbscript:x", "/relative/path", "#top"]) {
      expect(safeHtml(`<a href="${bad}">Click</a>`)).toBe("<span>Click</span>")
    }
    expect(safeHtml("<a>No address</a>")).toBe("<span>No address</span>")
  })

  it("drops scripts, styles and frames with what they hold, and every other attribute", () => {
    expect(safeHtml('<p style="color:red" onmouseover="x()">Hi</p><script>alert(1)</script><style>p{}</style><iframe src="https://example.test"></iframe>')).toBe("<p>Hi</p>")
    expect(safeHtml("<SCRIPT type='text/javascript'>bad()</SCRIPT>after")).toBe("after")
    expect(safeHtml('<img src="https://example.test/x.png" onerror="x()">Text<svg><script>bad()</script></svg>')).toBe("Text")
    expect(safeHtml('<font face="Arial" color="red">Plain</font> <center>words</center>')).toBe("Plain words")
    expect(safeHtml("<!-- a note --><!DOCTYPE html><p>Shown</p>")).toBe("<p>Shown</p>")
  })

  it("drops only the tag of a script that never closes, and keeps the text after it as text", () => {
    expect(safeHtml("<script>never closed")).toBe("never closed")
    expect(safeHtml("<p>Steps</p><script><p>Open the cart.</p><p>Pay by <b>card</b>.</p>")).toBe("<p>Steps</p><p>Open the cart.</p><p>Pay by <b>card</b>.</p>")
    expect(safeHtml("Type <script> in the search box, then <style>p{} stays text.")).toBe("Type  in the search box, then p{} stays text.")
    expect(safeHtml("<style>never closed<script>x()</script>after")).toBe("never closedafter")
    expect(safeHtml("<p>A</p><script>if (a < b) run()")).toBe("<p>A</p>if (a &lt; b) run()")
  })

  it("escapes every text and reads each entity once", () => {
    expect(safeHtml("<p>a &lt;b&gt; &amp; c \"quoted\" 5 < 6</p>")).toBe("<p>a &lt;b&gt; &amp; c &quot;quoted&quot; 5 &lt; 6</p>")
    expect(safeHtml("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")).toBe("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")
    expect(safeHtml("Non&nbsp;breaking &#233; &#x263A;")).toBe("<p>Non breaking é ☺</p>")
  })

  it("closes every tag it opens and ignores a close with no open", () => {
    expect(safeHtml("<p><b>bold")).toBe("<p><b>bold</b></p>")
    expect(safeHtml("</div><p>x</p></span>")).toBe("<p>x</p>")
    expect(safeHtml("<i><b>x</i></b>")).toBe("<i><b>x</b></i>")
    expect(safeHtml('<td colspan="0">a</td><td colspan="99999">b</td><td colspan="2x">c</td>')).toBe("<td>a</td><td>b</td><td>c</td>")
  })

  it("reads a long, broken description in a straight pass", () => {
    const units: [string, number][] = [
      ["<a b=c", 2_500], ['<p class="', 2_500], ["<a bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", 2_500], ["<!--", 2_500], ["<b><i>", 2_500], ['<a href="x"class="y"', 2_500],
      // Scripts and styles that never close: each is searched for to the end once, not once a tag.
      ["<script>", 10_000], ["<style>x<svg>", 10_000],
    ]
    const time = (times: number) => {
      const started = performance.now()
      for (const [unit, n] of units) safeHtml(unit.repeat(n * times))
      return performance.now() - started
    }
    time(1)
    // Four times the text takes about four times as long in a straight pass, and over ten times as long
    // when each script searches again for its close. Each try times both lengths back to back, and the
    // least growth of four tries counts, so a busy machine fails it only if it slows every try.
    const growth = Math.min(...[1, 2, 3, 4].map(() => {
      const short = time(1)
      return time(4) / short
    }))
    expect(growth).toBeLessThan(8)
    expect(safeHtml('<a href="https://example.test"class="y">Tight</a>')).toBe('<a href="https://example.test" target="_blank" rel="noopener noreferrer">Tight</a>')
  }, 30_000)

  it("makes paragraphs of plain text, and gives nothing for a description with no words", () => {
    expect(safeHtml("First line\nsecond line\n\nNew paragraph")).toBe("<p>First line<br>second line</p><p>New paragraph</p>")
    expect(safeHtml("")).toBe("")
    expect(safeHtml(undefined)).toBe("")
    expect(safeHtml("<p> </p><div><br></div>")).toBe("")
    expect(safeHtml("<script>only()</script>")).toBe("")
  })
})
