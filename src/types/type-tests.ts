/**
 * =============================================================================
 *  type-tests.ts — Tests that run in the COMPILER, not at runtime
 * =============================================================================
 *
 *  BEGINNER EXPLANATION
 *  -------------------
 *  The utility types in domain.ts produce no JavaScript, so a normal test
 *  runner can't check them. Instead we ask the compiler: `Equal<A, B>` is
 *  `true` only when A and B are exactly the same type, and `Expect<T>` only
 *  accepts `true`. If any line below is wrong, `npm run typecheck` fails.
 *
 *  This is the same technique libraries like type-fest and ts-toolbelt use.
 * =============================================================================
 */

import type {
  ElementOf,
  EmailAddress,
  MyAwaited,
  MyPartial,
  MyReadonly,
  MyReturnType,
  ResourceOf,
  Route,
  SyncVersion,
  UserId,
} from "./domain.js";

/** `true` when X and Y are identical types (the standard "strict equality" trick). */
type Equal<X, Y> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2 ? true : false;

/** Only compiles when T is `true`. */
type Expect<T extends true> = T;

/** Only compiles when T is `false`. */
type ExpectFalse<T extends false> = T;

type Sample = { a: number; b: string };

export type TypeTests = [
  // Conditional types + infer
  Expect<Equal<MyReturnType<() => string>, string>>,
  Expect<Equal<MyReturnType<string>, never>>,
  Expect<Equal<ElementOf<readonly ["x", "y"]>, "x" | "y">>,
  Expect<Equal<MyAwaited<Promise<Promise<number>>>, number>>,

  // Mapped types
  Expect<Equal<MyPartial<Sample>, { a?: number; b?: string }>>,
  Expect<Equal<MyReadonly<Sample>, { readonly a: number; readonly b: string }>>,
  Expect<Equal<SyncVersion<(id: string) => Promise<boolean>>, (id: string) => boolean>>,

  // Template literal types
  Expect<Equal<ResourceOf<"GET /users">, "users">>,
  Expect<Equal<Extract<Route, `DELETE ${string}`>, "DELETE /users" | "DELETE /posts" | "DELETE /comments">>,

  // Branded types stay distinct even though both are strings underneath
  ExpectFalse<Equal<UserId, EmailAddress>>,
  ExpectFalse<UserId extends EmailAddress ? true : false>,
];
