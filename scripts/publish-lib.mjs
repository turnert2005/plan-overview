// The publish script's choices as plain functions, so the tests read them without tfx or Azure CLI.
// scripts/publish.mjs runs them; publish-lib.d.mts gives their types to the tests.

// The private copy's own id and name, so a private publish never reaches an organization that
// installed the public listing.
export const DEV_ID = "plan-overview-dev"
export const DEV_NAME = "Test Plan Overview Dev"

// Azure DevOps' application id, which Microsoft's page on Azure CLI tokens gives as the resource.
export const AZURE_DEVOPS_RESOURCE = "499b84ac-1321-427f-aa17-267ca6975798"
export const AZ_TOKEN_ARGS = Object.freeze(["account", "get-access-token", "--resource", AZURE_DEVOPS_RESOURCE, "--query", "accessToken", "-o", "tsv"])

export function parseEnv(text) {
  const out = {}
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf("=")
    if (eq < 1 || line.trimStart().startsWith("#")) continue
    let value = line.slice(eq + 1).trim()
    // Strip one layer of surrounding quotes, the common .env convention.
    if (value.length > 1 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1)
    }
    out[line.slice(0, eq).trim()] = value
  }
  return out
}

// --public publishes the listing, --dev-version <x.y.z> versions the private copy, --pat takes the
// token from .env in place of Azure CLI's, and --check reads the Marketplace entry in place of a
// publish. --entra names the default. Every other argument goes to tfx.
export function parsePublishArgs(args) {
  const at = args.indexOf("--dev-version")
  const devVersion = at < 0 ? null : (args[at + 1] ?? "")
  if (devVersion !== null && !/^\d+\.\d+\.\d+$/.test(devVersion)) {
    return { ok: false, error: "--dev-version needs a version such as 1.1.1" }
  }
  const own = new Set(["--public", "--entra", "--pat", "--check"])
  const extra = args.filter((arg, i) => !own.has(arg) && (at < 0 || (i !== at && i !== at + 1)))
  const wantsPublic = args.includes("--public")
  const check = args.includes("--check")
  if (wantsPublic && devVersion !== null) {
    return { ok: false, error: "--dev-version is for the private copy, and the listing takes its version from vss-extension.json." }
  }
  const pat = args.includes("--pat")
  if (pat && args.includes("--entra")) {
    return { ok: false, error: "--pat and --entra name different tokens, so pass one of them." }
  }
  if (check && extra.length > 0) {
    return { ok: false, error: "--check publishes nothing, so it takes no tfx arguments." }
  }
  return { ok: true, wantsPublic, devVersion, entra: !pat, check, extra }
}

export function patFromEnv(env) {
  if (env.PLANOVERVIEW_PUBLISH_PAT) return { token: env.PLANOVERVIEW_PUBLISH_PAT }
  if (env.PLANOVERVIEW_DEV_PAT) {
    return {
      token: env.PLANOVERVIEW_DEV_PAT,
      warning: "WARN: falling back to PLANOVERVIEW_DEV_PAT, which is broadly scoped. Mint a Marketplace-publish-only PAT as PLANOVERVIEW_PUBLISH_PAT, or publish without --pat.",
    }
  }
  return { error: "No PLANOVERVIEW_PUBLISH_PAT or PLANOVERVIEW_DEV_PAT in .env (see .env.example). Or publish without --pat, which takes a token from Azure CLI." }
}

// The environment Azure CLI runs in: the Azure CLI profile that .env names, such as one where a
// service principal is signed in, or else the shell's own.
export function azEnvironment(dotEnv, processEnv) {
  const dir = dotEnv.PLANOVERVIEW_AZURE_CONFIG_DIR
  return dir ? { ...processEnv, AZURE_CONFIG_DIR: dir } : { ...processEnv }
}

// Reads what `az account get-access-token` returned. An error never repeats Azure CLI's output, which
// may hold a token.
export function tokenFromAz(run) {
  const stderr = run.stderr ?? ""
  // cmd.exe says "is not recognized" with exit 1 or 9009, and a POSIX shell says "not found" with 127.
  const missing = /\baz\b.*(is not recognized|not found)/i.test(stderr)
  if (run.error?.code === "ENOENT" || run.status === 9009 || run.status === 127 || missing) {
    return { error: "Azure CLI is not installed, so there is no Microsoft Entra token. Install it and sign in with az login, or pass --pat for the token in .env, then run this again." }
  }
  if (run.status !== 0) {
    const first = (stderr.split(/\r?\n/).find((line) => line.trim() !== "") ?? "").trim()
    if (/az login/i.test(stderr)) {
      return { error: `Azure CLI is not signed in, so it says: ${first} Sign in the account that publishes, in the profile PLANOVERVIEW_AZURE_CONFIG_DIR names if .env sets one, then run this again.` }
    }
    return { error: `Azure CLI gave no token (exit ${run.status ?? "none"}): ${first}` }
  }
  const token = (run.stdout ?? "").trim()
  if (token === "" || /\s/.test(token)) return { error: "Azure CLI did not print one token." }
  return { token }
}

// tfx sends either token, personal or Microsoft Entra, as Basic auth under the name OAuth.
export function tfxArgs({ check, wantsPublic, devVersion, publisher, listingId, token, extra }) {
  const auth = ["--no-prompt", "--auth-type", "pat", "--token", token]
  if (check) {
    return ["extension", "show", "--publisher", publisher, "--extension-id", wantsPublic ? listingId : DEV_ID, ...auth]
  }
  const override = wantsPublic ? [] : ["--override", JSON.stringify({ public: false, id: DEV_ID, name: DEV_NAME, ...(devVersion ? { version: devVersion } : {}) })]
  return ["extension", "publish", "--manifest-globs", "vss-extension.json", "--output-path", "out", ...auth, ...extra, ...override]
}
