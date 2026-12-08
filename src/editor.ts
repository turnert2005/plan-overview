// The form for a plan's exit criteria and its ready-for-retest state: drawn from the saved settings,
// read back from the form as typed, and checked before it is saved. Pure: it returns strings and
// plain data, and every text is escaped.

import { readCriterion, type Criterion, type PlanSettings } from "./gonogo"
import { sameState } from "./needs"
import { escapeHtml as esc } from "./words"

// The form as typed: each criterion's kind and number as text, and the ready-for-retest state.
export interface CriteriaDraft {
  rows: { kind: string; value: string }[]
  readyForRetest: string
}

// What the form needs besides the draft.
export interface EditorView {
  planName: string
  // The Bug states the project knows, offered for the ready-for-retest state.
  states: string[]
  // Whether those are every state of the project's Bug types, so the state is chosen from them only.
  known?: boolean
  // Each problem with the last save, one sentence each.
  problems: string[]
  // The names of the fields those problems are about, so each is marked for a screen reader.
  invalid?: readonly string[]
}

// The values a form sends, such as a FormData or a Map.
export interface FormValues {
  get(name: string): unknown
}

// The most criteria a form may hold, so a page never draws or saves an endless list.
export const MAX_CRITERIA = 50
const MAX_STATE = 128

// The first field a viewer can choose from or type in, past the hidden count, which the form opens on.
export const FIRST_FIELD = 'select, input:not([type="hidden"])'

const KINDS: Record<Criterion["kind"], { label: string; field: string; min: number; max?: number; step: string }> = {
  openBugs: { label: "Every Bug of severity 1 to N, or with no severity, is Closed", field: "maxSeverity", min: 1, max: 4, step: "1" },
  passRate: { label: "At least N% of the points pass", field: "atLeast", min: 0, max: 100, step: "any" },
  failed: { label: "At most N points fail", field: "atMost", min: 0, step: "1" },
  blocked: { label: "At most N points are blocked", field: "atMost", min: 0, step: "1" },
  notRun: { label: "At most N points are not run", field: "atMost", min: 0, step: "1" },
  waiting: { label: "At most N outcomes wait for review", field: "atMost", min: 0, step: "1" },
}

// A Bug criterion saved before 2.0 holds only Bugs with a severity. Its row keeps that meaning, and the
// form offers it only on a row that already has it, so every Bug criterion added holds the unrated too.
const RATED = "openBugsRated"
const RATED_LABEL = "Every Bug of severity 1 to N is Closed"

const isKind = (kind: string): kind is Criterion["kind"] => Object.prototype.hasOwnProperty.call(KINDS, kind)
const specOf = (kind: string) => (kind === RATED ? KINDS.openBugs : isKind(kind) ? KINDS[kind] : null)

const numberOf = (c: Criterion) => (c.kind === "openBugs" ? c.maxSeverity : c.kind === "passRate" ? c.atLeast : c.atMost)
const draftKind = (c: Criterion) => (c.kind === "openBugs" && !c.noSeverityHolds ? RATED : c.kind)

export function draftOf(settings: PlanSettings): CriteriaDraft {
  return { rows: settings.criteria.map(c => ({ kind: draftKind(c), value: String(numberOf(c)) })), readyForRetest: settings.readyForRetest }
}

// The criterion a row's kind and number make, as readCriterion reads it.
function criterionOf(kind: string, value: number): unknown {
  if (kind === RATED) return { kind: "openBugs", maxSeverity: value }
  if (kind === "openBugs") return { kind, maxSeverity: value, noSeverityHolds: true }
  return { kind, [KINDS[kind as Criterion["kind"]].field]: value }
}

const text = (value: unknown) => (typeof value === "string" ? value : "")

// The draft as the form holds it, as typed. The form says how many rows it has.
export function readDraft(values: FormValues): CriteriaDraft {
  const count = Number(text(values.get("count")))
  const n = Number.isInteger(count) && count > 0 ? Math.min(count, MAX_CRITERIA) : 0
  const rows = Array.from({ length: n }, (_, i) => ({ kind: text(values.get(`kind-${i}`)), value: text(values.get(`value-${i}`)) }))
  return { rows, readyForRetest: text(values.get("ready")) }
}

const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)$/

// The settings the draft makes, or every problem that stops it, one sentence each, with the names of
// the fields they are about in the form's order. A number field gives a blank for what is not a number.
// Given every state of the project's Bug types, the ready-for-retest state must be one of them, and is
// saved as the project spells it.
export function settingsOf(draft: CriteriaDraft, states?: readonly string[] | null): { settings: PlanSettings | null; problems: string[]; invalid: string[] } {
  const problems: string[] = []
  const invalid: string[] = []
  const criteria: Criterion[] = []
  draft.rows.forEach((row, i) => {
    const name = `Criterion ${i + 1}`
    const value = row.value.trim()
    if (!specOf(row.kind)) {
      problems.push(`${name} has a kind this page does not know.`)
      invalid.push(`kind-${i}`)
    } else if (!DECIMAL.test(value)) {
      problems.push(`${name} needs a number.`)
      invalid.push(`value-${i}`)
    } else {
      const read = readCriterion(criterionOf(row.kind, Number(value)))
      if (typeof read === "string") {
        problems.push(`${name} ${read}.`)
        invalid.push(`value-${i}`)
      } else criteria.push(read)
    }
  })
  if (draft.rows.length === 0) problems.push("Add at least one criterion, or use the default criteria.")
  const typed = draft.readyForRetest.trim()
  const ready = states ? states.find(s => sameState(s, typed)) : typed
  const readyProblem = !typed ? "Name the Bug state that puts a case in the retest queue."
    : typed.length > MAX_STATE ? `Keep the Bug state to ${MAX_STATE} characters.`
    : ready === undefined ? `The project's Bug types have no state named ${typed}, so choose one they have.`
    : null
  if (readyProblem) {
    problems.push(readyProblem)
    invalid.push("ready")
  }
  return problems.length || ready === undefined
    ? { settings: null, problems, invalid }
    : { settings: { version: 1, criteria, readyForRetest: ready }, problems, invalid }
}

// Marks a field the last save's problems are about, and points it at them.
const PROBLEMS_ID = "po-editor-problems"
const marked = (invalid: readonly string[], name: string) => (invalid.includes(name) ? ` aria-invalid="true" aria-describedby="${PROBLEMS_ID}"` : "")

function rowHtml(row: CriteriaDraft["rows"][number], i: number, invalid: readonly string[]): string {
  const spec = specOf(row.kind)
  const options = (Object.keys(KINDS) as Criterion["kind"][]).map(k => `<option value="${k}"${k === row.kind ? " selected" : ""}>${KINDS[k].label}</option>`)
  if (row.kind === RATED) options.splice(1, 0, `<option value="${RATED}" selected>${RATED_LABEL}</option>`)
  else if (!spec) options.push(`<option value="${esc(row.kind)}" selected>A kind this page does not know</option>`)
  const range = spec ? ` min="${spec.min}"${spec.max !== undefined ? ` max="${spec.max}"` : ""} step="${spec.step}"` : ""
  return `<li class="po-row">` +
    `<label class="po-field"><span>Criterion ${i + 1}</span><select name="kind-${i}" data-kind${marked(invalid, `kind-${i}`)}>${options.join("")}</select></label>` +
    `<label class="po-field po-n"><span>N<span class="po-hidden"> for criterion ${i + 1}</span></span>` +
    `<input name="value-${i}" type="number" inputmode="decimal" value="${esc(row.value)}"${range}${marked(invalid, `value-${i}`)}></label>` +
    `<button type="button" data-action="remove-criterion" data-index="${i}">Remove<span class="po-hidden"> criterion ${i + 1}</span></button></li>`
}

// The ready-for-retest state: chosen from the project's Bug states when the page read them all, and
// typed with them offered when it did not. A saved state that no Bug type has shows as such.
function readyHtml(draft: CriteriaDraft, view: EditorView, invalid: readonly string[]): string {
  const label = `<span>The Bug state that puts a case in the retest queue</span>`
  if (!view.known) {
    const states = `<datalist id="po-states">${view.states.map(s => `<option value="${esc(s)}"></option>`).join("")}</datalist>`
    return `<label class="po-field po-ready">${label}` +
      `<input name="ready" type="text" value="${esc(draft.readyForRetest)}" list="po-states" maxlength="${MAX_STATE}"${marked(invalid, "ready")}></label>${states}`
  }
  const value = draft.readyForRetest.trim()
  const own = view.states.find(s => sameState(s, value))
  const options = view.states.map(s => `<option value="${esc(s)}"${s === own ? " selected" : ""}>${esc(s)}</option>`)
  if (!value) options.unshift(`<option value="" selected>Choose a Bug state</option>`)
  else if (own === undefined) options.unshift(`<option value="${esc(value)}" selected>${esc(value)}, a state no Bug type of the project has</option>`)
  return `<label class="po-field po-ready">${label}<select name="ready"${marked(invalid, "ready")}>${options.join("")}</select></label>`
}

export function editorHtml(draft: CriteriaDraft, view: EditorView): string {
  const problems = view.problems.length ? `<ul class="po-errors" id="${PROBLEMS_ID}" role="alert">${view.problems.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""
  const invalid = view.invalid ?? []
  const rows = draft.rows.slice(0, MAX_CRITERIA)
  const add = rows.length < MAX_CRITERIA ? `<button type="button" data-action="add-criterion">Add a criterion</button>` : ""
  return `<form class="po-form po-editor" data-form="criteria" novalidate>` +
    `<h2 id="po-editor-title">Exit criteria for ${esc(view.planName)}</h2>` +
    `<p class="po-intro">The plan is a Go when every criterion is met. The criteria are saved with the plan, for everyone who opens it. ` +
    `Each save is recorded in the Discussion of the plan's work item, which keeps who made it and when.</p>` +
    problems +
    `<input name="count" type="hidden" value="${rows.length}">` +
    `<ol class="po-rows">${rows.map((row, i) => rowHtml(row, i, invalid)).join("")}</ol>${add}` +
    readyHtml(draft, view, invalid) +
    `<div class="po-actions"><button type="submit" class="po-primary">Save</button>` +
    `<button type="button" data-action="cancel" aria-keyshortcuts="Escape">Cancel</button>` +
    `<button type="button" data-action="defaults">Use the default criteria</button></div></form>`
}
