-- =============================================================================
-- RADAR GUARIDAEDUCA — Fase 2: Auditoría IA Gemini + Gestión de Hallazgos
-- Migración: 0003_fase2_auditoria_y_estado.sql
-- =============================================================================

ALTER TABLE auditorias_coherencia ADD COLUMN puntaje_cumplimiento_normativo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auditorias_coherencia ADD COLUMN puntaje_coherencia_inclusiva INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auditorias_coherencia ADD COLUMN exposicion_utm_max INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auditorias_coherencia ADD COLUMN normas_derogadas_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE auditorias_coherencia ADD COLUMN verificadores_pme_json TEXT NOT NULL DEFAULT '[]';

ALTER TABLE hallazgos_coherencia ADD COLUMN articulo_referencia TEXT;
ALTER TABLE hallazgos_coherencia ADD COLUMN cita_textual_relevante TEXT;
ALTER TABLE hallazgos_coherencia ADD COLUMN clausula_remedial TEXT;
ALTER TABLE hallazgos_coherencia ADD COLUMN cargo_responsable TEXT NOT NULL DEFAULT 'DIRECCION';
ALTER TABLE hallazgos_coherencia ADD COLUMN utm_max_estimada INTEGER NOT NULL DEFAULT 0;
ALTER TABLE hallazgos_coherencia ADD COLUMN estado_resolucion TEXT NOT NULL DEFAULT 'ABIERTO'
    CHECK (estado_resolucion IN ('ABIERTO', 'EN_CONSEJO_ESCOLAR', 'RESUELTO', 'DESCARTADO'));
ALTER TABLE hallazgos_coherencia ADD COLUMN actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));

CREATE INDEX IF NOT EXISTS idx_hallazgos_estado ON hallazgos_coherencia(auditoria_id, estado_resolucion);
