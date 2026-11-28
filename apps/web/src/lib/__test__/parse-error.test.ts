/// <reference types="bun" />

import { expect, test } from "bun:test";

import { ApiError } from "../api-error";
import { extractTranslationKeys } from "../parse-error";

test("extracts localized image errors from Elysia validation responses", () => {
  expect(
    extractTranslationKeys(
      new ApiError(new Response(null, { status: 422 }), {
        code: "validationFailed",
        message: "api.error.unknown",
        errors: [{ path: "image", message: 't:["vali.image.invalidContent"]' }],
      }),
    ),
  ).toEqual(["vali.image.invalidContent"]);
});

test("ignores unmarked framework validation messages", () => {
  expect(
    extractTranslationKeys(
      new ApiError(new Response(null, { status: 422 }), {
        errors: [{ message: "Invalid file" }],
      }),
    ),
  ).toEqual(["api.error.unknown"]);
});
