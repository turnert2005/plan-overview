// Reading errors from Azure DevOps (src/errors.ts). The shapes, status codes, error types and texts
// below are what the extension's data storage returned in the sandbox organization on 2026-12-04.

import { describe, expect, it } from "vitest"

import { isConflict, isDenied, isMissing, messageOf, readFailureWords, writeFailureWords } from "../src/errors"

// What the SDK's REST client throws: an Error carrying the status and the server's error.
function restError(status: number, typeKey: string, message: string): Error {
  return Object.assign(new Error(message), { status, serverError: { typeKey, message } })
}

// The same error after it crosses from the Azure DevOps frame into the page: its fields survive, its
// class does not, so it is a plain object.
function hostError(status: number, typeKey: string, message: string): Record<string, unknown> {
  return { name: "Error", message, stack: "", status, responseText: "", serverError: { typeKey, message } }
}

const NO_COLLECTION = '%error="1660002";%:The collection does not exist\r\n%error="1660002";%:The collection does not exist'
const NO_DOCUMENT = "TF1590005: Document with id 22 does not exist in collection plan-settings for Default/Current."
const EXISTS = '%error="1660000";%:The document already exists'
const STALE = '%error="1660003";%:The document version does not match\r\n%error="1660003";%:The document version does not match'

describe("a document that is not saved yet", () => {
  it("is missing when its collection was never written, as a plain object from the host frame", () => {
    expect(isMissing(hostError(404, "DocumentCollectionDoesNotExistException", NO_COLLECTION))).toBe(true)
  })

  it("is missing when its collection exists but the document does not", () => {
    expect(isMissing(hostError(404, "DocumentDoesNotExistException", NO_DOCUMENT))).toBe(true)
    expect(isMissing(restError(404, "DocumentDoesNotExistException", NO_DOCUMENT))).toBe(true)
  })

  it("is missing on a 404 or on the text alone, when the error carries nothing else", () => {
    expect(isMissing({ status: 404 })).toBe(true)
    expect(isMissing(new Error(NO_DOCUMENT))).toBe(true)
  })

  it("is not a conflict", () => {
    expect(isConflict(hostError(404, "DocumentCollectionDoesNotExistException", NO_COLLECTION))).toBe(false)
  })
})

describe("a save that lost a race", () => {
  it("is a conflict when the document was saved with an older version, which answers 400", () => {
    expect(isConflict(hostError(400, "InvalidDocumentVersionException", STALE))).toBe(true)
    expect(isConflict(restError(400, "InvalidDocumentVersionException", STALE))).toBe(true)
  })

  it("is a conflict when someone else created the document first", () => {
    expect(isConflict(hostError(400, "DocumentExistsException", EXISTS))).toBe(true)
  })

  it("is a conflict on a 409 or a 412, or on the text alone", () => {
    expect(isConflict({ status: 409 })).toBe(true)
    expect(isConflict({ status: 412 })).toBe(true)
    expect(isConflict(new Error("The document version does not match"))).toBe(true)
  })

  it("is not missing, although its text says the version does not match", () => {
    expect(isMissing(hostError(400, "InvalidDocumentVersionException", STALE))).toBe(false)
  })
})

describe("other failures", () => {
  it("are neither missing nor a conflict", () => {
    for (const error of [hostError(401, "", "Unauthorized"), restError(500, "", "Internal error"), new Error("Azure DevOps did not answer within 15 seconds."), "offline", null, undefined]) {
      expect(isMissing(error)).toBe(false)
      expect(isConflict(error)).toBe(false)
    }
  })

  it("do not count as missing for any other 400", () => {
    expect(isMissing(hostError(400, "InvalidDocumentException", "The document is not valid"))).toBe(false)
  })
})

describe("a read the account may not make", () => {
  it("is denied by its status, its error type or its text", () => {
    expect(isDenied(hostError(401, "", "Unauthorized"))).toBe(true)
    expect(isDenied(restError(403, "", "Forbidden"))).toBe(true)
    expect(isDenied(restError(400, "UnauthorizedRequestException", "Request was refused"))).toBe(true)
    expect(isDenied(new Error("TF400813: The user is not authorized to access this resource."))).toBe(true)
    expect(isDenied(new Error("You do not have permission to view test plans."))).toBe(true)
  })

  it("is not denied for a missing document, a conflict, a server error or a timeout", () => {
    for (const error of [hostError(404, "DocumentDoesNotExistException", "The document does not exist"), restError(409, "", "Conflict"), restError(500, "", "Internal error"), new Error("Azure DevOps has not answered for 60 seconds."), null]) {
      expect(isDenied(error)).toBe(false)
    }
  })
})

describe("the words for a failed read of the plan", () => {
  it("says what to ask for when the account may not read the plan", () => {
    expect(readFailureWords(restError(403, "", "Forbidden"), "the plan")).toBe(
      "Test Plan Overview could not read the plan, because your account does not have permission to read all of it. Ask a project administrator for access to Test Plans in this project.",
    )
  })

  it("says what Azure DevOps said otherwise, as a sentence", () => {
    expect(readFailureWords(new Error("Azure DevOps has not answered for 60 seconds."), "the plan again")).toBe("Test Plan Overview could not read the plan again: Azure DevOps has not answered for 60 seconds.")
    expect(readFailureWords(restError(500, "", "Internal error"), "the plan you chose")).toBe("Test Plan Overview could not read the plan you chose: Internal error.")
  })
})

describe("the words for an export that failed", () => {
  it("names the file the page could not write and why, as a sentence", () => {
    expect(writeFailureWords(new Error("A table needs at least one column"), "the Word report")).toBe("Test Plan Overview could not write the Word report: A table needs at least one column.")
    expect(writeFailureWords(new Error("A workbook needs at least one sheet."), "the Excel workbook")).toBe("Test Plan Overview could not write the Excel workbook: A workbook needs at least one sheet.")
  })
})

describe("the message", () => {
  it("reads the message of an Error, of a plain object from the host frame and of a string", () => {
    expect(messageOf(new Error("Azure DevOps did not answer within 15 seconds."))).toBe("Azure DevOps did not answer within 15 seconds.")
    expect(messageOf(hostError(401, "", "Unauthorized"))).toBe("Unauthorized")
    expect(messageOf("offline")).toBe("offline")
  })

  it("drops the storage's error code markers and its repeated line", () => {
    expect(messageOf(hostError(400, "InvalidDocumentVersionException", STALE))).toBe("The document version does not match")
    expect(messageOf(hostError(404, "DocumentCollectionDoesNotExistException", NO_COLLECTION))).toBe("The collection does not exist")
  })

  it("falls back to the server's message, then to a sentence that says no reason was given", () => {
    expect(messageOf({ serverError: { message: "The document is not valid" } })).toBe("The document is not valid")
    expect(messageOf({})).toBe("No reason was given.")
    expect(messageOf(null)).toBe("No reason was given.")
    expect(messageOf(new Error(""))).toBe("No reason was given.")
  })
})
