// Génération sécurisée des codes et secrets de voucher (norme Nuvex ASTRAL) :
// Base32 sans caractères ambigus (I/O/0/1 exclus), tirage cryptographique
// (crypto.getRandomValues), caractère de contrôle modulo 31 contre les fautes de
// frappe/lecture. Le secret n'est JAMAIS stocké en clair — seul son hash SHA-256 l'est.
export const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 symboles (2^5), sans I/O/0/1

function getCrypto(): Crypto {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') return crypto;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('node:crypto').webcrypto as Crypto;
}

function randomChars(len: number): string {
  const bytes = new Uint8Array(len);
  getCrypto().getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]!).join('');
}

function checksum(body: string): string {
  let acc = 0;
  for (const ch of body) acc = (acc * 32 + ALPHABET.indexOf(ch)) % 31;
  return ALPHABET[acc % ALPHABET.length]!;
}

export const DEFAULT_CODE_BODY_LEN = 10;
export const SECRET_LEN = 14;

/** Code public du voucher : PREFIX-XXXXXXXXXXC (imprimable, à gratter/révéler). */
export function generateVoucherCode(prefix: string, bodyLen = DEFAULT_CODE_BODY_LEN): string {
  const cleanPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const body = randomChars(bodyLen);
  const code = `${body}${checksum(body)}`;
  return cleanPrefix ? `${cleanPrefix}-${code}` : code;
}

/** Vérifie la forme et le caractère de contrôle d'un code (ne vérifie pas son existence en base). */
export function isWellFormedVoucherCode(code: string): boolean {
  const raw = code.trim().toUpperCase();
  const body = raw.includes('-') ? raw.slice(raw.indexOf('-') + 1) : raw;
  const m = /^([2-9A-HJ-NP-Z]+)([2-9A-HJ-NP-Z])$/.exec(body);
  if (!m || m[1]!.length < 1) return false;
  return checksum(m[1]!) === m[2];
}

/** Secret associé au voucher — affiché/exporté une seule fois à la création, jamais stocké en clair. */
export function generateVoucherSecret(): string {
  return randomChars(SECRET_LEN);
}

/** Hash SHA-256 (hex) d'un secret, pour stockage et comparaison — jamais le secret lui-même. */
export async function hashSecret(secret: string): Promise<string> {
  const data = new TextEncoder().encode(secret);
  const digest = await getCrypto().subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
