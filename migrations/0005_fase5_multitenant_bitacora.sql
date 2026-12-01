-- =============================================================================
-- RADAR GUARIDAEDUCA — Fase 5 (Bloque 5.1): Multi-Tenant Usuarios/Roles + Bitácora
-- Migración: 0005_fase5_multitenant_bitacora.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS usuarios_institucionales (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    nombre_completo TEXT NOT NULL,
    rol TEXT NOT NULL CHECK (rol IN ('SOSTENEDOR', 'DIRECTOR')),
    establecimiento_id TEXT NULL,
    password_hash TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1,
    ultimo_acceso TEXT NULL,
    creado_en TEXT NOT NULL DEFAULT (datetime('now')),
    actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bitacora_cambios (
    id TEXT PRIMARY KEY,
    usuario_id TEXT NULL,
    usuario_email TEXT NOT NULL,
    rol TEXT NOT NULL,
    establecimiento_id TEXT NULL,
    accion TEXT NOT NULL,
    entidad TEXT NOT NULL,
    entidad_id TEXT NULL,
    detalle_json TEXT NULL,
    creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_usuarios_email
    ON usuarios_institucionales(email);

CREATE INDEX IF NOT EXISTS idx_usuarios_establecimiento
    ON usuarios_institucionales(establecimiento_id);

CREATE INDEX IF NOT EXISTS idx_bitacora_creado_establecimiento
    ON bitacora_cambios(creado_en DESC, establecimiento_id);
