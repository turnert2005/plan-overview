// What went wrong, read from an error Azure DevOps threw: a document not saved yet, a save that lost a
// race, or something else, and a message fit to show. An error from a service of the Azure DevOps
// frame reaches the page as a plain object, not an Error, so every field is read off any object.
// Pure: no SDK, no DOM, no clock.

interface Fields {
  message?: unknown
  status?: unknown
  serverError?: { typeKey?: unknown; message?: unknown } | null
}

const NO_REASON = "No reason was given."

// The extension data storage's error types for a document or collection never written, and for a
// create or a save that someone else's save got to first.
const MISSING_TYPES = new Set(["DocumentDoesNotExistException", "DocumentCollectionDoesNotExistException"])
const CONFLICT_TYPES = new Set(["DocumentExistsException", "InvalidDocumentVersionException"])

const fieldsOf = (error: unknown): Fields => (error && typeof error === "object" ? (error as Fields) : {})
const textOf = (value: unknown) => (typeof value === "string" ? value : "")

// The first readable line, without the storage's %error="1660003";%: markers or its repeat.
export function messageOf(error: unknown): string {
  const fields = fieldsOf(error)
  const raw = typeof error === "string" ? error : textOf(fields.message) || textOf(fields.serverError?.message)
  const line = raw
    .split(/\r?\n/)
    .map((part) => part.replace(/%error="\d+";%:/g, "").trim())
    .find((part) => part !== "")
  return line ?? NO_REASON
}

// A known error type decides first, then the status, then the text when nothing else is there.
function kindOf(error: unknown): "missing" | "conflict" | "other" {
  const fields = fieldsOf(error)
  const typeKey = textOf(fields.serverError?.typeKey)
  if (MISSING_TYPES.has(typeKey)) return "missing"
  if (CONFLICT_TYPES.has(typeKey)) return "conflict"
  if (fields.status === 404) return "missing"
  if (fields.status === 409 || fields.status === 412) return "conflict"
  const text = messageOf(error)
  if (/does not exist|not found/i.test(text)) return "missing"
  if (/already exists|version does not match|etag|conflict/i.test(text)) return "conflict"
  return "other"
}

// True when the document, or the whole collection, was never written: read it as not saved yet.
export const isMissing = (error: unknown) => kindOf(error) === "missing"

// True when another save got there first: read the newer document and try again.
export const isConflict = (error: unknown) => kindOf(error) === "conflict"

// The error types Azure DevOps gives when the account may not read what it asked for.
const DENIED_TYPES = new Set(["UnauthorizedRequestException", "AccessCheckException"])

// True when the account does not have permission to read what it asked for.
export function isDenied(error: unknown): boolean {
  const fields = fieldsOf(error)
  if (fields.status === 401 || fields.status === 403) return true
  if (DENIED_TYPES.has(textOf(fields.serverError?.typeKey))) return true
  return /\bTF400813\b|not authorized|do(?:es)? not have permission|access (?:is )?denied/i.test(messageOf(error))
}

const asSentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`)

// Why a read of the plan failed, in words fit to show: what to ask for when the account may not read
// it, or else what Azure DevOps said.
export function readFailureWords(error: unknown, what: "the plan" | "the plan again" | "the plan you chose"): string {
  if (isDenied(error)) {
    return `Test Plan Overview could not read ${what}, because your account does not have permission to read all of it. Ask a project administrator for access to Test Plans in this project.`
  }
  return `Test Plan Overview could not read ${what}: ${asSentence(messageOf(error))}`
}

// Why the page could not write a file the viewer asked for, in words fit to show.
export function writeFailureWords(error: unknown, what: "the Word report" | "the Excel workbook"): string {
  return `Test Plan Overview could not write ${what}: ${asSentence(messageOf(error))}`
}
