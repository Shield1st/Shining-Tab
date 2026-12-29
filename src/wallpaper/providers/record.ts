/** Canonical object guard for provider payloads (fields stay `unknown` until checked). */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
