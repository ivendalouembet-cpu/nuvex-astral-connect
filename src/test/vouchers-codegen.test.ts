import { describe, it, expect } from 'vitest';
import {
  generateVoucherCode,
  isWellFormedVoucherCode,
  generateVoucherSecret,
  hashSecret,
  SECRET_LEN,
} from '@/features/vouchers/codegen';

describe('vouchers/codegen', () => {
  it('génère des codes bien formés et uniques', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const code = generateVoucherCode('NXC');
      expect(code.startsWith('NXC-')).toBe(true);
      expect(isWellFormedVoucherCode(code)).toBe(true);
      codes.add(code);
    }
    expect(codes.size).toBe(500);
  });

  it('nettoie le préfixe (majuscules, alphanumérique seulement)', () => {
    const code = generateVoucherCode('hôtel-wifi!');
    expect(code.startsWith('HTELWIFI-')).toBe(true);
  });

  it('fonctionne sans préfixe', () => {
    const code = generateVoucherCode('');
    expect(code.includes('-')).toBe(false);
    expect(isWellFormedVoucherCode(code)).toBe(true);
  });

  it('rejette un code altéré (caractère de contrôle invalide)', () => {
    const code = generateVoucherCode('NXC');
    const body = code.split('-')[1]!;
    const tampered = `NXC-${body.slice(0, -1)}${body.at(-1) === '2' ? '3' : '2'}`;
    expect(isWellFormedVoucherCode(tampered)).toBe(false);
  });

  it('rejette une entrée vide ou mal formée', () => {
    expect(isWellFormedVoucherCode('')).toBe(false);
    expect(isWellFormedVoucherCode('NXC-')).toBe(false);
    expect(isWellFormedVoucherCode('not a code!!')).toBe(false);
  });

  it('génère des secrets de la bonne longueur, jamais identiques', () => {
    const a = generateVoucherSecret();
    const b = generateVoucherSecret();
    expect(a.length).toBe(SECRET_LEN);
    expect(a).not.toBe(b);
  });

  it('hash de secret : déterministe, stable, sensible à la casse normalisée', async () => {
    const secret = generateVoucherSecret();
    const h1 = await hashSecret(secret);
    const h2 = await hashSecret(secret);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    const other = await hashSecret(generateVoucherSecret());
    expect(other).not.toBe(h1);
  });
});
