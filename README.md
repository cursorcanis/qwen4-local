# TypeScript Feature Showcase

A small, runnable tour of the TypeScript features you'll use most, with beginner-friendly comments in every file.

The code was generated with the Qwen4 LLM, running locally on a ThinkPad.

## Run it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

`npm run dev` prints one section per topic, so you can read each file next to its output.

| Script              | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `npm run dev`       | Run the tour straight from TypeScript (via `tsx`)   |
| `npm run typecheck` | Type-check everything, including the type tests     |
| `npm run build`     | Compile to JavaScript in `dist/`                    |
| `npm run clean`     | Delete `dist/`                                      |

## What's inside

| File                          | Topic                                                                                           |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/core/result.ts`          | Result types: error handling without `try`/`catch`, using discriminated unions                   |
| `src/core/guards.ts`          | Runtime validation of untrusted data with type guards and a tiny Zod-style schema               |
| `src/types/domain.ts`         | Branded types, conditional types and `infer`, mapped types, template literal types, `satisfies` |
| `src/types/type-tests.ts`     | Compile-time tests for the utility types in `domain.ts`                                         |
| `src/patterns/decorators.ts`  | Class and method decorators, plus a decorator factory                                           |
| `src/index.ts`                | Entry point: runs every module, and shows generics, async/await and exhaustive `switch` checks  |

## Compiler settings

`tsconfig.json` turns on `strict` plus extra checks such as `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Each option has a comment explaining what it catches.
