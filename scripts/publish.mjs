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
// The PAT is read from .env and passed to a directly spawned node process (no shell), so it does not
// enter shell history or cmd.exe parsing; like any CLI argument it remains visible to local process
// enumeration while tfx runs.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq < 1 || line.trimStart().startsWith("#")) continue;
    let value = line.slice(eq + 1).trim();
    // Strip one layer of surrounding quotes, the common .env convention.
    if (value.length > 1 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1);
    }
    out[line.slice(0, eq).trim()] = value;
  }
  return out;
}

const env = parseEnv(readFileSync(join(root, ".env"), "utf8"));
const token = env.PLANOVERVIEW_PUBLISH_PAT || env.PLANOVERVIEW_DEV_PAT;
if (!token) {
  console.error("No PLANOVERVIEW_PUBLISH_PAT or PLANOVERVIEW_DEV_PAT in .env (see .env.example)");
  process.exit(1);
}
if (!env.PLANOVERVIEW_PUBLISH_PAT) {
  console.warn("WARN: falling back to PLANOVERVIEW_DEV_PAT, which is broadly scoped. Mint a Marketplace-publish-only PAT as PLANOVERVIEW_PUBLISH_PAT.");
}

const args = process.argv.slice(2);
const wantsPublic = args.includes("--public");
const at = args.indexOf("--dev-version");
const devVersion = at < 0 ? null : args[at + 1];
if (at >= 0 && !/^\d+\.\d+\.\d+$/.test(devVersion ?? "")) {
  console.error("--dev-version needs a version such as 1.1.1");
  process.exit(1);
}
const extra = args.filter((arg, i) => arg !== "--public" && (at < 0 || (i !== at && i !== at + 1)));
if (wantsPublic) {
  if (devVersion) {
    console.error("--dev-version is for the private copy; the listing takes its version from vss-extension.json.");
    process.exit(1);
  }
  console.warn("Publishing the PUBLIC listing.");
} else {
  extra.push("--override", JSON.stringify({ public: false, id: "plan-overview-dev", name: "Test Plan Overview Dev", ...(devVersion ? { version: devVersion } : {}) }));
  console.log(`Publishing the private copy plan-overview-dev${devVersion ? ` as ${devVersion}` : ""}. Pass --public for the public listing.`);
}

// Resolve the tfx entry point robustly; fall back to the known internal path.
let tfxEntry;
try {
  const require = createRequire(import.meta.url);
  const pkgPath = require.resolve("tfx-cli/package.json", { paths: [root] });
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.tfx;
  tfxEntry = join(dirname(pkgPath), bin);
} catch {
  tfxEntry = join(root, "node_modules", "tfx-cli", "_build", "tfx-cli.js");
}
if (!existsSync(tfxEntry)) {
  console.error(`tfx entry not found at ${tfxEntry}; run npm install`);
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  [tfxEntry, "extension", "publish", "--manifest-globs", "vss-extension.json", "--output-path", "out", "--no-prompt", "--auth-type", "pat", "--token", token, ...extra],
  { cwd: root, stdio: ["ignore", "inherit", "inherit"], shell: false }
);
process.exit(result.status ?? 1);
