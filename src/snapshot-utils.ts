import { isPlainObject } from "dewixjs";

/**
 * Structural equality helper for plain JSON-like Core snapshots (objects, arrays,
 * Dates, RegExps, and primitives).
 */
export function areValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  ) {
    return false;
  }
  if (a instanceof Date || b instanceof Date) {
    return (
      a instanceof Date &&
      b instanceof Date &&
      Object.is(a.getTime(), b.getTime())
    );
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return (
      a instanceof RegExp &&
      b instanceof RegExp &&
      a.source === b.source &&
      a.flags === b.flags
    );
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => areValuesEqual(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) {
    return false;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      areValuesEqual(a[key], b[key])
  );
}

/**
 * Reuses unchanged nested references from `prev` when reconciling a freshly
 * cloned Core snapshot `next`, so nested selectors avoid spurious identity changes.
 */
export function reconcileSnapshot<T>(prev: T, next: T): T {
  if (Object.is(prev, next) || areValuesEqual(prev, next)) {
    return prev;
  }
  if (
    prev === null ||
    next === null ||
    typeof prev !== "object" ||
    typeof next !== "object"
  ) {
    return next;
  }
  if (Array.isArray(prev) && Array.isArray(next)) {
    return next.map((item, index) =>
      index < prev.length ? reconcileSnapshot(prev[index], item) : item
    ) as unknown as T;
  }
  if (isPlainObject(prev) && isPlainObject(next)) {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(next)) {
      result[key] = Object.prototype.hasOwnProperty.call(prev, key)
        ? reconcileSnapshot(prev[key], next[key])
        : next[key];
    }
    return result as T;
  }
  return next;
}
