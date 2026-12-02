-- =============================================================================
-- RADAR GUARIDAEDUCA — Fase 7 (Bloque 7.1): Repositorio de Evidencias en R2
-- Migración: 0007_fase7_evidencias_r2.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS evidencias_documentales (
    id TEXT PRIMARY KEY,
    establecimiento_id TEXT NOT NULL,
    entidad_tipo TEXT NOT NULL CHECK (entidad_tipo IN ('NORMA', 'PME')),
    entidad_id TEXT NOT NULL,
    nombre_archivo TEXT NOT NULL,
    content_type TEXT NOT NULL,
    tamano_bytes INTEGER NOT NULL CHECK (tamano_bytes > 0),
    r2_key TEXT NOT NULL UNIQUE,
    subido_por_email TEXT,
    creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_evidencias_doc_entidad
    ON evidencias_documentales(establecimiento_id, entidad_tipo, entidad_id);
