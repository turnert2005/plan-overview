// The publish script's choices, read without tfx or Azure CLI: its arguments, where its token comes from,
// and the tfx command it runs.
import { describe, expect, it } from "vitest"
import {
  AZ_TOKEN_ARGS,
  azEnvironment,
  DEV_ID,
  DEV_NAME,
  parseEnv,
  parsePublishArgs,
  patFromEnv,
  tfxArgs,
  tokenFromAz,
} from "../scripts/publish-lib.mjs"

// Invented, and shaped unlike any real token, so no secret scan stops on it.
const token = "sample.entra.token-for-tests"

describe("the publish arguments", () => {
  it("publish the private copy by default, with a token from Azure CLI", () => {
    expect(parsePublishArgs([])).toEqual({ ok: true, wantsPublic: false, devVersion: null, entra: true, check: false, extra: [] })
  })

  it("publish the listing only with --public", () => {
    expect(parsePublishArgs(["--public"])).toMatchObject({ ok: true, wantsPublic: true })
  })

  it("give the private copy its own version with --dev-version", () => {
    expect(parsePublishArgs(["--dev-version", "2.4.1"])).toMatchObject({ ok: true, devVersion: "2.4.1", extra: [] })
  })

  it("refuse a --dev-version that is not a version", () => {
    expect(parsePublishArgs(["--dev-version", "next"])).toEqual({ ok: false, error: "--dev-version needs a version such as 1.1.1" })
    expect(parsePublishArgs(["--dev-version"])).toMatchObject({ ok: false })
  })

  it("refuse --dev-version with --public, since the listing takes its version from the manifest", () => {
    expect(parsePublishArgs(["--public", "--dev-version", "2.4.1"])).toMatchObject({ ok: false })
  })

  it("take the token from .env only with --pat", () => {
    expect(parsePublishArgs(["--pat"])).toMatchObject({ ok: true, entra: false, extra: [] })
  })

  it("still take --entra, which names the default", () => {
    expect(parsePublishArgs(["--entra"])).toMatchObject({ ok: true, entra: true, extra: [] })
  })

  it("refuse --pat with --entra, since each names a different token", () => {
    expect(parsePublishArgs(["--pat", "--entra"])).toEqual({ ok: false, error: "--pat and --entra name different tokens, so pass one of them." })
  })

  it("read the Marketplace entry in place of a publish with --check", () => {
    expect(parsePublishArgs(["--check"])).toMatchObject({ ok: true, entra: true, check: true, extra: [] })
    expect(parsePublishArgs(["--pat", "--check"])).toMatchObject({ ok: true, entra: false, check: true, extra: [] })
  })

  it("refuse tfx arguments with --check, since nothing is published", () => {
    expect(parsePublishArgs(["--check", "--share-with", "sandbox"])).toMatchObject({ ok: false })
  })

  it("pass any other argument to tfx", () => {
    expect(parsePublishArgs(["--share-with", "sandbox", "--pat"])).toMatchObject({ ok: true, entra: false, extra: ["--share-with", "sandbox"] })
  })
})

describe("the token from .env, under --pat", () => {
  it("reads the publish token, with one layer of quotes taken off", () => {
    const env = parseEnv('# comment\r\nPLANOVERVIEW_PUBLISH_PAT="abc"\r\nOTHER=1\r\n')
    expect(patFromEnv(env)).toEqual({ token: "abc" })
  })

  it("falls back to the sandbox token with a warning", () => {
    const got = patFromEnv(parseEnv("PLANOVERVIEW_DEV_PAT=def\n"))
    expect(got.token).toBe("def")
    expect(got.warning).toMatch(/PLANOVERVIEW_DEV_PAT/)
    expect(got.warning).toMatch(/without --pat/)
  })

  it("names both ways to publish when .env holds no token", () => {
    const got = patFromEnv({})
    expect(got.token).toBeUndefined()
    expect(got.error).toMatch(/\.env\.example/)
    expect(got.error).toMatch(/without --pat/)
  })
})

describe("the token from Azure CLI", () => {
  it("asks for a token for Azure DevOps, as Microsoft's page on Azure CLI tokens gives it", () => {
    expect([...AZ_TOKEN_ARGS]).toEqual([
      "account",
      "get-access-token",
      "--resource",
      "499b84ac-1321-427f-aa17-267ca6975798",
      "--query",
      "accessToken",
      "-o",
      "tsv",
    ])
  })

  it("takes the one line Azure CLI prints", () => {
    expect(tokenFromAz({ status: 0, stdout: `${token}\r\n`, stderr: "" })).toEqual({ token })
  })

  it("says Azure CLI is missing when the shell cannot find it", () => {
    for (const run of [
      { status: 9009, stdout: "", stderr: "'az' is not recognized as an internal or external command" },
      // What cmd.exe gave through Node on Windows 11, with exit 1.
      { status: 1, stdout: "", stderr: "'az' is not recognized as an internal or external command,\r\noperable program or batch file.\r\n" },
      { status: 127, stdout: "", stderr: "az: command not found" },
      { status: null, error: { code: "ENOENT" } },
    ]) {
      const got = tokenFromAz(run)
      expect(got.token).toBeUndefined()
      expect(got.error).toMatch(/not installed/)
      expect(got.error).toMatch(/--pat/)
    }
  })

  it("says to sign in when Azure CLI has no account, in Azure CLI's own words too", () => {
    const got = tokenFromAz({ status: 1, stdout: "", stderr: "ERROR: Please run 'az login' to setup account.\n" })
    expect(got.error).toMatch(/not signed in/)
    expect(got.error).toContain("ERROR: Please run 'az login' to setup account.")
    expect(got.error).toMatch(/PLANOVERVIEW_AZURE_CONFIG_DIR/)
  })

  it("keeps Azure CLI's words when it asks for a sign-in of another kind", () => {
    const line = "ERROR: AADSTS50076: Run 'az login --tenant x --scope y' to sign in with MFA."
    expect(tokenFromAz({ status: 1, stdout: "", stderr: `${line}\n` }).error).toContain(line)
  })

  it("gives Azure CLI's first error line for any other failure", () => {
    const got = tokenFromAz({ status: 1, stdout: "", stderr: "ERROR: AADSTS50076: more is needed.\nTrace: 1\n" })
    expect(got.error).toMatch(/exit 1/)
    expect(got.error).toMatch(/AADSTS50076/)
    expect(got.error).not.toMatch(/Trace/)
  })

  it("refuses output that is not one token, and never repeats that output", () => {
    for (const stdout of ["", "  \n", `${token}\nsecond line`]) {
      const got = tokenFromAz({ status: 0, stdout, stderr: "" })
      expect(got.token).toBeUndefined()
      expect(got.error).toMatch(/one token/)
      expect(got.error).not.toContain(token)
    }
  })
})

describe("the Azure CLI profile", () => {
  it("signs Azure CLI in from the profile that .env names, such as a service principal's", () => {
    expect(azEnvironment({ PLANOVERVIEW_AZURE_CONFIG_DIR: "C:\\keys\\az" }, { PATH: "bin" })).toEqual({ PATH: "bin", AZURE_CONFIG_DIR: "C:\\keys\\az" })
  })

  it("keeps the shell's own profile when .env names none", () => {
    expect(azEnvironment({}, { PATH: "bin", AZURE_CONFIG_DIR: "own" })).toEqual({ PATH: "bin", AZURE_CONFIG_DIR: "own" })
  })
})

describe("the tfx command", () => {
  const base = { publisher: "scott-turner", listingId: "plan-overview", token, extra: [] as string[] }

  it("publishes the private copy under its own id and name, with the token after --token", () => {
    expect(tfxArgs({ ...base, check: false, wantsPublic: false, devVersion: null, extra: ["--share-with", "sandbox"] })).toEqual([
      "extension",
      "publish",
      "--manifest-globs",
      "vss-extension.json",
      "--output-path",
      "out",
      "--no-prompt",
      "--auth-type",
      "pat",
      "--token",
      token,
      "--share-with",
      "sandbox",
      "--override",
      JSON.stringify({ public: false, id: DEV_ID, name: DEV_NAME }),
    ])
  })

  it("gives the private copy its own version when asked", () => {
    const args = tfxArgs({ ...base, check: false, wantsPublic: false, devVersion: "2.4.1" })
    expect(JSON.parse(args[args.length - 1])).toEqual({ public: false, id: "plan-overview-dev", name: "Test Plan Overview Dev", version: "2.4.1" })
  })

  it("publishes the listing with no override", () => {
    const args = tfxArgs({ ...base, check: false, wantsPublic: true, devVersion: null })
    expect(args.slice(0, 2)).toEqual(["extension", "publish"])
    expect(args).not.toContain("--override")
  })

  it("reads the private copy's Marketplace entry for --check, with no publish", () => {
    expect(tfxArgs({ ...base, check: true, wantsPublic: false, devVersion: null })).toEqual([
      "extension",
      "show",
      "--publisher",
      "scott-turner",
      "--extension-id",
      "plan-overview-dev",
      "--no-prompt",
      "--auth-type",
      "pat",
      "--token",
      token,
    ])
  })

  it("reads the listing's entry for --check with --public", () => {
    const args = tfxArgs({ ...base, check: true, wantsPublic: true, devVersion: null })
    expect(args.slice(0, 6)).toEqual(["extension", "show", "--publisher", "scott-turner", "--extension-id", "plan-overview"])
  })
})
