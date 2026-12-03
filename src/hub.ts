// Plan Overview: a page in the Test Plans group that shows one test plan, whether it can go live and
// what it still needs. This first cut connects to the host and says the page is being built; the
// sections arrive with tasks 6 to 11 of docs/plans/plan-overview-v1.md.

import * as SDK from "azure-devops-extension-sdk"

const root = (): HTMLElement => document.getElementById("root") as HTMLElement

function showMessage(text: string): void {
  const line = document.createElement("p")
  line.className = "po-status"
  line.setAttribute("role", "status")
  line.textContent = text
  root().replaceChildren(line)
  SDK.resize()
}

async function main(): Promise<void> {
  await SDK.init({ loaded: false, applyTheme: true })
  await SDK.ready()
  showMessage("Plan Overview is being built.")
  await SDK.notifyLoadSucceeded()
}

void main().catch(async (error: unknown) => {
  const text = error instanceof Error ? error.message : String(error)
  showMessage(`Plan Overview could not load: ${text}`)
  await SDK.notifyLoadFailed(text)
})
