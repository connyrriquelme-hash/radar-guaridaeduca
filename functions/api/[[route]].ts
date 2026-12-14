import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import type { D1Database } from '@cloudflare/workers-types';
import { z } from 'zod';
import {
  ActualizarAvanceAccionSchema,
  ActualizarUsuarioInstitucionalSchema,
  ContextoEvaluacionInstitucionalSchema,
  CrearAccionPmeSchema,
  CrearEvidenciaSchema,
  CrearProtocoloSchema,
  CrearUsuarioInstitucionalSchema,
  CsvAccionPmeRowSchema,
  CsvEficienciaInternaRowSchema,
  CsvMovimientoFinancieroRowSchema,
  CsvResultadoAprendizajeRowSchema,
  DependenciaSchema,
  EjecutarAuditoriaRequestSchema,
  EstadoResolucionHallazgoSchema,
  LoginRequestSchema,
  PerfilEstablecimientoSchema,
  type AccionPmeSnapshot,
  type ContextoEvaluacionInstitucional,
  type CumplimientoNormaSnapshot,
  type CursoPieSnapshot,
  type ObligacionNormativa,
  type PerfilEstablecimiento,
  type ProtocoloReloj,
  type RolSesion,
} from '../../src/shared/contracts/radar-v2-contracts';
import {
  evaluarSaludInstitucional,
  filtrarMatrizNormativa,
} from '../../src/shared/engine/evaluador-institucional';
import {
  construirResumenSostenedor,
  type UltimaAuditoriaResumen,
} from '../../src/shared/engine/evaluador-sostenedor';
import { ensamblarHistorialAuditorias } from '../../src/shared/engine/historial-auditorias';
import type { AuditoriaHistorialItem } from '../../src/shared/contracts/radar-v2-contracts';
import {
  CATALOGO_NORMATIVO_CL_2026,
  construirCohorteRedDemo,
  DEMO_ESTABLECIMIENTOS,
  UTM_REFERENCIA_CL_2026,
  type EntradaCohorteRed,
} from '../../src/shared/data/demo-establecimientos';
import {
  contienePosiblePiiEnCodigo,
  sanitizarPiiChileno,
} from '../../src/shared/security/pii-scrubber';
import {
  AiConfigError,
  AiProviderHttpError,
  resolverEstadoProveedorIA,
} from '../services/ai-provider';
import { ejecutarAuditoriaDocumentalIA } from '../services/gemini-auditor';
import { generarSintesisCierreIA } from '../services/gemini-cierre-anual';
import {
  construirResumenCierreDemo,
  obtenerResumenCierreDesdeD1,
} from '../services/cierre-resumen';
import {
  construirClearCookieSesion,
  construirSetCookieSesion,
  crearTokenSesion,
  esModoFallbackLocal,
  LEGACY_USUARIO_EMAIL,
  LEGACY_USUARIO_ID,
  leerCookieSesion,
  MENSAJE_PERMISO_DIRECTOR,
  requireAuthMiddleware,
  requireSostenedorMiddleware,
  validarCodigoAcceso,
  verificarPermisoEstablecimiento,
  verificarTokenSesion,
  verificarYConsumirCuotaIA,
  type AuthEnv,
  type AuthVariables,
  type SesionAutenticada,
} from '../middleware/auth';
import { hashPassword, verifyPassword } from '../utils/password';
import {
  construirContentDispositionEvidencia,
  construirR2KeyEvidencia,
  ENTIDAD_TIPOS_PERMITIDOS,
  validarArchivoEvidencia,
  type EntidadTipoEvidencia,
} from '../utils/evidencias-r2';

type Bindings = AuthEnv;

interface CatalogoNormativoRow {
  codigo: string;
  titulo: string;
  cuerpo_legal: string;
  ambito: ObligacionNormativa['ambito'];
  cargo_responsable: ObligacionNormativa['cargo_responsable'];
  severidad_sie: ObligacionNormativa['severidad_sie'];
  utm_min: number;
  utm_max: number;
  criterio_fiscalizacion_sie: string;
  periodicidad: ObligacionNormativa['periodicidad'];
  fecha_plazo_adecuacion: string | null;
  aplica_municipal_slep: number;
  aplica_particular_subv: number;
  aplica_particular_pagado: number;
  aplica_adm_delegada: number;
  requiere_parvularia: number;
  requiere_basica_o_media: number;
  requiere_sep: number;
  requiere_pie: number;
  requiere_compras_publicas: number;
  requiere_financiamiento_compartido: number;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function registrarAuditLog(
  db: D1Database | undefined,
  params: {
    establecimientoId: string;
    usuarioId?: string | null;
    accion: string;
    entidad: string;
    entidadId: string;
    detalle: Record<string, unknown>;
  }
): Promise<void> {
  if (!db) return;
  try {
    const detalleJson = JSON.stringify(params.detalle);
    const hashEvento = await sha256Hex(
      `${params.establecimientoId}|${params.accion}|${params.entidad}|${params.entidadId}|${Date.now()}|${detalleJson}`
    );
    await db
      .prepare(
        `INSERT INTO audit_log_inmutable (establecimiento_id, usuario_id, accion, entidad, entidad_id, hash_evento, detalle_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        params.establecimientoId,
        params.usuarioId ?? null,
        params.accion,
        params.entidad,
        params.entidadId,
        hashEvento,
        detalleJson
      )
      .run();
  } catch {
    // Nunca romper una operación principal si D1 aún no fue inicializado
  }
}

async function registrarBitacora(
  db: D1Database | undefined,
  sesion: SesionAutenticada | undefined,
  params: {
    accion: string;
    entidad: string;
    entidad_id?: string | null;
    establecimiento_id?: string | null;
    detalle?: Record<string, unknown> | null;
  }
): Promise<void> {
  if (!db) return;
  try {
    const id = `bit-${crypto.randomUUID().slice(0, 12)}`;
    const usuarioId = sesion?.usuario_id ?? LEGACY_USUARIO_ID;
    const usuarioEmail = sesion?.email ?? LEGACY_USUARIO_EMAIL;
    const rol = sesion?.rol ?? 'SOSTENEDOR';
    const detalleJson = params.detalle ? JSON.stringify(params.detalle).slice(0, 1500) : null;

    await db
      .prepare(
        `INSERT INTO bitacora_cambios (
          id, usuario_id, usuario_email, rol, establecimiento_id,
          accion, entidad, entidad_id, detalle_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        usuarioId,
        usuarioEmail,
        rol,
        params.establecimiento_id ?? sesion?.establecimiento_id ?? null,
        params.accion,
        params.entidad,
        params.entidad_id ?? null,
        detalleJson
      )
      .run();
  } catch {
    // Nunca romper la operación principal si falla la bitácora o falta la migración 0005
  }
}

async function obtenerCatalogoNormativo(db?: D1Database): Promise<{
  catalogo: ObligacionNormativa[];
  origen: 'd1' | 'fallback_seed';
}> {
  if (db) {
    try {
      const result = await db
        .prepare('SELECT * FROM catalogo_normativo WHERE vigente = 1 ORDER BY severidad_sie, codigo')
        .all<CatalogoNormativoRow>();

      if (result.results && result.results.length > 0) {
        const mapped: ObligacionNormativa[] = result.results.map((r) => ({
          codigo: r.codigo,
          titulo: r.titulo,
          cuerpo_legal: r.cuerpo_legal,
          ambito: r.ambito,
          cargo_responsable: r.cargo_responsable,
          severidad_sie: r.severidad_sie,
          utm_min: r.utm_min,
          utm_max: r.utm_max,
          criterio_fiscalizacion_sie: r.criterio_fiscalizacion_sie,
          periodicidad: r.periodicidad,
          fecha_plazo_adecuacion: r.fecha_plazo_adecuacion,
          aplica_municipal_slep: Boolean(r.aplica_municipal_slep),
          aplica_particular_subv: Boolean(r.aplica_particular_subv),
          aplica_particular_pagado: Boolean(r.aplica_particular_pagado),
          aplica_adm_delegada: Boolean(r.aplica_adm_delegada),
          requiere_parvularia: Boolean(r.requiere_parvularia),
          requiere_basica_o_media: Boolean(r.requiere_basica_o_media),
          requiere_sep: Boolean(r.requiere_sep),
          requiere_pie: Boolean(r.requiere_pie),
          requiere_compras_publicas: Boolean(r.requiere_compras_publicas),
          requiere_financiamiento_compartido: Boolean(r.requiere_financiamiento_compartido),
        }));
        return { catalogo: mapped, origen: 'd1' };
      }
    } catch {
      // Fallback limpio
    }
  }

  return { catalogo: CATALOGO_NORMATIVO_CL_2026, origen: 'fallback_seed' };
}

async function obtenerAnioEscolarId(
  db: D1Database,
  establecimientoId: string,
  anio = 2026
): Promise<string | null> {
  const row = await db
    .prepare('SELECT id FROM anios_escolares WHERE establecimiento_id = ? AND anio = ? LIMIT 1')
    .bind(establecimientoId, anio)
    .first<{ id: string }>();
  return row?.id ?? null;
}

async function construirContextoDesdeD1(
  db: D1Database,
  establecimientoId: string,
  mesEscolar = 9
): Promise<ContextoEvaluacionInstitucional | null> {
  const estab = await db
    .prepare(
      `SELECT e.*, s.rut AS rut_sostenedor, s.razon_social AS nombre_sostenedor
       FROM establecimientos e
       JOIN sostenedores s ON s.id = e.sostenedor_id
       WHERE e.id = ? LIMIT 1`
    )
    .bind(establecimientoId)
    .first<Record<string, unknown>>();

  if (!estab) return null;

  const anioRow = await db
    .prepare(
      'SELECT id, anio, utm_referencia_clp FROM anios_escolares WHERE establecimiento_id = ? ORDER BY anio DESC LIMIT 1'
    )
    .bind(establecimientoId)
    .first<{ id: string; anio: number; utm_referencia_clp: number }>();

  if (!anioRow) return null;

  const perfilRaw = {
    id: String(estab.id),
    rbd: Number(estab.rbd),
    dv_rbd: String(estab.dv_rbd),
    nombre: String(estab.nombre),
    rut_sostenedor: String(estab.rut_sostenedor),
    nombre_sostenedor: String(estab.nombre_sostenedor),
    comuna: String(estab.comuna),
    region: String(estab.region),
    dependencia: String(estab.dependencia),
    imparte_parvularia: Boolean(estab.imparte_parvularia),
    imparte_basica: Boolean(estab.imparte_basica),
    imparte_media: Boolean(estab.imparte_media),
    tiene_convenio_sep: Boolean(estab.tiene_convenio_sep),
    tiene_pie: Boolean(estab.tiene_pie),
    tiene_jec: Boolean(estab.tiene_jec),
    adscrito_sae: Boolean(estab.adscrito_sae),
    sujeto_compras_publicas: Boolean(estab.sujeto_compras_publicas),
    tiene_cobro_financiamiento_compartido: Boolean(estab.tiene_cobro_financiamiento_compartido),
    matricula_actual: Number(estab.matricula_actual),
    ive_sinae_pct: estab.ive_sinae_pct === null ? null : Number(estab.ive_sinae_pct),
    categoria_desempeno_agencia: String(estab.categoria_desempeno_agencia),
  };

  const perfilParsed = PerfilEstablecimientoSchema.safeParse(perfilRaw);
  if (!perfilParsed.success) return null;

  const [cumplRes, accRes, protoRes, pieRes, consejoRes, descalceRes, coordRes] = await Promise.all([
    db
      .prepare('SELECT codigo_norma, estado, porcentaje_avance FROM cumplimiento_normativo WHERE anio_escolar_id = ?')
      .bind(anioRow.id)
      .all<{ codigo_norma: string; estado: CumplimientoNormaSnapshot['estado']; porcentaje_avance: number }>(),
    db
      .prepare(
        `SELECT a.*, COALESCE((SELECT MAX(e.nivel_calidad) FROM evidencias e WHERE e.accion_id = a.id), 1) AS ev_nivel
         FROM pme_acciones a WHERE a.anio_escolar_id = ? ORDER BY a.codigo_accion`
      )
      .bind(anioRow.id)
      .all<Record<string, unknown>>(),
    db
      .prepare('SELECT * FROM bitacora_protocolos WHERE anio_escolar_id = ? ORDER BY fecha_activacion DESC')
      .bind(anioRow.id)
      .all<Record<string, unknown>>(),
    db
      .prepare('SELECT * FROM pie_control_cursos WHERE anio_escolar_id = ? ORDER BY curso_codigo')
      .bind(anioRow.id)
      .all<Record<string, unknown>>(),
    db
      .prepare('SELECT COUNT(*) AS total FROM sesiones_consejo_escolar WHERE anio_escolar_id = ?')
      .bind(anioRow.id)
      .first<{ total: number }>(),
    db
      .prepare(
        'SELECT COUNT(*) AS cnt, COALESCE(SUM(monto_clp), 0) AS total_clp FROM presupuesto_movimientos WHERE anio_escolar_id = ? AND accion_id IS NULL'
      )
      .bind(anioRow.id)
      .first<{ cnt: number; total_clp: number }>(),
    db
      .prepare(
        "SELECT dedicacion_exclusiva FROM usuarios_gestion WHERE establecimiento_id = ? AND cargo = 'CONVIVENCIA' AND activo = 1 LIMIT 1"
      )
      .bind(establecimientoId)
      .first<{ dedicacion_exclusiva: number }>(),
  ]);

  const acciones: AccionPmeSnapshot[] = (accRes.results ?? []).map((r) => {
    const nivelNum = Number(r.ev_nivel ?? 1);
    const evNivel = (nivelNum === 0 || nivelNum === 1 || nivelNum === 2 || nivelNum === 3
      ? nivelNum
      : 1) as 0 | 1 | 2 | 3;
    return {
      id: String(r.id),
      codigo_accion: String(r.codigo_accion),
      nombre: String(r.nombre),
      dimension: r.dimension as AccionPmeSnapshot['dimension'],
      subdimension: String(r.subdimension),
      codigo_eid: 'EID-D1',
      fuente_financiamiento: r.fuente_financiamiento as AccionPmeSnapshot['fuente_financiamiento'],
      cargo_responsable: r.cargo_responsable as AccionPmeSnapshot['cargo_responsable'],
      presupuesto_planificado_clp: Number(r.presupuesto_planificado_clp),
      presupuesto_ejecutado_clp: Number(r.presupuesto_ejecutado_clp),
      avance_pedagogico_pct: Number(r.avance_pedagogico_pct),
      evidencia_nivel_maximo: evNivel,
      evidencias_resumen: 'Registrado en D1 (pme_acciones)',
    };
  });

  const hoyMs = Date.now();
  const protocolos: ProtocoloReloj[] = (protoRes.results ?? []).map((r) => {
    const fechaActMs = Date.parse(String(r.fecha_activacion));
    const diasTranscurridos = Number.isNaN(fechaActMs)
      ? 1
      : Math.max(0, Math.floor((hoyMs - fechaActMs) / (1000 * 60 * 60 * 24)));
    return {
      id: String(r.id),
      codigo_caso_anonimo: String(r.codigo_caso_anonimo),
      tipo_protocolo: r.tipo_protocolo as ProtocoloReloj['tipo_protocolo'],
      fecha_activacion: String(r.fecha_activacion),
      estado: r.estado as ProtocoloReloj['estado'],
      medida_proteccion_dia_1: Boolean(r.medida_proteccion_dia_1),
      tiene_suspension_cautelar: Boolean(r.tiene_suspension_cautelar),
      dias_habiles_suspension: Number(r.dias_habiles_suspension ?? 0),
      monitoreo_pedagogico_suspension: Boolean(r.monitoreo_pedagogico_suspension),
      dias_transcurridos_investigacion: diasTranscurridos,
      es_expulsion_o_cancelacion: Boolean(r.es_expulsion_o_cancelacion),
      notificado_sie_seremi_5_dias: Boolean(r.notificado_sie_seremi_5_dias),
      resumen_anonimo: String(r.observacion_anonimizada ?? 'Expediente anonimizado en D1'),
    };
  });

  const cursosPie: CursoPieSnapshot[] = (pieRes.results ?? []).map((r) => ({
    id: String(r.id),
    curso_codigo: String(r.curso_codigo),
    nivel_educativo: r.nivel_educativo as CursoPieSnapshot['nivel_educativo'],
    cantidad_neep: Number(r.cantidad_neep),
    cantidad_neet: Number(r.cantidad_neet),
    resolucion_excepcional_secreduc: Boolean(r.resolucion_excepcional_secreduc),
    fudei_al_dia: Number(r.fudei_al_dia),
    fudei_vencidos: Number(r.fudei_vencidos),
    horas_apoyo_aula_semanales: Number(r.horas_apoyo_aula_semanales),
  }));

  return {
    perfil: perfilParsed.data,
    anio_escolar: anioRow.anio,
    mes_escolar: mesEscolar,
    utm_referencia_clp: anioRow.utm_referencia_clp || UTM_REFERENCIA_CL_2026,
    coordinador_convivencia_exclusivo: coordRes ? Boolean(coordRes.dedicacion_exclusiva) : true,
    sesiones_consejo_escolar_realizadas: consejoRes?.total ?? 0,
    movimientos_sie_sin_accion_pme_count: descalceRes?.cnt ?? 0,
    movimientos_sie_sin_accion_pme_clp: descalceRes?.total_clp ?? 0,
    cumplimiento_normas: (cumplRes.results ?? []).map((c) => ({
      codigo_norma: c.codigo_norma,
      estado: c.estado,
      porcentaje_avance: c.porcentaje_avance,
    })),
    acciones_pme: acciones,
    protocolos_activos: protocolos,
    cursos_pie: cursosPie,
  };
}

const app = new Hono<{ Bindings: Bindings; Variables: AuthVariables }>().basePath('/api');

// =============================================================================
// 0. AUTENTICACIÓN HÍBRIDA MULTI-TENANT + CLAVE MAESTRA (COOKIE HttpOnly HMAC)
// =============================================================================

async function responderEstadoSesion(c: {
  req: { header: (name: string) => string | undefined };
  env: Bindings;
  json: (data: unknown, status?: 200) => Response;
}): Promise<Response> {
  const token = leerCookieSesion(c.req.header('Cookie'));
  const verif = await verificarTokenSesion(token, c.env);
  return c.json({
    autenticado: verif.valido,
    usuario_id: verif.valido ? (verif.usuario_id ?? LEGACY_USUARIO_ID) : null,
    email: verif.valido ? (verif.email ?? LEGACY_USUARIO_EMAIL) : null,
    rol: verif.valido ? (verif.rol ?? null) : null,
    establecimiento_id: verif.valido ? (verif.establecimiento_id ?? null) : null,
    modo_fallback_local: esModoFallbackLocal(c.env),
  });
}

app.get('/auth/estado', (c) => responderEstadoSesion(c));
app.get('/auth/session', (c) => responderEstadoSesion(c));
app.get('/auth/me', (c) => responderEstadoSesion(c));

const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const LOGIN_RATE_MAX_ATTEMPTS = 5;

async function verificarBloqueoLogin(
  db: D1Database | undefined,
  clave: string
): Promise<{ bloqueado: boolean; minutosRestantes: number }> {
  if (!db) return { bloqueado: false, minutosRestantes: 0 };
  try {
    const row = await db
      .prepare(
        'SELECT intentos, ventana_inicio_ms FROM login_intentos_fallidos WHERE clave_identificador = ? LIMIT 1'
      )
      .bind(clave)
      .first<{ intentos: number; ventana_inicio_ms: number }>();

    if (!row) return { bloqueado: false, minutosRestantes: 0 };
    const elapsed = Date.now() - row.ventana_inicio_ms;
    if (elapsed >= LOGIN_RATE_WINDOW_MS) {
      return { bloqueado: false, minutosRestantes: 0 };
    }
    if (row.intentos >= LOGIN_RATE_MAX_ATTEMPTS) {
      const minutosRestantes = Math.max(1, Math.ceil((LOGIN_RATE_WINDOW_MS - elapsed) / 60000));
      return { bloqueado: true, minutosRestantes };
    }
    return { bloqueado: false, minutosRestantes: 0 };
  } catch {
    // Si la migración 0006 aún no se aplicó, no bloquear el acceso
    return { bloqueado: false, minutosRestantes: 0 };
  }
}

async function registrarIntentoFallidoLogin(
  db: D1Database | undefined,
  clave: string
): Promise<void> {
  if (!db) return;
  try {
    const now = Date.now();
    const row = await db
      .prepare(
        'SELECT intentos, ventana_inicio_ms FROM login_intentos_fallidos WHERE clave_identificador = ? LIMIT 1'
      )
      .bind(clave)
      .first<{ intentos: number; ventana_inicio_ms: number }>();

    if (!row || now - row.ventana_inicio_ms >= LOGIN_RATE_WINDOW_MS) {
      await db
        .prepare(
          `INSERT INTO login_intentos_fallidos (clave_identificador, intentos, ventana_inicio_ms, actualizado_en)
           VALUES (?, 1, ?, datetime('now'))
           ON CONFLICT(clave_identificador) DO UPDATE SET
             intentos = 1,
             ventana_inicio_ms = excluded.ventana_inicio_ms,
             actualizado_en = datetime('now')`
        )
        .bind(clave, now)
        .run();
    } else {
      await db
        .prepare(
          `UPDATE login_intentos_fallidos
           SET intentos = intentos + 1, actualizado_en = datetime('now')
           WHERE clave_identificador = ?`
        )
        .bind(clave)
        .run();
    }
  } catch {
    // Tolerante a migración pendiente
  }
}

async function limpiarIntentosLogin(db: D1Database | undefined, clave: string): Promise<void> {
  if (!db) return;
  try {
    await db
      .prepare('DELETE FROM login_intentos_fallidos WHERE clave_identificador = ?')
      .bind(clave)
      .run();
  } catch {
    // Tolerante a migración pendiente
  }
}

app.post('/auth/login', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = LoginRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Datos de acceso inválidos.';
    return c.json({ error: firstIssue, detalles: parsed.error.flatten() }, 422);
  }

  const clientIp =
    c.req.header('CF-Connecting-IP')?.trim() ||
    c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'local';
  const rateKey =
    'email' in parsed.data
      ? `email:${parsed.data.email.trim().toLowerCase()}`
      : `master:${clientIp}`;

  const bloqueo = await verificarBloqueoLogin(c.env?.DB, rateKey);
  if (bloqueo.bloqueado) {
    return c.json(
      {
        error: `Demasiados intentos fallidos de inicio de sesión. Por seguridad, espera ${bloqueo.minutosRestantes} minuto(s) antes de volver a intentarlo.`,
        codigo: 'RATE_LIMIT_LOGIN',
      },
      429
    );
  }

  const isHttps = c.req.url.startsWith('https://');

  // Modo 1: Autenticación Multi-Tenant D1 ({ email, password })
  if ('email' in parsed.data) {
    if (!c.env?.DB) {
      return c.json({ error: 'Base institucional D1 no disponible para acceso por usuario.' }, 503);
    }

    const emailNormalizado = parsed.data.email.trim().toLowerCase();
    const userRow = await c.env.DB.prepare(
      `SELECT id, email, nombre_completo, rol, establecimiento_id, password_hash, activo
       FROM usuarios_institucionales
       WHERE email = ? LIMIT 1`
    )
      .bind(emailNormalizado)
      .first<{
        id: string;
        email: string;
        nombre_completo: string;
        rol: RolSesion;
        establecimiento_id: string | null;
        password_hash: string;
        activo: number;
      }>();

    if (!userRow || userRow.activo !== 1) {
      await registrarIntentoFallidoLogin(c.env.DB, rateKey);
      return c.json({ error: 'Credenciales institucionales inválidas o cuenta desactivada.' }, 401);
    }

    const passwordOk = await verifyPassword(parsed.data.password, userRow.password_hash);
    if (!passwordOk) {
      await registrarIntentoFallidoLogin(c.env.DB, rateKey);
      return c.json({ error: 'Credenciales institucionales inválidas o cuenta desactivada.' }, 401);
    }

    const estabAsignado = userRow.rol === 'DIRECTOR' ? userRow.establecimiento_id : null;
    if (userRow.rol === 'DIRECTOR' && !estabAsignado) {
      return c.json(
        { error: 'La cuenta de Dirección no tiene un establecimiento asignado. Contacta al Sostenedor.' },
        403
      );
    }

    await limpiarIntentosLogin(c.env.DB, rateKey);
    await c.env.DB.prepare(
      `UPDATE usuarios_institucionales SET ultimo_acceso = datetime('now') WHERE id = ?`
    )
      .bind(userRow.id)
      .run()
      .catch(() => {});

    const token = await crearTokenSesion(c.env, userRow.rol, estabAsignado, {
      usuario_id: userRow.id,
      email: userRow.email,
    });
    c.header('Set-Cookie', construirSetCookieSesion(token, isHttps));

    await registrarBitacora(
      c.env.DB,
      {
        usuario_id: userRow.id,
        email: userRow.email,
        rol: userRow.rol,
        establecimiento_id: estabAsignado,
      },
      {
        accion: 'LOGIN',
        entidad: 'usuario',
        entidad_id: userRow.id,
        establecimiento_id: estabAsignado,
        detalle: { modo: 'multitenant_d1' },
      }
    );

    return c.json({
      ok: true,
      autenticado: true,
      usuario_id: userRow.id,
      email: userRow.email,
      rol: userRow.rol,
      establecimiento_id: estabAsignado,
    });
  }

  // Modo 2: Clave Maestra retrocompatible ({ access_code, rol?, establecimiento_id? })
  const { access_code, rol, establecimiento_id } = parsed.data;
  if (!validarCodigoAcceso(access_code, c.env, rol)) {
    await registrarIntentoFallidoLogin(c.env?.DB, rateKey);
    return c.json({ error: 'Clave de acceso institucional incorrecta.' }, 401);
  }

  await limpiarIntentosLogin(c.env?.DB, rateKey);
  const estabAsignado = rol === 'DIRECTOR' ? (establecimiento_id ?? null) : null;
  const token = await crearTokenSesion(c.env, rol, estabAsignado, {
    usuario_id: LEGACY_USUARIO_ID,
    email: LEGACY_USUARIO_EMAIL,
  });
  c.header('Set-Cookie', construirSetCookieSesion(token, isHttps));

  await registrarBitacora(
    c.env?.DB,
    {
      usuario_id: LEGACY_USUARIO_ID,
      email: LEGACY_USUARIO_EMAIL,
      rol,
      establecimiento_id: estabAsignado,
    },
    {
      accion: 'LOGIN',
      entidad: 'usuario',
      entidad_id: LEGACY_USUARIO_ID,
      establecimiento_id: estabAsignado,
      detalle: { modo: 'clave_maestra' },
    }
  );

  return c.json({
    ok: true,
    autenticado: true,
    usuario_id: LEGACY_USUARIO_ID,
    email: LEGACY_USUARIO_EMAIL,
    rol,
    establecimiento_id: estabAsignado,
  });
});

app.post('/auth/logout', (c) => {
  c.header('Set-Cookie', construirClearCookieSesion());
  return c.json({
    ok: true,
    autenticado: false,
    usuario_id: null,
    email: null,
    rol: null,
    establecimiento_id: null,
  });
});

// Protección administrativa exclusiva para rol SOSTENEDOR (Fase 5.1)
app.use('/admin/*', requireSostenedorMiddleware);

app.get('/admin/usuarios', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible' }, 503);
  }

  try {
    const res = await c.env.DB.prepare(
      `SELECT id, email, nombre_completo, rol, establecimiento_id, activo, ultimo_acceso, creado_en, actualizado_en
       FROM usuarios_institucionales
       ORDER BY creado_en DESC`
    ).all<{
      id: string;
      email: string;
      nombre_completo: string;
      rol: RolSesion;
      establecimiento_id: string | null;
      activo: number;
      ultimo_acceso: string | null;
      creado_en: string;
      actualizado_en: string;
    }>();

    const usuarios = (res.results ?? []).map((u) => ({
      id: u.id,
      email: u.email,
      nombre_completo: u.nombre_completo,
      rol: u.rol,
      establecimiento_id: u.establecimiento_id,
      activo: Boolean(u.activo),
      ultimo_acceso: u.ultimo_acceso,
      creado_en: u.creado_en,
      actualizado_en: u.actualizado_en,
    }));

    return c.json({ ok: true, usuarios });
  } catch {
    return c.json(
      { error: 'La tabla usuarios_institucionales no está disponible. Aplica la migración 0005 en D1.' },
      503
    );
  }
});

app.post('/admin/usuarios', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible' }, 503);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = CrearUsuarioInstitucionalSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Datos de usuario inválidos.';
    return c.json({ error: firstIssue, detalles: parsed.error.flatten() }, 422);
  }

  const d = parsed.data;
  const emailNormalizado = d.email.trim().toLowerCase();
  const estabId = d.rol === 'DIRECTOR' ? (d.establecimiento_id ?? null) : null;
  const userId = `usr-${crypto.randomUUID().slice(0, 12)}`;
  const passwordHash = await hashPassword(d.password);

  try {
    await c.env.DB.prepare(
      `INSERT INTO usuarios_institucionales (
        id, email, nombre_completo, rol, establecimiento_id, password_hash, activo
      ) VALUES (?, ?, ?, ?, ?, ?, 1)`
    )
      .bind(userId, emailNormalizado, d.nombre_completo, d.rol, estabId, passwordHash)
      .run();

    await registrarBitacora(c.env.DB, c.get('sesion'), {
      accion: 'CREAR_USUARIO',
      entidad: 'usuario',
      entidad_id: userId,
      establecimiento_id: estabId,
      detalle: { email: emailNormalizado, rol: d.rol },
    });

    const creado = await c.env.DB.prepare(
      `SELECT id, email, nombre_completo, rol, establecimiento_id, activo, ultimo_acceso, creado_en, actualizado_en
       FROM usuarios_institucionales WHERE id = ? LIMIT 1`
    )
      .bind(userId)
      .first<{
        id: string;
        email: string;
        nombre_completo: string;
        rol: RolSesion;
        establecimiento_id: string | null;
        activo: number;
        ultimo_acceso: string | null;
        creado_en: string;
        actualizado_en: string;
      }>();

    return c.json(
      {
        ok: true,
        usuario: creado
          ? { ...creado, activo: Boolean(creado.activo) }
          : {
              id: userId,
              email: emailNormalizado,
              nombre_completo: d.nombre_completo,
              rol: d.rol,
              establecimiento_id: estabId,
              activo: true,
              ultimo_acceso: null,
            },
      },
      201
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('unique')) {
      return c.json({ error: `Ya existe un usuario registrado con el correo ${emailNormalizado}.` }, 409);
    }
    return c.json({ error: 'No se pudo crear el usuario institucional en D1.' }, 500);
  }
});

app.patch('/admin/usuarios/:id', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible' }, 503);
  }

  const userId = c.req.param('id');
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = ActualizarUsuarioInstitucionalSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Datos de actualización inválidos.';
    return c.json({ error: firstIssue, detalles: parsed.error.flatten() }, 422);
  }

  const existente = await c.env.DB.prepare(
    `SELECT id, email, nombre_completo, rol, establecimiento_id, activo
     FROM usuarios_institucionales WHERE id = ? LIMIT 1`
  )
    .bind(userId)
    .first<{
      id: string;
      email: string;
      nombre_completo: string;
      rol: RolSesion;
      establecimiento_id: string | null;
      activo: number;
    }>();

  if (!existente) {
    return c.json({ error: 'Usuario institucional no encontrado.' }, 404);
  }

  const d = parsed.data;
  const nuevoActivo = d.activo !== undefined ? (d.activo ? 1 : 0) : existente.activo;
  const nuevoNombre = d.nombre_completo ?? existente.nombre_completo;
  const nuevoEstab =
    existente.rol === 'SOSTENEDOR'
      ? null
      : d.establecimiento_id !== undefined
        ? d.establecimiento_id
        : existente.establecimiento_id;

  if (existente.rol === 'DIRECTOR' && !nuevoEstab) {
    return c.json(
      { error: 'Un usuario con rol DIRECTOR debe mantener un establecimiento_id asignado.' },
      422
    );
  }

  if (d.password) {
    const nuevoHash = await hashPassword(d.password);
    await c.env.DB.prepare(
      `UPDATE usuarios_institucionales
       SET activo = ?, nombre_completo = ?, establecimiento_id = ?, password_hash = ?, actualizado_en = datetime('now')
       WHERE id = ?`
    )
      .bind(nuevoActivo, nuevoNombre, nuevoEstab, nuevoHash, userId)
      .run();
  } else {
    await c.env.DB.prepare(
      `UPDATE usuarios_institucionales
       SET activo = ?, nombre_completo = ?, establecimiento_id = ?, actualizado_en = datetime('now')
       WHERE id = ?`
    )
      .bind(nuevoActivo, nuevoNombre, nuevoEstab, userId)
      .run();
  }

  await registrarBitacora(c.env.DB, c.get('sesion'), {
    accion: 'ACTUALIZAR_USUARIO',
    entidad: 'usuario',
    entidad_id: userId,
    establecimiento_id: nuevoEstab,
    detalle: {
      email: existente.email,
      activo: Boolean(nuevoActivo),
      rotacion_password: Boolean(d.password),
      establecimiento_id: nuevoEstab,
    },
  });

  const actualizado = await c.env.DB.prepare(
    `SELECT id, email, nombre_completo, rol, establecimiento_id, activo, ultimo_acceso, creado_en, actualizado_en
     FROM usuarios_institucionales WHERE id = ? LIMIT 1`
  )
    .bind(userId)
    .first<{
      id: string;
      email: string;
      nombre_completo: string;
      rol: RolSesion;
      establecimiento_id: string | null;
      activo: number;
      ultimo_acceso: string | null;
      creado_en: string;
      actualizado_en: string;
    }>();

  return c.json({
    ok: true,
    usuario: actualizado ? { ...actualizado, activo: Boolean(actualizado.activo) } : null,
  });
});

app.get('/admin/bitacora', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible' }, 503);
  }

  const establecimientoId = c.req.query('establecimiento_id')?.trim() || null;
  const limitRaw = Number(c.req.query('limit') ?? 50);
  const limit = Number.isInteger(limitRaw) ? Math.min(200, Math.max(1, limitRaw)) : 50;

  try {
    const res = establecimientoId
      ? await c.env.DB.prepare(
          `SELECT id, usuario_id, usuario_email, rol, establecimiento_id, accion, entidad, entidad_id, detalle_json, creado_en
           FROM bitacora_cambios
           WHERE establecimiento_id = ?
           ORDER BY creado_en DESC
           LIMIT ?`
        )
          .bind(establecimientoId, limit)
          .all()
      : await c.env.DB.prepare(
          `SELECT id, usuario_id, usuario_email, rol, establecimiento_id, accion, entidad, entidad_id, detalle_json, creado_en
           FROM bitacora_cambios
           ORDER BY creado_en DESC
           LIMIT ?`
        )
          .bind(limit)
          .all();

    return c.json({
      ok: true,
      registros: res.results ?? [],
    });
  } catch {
    return c.json(
      { error: 'La tabla bitacora_cambios no está disponible. Aplica la migración 0005 en D1.' },
      503
    );
  }
});

// Protección de rutas que escriben en D1 o consumen Gemini API
app.use('/auditoria/ejecutar', requireAuthMiddleware);
app.use('/cierre/sintesis-ia', requireAuthMiddleware);
app.use('/hallazgos/*', requireAuthMiddleware);
app.use('/pme/*', requireAuthMiddleware);
app.use('/finanzas/*', requireAuthMiddleware);
app.use('/evidencias', requireAuthMiddleware);
app.use('/importar/*', requireAuthMiddleware);
app.use('/protocolos', requireAuthMiddleware);

// Solo POST/PATCH en /establecimientos requieren sesión (GET queda abierto para listar colegios)
app.use('/establecimientos', async (c, next) => {
  if (c.req.method === 'POST' || c.req.method === 'PATCH' || c.req.method === 'DELETE') {
    return requireAuthMiddleware(c, next);
  }
  await next();
});

// =============================================================================
// 1. HEALTH & MODO DEMO (FASE 1 INTACTA — ACCESO LIBRE PARA SIMULADOR)
// =============================================================================

app.get('/health', async (c) => {
  const { catalogo, origen } = await obtenerCatalogoNormativo(c.env?.DB);
  const estadoIa = resolverEstadoProveedorIA(c.env);
  return c.json({
    ok: true,
    servicio: 'Radar GuaridaEduca API v3 (Fase 3)',
    entorno: 'cloudflare-pages-functions',
    d1_conectado: origen === 'd1',
    groq_configurado: estadoIa.groq_configurado,
    gemini_configurado: estadoIa.gemini_configurado,
    proveedor_ia_activo: estadoIa.proveedor_ia_activo,
    modelo_ia_activo: estadoIa.modelo_ia_activo,
    obligaciones_catalogo: catalogo.length,
    timestamp: new Date().toISOString(),
  });
});

app.get('/demo/:dependencia', async (c) => {
  const rawDep = c.req.param('dependencia').toUpperCase();
  const parsedDep = DependenciaSchema.safeParse(rawDep);

  if (!parsedDep.success || parsedDep.data === 'ADM_DELEGADA') {
    return c.json(
      {
        error:
          'Dependencia demo inválida. Use MUNICIPAL_SLEP, PARTICULAR_SUBVENCIONADO o PARTICULAR_PAGADO.',
      },
      400
    );
  }

  const mesQuery = Number(c.req.query('mes'));
  const base = DEMO_ESTABLECIMIENTOS[parsedDep.data];
  const contexto = {
    ...base,
    mes_escolar:
      Number.isInteger(mesQuery) && mesQuery >= 3 && mesQuery <= 12 ? mesQuery : base.mes_escolar,
  };

  const { catalogo, origen } = await obtenerCatalogoNormativo(c.env?.DB);
  const evaluacion = evaluarSaludInstitucional(contexto, catalogo);
  const matriz = filtrarMatrizNormativa(contexto.perfil, catalogo);

  return c.json({
    origen_datos: origen,
    contexto,
    evaluacion,
    matriz_normativa: matriz,
  });
});

// =============================================================================
// 1B. CONSOLA CONSOLIDADA DE SOSTENEDOR / SLEP (SOLO LECTURA — LEY 21.719)
// =============================================================================

app.get('/sostenedor/resumen', async (c) => {
  const mesRaw = Number(c.req.query('mes'));
  const mesEscolar = Number.isInteger(mesRaw) && mesRaw >= 3 && mesRaw <= 12 ? mesRaw : 9;

  const { catalogo } = await obtenerCatalogoNormativo(c.env?.DB);
  const entradasD1: EntradaCohorteRed[] = [];
  const auditoriasPorEstabId = new Map<string, UltimaAuditoriaResumen>();

  if (c.env?.DB) {
    try {
      const estabRows = await c.env.DB.prepare(
        'SELECT id FROM establecimientos ORDER BY creado_en DESC LIMIT 50'
      ).all<{ id: string }>();

      for (const row of estabRows.results ?? []) {
        const ctx = await construirContextoDesdeD1(c.env.DB, row.id, mesEscolar);
        if (!ctx) continue;

        entradasD1.push({ contexto: ctx, origen: 'd1' });

        try {
          const audRow = await c.env.DB.prepare(
            `SELECT ac.creado_en, ac.puntaje_coherencia_global, ac.exposicion_utm_max
             FROM auditorias_coherencia ac
             JOIN anios_escolares ae ON ae.id = ac.anio_escolar_id
             WHERE ae.establecimiento_id = ?
             ORDER BY ac.creado_en DESC
             LIMIT 1`
          )
            .bind(row.id)
            .first<{
              creado_en: string;
              puntaje_coherencia_global: number;
              exposicion_utm_max: number;
            }>();

          if (audRow) {
            auditoriasPorEstabId.set(row.id, {
              fecha: audRow.creado_en.slice(0, 10),
              coherencia_global: Number(audRow.puntaje_coherencia_global ?? 0),
              exposicion_utm: Number(audRow.exposicion_utm_max ?? 0),
            });
          }
        } catch {
          // Si aún no existen auditorías para ese colegio, omitir sin error
        }
      }
    } catch {
      // Fallback limpio a cohorte demo si D1 no tiene establecimientos
    }
  }

  let entradasFinales: EntradaCohorteRed[];
  let modoDatos: 'd1' | 'mixto' | 'demo';

  if (entradasD1.length >= 2) {
    entradasFinales = entradasD1;
    modoDatos = 'd1';
  } else if (entradasD1.length === 1) {
    const rbdReal = entradasD1[0].contexto.perfil.rbd;
    const demoCompl = construirCohorteRedDemo(mesEscolar).filter(
      (e) => e.contexto.perfil.rbd !== rbdReal
    );
    entradasFinales = [...entradasD1, ...demoCompl];
    modoDatos = 'mixto';
  } else {
    entradasFinales = construirCohorteRedDemo(mesEscolar);
    modoDatos = 'demo';
  }

  // Si hay sesión activa con rol DIRECTOR, acotar vista únicamente a su establecimiento asignado
  const token = leerCookieSesion(c.req.header('Cookie'));
  const sesion = await verificarTokenSesion(token, c.env);
  if (sesion.valido && sesion.rol === 'DIRECTOR' && sesion.establecimiento_id) {
    const todasDisponibles = [
      ...entradasD1,
      ...construirCohorteRedDemo(mesEscolar),
    ];
    const matchDirector = todasDisponibles.find(
      (e) => e.contexto.perfil.id === sesion.establecimiento_id
    );
    if (matchDirector) {
      entradasFinales = [matchDirector];
      modoDatos = matchDirector.origen === 'd1' ? 'd1' : 'demo';
    } else {
      entradasFinales = entradasFinales.filter(
        (e) => e.contexto.perfil.id === sesion.establecimiento_id
      );
    }
  }

  const resumen = construirResumenSostenedor({
    entradas: entradasFinales,
    catalogo,
    mesEscolar,
    modoDatos,
    auditoriasPorEstabId,
  });

  return c.json(resumen);
});

app.post('/evaluacion/calcular', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = ContextoEvaluacionInstitucionalSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validación de contrato fallida', detalles: parsed.error.flatten() }, 422);
  }

  const { catalogo, origen } = await obtenerCatalogoNormativo(c.env?.DB);
  const resultado = evaluarSaludInstitucional(parsed.data, catalogo);

  return c.json({ origen_catalogo: origen, evaluacion: resultado });
});

app.post('/perfilador/matriz', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = PerfilEstablecimientoSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Perfil de establecimiento inválido según normativa chilena', detalles: parsed.error.flatten() },
      422
    );
  }

  const { catalogo, origen } = await obtenerCatalogoNormativo(c.env?.DB);
  const obligaciones = filtrarMatrizNormativa(parsed.data, catalogo);

  return c.json({
    origen_catalogo: origen,
    perfil: parsed.data,
    total_obligaciones: obligaciones.length,
    resumen_severidad: {
      grave: obligaciones.filter((o) => o.severidad_sie === 'GRAVE').length,
      menos_grave: obligaciones.filter((o) => o.severidad_sie === 'MENOS_GRAVE').length,
      leve: obligaciones.filter((o) => o.severidad_sie === 'LEVE').length,
      utm_max_teorico: obligaciones.reduce((s, o) => s + o.utm_max, 0),
    },
    obligaciones,
  });
});

// =============================================================================
// 2. AUDITORÍA DOCUMENTAL CRUZADA CON GEMINI 2.5 FLASH + PERSISTENCIA D1
// =============================================================================

app.post('/auditoria/ejecutar', async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = EjecutarAuditoriaRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Datos de auditoría inválidos', detalles: parsed.error.flatten() },
      422
    );
  }

  const { perfil, anio_escolar, utm_referencia_clp, documentos } = parsed.data;

  const perm = verificarPermisoEstablecimiento(c.get('sesion'), perfil.id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  // Control de cuota diaria Gemini en D1 (MAX_AI_RUNS_PER_DAY)
  const cuota = await verificarYConsumirCuotaIA(c.env?.DB, c.env?.MAX_AI_RUNS_PER_DAY);
  if (!cuota.permitido) {
    return c.json(
      {
        error: `Cuota diaria de auditorías IA alcanzada (${cuota.usadas_hoy}/${cuota.max_diario} para ${cuota.fecha_iso}).`,
        codigo: 'CUOTA_IA_EXCEDIDA',
      },
      429
    );
  }

  // Refuerzo obligatorio en backend del sanitizador PII Ley 21.719
  let piiTotalBackend = 0;
  const docsSanitizados = documentos.map((doc) => {
    const scrub = sanitizarPiiChileno(doc.texto_extraido);
    piiTotalBackend += scrub.estadisticas.total;
    return {
      ...doc,
      texto_extraido: scrub.textoSanitizado,
      pii_anonimizado_count: doc.pii_anonimizado_count + scrub.estadisticas.total,
    };
  });

  try {
    const {
      auditoria: auditoriaIa,
      modelo_ia: modeloIaUsado,
      proveedor: proveedorIaUsado,
    } = await ejecutarAuditoriaDocumentalIA(
      c.env,
      perfil,
      anio_escolar,
      docsSanitizados
    );

    const utmMaxTotal = auditoriaIa.hallazgos.reduce((acc, h) => acc + Math.max(0, h.utm_max_estimada), 0);
    const clpMaxTotal = utmMaxTotal * utm_referencia_clp;

    const auditoriaId = `aud-${crypto.randomUUID().slice(0, 12)}`;
    const hallazgosConId = auditoriaIa.hallazgos.map((h, idx) => ({
      id: `${auditoriaId}-h${idx + 1}`,
      ...h,
      estado_resolucion: 'ABIERTO' as const,
    }));

    let persistidoEnD1 = false;
    if (c.env?.DB) {
      const anioEscolarId = await obtenerAnioEscolarId(c.env.DB, perfil.id, anio_escolar);
      if (anioEscolarId) {
        try {
          const bundleHash = await sha256Hex(
            docsSanitizados.map((d) => `${d.tipo_documento}:${d.sha256_archivo}`).join('|')
          );

          await c.env.DB.prepare(
            `INSERT INTO auditorias_coherencia (
              id, anio_escolar_id, modelo_ia, prompt_version, documentos_hash_bundle,
              puntaje_coherencia_global, puntaje_cumplimiento_normativo, puntaje_coherencia_inclusiva,
              exposicion_utm_max, normas_derogadas_json, verificadores_pme_json,
              resumen_ejecutivo, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              auditoriaId,
              anioEscolarId,
              modeloIaUsado,
              'cl-sie-2026-v3',
              bundleHash,
              auditoriaIa.puntaje_coherencia_global,
              auditoriaIa.puntaje_cumplimiento_normativo,
              auditoriaIa.puntaje_coherencia_inclusiva,
              utmMaxTotal,
              JSON.stringify(auditoriaIa.normas_derogadas_detectadas),
              JSON.stringify(auditoriaIa.verificadores_pme_a_elevar),
              auditoriaIa.resumen_ejecutivo,
              JSON.stringify(auditoriaIa)
            )
            .run();

          for (const h of hallazgosConId) {
            await c.env.DB.prepare(
              `INSERT INTO hallazgos_coherencia (
                id, auditoria_id, tipo_hallazgo, severidad, documento_origen,
                referencia_pagina, articulo_referencia, norma_relacionada,
                descripcion, cita_textual_relevante, recomendacion_accionable,
                clausula_remedial, cargo_responsable, utm_max_estimada, estado_resolucion
              ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'ABIERTO')`
            )
              .bind(
                h.id,
                auditoriaId,
                h.tipo_hallazgo,
                h.severidad,
                h.documento_origen,
                h.referencia_pagina,
                h.articulo_referencia,
                h.descripcion,
                h.cita_textual_relevante,
                h.recomendacion_accionable,
                h.clausula_remedial_consejo_escolar,
                h.cargo_responsable,
                h.utm_max_estimada
              )
              .run();
          }

          await registrarAuditLog(c.env.DB, {
            establecimientoId: perfil.id,
            accion: 'EJECUTAR_AUDITORIA_IA',
            entidad: 'auditorias_coherencia',
            entidadId: auditoriaId,
            detalle: {
              proveedor: proveedorIaUsado,
              modelo: modeloIaUsado,
              documentos: docsSanitizados.map((d) => d.tipo_documento),
              hallazgos_count: hallazgosConId.length,
              exposicion_utm_max: utmMaxTotal,
              pii_scrubbed_backend: piiTotalBackend,
            },
          });

          persistidoEnD1 = true;
        } catch {
          // Si faltara la migración 0003 en algún entorno, devolver resultado IA sin fallar
        }
      }
    }

    await registrarBitacora(c.env?.DB, c.get('sesion'), {
      accion: 'EJECUTAR_AUDITORIA',
      entidad: 'auditoria',
      entidad_id: auditoriaId,
      establecimiento_id: perfil.id,
      detalle: {
        proveedor: proveedorIaUsado,
        coherencia_global: auditoriaIa.puntaje_coherencia_global,
        exposicion_utm_max: utmMaxTotal,
        hallazgos_count: hallazgosConId.length,
      },
    });

    return c.json({
      ok: true,
      auditoria_id: auditoriaId,
      modelo_ia: modeloIaUsado,
      proveedor_ia: proveedorIaUsado,
      persistido_en_d1: persistidoEnD1,
      pii_anonimizado_backend: piiTotalBackend,
      exposicion_resumen: {
        utm_max: utmMaxTotal,
        clp_max: clpMaxTotal,
        utm_referencia_clp,
      },
      auditoria: auditoriaIa,
      hallazgos: hallazgosConId,
    });
  } catch (err) {
    if (err instanceof AiConfigError) {
      return c.json(
        {
          error: err.message,
          codigo: 'IA_API_KEY_NO_CONFIGURADA',
          instrucciones:
            'Configura GROQ_API_KEY (recomendado) o GEMINI_API_KEY en .dev.vars (local) o como Secret en Cloudflare Pages.',
        },
        503
      );
    }
    if (err instanceof AiProviderHttpError) {
      return c.json(
        { error: err.message, codigo: err.codigo },
        err.status as 413 | 429 | 502
      );
    }

    const msg = err instanceof Error ? err.message : 'Error inesperado al ejecutar auditoría IA';
    return c.json({ error: msg }, 502);
  }
});

app.get('/auditorias/historial', async (c) => {
  const establecimientoId = (c.req.query('establecimiento_id') ?? 'estab-slep-01').trim();
  const auditoriasD1: AuditoriaHistorialItem[] = [];

  if (c.env?.DB) {
    try {
      const audRows = await c.env.DB.prepare(
        `SELECT ac.id, ac.creado_en, ac.modelo_ia,
                ac.puntaje_coherencia_global,
                ac.puntaje_cumplimiento_normativo,
                ac.puntaje_coherencia_inclusiva,
                ac.exposicion_utm_max,
                ae.utm_referencia_clp
         FROM auditorias_coherencia ac
         JOIN anios_escolares ae ON ae.id = ac.anio_escolar_id
         WHERE ae.establecimiento_id = ?
         ORDER BY ac.creado_en ASC
         LIMIT 20`
      )
        .bind(establecimientoId)
        .all<Record<string, unknown>>();

      const nombresMeses = [
        '',
        'Enero',
        'Febrero',
        'Marzo',
        'Abril',
        'Mayo',
        'Junio',
        'Julio',
        'Agosto',
        'Septiembre',
        'Octubre',
        'Noviembre',
        'Diciembre',
      ];

      for (const row of audRows.results ?? []) {
        const audId = String(row.id);
        const hRows = await c.env.DB.prepare(
          'SELECT severidad, utm_max_estimada, estado_resolucion FROM hallazgos_coherencia WHERE auditoria_id = ?'
        )
          .bind(audId)
          .all<{ severidad: string; utm_max_estimada: number; estado_resolucion: string }>();

        const hallazgos = hRows.results ?? [];
        const hallazgosTotales = hallazgos.length;
        const hallazgosCriticos = hallazgos.filter((h) => h.severidad === 'CRITICA').length;
        let utmInicial = 0;
        let utmMitigada = 0;
        let subsanados = 0;

        for (const h of hallazgos) {
          const utm = Math.max(0, Number(h.utm_max_estimada ?? 0));
          utmInicial += utm;
          if (h.estado_resolucion === 'RESUELTO' || h.estado_resolucion === 'DESCARTADO') {
            utmMitigada += utm;
            subsanados += 1;
          }
        }

        if (utmInicial === 0 && Number(row.exposicion_utm_max ?? 0) > 0) {
          utmInicial = Number(row.exposicion_utm_max);
        }
        const utmVigente = Math.max(0, utmInicial - utmMitigada);
        const utmClp = Number(row.utm_referencia_clp ?? UTM_REFERENCIA_CL_2026);

        const fechaIso = String(row.creado_en ?? new Date().toISOString()).slice(0, 10);
        const mesRaw = Number(fechaIso.slice(5, 7));
        const mesEscolar = Math.min(12, Math.max(3, Number.isInteger(mesRaw) ? mesRaw : 9));

        auditoriasD1.push({
          id: audId,
          fecha_iso: fechaIso,
          etiqueta_corte: `${nombresMeses[mesEscolar] || 'Corte'} — Auditoría D1`,
          mes_escolar: mesEscolar,
          proveedor_ia: String(row.modelo_ia ?? 'groq/openai/gpt-oss-120b'),
          coherencia_global: Number(row.puntaje_coherencia_global ?? 0),
          cumplimiento_normativo: Number(row.puntaje_cumplimiento_normativo ?? 0),
          coherencia_inclusiva: Number(row.puntaje_coherencia_inclusiva ?? 0),
          exposicion_utm_inicial: utmInicial,
          exposicion_utm_vigente: utmVigente,
          exposicion_utm_mitigada: utmMitigada,
          exposicion_clp_vigente: utmVigente * utmClp,
          hallazgos_totales: hallazgosTotales,
          hallazgos_criticos: hallazgosCriticos,
          hallazgos_subsanados: subsanados,
          origen: 'd1',
        });
      }
    } catch {
      // Fallback limpio a serie demo si D1 aún no tiene auditorías
    }
  }

  const respuesta = ensamblarHistorialAuditorias({
    establecimientoId,
    auditoriasD1,
    utmClp: UTM_REFERENCIA_CL_2026,
  });

  return c.json(respuesta);
});

app.get('/auditorias/:establecimientoId', async (c) => {
  const establecimientoId = c.req.param('establecimientoId');
  if (!c.env?.DB) {
    return c.json({ auditorias: [] });
  }

  try {
    const audRows = await c.env.DB.prepare(
      `SELECT ac.*
       FROM auditorias_coherencia ac
       JOIN anios_escolares ae ON ae.id = ac.anio_escolar_id
       WHERE ae.establecimiento_id = ?
       ORDER BY ac.creado_en DESC
       LIMIT 10`
    )
      .bind(establecimientoId)
      .all<Record<string, unknown>>();

    const auditorias = [];
    for (const row of audRows.results ?? []) {
      const hRows = await c.env.DB.prepare(
        'SELECT * FROM hallazgos_coherencia WHERE auditoria_id = ? ORDER BY severidad, id'
      )
        .bind(String(row.id))
        .all<Record<string, unknown>>();

      auditorias.push({
        id: String(row.id),
        modelo_ia: String(row.modelo_ia),
        puntaje_coherencia_global: Number(row.puntaje_coherencia_global),
        puntaje_cumplimiento_normativo: Number(row.puntaje_cumplimiento_normativo ?? 0),
        puntaje_coherencia_inclusiva: Number(row.puntaje_coherencia_inclusiva ?? 0),
        exposicion_utm_max: Number(row.exposicion_utm_max ?? 0),
        resumen_ejecutivo: String(row.resumen_ejecutivo),
        creado_en: String(row.creado_en),
        hallazgos: hRows.results ?? [],
      });
    }

    return c.json({ auditorias });
  } catch {
    return c.json({ auditorias: [] });
  }
});

app.patch('/hallazgos/:hallazgoId/estado', async (c) => {
  const hallazgoId = c.req.param('hallazgoId');
  let body: { estado_resolucion?: unknown; establecimiento_id?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const estadoParsed = EstadoResolucionHallazgoSchema.safeParse(body.estado_resolucion);
  if (!estadoParsed.success) {
    return c.json(
      { error: 'estado_resolucion debe ser ABIERTO, EN_CONSEJO_ESCOLAR, RESUELTO o DESCARTADO' },
      422
    );
  }

  const estado = estadoParsed.data;
  const resueltoInt = estado === 'RESUELTO' ? 1 : 0;

  let establecimientoObjetivoId = body.establecimiento_id ?? null;
  if (c.env?.DB) {
    try {
      const ownerRow = await c.env.DB.prepare(
        `SELECT ae.establecimiento_id
         FROM hallazgos_coherencia hc
         JOIN auditorias_coherencia ac ON ac.id = hc.auditoria_id
         JOIN anios_escolares ae ON ae.id = ac.anio_escolar_id
         WHERE hc.id = ? LIMIT 1`
      )
        .bind(hallazgoId)
        .first<{ establecimiento_id: string }>();
      if (ownerRow?.establecimiento_id) {
        establecimientoObjetivoId = ownerRow.establecimiento_id;
      }
    } catch {
      // Continuar con body.establecimiento_id
    }
  }

  const perm = verificarPermisoEstablecimiento(c.get('sesion'), establecimientoObjetivoId);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(
        `UPDATE hallazgos_coherencia
         SET estado_resolucion = ?, resuelto = ?, actualizado_en = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
         WHERE id = ?`
      )
        .bind(estado, resueltoInt, hallazgoId)
        .run();

      await registrarAuditLog(c.env.DB, {
        establecimientoId: body.establecimiento_id ?? 'GLOBAL',
        accion: 'ACTUALIZAR_ESTADO_HALLAZGO',
        entidad: 'hallazgos_coherencia',
        entidadId: hallazgoId,
        detalle: { estado_resolucion: estado },
      });
    } catch {
      // Si es un hallazgo de sesión demo no persistido en D1, responder OK igualmente
    }
  }

  await registrarBitacora(c.env?.DB, c.get('sesion'), {
    accion: 'ACTUALIZAR_HALLAZGO',
    entidad: 'hallazgo',
    entidad_id: hallazgoId,
    establecimiento_id: establecimientoObjetivoId,
    detalle: { estado_resolucion: estado },
  });

  return c.json({ ok: true, hallazgo_id: hallazgoId, estado_resolucion: estado });
});

// =============================================================================
// 3. CRUD REAL EN D1: ESTABLECIMIENTOS, ACCIONES PME Y PROTOCOLOS
// =============================================================================

app.get('/establecimientos', async (c) => {
  if (!c.env?.DB) return c.json({ establecimientos: [] });
  try {
    const res = await c.env.DB.prepare(
      `SELECT e.id, e.rbd, e.dv_rbd, e.nombre, e.dependencia, e.comuna, e.region, e.matricula_actual
       FROM establecimientos e
       ORDER BY e.creado_en DESC`
    ).all<Record<string, unknown>>();
    return c.json({ establecimientos: res.results ?? [] });
  } catch {
    return c.json({ establecimientos: [] });
  }
});

app.get('/establecimientos/:id/contexto', async (c) => {
  const id = c.req.param('id');
  if (!c.env?.DB) {
    return c.json({ error: 'Base de datos D1 no disponible en este entorno' }, 503);
  }

  const mesQuery = Number(c.req.query('mes'));
  const mes = Number.isInteger(mesQuery) && mesQuery >= 3 && mesQuery <= 12 ? mesQuery : 9;

  const contexto = await construirContextoDesdeD1(c.env.DB, id, mes);
  if (!contexto) {
    return c.json({ error: 'Establecimiento no encontrado en D1' }, 404);
  }

  const { catalogo } = await obtenerCatalogoNormativo(c.env.DB);
  const evaluacion = evaluarSaludInstitucional(contexto, catalogo);
  const matriz = filtrarMatrizNormativa(contexto.perfil, catalogo);

  return c.json({
    origen_datos: 'd1',
    contexto,
    evaluacion,
    matriz_normativa: matriz,
  });
});

app.post('/establecimientos', async (c) => {
  const sesion = c.get('sesion');
  if (sesion?.rol === 'DIRECTOR') {
    return c.json({ error: MENSAJE_PERMISO_DIRECTOR, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible' }, 503);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = PerfilEstablecimientoSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'Perfil de establecimiento inválido', detalles: parsed.error.flatten() },
      422
    );
  }

  const perfil: PerfilEstablecimiento = parsed.data;
  const db = c.env.DB;

  const tipoSostenedor =
    perfil.dependencia === 'MUNICIPAL_SLEP'
      ? 'SLEP'
      : perfil.dependencia === 'PARTICULAR_SUBVENCIONADO'
        ? 'FUNDACION_SIN_FINES_LUCRO'
        : perfil.dependencia === 'PARTICULAR_PAGADO'
          ? 'SOCIEDAD_PARTICULAR_PAGADA'
          : 'ADM_DELEGADA_DL3166';

  try {
    // 1. Sostenedor (reutiliza si existe el mismo RUT)
    const sostExistente = await db
      .prepare('SELECT id FROM sostenedores WHERE rut = ? LIMIT 1')
      .bind(perfil.rut_sostenedor)
      .first<{ id: string }>();

    const sostenedorId = sostExistente?.id ?? `sost-${crypto.randomUUID().slice(0, 10)}`;
    if (!sostExistente) {
      await db
        .prepare(
          `INSERT INTO sostenedores (id, rut, razon_social, tipo_sostenedor, region, comuna)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(
          sostenedorId,
          perfil.rut_sostenedor,
          perfil.nombre_sostenedor,
          tipoSostenedor,
          perfil.region,
          perfil.comuna
        )
        .run();
    }

    // 2. Establecimiento
    const establecimientoId = perfil.id.startsWith('estab-')
      ? perfil.id
      : `estab-${crypto.randomUUID().slice(0, 10)}`;

    await db
      .prepare(
        `INSERT INTO establecimientos (
          id, sostenedor_id, rbd, dv_rbd, nombre, comuna, region,
          dependencia, imparte_parvularia, imparte_basica, imparte_media,
          tiene_convenio_sep, tiene_pie, tiene_jec, adscrito_sae,
          sujeto_compras_publicas, tiene_cobro_financiamiento_compartido,
          matricula_actual, ive_sinae_pct, categoria_desempeno_agencia
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        establecimientoId,
        sostenedorId,
        perfil.rbd,
        perfil.dv_rbd,
        perfil.nombre,
        perfil.comuna,
        perfil.region,
        perfil.dependencia,
        perfil.imparte_parvularia ? 1 : 0,
        perfil.imparte_basica ? 1 : 0,
        perfil.imparte_media ? 1 : 0,
        perfil.tiene_convenio_sep ? 1 : 0,
        perfil.tiene_pie ? 1 : 0,
        perfil.tiene_jec ? 1 : 0,
        perfil.adscrito_sae ? 1 : 0,
        perfil.sujeto_compras_publicas ? 1 : 0,
        perfil.tiene_cobro_financiamiento_compartido ? 1 : 0,
        perfil.matricula_actual,
        perfil.ive_sinae_pct,
        perfil.categoria_desempeno_agencia
      )
      .run();

    // 3. Año Escolar 2026
    const anioEscolarId = `anio-2026-${establecimientoId}`;
    await db
      .prepare(
        `INSERT INTO anios_escolares (id, establecimiento_id, anio, fecha_inicio, fecha_termino, utm_referencia_clp, estado)
         VALUES (?, ?, 2026, '2026-03-01', '2026-12-18', ?, 'EN_CURSO')`
      )
      .bind(anioEscolarId, establecimientoId, UTM_REFERENCIA_CL_2026)
      .run();

    // 4. Matriz automática en cumplimiento_normativo filtrada desde catalogo_normativo
    const { catalogo } = await obtenerCatalogoNormativo(db);
    const aplicables = filtrarMatrizNormativa({ ...perfil, id: establecimientoId }, catalogo);

    for (const norma of aplicables) {
      await db
        .prepare(
          `INSERT INTO cumplimiento_normativo (id, anio_escolar_id, codigo_norma, estado, porcentaje_avance)
           VALUES (?, ?, ?, 'PENDIENTE', 0)`
        )
        .bind(`cn-${crypto.randomUUID().slice(0, 12)}`, anioEscolarId, norma.codigo)
        .run();
    }

    await registrarAuditLog(db, {
      establecimientoId,
      accion: 'CREAR_ESTABLECIMIENTO',
      entidad: 'establecimientos',
      entidadId: establecimientoId,
      detalle: {
        rbd: perfil.rbd,
        dependencia: perfil.dependencia,
        obligaciones_generadas: aplicables.length,
      },
    });

    await registrarBitacora(db, c.get('sesion'), {
      accion: 'CREAR_ESTABLECIMIENTO',
      entidad: 'establecimiento',
      entidad_id: establecimientoId,
      establecimiento_id: establecimientoId,
      detalle: {
        rbd: perfil.rbd,
        nombre: perfil.nombre,
        dependencia: perfil.dependencia,
      },
    });

    const contexto = await construirContextoDesdeD1(db, establecimientoId, 9);
    const evaluacion = contexto ? evaluarSaludInstitucional(contexto, catalogo) : null;

    return c.json(
      {
        ok: true,
        establecimiento_id: establecimientoId,
        anio_escolar_id: anioEscolarId,
        obligaciones_generadas: aplicables.length,
        contexto,
        evaluacion,
      },
      201
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error al registrar establecimiento';
    return c.json({ error: msg }, 409);
  }
});

app.post('/pme/acciones', async (c) => {
  if (!c.env?.DB) return c.json({ error: 'Binding D1 DB no disponible' }, 503);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = CrearAccionPmeSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de acción PME inválidos', detalles: parsed.error.flatten() }, 422);
  }

  const d = parsed.data;
  const perm = verificarPermisoEstablecimiento(c.get('sesion'), d.establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  const anioEscolarId = await obtenerAnioEscolarId(c.env.DB, d.establecimiento_id, d.anio_escolar);
  if (!anioEscolarId) {
    return c.json(
      { error: 'Establecimiento no registrado en D1. Registra tu colegio propio primero.' },
      404
    );
  }

  const accionId = `acc-${crypto.randomUUID().slice(0, 10)}`;
  await c.env.DB.prepare(
    `INSERT INTO pme_acciones (
      id, anio_escolar_id, codigo_accion, nombre, dimension, subdimension,
      fuente_financiamiento, cargo_responsable, presupuesto_planificado_clp,
      presupuesto_ejecutado_clp, avance_pedagogico_pct, fecha_inicio_plan, fecha_termino_plan
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-03-01', '2026-12-15')`
  )
    .bind(
      accionId,
      anioEscolarId,
      d.codigo_accion,
      d.nombre,
      d.dimension,
      d.subdimension,
      d.fuente_financiamiento,
      d.cargo_responsable,
      d.presupuesto_planificado_clp,
      d.presupuesto_ejecutado_clp,
      d.avance_pedagogico_pct
    )
    .run();

  if (d.evidencia_nivel_maximo > 0) {
    await c.env.DB.prepare(
      `INSERT INTO evidencias (id, accion_id, titulo, tipo_verificador, nivel_calidad, fecha_carga, validado_por_utp)
       VALUES (?, ?, ?, 'REGISTRO_INICIAL', ?, strftime('%Y-%m-%d', 'now'), 0)`
    )
      .bind(`ev-${crypto.randomUUID().slice(0, 10)}`, accionId, d.evidencias_resumen, d.evidencia_nivel_maximo)
      .run();
  }

  await registrarAuditLog(c.env.DB, {
    establecimientoId: d.establecimiento_id,
    accion: 'CREAR_ACCION_PME',
    entidad: 'pme_acciones',
    entidadId: accionId,
    detalle: { codigo_accion: d.codigo_accion, presupuesto_planificado_clp: d.presupuesto_planificado_clp },
  });

  await registrarBitacora(c.env.DB, c.get('sesion'), {
    accion: 'CREAR_ACCION_PME',
    entidad: 'accion_pme',
    entidad_id: accionId,
    establecimiento_id: d.establecimiento_id,
    detalle: { codigo_accion: d.codigo_accion, dimension: d.dimension },
  });

  return c.json({ ok: true, id: accionId }, 201);
});

app.patch('/pme/acciones/:id/avance', async (c) => {
  if (!c.env?.DB) return c.json({ error: 'Binding D1 DB no disponible' }, 503);

  const accionId = c.req.param('id');
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = ActualizarAvanceAccionSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de avance inválidos', detalles: parsed.error.flatten() }, 422);
  }

  const d = parsed.data;
  const accRow = await c.env.DB.prepare(
    `SELECT a.id, ae.establecimiento_id
     FROM pme_acciones a
     JOIN anios_escolares ae ON ae.id = a.anio_escolar_id
     WHERE a.id = ? LIMIT 1`
  )
    .bind(accionId)
    .first<{ id: string; establecimiento_id: string }>();

  if (!accRow) {
    return c.json({ error: 'Acción PME no encontrada en D1' }, 404);
  }

  const perm = verificarPermisoEstablecimiento(c.get('sesion'), accRow.establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  const hitoId = `hito-${crypto.randomUUID().slice(0, 10)}`;
  await c.env.DB.prepare(
    `INSERT INTO pme_hitos_monitoreo (id, accion_id, periodo, fecha_registro, avance_fisico_pct, monto_ejecutado_acumulado_clp, justificacion_desviacion)
     VALUES (?, ?, ?, strftime('%Y-%m-%d', 'now'), ?, ?, ?)`
  )
    .bind(
      hitoId,
      accionId,
      d.periodo,
      d.porcentaje_implementacion_actual,
      d.monto_ejecutado_acumulado_clp,
      d.justificacion_desviacion ?? null
    )
    .run();

  await c.env.DB.prepare(
    `UPDATE pme_acciones
     SET avance_pedagogico_pct = ?, presupuesto_ejecutado_clp = ?
     WHERE id = ?`
  )
    .bind(d.porcentaje_implementacion_actual, d.monto_ejecutado_acumulado_clp, accionId)
    .run();

  await registrarAuditLog(c.env.DB, {
    establecimientoId: accRow.establecimiento_id,
    accion: 'ACTUALIZAR_AVANCE_PME',
    entidad: 'pme_acciones',
    entidadId: accionId,
    detalle: {
      hito_id: hitoId,
      periodo: d.periodo,
      porcentaje_implementacion_actual: d.porcentaje_implementacion_actual,
      monto_ejecutado_acumulado_clp: d.monto_ejecutado_acumulado_clp,
    },
  });

  await registrarBitacora(c.env.DB, c.get('sesion'), {
    accion: 'ACTUALIZAR_ACCION_PME',
    entidad: 'accion_pme',
    entidad_id: accionId,
    establecimiento_id: accRow.establecimiento_id,
    detalle: {
      periodo: d.periodo,
      porcentaje_implementacion_actual: d.porcentaje_implementacion_actual,
    },
  });

  return c.json({ ok: true, accion_id: accionId, hito_id: hitoId });
});

app.post('/protocolos', async (c) => {
  if (!c.env?.DB) return c.json({ error: 'Binding D1 DB no disponible' }, 503);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = CrearProtocoloSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de protocolo inválidos', detalles: parsed.error.flatten() }, 422);
  }

  const d = parsed.data;
  const perm = verificarPermisoEstablecimiento(c.get('sesion'), d.establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }
  if (contienePosiblePiiEnCodigo(d.codigo_caso_anonimo)) {
    return c.json(
      { error: 'Privacidad Ley 21.719: codigo_caso_anonimo no puede contener RUT, correos ni nombres.' },
      422
    );
  }

  const anioEscolarId = await obtenerAnioEscolarId(c.env.DB, d.establecimiento_id, d.anio_escolar);
  if (!anioEscolarId) {
    return c.json(
      { error: 'Establecimiento no registrado en D1. Registra tu colegio propio primero.' },
      404
    );
  }

  const fechaInicio = new Date(d.fecha_activacion);
  const fechaLimite = new Date(fechaInicio.getTime() + 60 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const resumenLimpio = sanitizarPiiChileno(d.resumen_anonimo).textoSanitizado;
  const protoId = `prot-${crypto.randomUUID().slice(0, 10)}`;

  await c.env.DB.prepare(
    `INSERT INTO bitacora_protocolos (
      id, anio_escolar_id, codigo_caso_anonimo, tipo_protocolo, fecha_activacion,
      estado, medida_proteccion_dia_1, tiene_suspension_cautelar, dias_habiles_suspension,
      monitoreo_pedagogico_suspension, fecha_limite_investigacion, es_expulsion_o_cancelacion,
      notificado_sie_seremi_5_dias, observacion_anonimizada
    ) VALUES (?, ?, ?, ?, ?, 'ABIERTO', ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      protoId,
      anioEscolarId,
      d.codigo_caso_anonimo,
      d.tipo_protocolo,
      d.fecha_activacion,
      d.medida_proteccion_dia_1 ? 1 : 0,
      d.tiene_suspension_cautelar ? 1 : 0,
      d.dias_habiles_suspension,
      d.monitoreo_pedagogico_suspension ? 1 : 0,
      fechaLimite,
      d.es_expulsion_o_cancelacion ? 1 : 0,
      d.notificado_sie_seremi_5_dias ? 1 : 0,
      resumenLimpio
    )
    .run();

  await registrarAuditLog(c.env.DB, {
    establecimientoId: d.establecimiento_id,
    accion: 'ACTIVAR_PROTOCOLO_ANONIMIZADO',
    entidad: 'bitacora_protocolos',
    entidadId: protoId,
    detalle: {
      codigo_caso_anonimo: d.codigo_caso_anonimo,
      tipo_protocolo: d.tipo_protocolo,
      fecha_limite_investigacion: fechaLimite,
    },
  });

  return c.json({ ok: true, id: protoId, fecha_limite_investigacion: fechaLimite }, 201);
});

// =============================================================================
// 4. FASE 3: IMPORTADORES CSV MASIVOS (db.batch) + EVIDENCIAS + CIERRE ANUAL
// =============================================================================

app.post('/importar/pme', async (c) => {
  if (!c.env?.DB) return c.json({ error: 'Binding D1 DB no disponible' }, 503);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const schema = z.object({
    establecimiento_id: z.string().min(1),
    anio_escolar: z.number().int().default(2026),
    filas: z.array(CsvAccionPmeRowSchema).min(1).max(300),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Filas CSV PME inválidas', detalles: parsed.error.flatten() }, 422);
  }

  const { establecimiento_id, anio_escolar, filas } = parsed.data;
  const perm = verificarPermisoEstablecimiento(c.get('sesion'), establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }
  const anioEscolarId = await obtenerAnioEscolarId(c.env.DB, establecimiento_id, anio_escolar);
  if (!anioEscolarId) {
    return c.json({ error: 'Registra primero un establecimiento propio en D1 para importar CSV.' }, 404);
  }

  const stmts = filas.map((f) => {
    const fuenteDb =
      f.fuente_financiamiento === 'PRIVADO' || f.fuente_financiamiento === 'SIN_COSTO'
        ? 'RECURSOS_PROPIOS'
        : f.fuente_financiamiento;
    return c.env.DB!.prepare(
      `INSERT INTO pme_acciones (
        id, anio_escolar_id, codigo_accion, nombre, dimension, subdimension,
        fuente_financiamiento, cargo_responsable, presupuesto_planificado_clp,
        presupuesto_ejecutado_clp, avance_pedagogico_pct, tipo_gasto, objetivo_estrategico_texto,
        fecha_inicio_plan, fecha_termino_plan
      ) VALUES (?, ?, ?, ?, ?, 'Importación CSV', ?, ?, ?, 0, ?, ?, ?, '2026-03-01', '2026-12-15')`
    ).bind(
      `acc-${crypto.randomUUID().slice(0, 10)}`,
      anioEscolarId,
      f.codigo_accion,
      f.nombre,
      f.dimension,
      fuenteDb,
      f.cargo_responsable,
      f.presupuesto_asignado_clp,
      f.avance_pct,
      f.tipo_gasto,
      f.objetivo_estrategico
    );
  });

  await c.env.DB.batch(stmts);

  await registrarAuditLog(c.env.DB, {
    establecimientoId: establecimiento_id,
    accion: 'IMPORTAR_CSV_PME',
    entidad: 'pme_acciones',
    entidadId: anioEscolarId,
    detalle: { cantidad_filas: filas.length },
  });

  return c.json({ ok: true, importadas: filas.length }, 201);
});

app.post('/importar/finanzas', async (c) => {
  if (!c.env?.DB) return c.json({ error: 'Binding D1 DB no disponible' }, 503);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const schema = z.object({
    establecimiento_id: z.string().min(1),
    anio_escolar: z.number().int().default(2026),
    filas: z.array(CsvMovimientoFinancieroRowSchema).min(1).max(500),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Filas CSV Financieras inválidas', detalles: parsed.error.flatten() }, 422);
  }

  const { establecimiento_id, anio_escolar, filas } = parsed.data;
  const perm = verificarPermisoEstablecimiento(c.get('sesion'), establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }
  const anioEscolarId = await obtenerAnioEscolarId(c.env.DB, establecimiento_id, anio_escolar);
  if (!anioEscolarId) {
    return c.json({ error: 'Registra primero un establecimiento propio en D1 para importar CSV.' }, 404);
  }

  // Mapear códigos de acción existentes para vincular automáticamente (o dejar NULL si descalce SIE)
  const accRows = await c.env.DB.prepare(
    'SELECT id, codigo_accion FROM pme_acciones WHERE anio_escolar_id = ?'
  )
    .bind(anioEscolarId)
    .all<{ id: string; codigo_accion: string }>();

  const mapaCodigos = new Map((accRows.results ?? []).map((r) => [r.codigo_accion.toUpperCase(), r.id]));
  let descalcesDetectados = 0;

  const stmts = filas.map((f) => {
    const codigo = f.codigo_accion_pme.trim().toUpperCase();
    const accionId = codigo ? (mapaCodigos.get(codigo) ?? null) : null;
    if (!accionId && (f.fuente_financiamiento === 'SEP' || f.fuente_financiamiento === 'PIE')) {
      descalcesDetectados += 1;
    }
    return c.env.DB!.prepare(
      `INSERT INTO presupuesto_movimientos (
        id, anio_escolar_id, accion_id, fuente, cuenta_sie, fecha_egreso,
        monto_clp, numero_documento_tributario, glosa, estado_rendicion_sie,
        tipo_gasto, modalidad_compra, rut_proveedor_raw
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      `mov-${crypto.randomUUID().slice(0, 10)}`,
      anioEscolarId,
      accionId,
      f.fuente_financiamiento,
      `SIE-${f.tipo_gasto}`,
      f.fecha_gasto,
      f.monto_clp,
      f.numero_documento,
      f.concepto,
      f.estado_rendicion_sie,
      f.tipo_gasto,
      f.modalidad_compra,
      f.rut_proveedor
    );
  });

  await c.env.DB.batch(stmts);

  await registrarAuditLog(c.env.DB, {
    establecimientoId: establecimiento_id,
    accion: 'IMPORTAR_CSV_FINANZAS_SIE',
    entidad: 'presupuesto_movimientos',
    entidadId: anioEscolarId,
    detalle: { cantidad_filas: filas.length, descalces_sie_detectados: descalcesDetectados },
  });

  return c.json({ ok: true, importadas: filas.length, descalces_detectados: descalcesDetectados }, 201);
});

app.post('/importar/resultados', async (c) => {
  if (!c.env?.DB) return c.json({ error: 'Binding D1 DB no disponible' }, 503);

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const schema = z.object({
    establecimiento_id: z.string().min(1),
    anio_escolar: z.number().int().default(2026),
    eficiencia: z.array(CsvEficienciaInternaRowSchema).optional().default([]),
    resultados: z.array(CsvResultadoAprendizajeRowSchema).optional().default([]),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Filas CSV de Resultados/Eficiencia inválidas', detalles: parsed.error.flatten() }, 422);
  }

  const { establecimiento_id, anio_escolar, eficiencia, resultados } = parsed.data;
  const perm = verificarPermisoEstablecimiento(c.get('sesion'), establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }
  if (eficiencia.length === 0 && resultados.length === 0) {
    return c.json({ error: 'Debe enviar filas de eficiencia o resultados de aprendizaje.' }, 422);
  }

  const anioEscolarId = await obtenerAnioEscolarId(c.env.DB, establecimiento_id, anio_escolar);
  if (!anioEscolarId) {
    return c.json({ error: 'Registra primero un establecimiento propio en D1 para importar CSV.' }, 404);
  }

  const mesPorPeriodo: Record<string, number> = {
    MARZO: 3,
    SEMESTRE_1: 7,
    CIERRE_ANUAL: 12,
  };

  const stmts = [
    ...eficiencia.map((e, idx) => {
      const mes = Math.min(12, Math.max(1, (mesPorPeriodo[e.periodo] ?? 12) - (idx % 2)));
      const retencion =
        e.matricula_inicial > 0
          ? Number((((e.matricula_inicial - e.retiros) / e.matricula_inicial) * 100).toFixed(1))
          : 100;
      return c.env.DB!.prepare(
        `INSERT OR REPLACE INTO indicadores_eficiencia (
          id, anio_escolar_id, mes, tasa_asistencia_pct, tasa_inasistencia_grave_pct,
          tasa_retencion_pct, tasa_aprobacion_proyectada_pct, periodo_etiqueta,
          nivel_educativo, matricula_inicial, matricula_final, retiros, tasa_repitencia_pct
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        `ef-${anioEscolarId}-${e.periodo}-${idx}`,
        anioEscolarId,
        mes,
        e.asistencia_promedio_pct,
        e.inasistencia_grave_pct,
        retencion,
        e.aprobacion_pct,
        e.periodo,
        e.nivel_educativo,
        e.matricula_inicial,
        e.matricula_final,
        e.retiros,
        e.repitencia_pct
      );
    }),
    ...resultados.map((r) =>
      c.env.DB!.prepare(
        `INSERT INTO resultados_aprendizaje (
          id, anio_escolar_id, instrumento, nivel_evaluado, asignatura,
          puntaje_o_logro_pct, cobertura_estudiantes_pct, fecha_aplicacion,
          pct_adecuado, pct_elemental, pct_insuficiente
        ) VALUES (?, ?, ?, ?, ?, ?, 92.0, strftime('%Y-%m-%d', 'now'), ?, ?, ?)`
      ).bind(
        `res-${crypto.randomUUID().slice(0, 10)}`,
        anioEscolarId,
        r.instrumento,
        r.nivel_curso,
        r.asignatura,
        r.logro_pct,
        r.pct_adecuado,
        r.pct_elemental,
        r.pct_insuficiente
      )
    ),
  ];

  await c.env.DB.batch(stmts);

  await registrarAuditLog(c.env.DB, {
    establecimientoId: establecimiento_id,
    accion: 'IMPORTAR_CSV_RESULTADOS_SIGE',
    entidad: 'resultados_aprendizaje',
    entidadId: anioEscolarId,
    detalle: { eficiencia_count: eficiencia.length, resultados_count: resultados.length },
  });

  return c.json(
    { ok: true, importadas_eficiencia: eficiencia.length, importadas_resultados: resultados.length },
    201
  );
});

app.get('/evidencias', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible.' }, 503);
  }

  const establecimientoId = c.req.query('establecimiento_id')?.trim();
  const entidadTipo = c.req.query('entidad_tipo')?.trim().toUpperCase();
  const entidadId = c.req.query('entidad_id')?.trim();

  if (!establecimientoId) {
    return c.json({ error: 'Debes indicar establecimiento_id para consultar evidencias.' }, 400);
  }

  const perm = verificarPermisoEstablecimiento(c.get('sesion'), establecimientoId);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  if (entidadTipo && !ENTIDAD_TIPOS_PERMITIDOS.includes(entidadTipo as EntidadTipoEvidencia)) {
    return c.json({ error: 'entidad_tipo debe ser NORMA o PME.' }, 400);
  }

  try {
    let query = `SELECT id, establecimiento_id, entidad_tipo, entidad_id, nombre_archivo, content_type, tamano_bytes, r2_key, subido_por_email, creado_en
                 FROM evidencias_documentales
                 WHERE establecimiento_id = ?`;
    const bindings: unknown[] = [establecimientoId];

    if (entidadTipo) {
      query += ' AND entidad_tipo = ?';
      bindings.push(entidadTipo);
    }
    if (entidadId) {
      query += ' AND entidad_id = ?';
      bindings.push(entidadId);
    }
    query += ' ORDER BY creado_en DESC LIMIT 200';

    const res = await c.env.DB.prepare(query).bind(...bindings).all<Record<string, unknown>>();
    return c.json({ ok: true, evidencias: res.results ?? [] });
  } catch {
    return c.json(
      { error: 'La tabla evidencias_documentales no está disponible. Aplica la migración 0007 en D1.' },
      503
    );
  }
});

app.get('/evidencias/:id/descargar', requireAuthMiddleware, async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible.' }, 503);
  }
  if (!c.env?.R2_EVIDENCIAS) {
    return c.json(
      { error: 'El repositorio de archivos R2 (R2_EVIDENCIAS) no está configurado en este entorno.' },
      503
    );
  }

  const id = c.req.param('id');
  const row = await c.env.DB.prepare(
    `SELECT id, establecimiento_id, nombre_archivo, content_type, r2_key
     FROM evidencias_documentales WHERE id = ? LIMIT 1`
  )
    .bind(id)
    .first<{
      id: string;
      establecimiento_id: string;
      nombre_archivo: string;
      content_type: string;
      r2_key: string;
    }>();

  if (!row) {
    return c.json({ error: 'Evidencia documental no encontrada.' }, 404);
  }

  const perm = verificarPermisoEstablecimiento(c.get('sesion'), row.establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  const obj = await c.env.R2_EVIDENCIAS.get(row.r2_key);
  if (!obj) {
    return c.json({ error: 'El archivo binario no existe en Cloudflare R2.' }, 404);
  }

  const esInline = c.req.query('inline') === '1';
  const headers = new Headers();
  headers.set('Content-Type', row.content_type || 'application/octet-stream');
  headers.set(
    'Content-Disposition',
    construirContentDispositionEvidencia(row.nombre_archivo, esInline)
  );
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(obj.body as unknown as BodyInit, { status: 200, headers });
});

app.delete('/evidencias/:id', requireAuthMiddleware, async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding D1 DB no disponible.' }, 503);
  }
  if (!c.env?.R2_EVIDENCIAS) {
    return c.json(
      { error: 'El repositorio de archivos R2 (R2_EVIDENCIAS) no está configurado en este entorno.' },
      503
    );
  }

  const id = c.req.param('id');
  const row = await c.env.DB.prepare(
    `SELECT id, establecimiento_id, entidad_tipo, entidad_id, nombre_archivo, r2_key
     FROM evidencias_documentales WHERE id = ? LIMIT 1`
  )
    .bind(id)
    .first<{
      id: string;
      establecimiento_id: string;
      entidad_tipo: string;
      entidad_id: string;
      nombre_archivo: string;
      r2_key: string;
    }>();

  if (!row) {
    return c.json({ error: 'Evidencia documental no encontrada.' }, 404);
  }

  const perm = verificarPermisoEstablecimiento(c.get('sesion'), row.establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  await c.env.R2_EVIDENCIAS.delete(row.r2_key);
  await c.env.DB.prepare('DELETE FROM evidencias_documentales WHERE id = ?').bind(id).run();

  await registrarBitacora(c.env.DB, c.get('sesion'), {
    accion: 'ELIMINAR_EVIDENCIA',
    entidad: 'evidencia_documental',
    entidad_id: id,
    establecimiento_id: row.establecimiento_id,
    detalle: {
      entidad_tipo: row.entidad_tipo,
      entidad_id: row.entidad_id,
      nombre_archivo: row.nombre_archivo,
    },
  });

  return c.json({ ok: true, id });
});

app.get('/evidencias/:establecimientoId', async (c) => {
  const establecimientoId = c.req.param('establecimientoId');
  if (!c.env?.DB) return c.json({ evidencias: [] });

  try {
    const res = await c.env.DB.prepare(
      `SELECT e.*, a.codigo_accion, a.nombre AS nombre_accion
       FROM evidencias e
       JOIN pme_acciones a ON a.id = e.accion_id
       JOIN anios_escolares ae ON ae.id = a.anio_escolar_id
       WHERE ae.establecimiento_id = ?
       ORDER BY e.fecha_carga DESC`
    )
      .bind(establecimientoId)
      .all<Record<string, unknown>>();
    return c.json({ evidencias: res.results ?? [] });
  } catch {
    return c.json({ evidencias: [] });
  }
});

app.post('/evidencias', async (c) => {
  if (!c.env?.DB) return c.json({ error: 'Binding D1 DB no disponible' }, 503);

  const contentTypeHeader = (c.req.header('Content-Type') ?? '').toLowerCase();

  // Modo Fase 7.1: Subida de evidencia binaria a Cloudflare R2 (multipart/form-data)
  if (contentTypeHeader.includes('multipart/form-data')) {
    if (!c.env?.R2_EVIDENCIAS) {
      return c.json(
        { error: 'El repositorio de archivos R2 (R2_EVIDENCIAS) no está configurado en este entorno.' },
        503
      );
    }

    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: 'Formulario multipart/form-data inválido.' }, 400);
    }

    const archivoRaw = formData.get('archivo') ?? formData.get('file');
    const establecimientoId = String(formData.get('establecimiento_id') ?? '').trim();
    const entidadTipoRaw = String(formData.get('entidad_tipo') ?? '').trim().toUpperCase();
    const entidadId = String(formData.get('entidad_id') ?? '').trim();

    if (!establecimientoId || !entidadId) {
      return c.json(
        { error: 'Debes indicar establecimiento_id, entidad_tipo (NORMA o PME) y entidad_id.' },
        400
      );
    }

    if (!ENTIDAD_TIPOS_PERMITIDOS.includes(entidadTipoRaw as EntidadTipoEvidencia)) {
      return c.json({ error: 'entidad_tipo debe ser NORMA o PME.' }, 400);
    }
    const entidadTipo = entidadTipoRaw as EntidadTipoEvidencia;

    const perm = verificarPermisoEstablecimiento(c.get('sesion'), establecimientoId);
    if (!perm.permitido) {
      return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
    }

    if (!archivoRaw || typeof archivoRaw === 'string') {
      return c.json({ error: 'Debes adjuntar un archivo válido en el campo "archivo" o "file".' }, 400);
    }

    const archivo = archivoRaw as File;
    const validacion = validarArchivoEvidencia({
      nombre: archivo.name || 'evidencia.pdf',
      contentType: archivo.type || '',
      tamanoBytes: archivo.size,
    });
    if (!validacion.valido) {
      return c.json({ error: validacion.error }, 400);
    }

    const evId = `evd-${crypto.randomUUID().slice(0, 12)}`;
    const r2Key = construirR2KeyEvidencia({
      establecimientoId,
      entidadTipo,
      entidadId,
      uuid: crypto.randomUUID(),
      nombreSanitizado: validacion.nombreSanitizado,
    });

    const buffer = await archivo.arrayBuffer();
    await c.env.R2_EVIDENCIAS.put(r2Key, buffer, {
      httpMetadata: {
        contentType: validacion.contentTypeNormalizado,
      },
      customMetadata: {
        establecimiento_id: establecimientoId,
        entidad_tipo: entidadTipo,
        entidad_id: entidadId,
        evidencia_id: evId,
      },
    });

    const sesion = c.get('sesion');
    const subidoPorEmail = sesion?.email ?? LEGACY_USUARIO_EMAIL;

    try {
      await c.env.DB.prepare(
        `INSERT INTO evidencias_documentales (
          id, establecimiento_id, entidad_tipo, entidad_id, nombre_archivo,
          content_type, tamano_bytes, r2_key, subido_por_email
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          evId,
          establecimientoId,
          entidadTipo,
          entidadId,
          validacion.nombreSanitizado,
          validacion.contentTypeNormalizado,
          archivo.size,
          r2Key,
          subidoPorEmail
        )
        .run();
    } catch {
      // Revertir objeto en R2 si falla inserción en D1
      await c.env.R2_EVIDENCIAS.delete(r2Key).catch(() => {});
      return c.json(
        { error: 'No se pudo registrar la evidencia en D1. Verifica que la migración 0007 esté aplicada.' },
        503
      );
    }

    await registrarBitacora(c.env.DB, sesion, {
      accion: 'SUBIR_EVIDENCIA',
      entidad: 'evidencia_documental',
      entidad_id: evId,
      establecimiento_id: establecimientoId,
      detalle: {
        entidad_tipo: entidadTipo,
        entidad_id: entidadId,
        nombre_archivo: validacion.nombreSanitizado,
        tamano_bytes: archivo.size,
      },
    });

    return c.json(
      {
        ok: true,
        evidencia: {
          id: evId,
          establecimiento_id: establecimientoId,
          entidad_tipo: entidadTipo,
          entidad_id: entidadId,
          nombre_archivo: validacion.nombreSanitizado,
          content_type: validacion.contentTypeNormalizado,
          tamano_bytes: archivo.size,
          r2_key: r2Key,
          subido_por_email: subidoPorEmail,
        },
      },
      201
    );
  }

  // Modo Fase 3 retrocompatible: Registro JSON de verificador PME (CierreAnualPME)
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const parsed = CrearEvidenciaSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Datos de evidencia inválidos', detalles: parsed.error.flatten() }, 422);
  }

  const d = parsed.data;
  const perm = verificarPermisoEstablecimiento(c.get('sesion'), d.establecimiento_id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }
  const evId = `ev-${crypto.randomUUID().slice(0, 10)}`;

  try {
    await c.env.DB.prepare(
      `INSERT INTO evidencias (
        id, accion_id, titulo, tipo_verificador, nivel_calidad, fecha_carga,
        sha256_evidencia, validado_por_utp, norma_codigo, url_o_referencia
      ) VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%d', 'now'), ?, 1, ?, ?)`
    )
      .bind(
        evId,
        d.accion_id,
        d.titulo,
        d.tipo_verificador,
        d.nivel_calidad,
        d.sha256_evidencia || null,
        d.norma_codigo ?? null,
        d.url_o_referencia || null
      )
      .run();

    await registrarAuditLog(c.env.DB, {
      establecimientoId: d.establecimiento_id,
      accion: 'CARGAR_EVIDENCIA_PME',
      entidad: 'evidencias',
      entidadId: evId,
      detalle: { accion_id: d.accion_id, nivel_calidad: d.nivel_calidad, titulo: d.titulo },
    });

    return c.json({ ok: true, id: evId, persistido_en_d1: true }, 201);
  } catch {
    // Si la acción pertenece a un colegio demo no persistido en D1
    return c.json({ ok: true, id: evId, persistido_en_d1: false }, 201);
  }
});

app.get('/cierre/:establecimientoId/resumen', async (c) => {
  const establecimientoId = c.req.param('establecimientoId');
  const resumen = await obtenerResumenCierreDesdeD1(c.env?.DB, establecimientoId);
  if (!resumen) {
    return c.json({ error: 'No se encontró resumen de cierre para el establecimiento indicado.' }, 404);
  }
  return c.json({ resumen });
});

app.post('/cierre/sintesis-ia', async (c) => {
  let body: {
    contexto?: unknown;
    resumen_cierre?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const ctxParsed = ContextoEvaluacionInstitucionalSchema.safeParse(body.contexto);
  if (!ctxParsed.success) {
    return c.json(
      { error: 'Contexto institucional inválido para síntesis de cierre', detalles: ctxParsed.error.flatten() },
      422
    );
  }

  const perm = verificarPermisoEstablecimiento(c.get('sesion'), ctxParsed.data.perfil.id);
  if (!perm.permitido) {
    return c.json({ error: perm.mensaje, codigo: 'PERMISO_DIRECTOR_DENEGADO' }, 403);
  }

  const cuota = await verificarYConsumirCuotaIA(c.env?.DB, c.env?.MAX_AI_RUNS_PER_DAY);
  if (!cuota.permitido) {
    return c.json(
      {
        error: `Cuota diaria de llamadas a Gemini alcanzada (${cuota.usadas_hoy}/${cuota.max_diario}).`,
        codigo: 'CUOTA_IA_EXCEDIDA',
      },
      429
    );
  }

  const { catalogo } = await obtenerCatalogoNormativo(c.env?.DB);
  const evaluacion = evaluarSaludInstitucional(ctxParsed.data, catalogo);
  const resumenCierre =
    (await obtenerResumenCierreDesdeD1(c.env?.DB, ctxParsed.data.perfil.id)) ??
    construirResumenCierreDemo(ctxParsed.data);

  try {
    const {
      sintesis,
      modelo_ia: modeloIaUsado,
      proveedor: proveedorIaUsado,
    } = await generarSintesisCierreIA(c.env, {
      perfil: ctxParsed.data.perfil,
      anio_escolar: ctxParsed.data.anio_escolar,
      evaluacion,
      resumen_cierre: resumenCierre,
      acciones_pme: ctxParsed.data.acciones_pme,
    });

    await registrarAuditLog(c.env?.DB, {
      establecimientoId: ctxParsed.data.perfil.id,
      accion: 'GENERAR_SINTESIS_CIERRE_IA',
      entidad: 'cierre_anual',
      entidadId: `cierre-${ctxParsed.data.anio_escolar}-${ctxParsed.data.perfil.rbd}`,
      detalle: {
        proveedor: proveedorIaUsado,
        modelo: modeloIaUsado,
        cuota_usada_hoy: cuota.usadas_hoy,
        prioridades_count: sintesis.prioridades_estrategicas_proximo_anio.length,
      },
    });

    return c.json({
      ok: true,
      modelo_ia: modeloIaUsado,
      proveedor_ia: proveedorIaUsado,
      cuota,
      sintesis,
    });
  } catch (err) {
    if (err instanceof AiConfigError) {
      return c.json(
        {
          error: err.message,
          codigo: 'IA_API_KEY_NO_CONFIGURADA',
        },
        503
      );
    }
    if (err instanceof AiProviderHttpError) {
      return c.json(
        { error: err.message, codigo: err.codigo },
        err.status as 413 | 429 | 502
      );
    }
    const msg = err instanceof Error ? err.message : 'Error generando síntesis anual con IA';
    return c.json({ error: msg }, 502);
  }
});

export const onRequest = handle(app);
