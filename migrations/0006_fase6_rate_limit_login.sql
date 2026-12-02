-- =============================================================================
-- RADAR GUARIDAEDUCA — Fase 6 (Bloque 6.2): Protección Anti Fuerza Bruta Login
-- Migración: 0006_fase6_rate_limit_login.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS login_intentos_fallidos (
    clave_identificador TEXT PRIMARY KEY,
    intentos INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
    ventana_inicio_ms INTEGER NOT NULL,
    actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_login_intentos_ventana
    ON login_intentos_fallidos(ventana_inicio_ms);
