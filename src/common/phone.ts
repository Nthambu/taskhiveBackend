/**
 * Normalises a Kenyan mobile number to the 2547XXXXXXXX / 2541XXXXXXXX format
 * used by M-Pesa. Returns null if the number is not a valid Kenyan mobile.
 */
export function normalizeKenyanPhone(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '');
  const match = digits.match(/^(?:\+?254|0)?([17]\d{8})$/);
  return match ? `254${match[1]}` : null;
}
