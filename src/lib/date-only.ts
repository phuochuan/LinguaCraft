/**
 * Encode a local calendar day as UTC midnight for Prisma fields backed by
 * PostgreSQL DATE. This avoids shifting the day backwards in UTC+ timezones.
 */
export function toDateOnly(date = new Date()): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}
