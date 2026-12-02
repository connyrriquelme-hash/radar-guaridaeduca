import type { Context, Next } from 'hono';
import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import type { RolSesion } from '../../src/shared/contracts/radar-v2-contracts';

export interface AuthEnv {
  DB?: D1Database;
  R2_EVIDENCIAS?: R2Bucket;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  GROQ_MAX_CHARS?: string;
  GEMINI_API_KEY?: string;
  RADAR_ACCESS_CODE?: string;
  RADAR_DIRECTOR_CODE?: string;
  SESSION_SECRET?: string;
  MAX_AI_RUNS_PER_DAY?: string;
}

export interface SesionAutenticada {
  usuario_id: string;
  email: string;
  rol: RolSesion;
  establecimiento_id: string | null;
  exp?: number;
}

export interface AuthVariables {
  sesion?: SesionAutenticada;
}

const COOKIE_NAME = 'radar_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas
const DEV_FALLBACK_CODE = 'GUARIDA-2026';
const DEV_FALLBACK_SECRET = 'radar-guaridaeduca-local-dev-hmac-secret-2026';

export const LEGACY_USUARIO_ID = 'legacy-master';
export const LEGACY_USUARIO_EMAIL = 'acceso-institucional@radar';

export const MENSAJE_PERMISO_DIRECTOR =
  'Permiso denegado: tu sesión de Director está acotada al establecimiento asignado';

export const MENSAJE_PERMISO_SOSTENEDOR =
  'Permiso denegado: esta operación administrativa requiere rol SOSTENEDOR.';

function getAccessCode(env?: AuthEnv): string {
  const configured = env?.RADAR_ACCESS_CODE?.trim();
  return configured && configured.length > 0 ? configured : DEV_FALLBACK_CODE;
}

function getDirectorCode(env?: AuthEnv): string {
  const configured = env?.RADAR_DIRECTOR_CODE?.trim();
  return configured && configured.length > 0 ? configured : getAccessCode(env);
}

function getSessionSecret(env?: AuthEnv): string {
  const configured = env?.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : DEV_FALLBACK_SECRET;
}

export function esModoFallbackLocal(env?: AuthEnv): boolean {
  return !env?.RADAR_ACCESS_CODE || env.RADAR_ACCESS_CODE.trim() === '';
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function firmarHmac(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toBase64Url(new Uint8Array(sig));
}

export async function crearTokenSesion(
  env?: AuthEnv,
  rol: RolSesion = 'SOSTENEDOR',
  establecimientoId: string | null = null,
  identidad?: { usuario_id?: string; email?: string }
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + SESSION_TTL_SECONDS;
  const payloadObj = {
    usuario_id: identidad?.usuario_id ?? LEGACY_USUARIO_ID,
    email: identidad?.email ?? LEGACY_USUARIO_EMAIL,
    rol,
    establecimiento_id: rol === 'DIRECTOR' ? establecimientoId : null,
    exp,
    iat: now,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
  const firma = await firmarHmac(payloadB64, getSessionSecret(env));
  return `${payloadB64}.${firma}`;
}

export async function verificarTokenSesion(
  token: string | undefined,
  env?: AuthEnv
): Promise<{
  valido: boolean;
  usuario_id?: string;
  email?: string;
  rol?: RolSesion;
  establecimiento_id?: string | null;
  exp?: number;
}> {
  if (!token || !token.includes('.')) return { valido: false };
  const [payloadB64, firmaRecibida] = token.split('.');
  if (!payloadB64 || !firmaRecibida) return { valido: false };

  const firmaEsperada = await firmarHmac(payloadB64, getSessionSecret(env));
  if (!timingSafeEqual(firmaRecibida, firmaEsperada)) {
    return { valido: false };
  }

  const bytes = fromBase64Url(payloadB64);
  if (!bytes) return { valido: false };

  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as {
      usuario_id?: string;
      email?: string;
      rol?: string;
      establecimiento_id?: string | null;
      exp?: number;
    };
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < now) return { valido: false };

    // Retrocompatibilidad con cookies previas ('EQUIPO_DIRECTIVO' -> 'SOSTENEDOR')
    const rolNormalizado: RolSesion = parsed.rol === 'DIRECTOR' ? 'DIRECTOR' : 'SOSTENEDOR';
    const estabId =
      rolNormalizado === 'DIRECTOR'
        ? typeof parsed.establecimiento_id === 'string' && parsed.establecimiento_id.trim().length > 0
          ? parsed.establecimiento_id.trim()
          : null
        : null;

    if (rolNormalizado === 'DIRECTOR' && !estabId) {
      return { valido: false };
    }

    return {
      valido: true,
      usuario_id:
        typeof parsed.usuario_id === 'string' && parsed.usuario_id.trim().length > 0
          ? parsed.usuario_id.trim()
          : LEGACY_USUARIO_ID,
      email:
        typeof parsed.email === 'string' && parsed.email.trim().length > 0
          ? parsed.email.trim()
          : LEGACY_USUARIO_EMAIL,
      rol: rolNormalizado,
      establecimiento_id: estabId,
      exp: parsed.exp,
    };
  } catch {
    return { valido: false };
  }
}

export function leerCookieSesion(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [k, ...rest] = part.trim().split('=');
    if (k === COOKIE_NAME) {
      return rest.join('=');
    }
  }
  return undefined;
}

export function construirSetCookieSesion(token: string, isHttps: boolean): string {
  const flags = [
    `${COOKIE_NAME}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) flags.push('Secure');
  return flags.join('; ');
}

export function construirClearCookieSesion(): string {
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

export function validarCodigoAcceso(
  codigoIngresado: string,
  env?: AuthEnv,
  rol: RolSesion = 'SOSTENEDOR'
): boolean {
  const esperado = rol === 'DIRECTOR' ? getDirectorCode(env) : getAccessCode(env);
  return timingSafeEqual(codigoIngresado.trim(), esperado);
}

export function verificarPermisoEstablecimiento(
  sesion: SesionAutenticada | undefined,
  establecimientoObjetivoId: string | null | undefined
): { permitido: true } | { permitido: false; mensaje: string } {
  if (!sesion || sesion.rol === 'SOSTENEDOR') {
    return { permitido: true };
  }
  if (!establecimientoObjetivoId || establecimientoObjetivoId !== sesion.establecimiento_id) {
    return { permitido: false, mensaje: MENSAJE_PERMISO_DIRECTOR };
  }
  return { permitido: true };
}

export async function requireAuthMiddleware(
  c: Context<{ Bindings: AuthEnv; Variables: AuthVariables }>,
  next: Next
): Promise<Response | void> {
  const token = leerCookieSesion(c.req.header('Cookie'));
  const verif = await verificarTokenSesion(token, c.env);

  if (!verif.valido || !verif.rol) {
    return c.json(
      {
        error: 'Acceso directivo requerido. Ingresa la clave de acceso institucional para operar sobre D1 o Gemini.',
        codigo: 'AUTH_REQUERIDA',
      },
      401
    );
  }

  c.set('sesion', {
    usuario_id: verif.usuario_id ?? LEGACY_USUARIO_ID,
    email: verif.email ?? LEGACY_USUARIO_EMAIL,
    rol: verif.rol,
    establecimiento_id: verif.establecimiento_id ?? null,
    exp: verif.exp,
  });

  await next();
}

export async function requireSostenedorMiddleware(
  c: Context<{ Bindings: AuthEnv; Variables: AuthVariables }>,
  next: Next
): Promise<Response | void> {
  const token = leerCookieSesion(c.req.header('Cookie'));
  const verif = await verificarTokenSesion(token, c.env);

  if (!verif.valido || !verif.rol) {
    return c.json(
      {
        error: 'Acceso directivo requerido para administración institucional.',
        codigo: 'AUTH_REQUERIDA',
      },
      401
    );
  }

  if (verif.rol !== 'SOSTENEDOR') {
    return c.json(
      {
        error: MENSAJE_PERMISO_SOSTENEDOR,
        codigo: 'PERMISO_SOSTENEDOR_REQUERIDO',
      },
      403
    );
  }

  c.set('sesion', {
    usuario_id: verif.usuario_id ?? LEGACY_USUARIO_ID,
    email: verif.email ?? LEGACY_USUARIO_EMAIL,
    rol: verif.rol,
    establecimiento_id: null,
    exp: verif.exp,
  });

  await next();
}

// =============================================================================
// CONTROL DE CUOTA DIARIA DE LLAMADAS A GEMINI EN D1
// =============================================================================

export interface EstadoCuotaIA {
  permitido: boolean;
  usadas_hoy: number;
  max_diario: number;
  fecha_iso: string;
}

export async function verificarYConsumirCuotaIA(
  db: D1Database | undefined,
  maxRaw?: string
): Promise<EstadoCuotaIA> {
  const maxParsed = Number(maxRaw);
  const maxDiario = Number.isInteger(maxParsed) && maxParsed > 0 ? maxParsed : 20;
  const fechaIso = new Date().toISOString().slice(0, 10);

  if (!db) {
    return { permitido: true, usadas_hoy: 1, max_diario: maxDiario, fecha_iso: fechaIso };
  }

  try {
    const row = await db
      .prepare('SELECT llamadas FROM cuota_ia_diaria WHERE fecha_iso = ? LIMIT 1')
      .bind(fechaIso)
      .first<{ llamadas: number }>();

    const actuales = row?.llamadas ?? 0;
    if (actuales >= maxDiario) {
      return {
        permitido: false,
        usadas_hoy: actuales,
        max_diario: maxDiario,
        fecha_iso: fechaIso,
      };
    }

    await db
      .prepare(
        `INSERT INTO cuota_ia_diaria (fecha_iso, llamadas, actualizado_en)
         VALUES (?, 1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
         ON CONFLICT(fecha_iso) DO UPDATE SET
           llamadas = llamadas + 1,
           actualizado_en = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')`
      )
      .bind(fechaIso)
      .run();

    return {
      permitido: true,
      usadas_hoy: actuales + 1,
      max_diario: maxDiario,
      fecha_iso: fechaIso,
    };
  } catch {
    // Si la migración 0004 no se ha aplicado todavía, no bloquear desarrollo
    return { permitido: true, usadas_hoy: 1, max_diario: maxDiario, fecha_iso: fechaIso };
  }
}
