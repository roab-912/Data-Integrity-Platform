/** UUID v4 format regex (case-insensitive). */
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns true if the string is a valid UUID v4 format. */
export function isValidUUID(value: string): boolean {
  return UUID_REGEX.test(value);
}
