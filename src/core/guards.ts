/**
 * =============================================================================
 *  guards.ts — Validating data at runtime
 * =============================================================================
 *
 *  BEGINNER EXPLANATION
 *  -------------------
 *  Here's the crucial limitation of TypeScript: types are ERASED when compiled.
 *  This code:
 *
 *      const user: User = JSON.parse(someString);
 *
 *  ...compiles happily, but `JSON.parse` returns `any`, so TypeScript believed
 *  you without checking. If the API actually returned `{ "id": 42 }`, nothing
 *  complains — until your code crashes at runtime.
 *
 *  So we need a SECOND layer of validation that runs in real JavaScript, at the
 *  boundary where untrusted data enters our program (HTTP requests, JSON files,
 *  localStorage, environment variables).
 *
 *  A "type guard" is just a function that returns `boolean` but is annotated
 *  with a type predicate (`x is User`). When it returns true, TypeScript narrows
 *  the variable inside that branch. We get runtime safety AND compile-time types.
 *
 *  Libraries like Zod and Valibot automate exactly this pattern — we hand-roll
 *  one here so you can see how they work internally.
 * =============================================================================
 */

import type { User, UserId, EmailAddress } from "../types/domain.js";
import { createEmail, createUserId } from "../types/domain.js";
import { err, ok, type Result } from "./result.js";

/* -----------------------------------------------------------------------------
 * A minimal schema interface.
 *
 * This mirrors how Zod works: you describe the SHAPE of your data once, then
 * reuse that description to validate anything matching it. Notice `parse` takes
 * `unknown` — deliberately untyped input, because we don't trust it yet.
 * ------------------------------------------------------------------------- */
export interface Schema<T> {
  parse(input: unknown): Result<T, string>;
}

/** Collects every problem found, rather than stopping at the first one. */
class ValidationErrors extends Error {
  constructor(readonly issues: readonly string[]) {
    super(`Validation failed with ${issues.length} issue(s):\n- ${issues.join("\n- ")}`);
    this.name = "ValidationErrors";
  }
}

/* -----------------------------------------------------------------------------
 * Primitive type guards.
 *
 * Each uses `typeof` (for primitives) or `instanceof` (for objects/classes).
 * The `value is string` annotation is the important part: it's what lets
 * TypeScript narrow after we call these.
 * ------------------------------------------------------------------------- */
export const isString = (value: unknown): value is string => typeof value === "string";

export const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * `instanceof` only works for real classes. Plain JSON objects are NOT
 * instances of anything, so we check the prototype chain manually.
 */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/* -----------------------------------------------------------------------------
 * A hand-rolled object schema — the heart of this file.
 *
 * It takes a map of "field name -> validator function" and produces a Schema.
 * This is composition: small validators combine into bigger ones, which is how
 * Zod's `.object({ ... })` works under the hood.
 * ------------------------------------------------------------------------- */
type FieldValidators = Record<string, (value: unknown) => Result<unknown, string>>;

export const objectSchema = <T extends Record<string, unknown>>(
  validators: { [K in keyof T]: (value: unknown) => Result<T[K], string> },
): Schema<T> => ({
  parse(input: unknown): Result<T, string> {
    if (!isPlainObject(input)) {
      return err("expected a plain object");
    }

    const issues: string[] = [];
    const output = {} as Record<string, unknown>;

    // Iterate over the declared fields and validate each one.
    for (const [key, validate] of Object.entries(validators)) {
      const result = validate(input[key]);

      if (result.ok) {
        output[key] = result.value;
      } else {
        issues.push(`${key}: ${result.error}`);
      }
    }

    // Report ALL failures at once — much better UX than one error per request.
    if (issues.length > 0) {
      return err(new ValidationErrors(issues).message);
    }

    return ok(output as T);
  },
});

/* -----------------------------------------------------------------------------
 * Reusable field validators. Each returns a Result, so they compose cleanly.
 * ------------------------------------------------------------------------- */
const requireString = (value: unknown): Result<string, string> => {
  if (!isString(value) || value.trim() === "") {
    return err("expected a non-empty string");
  }
  return ok(value);
};

const requireEmail = (value: unknown): Result<EmailAddress, string> => {
  const asString = requireString(value);
  if (!asString.ok) return asString;
  // Reuse the branded smart constructor from domain.ts; convert its throw into a Result.
  try {
    return ok(createEmail(asString.value));
  } catch (cause) {
    return err(cause instanceof Error ? cause.message : "invalid email");
  }
};

const requireRole = (value: unknown): Result<User["role"], string> => {
  const allowed: readonly User["role"][] = ["admin", "editor", "viewer"];
  if (!isString(value) || !allowed.includes(value as User["role"])) {
    return err(`expected one of: ${allowed.join(", ")}`);
  }
  return ok(value as User["role"]);
};

/* -----------------------------------------------------------------------------
 * The actual user schema, assembled from the pieces above.
 *
 * Note `User["role"]` — that's an INDEXED ACCESS TYPE: it asks TypeScript "what
 * is the type of User's role property?" If we later add a new role to the union,
 * this validator keeps working without edits. Types stay in sync automatically.
 * ------------------------------------------------------------------------- */
export const userSchema = objectSchema<{
  id: UserId;
  email: EmailAddress;
  name: string;
  role: User["role"];
}>({
  id: (value) => {
    const s = requireString(value);
    return s.ok ? ok(createUserId(s.value)) : s;
  },
  email: requireEmail,
  name: requireString,
  role: requireRole,
});

/* -----------------------------------------------------------------------------
 * The classic use case: narrowing `unknown` from JSON.parse.
 *
 * Without this, you'd write `(data as User).email` and pray. With it, the
 * compiler forces you to handle malformed input before touching any field.
 * ------------------------------------------------------------------------- */
export const parseUserJson = (raw: string): Result<User, string> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return err("malformed JSON");
  }

  const validated = userSchema.parse(parsed);
  if (!validated.ok) return validated;

  // Attach a Date, which isn't part of the wire format.
  return ok({ ...validated.value, createdAt: new Date() });
};