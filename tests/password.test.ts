import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../functions/utils/password';

describe('password utility (PBKDF2-HMAC-SHA256 Web Crypto)', () => {
  it('genera hash con formato pbkdf2_sha256 y verifica correctamente clave válida e inválida', async () => {
    const plain = 'ClaveInstitucional2026!';
    const stored = await hashPassword(plain);

    expect(stored).toMatch(/^pbkdf2_sha256\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(await verifyPassword(plain, stored)).toBe(true);
    expect(await verifyPassword('ClaveIncorrecta999', stored)).toBe(false);
    expect(await verifyPassword('', stored)).toBe(false);
  });

  it('genera salts distintos para la misma contraseña', async () => {
    const h1 = await hashPassword('MismaClave2026!');
    const h2 = await hashPassword('MismaClave2026!');
    expect(h1).not.toBe(h2);
  });

  it('rechaza hashes malformados o algoritmos no soportados sin lanzar excepciones', async () => {
    expect(await verifyPassword('abc', '')).toBe(false);
    expect(await verifyPassword('abc', 'bcrypt$10$salt$hash')).toBe(false);
    expect(await verifyPassword('abc', 'pbkdf2_sha256$100$zzzz$hash')).toBe(false);
    expect(await verifyPassword('abc', 'pbkdf2_sha256$100000$abcd')).toBe(false);
  });
});
