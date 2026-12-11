// The pieces every Office Open XML package shares, whether Excel or Word opens it: the XML declaration,
// the relationship namespaces, escaping, text cut down to what XML can carry, and the core properties.
// Pure: no SDK, no DOM, no clock.

export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
export const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
export const PACKAGE_REL = "http://schemas.openxmlformats.org/package/2006/relationships"

// Every attribute here is in double quotes, so an apostrophe needs no escape.
export function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

// Text as XML can carry it: each run of carriage returns one line break, and no character XML forbids.
export function xmlText(text: string): string {
  return text.replace(/\r+\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]|[\ud800-\udfff]/gu, "")
}

// The file's title and when it was made; never who made it, since the file may travel.
export function coreXml(title: string, created: Date): string {
  const at = created.toISOString().replace(/\.\d{3}Z$/, "Z")
  return (
    `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"` +
    ` xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"` +
    ` xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<dc:title>${escapeXml(xmlText(title))}</dc:title>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${at}</dcterms:created>` +
    `</cp:coreProperties>`
  )
}
