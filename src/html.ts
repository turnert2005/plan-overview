// A plan's description, which Azure DevOps may hold as HTML, made safe to show on the page. Only plain
// structure passes: paragraphs, headings, lists, tables, bold and italic, and links to the web or to
// mail, which open in a new tab. Every other tag and every other attribute is dropped, a script, a
// style or a frame with all it holds up to its close, every text is escaped, and every tag that opens is
// closed. A script that never closes loses only its tag, so the text after it still shows, as text. Pure:
// it works on the string alone, with no DOM.

import { escapeHtml as esc } from "./words"

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }

function entity(match: string, code: string): string {
  const lower = code.toLowerCase()
  const point = lower.startsWith("#x") ? parseInt(lower.slice(2), 16) : lower.startsWith("#") ? parseInt(lower.slice(1), 10) : NaN
  if (!Number.isNaN(point)) return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match
  return ENTITIES[lower] ?? match
}

// A text with each character reference read: the named ones a description uses, and every number.
const decodeEntities = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, entity)

// The tags that pass, by the name the page writes them as. A description's own headings sit under the
// heading of the page's section, so they start at h3.
const KEPT: Record<string, string> = {
  p: "p", br: "br", hr: "hr", div: "div", span: "span",
  b: "b", strong: "strong", i: "i", em: "em", u: "u", s: "s", strike: "s", del: "del", ins: "ins", sub: "sub", sup: "sup",
  code: "code", pre: "pre", blockquote: "blockquote",
  ul: "ul", ol: "ol", li: "li", dl: "dl", dt: "dt", dd: "dd",
  table: "table", caption: "caption", thead: "thead", tbody: "tbody", tfoot: "tfoot", tr: "tr", th: "th", td: "td",
  a: "a", h1: "h3", h2: "h3", h3: "h4", h4: "h4", h5: "h4", h6: "h4",
}

const EMPTY_TAGS = new Set(["br", "hr"])

// Tags dropped with everything they hold up to their close. One that never closes is dropped alone.
const DROPPED = new Set(["script", "style", "iframe", "frame", "frameset", "object", "embed", "noscript", "template", "textarea", "select", "svg", "math", "head", "title", "xml"])

// A comment, a declaration, a processing instruction, or a tag with its attributes, where a quoted
// value may hold a ">". Each attribute starts after a space or a closing quote, and an unquoted value
// stops at a "<", so no text makes the match take more than a straight pass.
const TOKEN = /<!--[\s\S]*?(?:-->|$)|<![^>]*>?|<\?[^>]*>?|<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:(?:\s+|(?<=["']))[^\s"'=<>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s<>]*))?|\s*\/)*)\s*>/g

const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/g

function attributesOf(source: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const m of source.matchAll(ATTRIBUTE)) {
    const name = m[1].toLowerCase()
    if (!found.has(name)) found.set(name, decodeEntities(m[2] ?? m[3] ?? m[4] ?? ""))
  }
  return found
}

// A link's address when it goes to the web or to mail, read as a browser reads it, with spaces and
// control characters inside the scheme taken out; otherwise null.
function safeHref(raw: string | undefined): string | null {
  if (raw === undefined) return null
  const href = raw.trim()
  // eslint-disable-next-line no-control-regex
  const scheme = /^([^:/?#]*):/.exec(href.replace(/[\u0000- ]/g, ""))
  if (!scheme || !/^(https?|mailto)$/i.test(scheme[1])) return null
  return href
}

// A span of a table cell, from 1 to 1000, or nothing.
function spanOf(raw: string | undefined): string | null {
  if (raw === undefined || !/^\d{1,4}$/.test(raw.trim())) return null
  const n = Number(raw.trim())
  return n >= 1 && n <= 1000 ? String(n) : null
}

const text = (raw: string) => esc(decodeEntities(raw))

// Plain text with no tags: a paragraph for each block between blank lines, a line break for each line.
function paragraphs(plain: string): string {
  return plain
    .split(/\r?\n\s*\r?\n/)
    .map(block => block.split(/\r?\n/).map(line => text(line.trim())).filter(Boolean).join("<br>"))
    .filter(Boolean)
    .map(block => `<p>${block}</p>`)
    .join("")
}

// Whether what is drawn holds any words at all.
const hasWords = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, "")).trim().length > 0

export function safeHtml(html: string | undefined): string {
  if (!html) return ""
  if (!/<[a-zA-Z!/?]/.test(html)) return paragraphs(html)
  let out = ""
  // Each open tag by the name in the description and the name written for it, so a close finds its open.
  const open: { from: string; to: string }[] = []
  // The dropped tags with no close after the point reached, so each is searched for to the end once.
  const unclosed = new Set<string>()
  let at = 0
  TOKEN.lastIndex = 0
  for (let m = TOKEN.exec(html); m; m = TOKEN.exec(html)) {
    out += text(html.slice(at, m.index))
    at = TOKEN.lastIndex
    const name = m[2]?.toLowerCase()
    if (!name) continue
    if (m[1]) {
      const i = open.map(t => t.from).lastIndexOf(name)
      if (i < 0) continue
      for (const t of open.splice(i).reverse()) out += `</${t.to}>`
      continue
    }
    if (DROPPED.has(name)) {
      const close = new RegExp(`</${name}\\s*>`, "gi")
      close.lastIndex = at
      if (!unclosed.has(name) && close.exec(html)) at = close.lastIndex
      else unclosed.add(name)
      TOKEN.lastIndex = at
      continue
    }
    const to = KEPT[name]
    if (!to) continue
    if (EMPTY_TAGS.has(to)) {
      out += `<${to}>`
      continue
    }
    const attributes = attributesOf(m[3] ?? "")
    if (to === "a") {
      const href = safeHref(attributes.get("href"))
      const tag = href === null ? "span" : "a"
      out += href === null ? "<span>" : `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">`
      open.push({ from: name, to: tag })
      continue
    }
    let kept = ""
    if (to === "td" || to === "th") {
      for (const span of ["colspan", "rowspan"]) {
        const value = spanOf(attributes.get(span))
        if (value) kept += ` ${span}="${value}"`
      }
    }
    out += `<${to}${kept}>`
    open.push({ from: name, to })
  }
  out += text(html.slice(at))
  for (const t of open.reverse()) out += `</${t.to}>`
  return hasWords(out) ? out : ""
}
