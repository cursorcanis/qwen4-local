/**
 * =============================================================================
 *  decorators.ts — Adding behaviour to classes without editing them
 * =============================================================================
 *
 *  BEGINNER EXPLANATION
 *  -------------------
 *  A decorator is a function you attach to a class or method with `@name`.
 *  When the class is defined, TypeScript calls that function and lets it
 *  inspect or REPLACE the thing it decorates.
 *
 *      class Cart {
 *        @logged
 *        total() { ... }
 *      }
 *
 *  Here `logged` receives `total`'s property descriptor and swaps in a wrapper
 *  that logs every call. The body of `total` never changes. This is how
 *  frameworks such as NestJS (@Controller, @Get), Angular (@Component) and
 *  TypeORM (@Entity, @Column) attach behaviour to plain classes.
 *
 *  This file uses the "experimental" (legacy) decorator syntax, switched on by
 *  `experimentalDecorators` in tsconfig.json, because that is what those
 *  frameworks still use. TypeScript 5 also supports the newer TC39 standard
 *  decorators, which have a slightly different function signature.
 *
 *  We cover:
 *    - A class decorator           -> @sealed
 *    - A method decorator          -> @logged
 *    - A stateful method decorator -> @memoize
 *    - A decorator FACTORY         -> @deprecated("message")
 * =============================================================================
 */

/* -----------------------------------------------------------------------------
 * A shared log, so the demo in index.ts can show what the decorators did.
 * In a real app this would be your logger (pino, winston, console...).
 * ------------------------------------------------------------------------- */
export const decoratorLog: string[] = [];

const record = (line: string): void => {
  decoratorLog.push(line);
};

/** Turn arguments into a short readable string for log lines and cache keys. */
const describeArgs = (args: readonly unknown[]): string =>
  args.map((arg) => JSON.stringify(arg)).join(", ");

/* -----------------------------------------------------------------------------
 * 1. CLASS DECORATOR — @sealed
 *
 * A class decorator receives the class constructor itself. `Object.seal`
 * stops anyone adding or deleting properties on the class or its prototype
 * at runtime (monkey-patching), which is a common source of hard-to-find bugs.
 *
 * The generic `T extends abstract new (...args: never[]) => unknown` means
 * "any class". Returning T keeps the decorated class's exact type.
 * ------------------------------------------------------------------------- */
export function sealed<T extends abstract new (...args: never[]) => unknown>(constructor: T): T {
  Object.seal(constructor);
  Object.seal(constructor.prototype);
  record(`[sealed] ${constructor.name} can no longer be monkey-patched`);
  return constructor;
}

/* -----------------------------------------------------------------------------
 * 2. METHOD DECORATOR — @logged
 *
 * A method decorator receives three arguments:
 *   - target:      the class prototype (unused here, hence the `_` prefix,
 *                  which tells `noUnusedParameters` that's deliberate)
 *   - propertyKey: the method's name
 *   - descriptor:  the property descriptor; `descriptor.value` IS the method
 *
 * We save the original method, replace it with a wrapper, and call the
 * original from inside. Using a `function` (not an arrow function) matters:
 * it gives the wrapper its own `this`, which we forward with `.apply`.
 * ------------------------------------------------------------------------- */
export function logged(
  _target: object,
  propertyKey: string,
  descriptor: PropertyDescriptor,
): PropertyDescriptor {
  const original = descriptor.value as (...args: unknown[]) => unknown;

  descriptor.value = function (this: unknown, ...args: unknown[]): unknown {
    const result = original.apply(this, args);
    record(`[logged] ${propertyKey}(${describeArgs(args)}) -> ${JSON.stringify(result)}`);
    return result;
  };

  return descriptor;
}

/* -----------------------------------------------------------------------------
 * 3. STATEFUL METHOD DECORATOR — @memoize
 *
 * Caches a method's result per argument list, so expensive work runs once.
 *
 * The cache is a WeakMap keyed by the instance (`this`). That way every object
 * gets its own cache, and when an instance is garbage-collected, its cache
 * goes with it. A plain Map would keep every instance alive forever: a leak.
 * ------------------------------------------------------------------------- */
export function memoize(
  _target: object,
  propertyKey: string,
  descriptor: PropertyDescriptor,
): PropertyDescriptor {
  const original = descriptor.value as (...args: unknown[]) => unknown;
  const caches = new WeakMap<object, Map<string, unknown>>();

  descriptor.value = function (this: object, ...args: unknown[]): unknown {
    let cache = caches.get(this);
    if (cache === undefined) {
      cache = new Map();
      caches.set(this, cache);
    }

    const key = describeArgs(args);
    if (cache.has(key)) {
      record(`[memoize] ${propertyKey}(${key}) served from cache`);
      return cache.get(key);
    }

    const result = original.apply(this, args);
    cache.set(key, result);
    return result;
  };

  return descriptor;
}

/* -----------------------------------------------------------------------------
 * 4. DECORATOR FACTORY — @deprecated("use X instead")
 *
 * When a decorator needs configuration, write a function that RETURNS a
 * decorator. `@deprecated("...")` calls the factory first, and TypeScript then
 * applies the decorator it returns. The message is captured in a closure.
 *
 * The warning fires only on the first call, so logs don't get flooded.
 * ------------------------------------------------------------------------- */
export function deprecated(message: string) {
  return function (
    _target: object,
    propertyKey: string,
    descriptor: PropertyDescriptor,
  ): PropertyDescriptor {
    const original = descriptor.value as (...args: unknown[]) => unknown;
    let warned = false;

    descriptor.value = function (this: unknown, ...args: unknown[]): unknown {
      if (!warned) {
        record(`[deprecated] ${propertyKey}() is deprecated: ${message}`);
        warned = true;
      }
      return original.apply(this, args);
    };

    return descriptor;
  };
}

/* -----------------------------------------------------------------------------
 * A small class that uses all four decorators together.
 *
 * Read the class body on its own and it is plain business logic. The
 * cross-cutting concerns (logging, caching, deprecation, sealing) live in
 * the decorators above, which is the whole point of the pattern.
 * ------------------------------------------------------------------------- */
@sealed
export class PriceCalculator {
  constructor(private readonly taxRate: number) {}

  /** Price including tax, rounded to cents. */
  @logged
  withTax(net: number): number {
    return Math.round(net * (1 + this.taxRate) * 100) / 100;
  }

  /** Pretend this is expensive: sums every price in a range of quantities. */
  @memoize
  bulkTotal(unitPrice: number, quantity: number): number {
    let total = 0;
    for (let i = 0; i < quantity; i++) total += unitPrice;
    return Math.round(total * 100) / 100;
  }

  /** Old API kept for compatibility; it forwards to the new method. */
  @deprecated("use withTax() instead")
  grossPrice(net: number): number {
    return this.withTax(net);
  }
}
