/** Small validators for rows coming back from the database: fail loudly on a shape we don't expect. */

export class DataShapeError extends Error {
  constructor(message: string) {
    super(`Unexpected data from the server: ${message}`);
    this.name = 'DataShapeError';
  }
}

export type Obj = Record<string, unknown>;

export function obj(value: unknown, what: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new DataShapeError(`${what} is not an object`);
  }
  return value as Obj;
}

export function arr(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new DataShapeError(`${what} is not a list`);
  return value;
}

export function str(o: Obj, key: string): string {
  const value = o[key];
  if (typeof value !== 'string') throw new DataShapeError(`${key} is not text`);
  return value;
}

export function strOrNull(o: Obj, key: string): string | null {
  const value = o[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new DataShapeError(`${key} is not text`);
  return value;
}

export function num(o: Obj, key: string): number {
  const value = o[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new DataShapeError(`${key} is not a number`);
  return value;
}

export function bool(o: Obj, key: string): boolean {
  const value = o[key];
  if (typeof value !== 'boolean') throw new DataShapeError(`${key} is not true/false`);
  return value;
}

export function oneOf<T extends string>(o: Obj, key: string, values: readonly T[]): T {
  const value = str(o, key);
  if (!(values as readonly string[]).includes(value)) throw new DataShapeError(`${key} has unknown value "${value}"`);
  return value as T;
}

/** An embedded one-to-one relation may come back as an object, a one-item list, or nothing. */
export function embeddedOne(value: unknown, what: string): Obj | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.length > 0 ? obj(value[0], what) : null;
  return obj(value, what);
}
