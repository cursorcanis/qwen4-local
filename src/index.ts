/**
 * =============================================================================
 *  index.ts — The entry point: a guided tour that runs every module
 * =============================================================================
 *
 *  BEGINNER EXPLANATION
 *  -------------------
 *  Run this with `npm run dev`. Each numbered section below exercises one
 *  file from the project and prints what happened, so you can read the code
 *  and its output side by side.
 *
 *    1. core/result.ts         -> error handling without try/catch
 *    2. core/guards.ts         -> validating untrusted data at runtime
 *    3. types/domain.ts        -> branded types, unions, template literals
 *    4. generics + async/await -> a reusable, type-safe in-memory repository
 *    5. patterns/decorators.ts -> adding behaviour to classes with @decorators
 *
 *  A note on imports: with `"module": "NodeNext"`, relative imports must end
 *  in `.js`, even though the files on disk are `.ts`. TypeScript resolves
 *  `./core/result.js` to `./core/result.ts` while compiling, and the emitted
 *  JavaScript then points at the real `.js` file in `dist/`.
 * =============================================================================
 */

import { err, fromThrowable, getOrElse, map, mapError, ok, unwrapOr, type Result } from "./core/result.js";
import { parseUserJson } from "./core/guards.js";
import {
  appConfig,
  createEmail,
  createUserId,
  KNOWN_ROUTES,
  portNumber,
  sendWelcomeEmail,
  type Post,
  type ResourceOf,
  type Route,
  type User,
  type UserId,
} from "./types/domain.js";
import { decoratorLog, PriceCalculator } from "./patterns/decorators.js";

/** Print a section heading so the output is easy to scan. */
const section = (title: string): void => {
  console.log(`\n=== ${title} ${"=".repeat(Math.max(0, 60 - title.length))}`);
};

/** Render any Result as one readable line. */
const show = <T, E>(label: string, result: Result<T, E>): void => {
  const text = result.ok ? `ok    ${JSON.stringify(result.value)}` : `error ${String(result.error)}`;
  console.log(`${label.padEnd(28)} ${text}`);
};

/* -----------------------------------------------------------------------------
 * 1. RESULT TYPES
 * ------------------------------------------------------------------------- */
section("1. Result types (core/result.ts)");

// `fromThrowable` turns JSON.parse's exceptions into a value we must inspect.
const goodJson = fromThrowable((): unknown => JSON.parse('{"answer": 42}'));
const badJson = fromThrowable((): unknown => JSON.parse("{not json"));
show("parse valid JSON", goodJson);
show("parse invalid JSON", mapError(badJson, (e) => e.message));

// `map` only runs on success; failures pass through untouched.
const doubled = map(ok(21), (n) => n * 2);
const stillFailed = map(err("no number") as Result<number, string>, (n) => n * 2);
show("map over ok(21)", doubled);
show("map over an error", stillFailed);

// Two ways to leave Result-land with a plain value.
console.log(`${"unwrapOr fallback".padEnd(28)} ${unwrapOr(stillFailed, 0)}`);
console.log(`${"getOrElse recovery".padEnd(28)} ${getOrElse(stillFailed, (e) => e.length)}`);

/* -----------------------------------------------------------------------------
 * 2. RUNTIME VALIDATION
 * ------------------------------------------------------------------------- */
section("2. Runtime validation (core/guards.ts)");

const inputs: readonly [label: string, raw: string][] = [
  ["valid user", '{"id":"usr_1","email":"ada@example.com","name":"Ada","role":"admin"}'],
  ["several bad fields", '{"id":"","email":"not-an-email","name":"Bob","role":"owner"}'],
  ["not even JSON", "<html>oops</html>"],
];

for (const [label, raw] of inputs) {
  // `parsed` is Result<User, string>: we can't touch `.value` until we check `.ok`.
  const parsed = parseUserJson(raw);
  if (parsed.ok) {
    console.log(`${label.padEnd(28)} ok    ${parsed.value.name} <${parsed.value.email}> (${parsed.value.role})`);
  } else {
    console.log(`${label.padEnd(28)} error ${parsed.error.replaceAll("\n", "\n" + " ".repeat(35))}`);
  }
}

/* -----------------------------------------------------------------------------
 * 3. THE TYPE SYSTEM AT WORK
 * ------------------------------------------------------------------------- */
section("3. Domain types (types/domain.ts)");

// Branded types: only an EmailAddress may be passed here, not any string.
const email = createEmail("grace@example.com");
console.log(sendWelcomeEmail(email));
// sendWelcomeEmail("grace@example.com");  <- compile error: string is not EmailAddress
// sendWelcomeEmail(createUserId("usr_2")); <- compile error: UserId is not EmailAddress

/**
 * Exhaustiveness checking: if a new `kind` is ever added to Post, the call to
 * `assertNever` stops compiling, because `post` would no longer be `never`
 * there. The compiler points you at every switch you forgot to update.
 */
const assertNever = (value: never): never => {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
};

const describePost = (post: Post): string => {
  switch (post.kind) {
    case "draft":
      return `"${post.title}" is a draft (${post.body.length} chars)`;
    case "published":
      // `slug` and `publishedAt` exist only on PublishedPost; narrowing makes them available.
      return `"${post.title}" was published ${post.publishedAt.toISOString().slice(0, 10)} at /${post.slug}`;
    default:
      return assertNever(post);
  }
};

const posts: readonly Post[] = [
  { kind: "draft", title: "Why types matter", body: "Work in progress..." },
  {
    kind: "published",
    title: "Hello, TypeScript",
    body: "First post!",
    publishedAt: new Date("2026-01-15T12:00:00Z"),
    slug: "hello-typescript",
  },
];
for (const post of posts) console.log(describePost(post));

// Template literal types: `route` can only be one of the 12 valid Route strings.
const resourceOf = <R extends Route>(route: R): ResourceOf<R> =>
  route.slice(route.indexOf("/") + 1) as ResourceOf<R>;
for (const route of KNOWN_ROUTES) console.log(`route "${route}" targets resource "${resourceOf(route)}"`);

// `satisfies` kept the exact types, so appConfig.features is a readonly tuple.
console.log(`server: http://${appConfig.host}:${portNumber}  features: ${appConfig.features.join(", ")}`);

/* -----------------------------------------------------------------------------
 * 4. GENERICS + ASYNC/AWAIT
 *
 * `Repository<T>` works for any entity with an `id: UserId`, thanks to the
 * generic CONSTRAINT `T extends { readonly id: UserId }`. Methods return
 * Promises to mimic a real database, and failures come back as Results.
 * ------------------------------------------------------------------------- */
section("4. Generics + async/await");

class Repository<T extends { readonly id: UserId }> {
  private readonly items = new Map<UserId, T>();

  async save(item: T): Promise<T> {
    await delay(5); // pretend this is a network round-trip
    this.items.set(item.id, item);
    return item;
  }

  async findById(id: UserId): Promise<Result<T, string>> {
    await delay(5);
    const found = this.items.get(id);
    return found === undefined ? err(`no record with id ${id}`) : ok(found);
  }

  async findWhere(predicate: (item: T) => boolean): Promise<readonly T[]> {
    await delay(5);
    return [...this.items.values()].filter(predicate);
  }
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const users = new Repository<User>();
const seed: readonly Pick<User, "name" | "role">[] = [
  { name: "Ada", role: "admin" },
  { name: "Linus", role: "editor" },
  { name: "Grace", role: "viewer" },
];

// Promise.all runs the saves concurrently instead of one after another.
await Promise.all(
  seed.map(({ name, role }, index) =>
    users.save({
      id: createUserId(`usr_${index + 1}`),
      email: createEmail(`${name.toLowerCase()}@example.com`),
      name,
      role,
      createdAt: new Date(),
    }),
  ),
);

show("findById(usr_2)", map(await users.findById(createUserId("usr_2")), (u) => u.name));
show("findById(usr_99)", await users.findById(createUserId("usr_99")));
const staff = await users.findWhere((u) => u.role !== "viewer");
console.log(`${"staff (non-viewers)".padEnd(28)} ${staff.map((u) => u.name).join(", ")}`);

/* -----------------------------------------------------------------------------
 * 5. DECORATORS
 * ------------------------------------------------------------------------- */
section("5. Decorators (patterns/decorators.ts)");

const calculator = new PriceCalculator(0.2);
calculator.withTax(10);
calculator.bulkTotal(2.5, 1000);
calculator.bulkTotal(2.5, 1000); // second call is served from the cache
calculator.grossPrice(50);
calculator.grossPrice(60); // the deprecation warning only fires once

// @sealed means new properties can't be bolted onto the class at runtime.
const patched = Reflect.set(PriceCalculator.prototype, "hack", () => "monkey-patched");
decoratorLog.push(`[sealed] adding PriceCalculator.prototype.hack succeeded? ${patched}`);

for (const line of decoratorLog) console.log(line);

console.log("\nDone. Open the files in src/ to see how each section works.");
