// Publish the extension via tfx. Extra arguments go to tfx, as --share-with <org> for a private test.
//
// A publish is private unless --public is given: the manifest says Public for the listing, so this
// script adds the override {"public": false}, which tfx applies after the manifest and which removes
// the Public flag. A galleryFlags override cannot do that, because tfx adds it to the manifest's list.
//
// A private copy goes out under its own id, plan-overview-dev, named Test Plan Overview Dev. The listing's
// id is public, so a private publish under it would reach every organization that installed it.
// --dev-version <x.y.z> gives the private copy its own version, so it can be republished to recheck a
// fix while the listing keeps the version in vss-extension.json.
//
// The token comes from .env, or with --entra from Azure CLI: a Microsoft Entra token for the account
// signed in with az login, which lasts about an hour, so each run takes a fresh one. --check reads the
// Marketplace entry with that token in place of a publish, which proves the token and changes nothing.
//
// The token is passed to a directly spawned node process (no shell), so it does not enter shell
// history or cmd.exe parsing; like any CLI argument it remains visible to local process enumeration
// while tfx runs. Azure CLI runs through the shell, which Windows needs for az.cmd, on a fixed command
// that holds no token.
import { existsSync, readFileSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import { AZ_TOKEN_ARGS, DEV_ID, parseEnv, parsePublishArgs, patFromEnv, tfxArgs, tokenFromAz } from "./publish-lib.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")

function fail(message) {
  console.error(message)
  process.exit(1)
}

const options = parsePublishArgs(process.argv.slice(2))
if (!options.ok) fail(options.error)

let got
if (options.entra) {
  const run = spawnSync(["az", ...AZ_TOKEN_ARGS].join(" "), { shell: true, encoding: "utf8", windowsHide: true, timeout: 120000 })
  got = tokenFromAz(run)
  if (got.token) console.log("Using a Microsoft Entra token from Azure CLI, which lasts about an hour.")
} else {
  const envPath = join(root, ".env")
  got = existsSync(envPath) ? patFromEnv(parseEnv(readFileSync(envPath, "utf8"))) : patFromEnv({})
}
if (!got.token) fail(got.error)
if (got.warning) console.warn(got.warning)

const manifest = JSON.parse(readFileSync(join(root, "vss-extension.json"), "utf8"))
const target = `${manifest.publisher}.${options.wantsPublic ? manifest.id : DEV_ID}`
if (options.check) {
  console.log(`Reading ${target} from the Marketplace with this token. Nothing is published.`)
} else if (options.wantsPublic) {
  console.warn("Publishing the PUBLIC listing.")
} else {
  console.log(`Publishing the private copy ${DEV_ID}${options.devVersion ? ` as ${options.devVersion}` : ""}. Pass --public for the public listing.`)
}

// Resolve the tfx entry point robustly; fall back to the known internal path.
let tfxEntry
try {
  const require = createRequire(import.meta.url)
  const pkgPath = require.resolve("tfx-cli/package.json", { paths: [root] })
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"))
  const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.tfx
  tfxEntry = join(dirname(pkgPath), bin)
} catch {
  tfxEntry = join(root, "node_modules", "tfx-cli", "_build", "tfx-cli.js")
}
if (!existsSync(tfxEntry)) fail(`tfx entry not found at ${tfxEntry}; run npm install`)

const args = tfxArgs({ ...options, publisher: manifest.publisher, listingId: manifest.id, token: got.token })
const result = spawnSync(process.execPath, [tfxEntry, ...args], { cwd: root, stdio: ["ignore", "inherit", "inherit"], shell: false })
process.exit(result.status ?? 1)
