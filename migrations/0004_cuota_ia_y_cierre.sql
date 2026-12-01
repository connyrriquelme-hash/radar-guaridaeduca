-- =============================================================================
-- RADAR GUARIDAEDUCA — Fase 3: Cuota IA Diaria, Importadores CSV y Cierre Anual
-- Migración: 0004_cuota_ia_y_cierre.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS cuota_ia_diaria (
    fecha_iso TEXT PRIMARY KEY, -- YYYY-MM-DD (UTC)
    llamadas INTEGER NOT NULL DEFAULT 0 CHECK (llamadas >= 0),
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Extensiones para importación CSV masiva y cruce físico-financiero de cierre anual
ALTER TABLE pme_acciones ADD COLUMN tipo_gasto TEXT NOT NULL DEFAULT 'OPERACION';
ALTER TABLE pme_acciones ADD COLUMN objetivo_estrategico_texto TEXT;

ALTER TABLE presupuesto_movimientos ADD COLUMN tipo_gasto TEXT NOT NULL DEFAULT 'OPERACION';
ALTER TABLE presupuesto_movimientos ADD COLUMN modalidad_compra TEXT NOT NULL DEFAULT 'COMPRA_DIRECTA';
ALTER TABLE presupuesto_movimientos ADD COLUMN rut_proveedor_raw TEXT;

ALTER TABLE evidencias ADD COLUMN norma_codigo TEXT;
ALTER TABLE evidencias ADD COLUMN url_o_referencia TEXT;

ALTER TABLE indicadores_eficiencia ADD COLUMN periodo_etiqueta TEXT DEFAULT 'CIERRE_ANUAL';
ALTER TABLE indicadores_eficiencia ADD COLUMN nivel_educativo TEXT DEFAULT 'GENERAL';
ALTER TABLE indicadores_eficiencia ADD COLUMN matricula_inicial INTEGER DEFAULT 0;
ALTER TABLE indicadores_eficiencia ADD COLUMN matricula_final INTEGER DEFAULT 0;
ALTER TABLE indicadores_eficiencia ADD COLUMN retiros INTEGER DEFAULT 0;
ALTER TABLE indicadores_eficiencia ADD COLUMN tasa_repitencia_pct REAL DEFAULT 0;

ALTER TABLE resultados_aprendizaje ADD COLUMN pct_adecuado REAL DEFAULT 0;
ALTER TABLE resultados_aprendizaje ADD COLUMN pct_elemental REAL DEFAULT 0;
ALTER TABLE resultados_aprendizaje ADD COLUMN pct_insuficiente REAL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_evidencias_accion ON evidencias(accion_id, nivel_calidad);
CREATE INDEX IF NOT EXISTS idx_resultados_anio ON resultados_aprendizaje(anio_escolar_id, instrumento);
