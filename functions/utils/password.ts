// =============================================================================
// UTILIDAD CRIPTOGRÁFICA DE CONTRASEÑAS COMPATIBLE CON CLOUDFLARE WORKERS
// PBKDF2-HMAC-SHA256 vía Web Crypto API (crypto.subtle), sin dependencias Node
// Formato almacenado: pbkdf2_sha256$<iteraciones>$<salt_hex>$<hash_hex>
// =============================================================================

const ALGORITMO_PREFIX = 'pbkdf2_sha256';
const ITERACIONES_DEFECTO = 100_000;
const SALT_BYTES = 16;
const DERIVED_KEY_BITS = 256; // 32 bytes

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivarPbkdf2(
  plain: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(plain),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const saltCopy = new Uint8Array(salt);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltCopy,
      iterations,
    },
    keyMaterial,
    DERIVED_KEY_BITS
  );

  return new Uint8Array(derivedBits);
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const derived = await derivarPbkdf2(plain, salt, ITERACIONES_DEFECTO);
  return `${ALGORITMO_PREFIX}$${ITERACIONES_DEFECTO}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (!plain || !stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 4) return false;

  const [prefix, iterStr, saltHex, hashHex] = parts;
  if (prefix !== ALGORITMO_PREFIX) return false;

  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) {
    return false;
  }

  const salt = hexToBytes(saltHex);
  const expectedHash = hexToBytes(hashHex);
  if (!salt || !expectedHash || salt.length < 8 || expectedHash.length !== 32) {
    return false;
  }

  try {
    const derived = await derivarPbkdf2(plain, salt, iterations);
    return constantTimeEqualBytes(derived, expectedHash);
  } catch {
    return false;
  }
}
