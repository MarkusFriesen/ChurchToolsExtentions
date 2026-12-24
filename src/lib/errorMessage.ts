/** The text of a caught error, for the user. */
export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));
