/**
 * =============================================================================
 *  result.ts — "Result types": error handling without try/catch
 * =============================================================================
 *
 *  BEGINNER EXPLANATION
 *  -------------------
 *  In JavaScript, when a function might fail you usually do one of two things:
 *    1. throw an error (and hope the caller remembers to catch it), or
 *    2. return `null` (and hope the caller checks for null).
 *
 *  Both are easy to forget about. TypeScript can't force you to check either.
 *
 *  A "Result" type fixes this. Instead of throwing, a function returns ONE OF:
 *    - { ok: true,  value: ... }   -> success
 *    - { ok: false, error: ... }   -> failure
 *
 *  Because `ok` is a literal type (`true` or `false`, not just "boolean"),
 *  TypeScript can narrow the union for you. So after you check `if (r.ok)`,
 *  inside that branch TypeScript KNOWS `value` exists, and in the else branch
 *  it KNOWS only `error` exists. No casting, no guessing.
 *
 *  This pattern is called a "discriminated union" — the `ok` field is the
 *  "discriminant" that lets TypeScript tell the two cases apart.
 *
 *  Libraries like neverthrow, effect, and Rust's Result all work this way.
 * =============================================================================
 */

/* -----------------------------------------------------------------------------
 * The two possible shapes of a Result.
 *
 * `readonly` means: once created, these properties cannot be reassigned.
 * This prevents accidental mutation later in the code.
 * ------------------------------------------------------------------------- */

/** A successful result carrying a value of type T. */
export interface Ok<T> {
  readonly ok: true;
  readonly value: T;
}

/** A failed result carrying an error of type E (defaults to Error). */
export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

/* -----------------------------------------------------------------------------
 * The union itself.
 *
 * `Result<T, E>` is GENERIC — T and E are "type parameters", placeholders that
 * get filled in by whoever uses it. So:
 *
 *    Result<User>        -> Ok holds a User, Err holds an Error
 *    Result<User[], string> -> Ok holds User[], Err holds a plain string
 *
 * The `= Error` part is a DEFAULT type argument: if you only pass one type,
 * the second one defaults to Error. Same idea as default function parameters.
 * ------------------------------------------------------------------------- */
export type Result<T, E = Error> = Ok<T> | Err<E>;

/* -----------------------------------------------------------------------------
 * Constructor helpers.
 *
 * These are just tiny functions that build the right object shape. The return
 * type is written out explicitly so callers get full type inference.
 * ------------------------------------------------------------------------- */

/** Wrap a successful value: `return ok(42)` */
export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

/** Wrap a failure: `return err(new Error("nope"))` */
export function err<E>(error: E): Err<E> {
  return { ok: false, error };
}

/* -----------------------------------------------------------------------------
 * Type guards.
 *
 * A "type predicate" is the syntax `x is Foo` in a return type. It tells
 * TypeScript: "when this function returns true, narrow x to Foo inside that
 * branch." This is how we teach the compiler about our own custom types.
 * ------------------------------------------------------------------------- */
export const isSuccess = <T, E>(result: Result<T, E>): result is Ok<T> => result.ok === true;

export const isFailure = <T, E>(result: Result<T, E>): result is Err<E> => result.ok === false;

/* -----------------------------------------------------------------------------
 * `map` — transform the success value, leave failures untouched.
 *
 * Notice how we never have to "unwrap" manually. We check `.ok`, and in each
 * branch TypeScript has already narrowed the type for us. This is the payoff of
 * discriminated unions: the compiler enforces that you handle both cases.
 * ------------------------------------------------------------------------- */
export function map<T, U, E>(result: Result<T, E>, fn: (value: T) => U): Result<U, E> {
  if (result.ok === false) {
    // Narrowed to Err<E>: `error` is guaranteed to exist here.
    return result;
  }
  // Narrowed to Ok<T>: `value` is guaranteed to exist here.
  return ok(fn(result.value));
}

/** Transform the error value, leaving successes untouched. */
export function mapError<T, E, F>(result: Result<T, E>, fn: (error: E) => F): Result<T, F> {
  if (result.ok === true) {
    return result;
  }
  return err(fn(result.error));
}

/* -----------------------------------------------------------------------------
 * `unwrapOr` / `getOrElse` — pull a value out with a fallback.
 *
 * The callback version (`getOrElse`) is lazy: the function only runs if there
 * was actually an error. That matters when computing the fallback is expensive.
 * ------------------------------------------------------------------------- */
export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return result.ok ? result.value : fallback;
}

export function getOrElse<T, E>(result: Result<T, E>, recover: (error: E) => T): T {
  return result.ok ? result.value : recover(result.error);
}

/* -----------------------------------------------------------------------------
 * `fromThrowable` — bridge the old world (throw/catch) into the new one.
 *
 * This is the practical glue you'll use most: wrap a function that throws, and
 * get back a Result instead. Note the `unknown` type on the caught value — in
 * modern TypeScript, `catch (e)` gives you `unknown`, NOT `Error`, because
 * someone could throw literally anything (`throw "a string"`). So we must
 * narrow before using it.
 * ------------------------------------------------------------------------- */
export function fromThrowable<T>(fn: () => T): Result<T, Error> {
  try {
    return ok(fn());
  } catch (cause) {
    // `cause` is `unknown`. Convert safely instead of blindly casting to Error.
    const error = cause instanceof Error ? cause : new Error(String(cause));
    return err(error);
  }
}