// The types of publish-lib.mjs, for the tests.

export declare const DEV_ID: string
export declare const DEV_NAME: string
export declare const AZURE_DEVOPS_RESOURCE: string
export declare const AZ_TOKEN_ARGS: readonly string[]

export declare function parseEnv(text: string): Record<string, string>

export type PublishArgs =
  | { ok: true; wantsPublic: boolean; devVersion: string | null; entra: boolean; check: boolean; extra: string[] }
  | { ok: false; error: string }
export declare function parsePublishArgs(args: readonly string[]): PublishArgs

export type TokenResult = { token: string; warning?: string; error?: undefined } | { error: string; token?: undefined; warning?: undefined }
export declare function patFromEnv(env: Record<string, string>): TokenResult

export declare function azEnvironment(dotEnv: Record<string, string>, processEnv: Record<string, string | undefined>): Record<string, string | undefined>

export interface AzRun {
  status: number | null
  stdout?: string | null
  stderr?: string | null
  error?: { code?: string } | null
}
export declare function tokenFromAz(run: AzRun): TokenResult

export interface TfxPlan {
  check: boolean
  wantsPublic: boolean
  devVersion: string | null
  publisher: string
  listingId: string
  token: string
  extra: readonly string[]
}
export declare function tfxArgs(plan: TfxPlan): string[]
