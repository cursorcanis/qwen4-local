/**
 * =============================================================================
 *  domain.ts — The advanced TypeScript type system
 * =============================================================================
 *
 *  BEGINNER EXPLANATION
 *  -------------------
 *  This file is a tour of the features that make TypeScript powerful. None of
 *  this code runs at runtime — it all disappears when compiled to JavaScript.
 *  That's what "type system" means: a layer that exists only while you write
 *  code, checking your work, then vanishing.
 *
 *  We'll cover:
 *    - Branded (opaque) types      -> stop mixing up similar strings/numbers
 *    - Generics                     -> reusable, type-safe building blocks
 *    - Conditional & infer          -> types computed from other types
 *    - Mapped types                 -> transform every key of a type
 *    - Template literal types       -> types built from string patterns
 *    - `satisfies`                  -> validate without widening (TS 4.9+)
 * =============================================================================
 */

/* ============================================================================
 * 1. BRANDED / OPAQUE TYPES
 * ============================================================================
 *
 * THE PROBLEM: JavaScript has no "email" type — an email is just a string.
 * So this compiles fine, which is a bug waiting to happen:
 *
 *    function sendEmail(to: string) {}
 *    const userId = "usr_123";
 *    sendEmail(userId);   // Oops! Sent an ID where an email was expected.
 *
 * THE FIX: add a invisible "brand" property. Now `UserId` and `EmailAddress`
 * are structurally different types, even though both are strings underneath.
 *
 * The trick is the intersection (`&`) with `{ readonly [Brand]: typeof brand }`.
 * You never actually create that property at runtime — it's a compile-time
 * fiction we use to make the type system smarter.
 * ------------------------------------------------------------------------- */
declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type UserId = Brand<string, "UserId">;
export type EmailAddress = Brand<string, "EmailAddress">;
export type PositiveInt = Brand<number, "PositiveInt">;

/**
 * A "smart constructor": the only sanctioned way to create a branded value.
 *
 * `as` is a TYPE ASSERTION — it tells TypeScript "trust me, I know better."
 * We use it here deliberately, inside one small function, so that the rest of
 * the codebase gets full safety without repeating casts everywhere.
 */
export const createUserId = (raw: string): UserId => raw as UserId;
export const createEmail = (raw: string): EmailAddress => {
  if (!raw.includes("@")) throw new Error(`Not an email: ${raw}`);
  return raw as EmailAddress;
};

/** Note the parameter type: only `EmailAddress` is accepted, not any string. */
export const sendWelcomeEmail = (to: EmailAddress): string =>
  `[mail] Welcome! Sending to ${to}`;

/* ============================================================================
 * 2. CONDITIONAL TYPES + `infer`
 * ============================================================================
 *
 * A conditional type is TypeScript's version of a ternary operator, but for
 * types:   T extends U ? X : Y
 *
 * `infer` declares a variable to be filled in by the compiler during matching.
 * It's how you "extract" a type from inside another type.
 *
 * Below we write our own version of the built-in `ReturnType<T>` utility.
 * Reading it: "if T is a function that returns something, give me that
 * something; otherwise fall back to never."
 * ------------------------------------------------------------------------- */
export type MyReturnType<T> = T extends (...args: any[]) => infer R ? R : never;

/** Extract the element type of an array or tuple. Same idea as `Awaited`/`T[]`.
 *  "If T is an array whose elements are U, give me U." */
export type ElementOf<T> = T extends readonly (infer U)[] ? U : never;

/** Unwrap a Promise to get what it resolves to. This IS the built-in `Awaited`. */
export type MyAwaited<T> = T extends Promise<infer U> ? MyAwaited<U> : T;

/* ============================================================================
 * 3. MAPPED TYPES — transform every property of an existing type
 * ============================================================================
 *
 * `[K in keyof T]` means "for each key K that exists on type T".
 * This is how you build a new type by rewriting an old one, property by property.
 *
 * The built-in utilities `Partial`, `Required`, `Readonly`, and `Pick` are all
 * written exactly like this. We're reimplementing them to show the machinery.
 * ------------------------------------------------------------------------- */

/** Make every property optional: `{ a: 1 }` -> `{ a?: 1 }` */
export type MyPartial<T> = { [K in keyof T]?: T[K] };

/** Make every property readonly. */
export type MyReadonly<T> = {
  readonly [K in keyof T]: T[K];
};

/** Strip `Promise` off a function's return type — useful for mocking async APIs. */
export type SyncVersion<T extends (...args: any[]) => any> = (
  ...args: Parameters<T>
) => MyAwaited<ReturnType<T>>;

/* ============================================================================
 * 4. TEMPLATE LITERAL TYPES — types computed from strings
 * ============================================================================
 *
 * You can build a type out of a string pattern, including unions.
 * Here `Route` becomes one of exactly twelve possible strings, derived from the
 * union of methods and resources. TypeScript will reject any other spelling.
 * ------------------------------------------------------------------------- */
type HttpVerb = "GET" | "POST" | "PUT" | "DELETE";
type Resource = "users" | "posts" | "comments";

export type Route = `${HttpVerb} /${Resource}`;
// Equivalent to: "GET /users" | "GET /posts" | ... (12 total)

/** Extract just the resource name out of a route string, using pattern matching. */
export type ResourceOf<T extends Route> = T extends `${string} /${infer R}` ? R : never;

/* ============================================================================
 * 5. THE DOMAIN MODEL — realistic interfaces for our app
 * ============================================================================
 *
 * `readonly` on properties signals intent: these objects are treated as
 * immutable once created. Combined with the Result type in core/result.ts,
 * this gives us a functional, predictable data layer.
 * ------------------------------------------------------------------------- */
export interface User {
  readonly id: UserId;
  readonly email: EmailAddress;
  readonly name: string;
  readonly role: Role;
  readonly createdAt: Date;
}

/**
 * A UNION type: a value is exactly one of these strings.
 *
 * This is far better than using loose strings like "admin" | "Admin" | "ADMIN",
 * because the compiler catches typos. It's also the foundation of the
 * discriminated unions used throughout (see core/result.ts and index.ts).
 */
export type Role = "admin" | "editor" | "viewer";

/** A Post whose `status` field discriminates between draft and published. */
export interface DraftPost {
  readonly kind: "draft";
  readonly title: string;
  readonly body: string;
}

export interface PublishedPost {
  readonly kind: "published";
  readonly title: string;
  readonly body: string;
  readonly publishedAt: Date;
  /** Only exists on published posts — note the `readonly` and required-ness. */
  readonly slug: string;
}

/** The union of both shapes. TypeScript narrows via the shared `kind` field. */
export type Post = DraftPost | PublishedPost;

/* ============================================================================
 * 6. `satisfies` — validate a value against a type WITHOUT widening it
 * ============================================================================
 *
 * THE PROBLEM with plain annotations:
 *
 *    const config: Record<string, string> = { port: "3000" };
 *    config.port.toUpperCase();  // ERROR! TypeScript forgot `.port` was a string.
 *
 * By annotating the whole object as `Record<string, string>`, we threw away
 * the specific key information. `satisfies` (TypeScript 4.9+) checks the value
 * matches the type but PRESERVES the precise inferred type of each property.
 *
 * This is the modern idiom for config objects, route tables, and theme tokens.
 * ------------------------------------------------------------------------- */
export const appConfig = {
  port: "3000",
  host: "localhost",
  features: ["auth", "search"] as const,
} satisfies Record<string, string | readonly string[]>;

// Because `satisfies` preserved the narrow type, this now works:
export const portNumber = Number.parseInt(appConfig.port, 10); // appConfig.port is `string`

/** Demonstrates that the template-literal Route type is actually enforced. */
export const KNOWN_ROUTES: readonly Route[] = ["GET /users", "POST /posts"];

/** Example of a mapped-type utility in action (compile-time only). */
export type UserPreview = MyPartial<MyReadonly<User>>;