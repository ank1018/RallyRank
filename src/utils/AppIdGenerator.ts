/**
 * Generates a short unique app ID for display (e.g. ABC12).
 * Align with Android AppIdGenerator so IDs are compatible.
 */
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateAppId(): string {
  let id = '';
  const random = (max: number) => Math.floor(Math.random() * max);
  for (let i = 0; i < 5; i++) {
    id += CHARS[random(CHARS.length)];
  }
  return id;
}
