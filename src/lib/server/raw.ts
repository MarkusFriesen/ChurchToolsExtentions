/** Reads values out of raw ChurchTools answers, whose shape is never relied upon. */

export type Raw = Record<string, unknown>;

export const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
export const asArray = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
export const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
