-- =============================================================================
-- RADAR GUARIDAEDUCA — Esquema Enterprise Cloudflare D1 (SQLite)
-- Migración: 0001_radar_v2_enterprise.sql
-- Normativa: Chile 2026 (Ley 20.529, Ley 20.845, Ley 20.903, Ley 21.643,
--            Ley 21.719, Ley 21.801, Ley 21.809, D.67, D.83, D.170, D.373)
-- Regla Privacidad por Diseño (Ley 21.719):
--   PROHIBIDO almacenar nombres o RUT de estudiantes en tablas operativas.
--   Todos los registros de convivencia y PIE usan códigos anonimizados.
-- =============================================================================

PRAGMA foreign_keys = ON;

-- =============================================================================
-- DOMINIO 1: GOBERNANZA, MULTI-TENANCY Y DOTACIÓN
-- =============================================================================

CREATE TABLE IF NOT EXISTS sostenedores (
    id TEXT PRIMARY KEY,
    rut TEXT NOT NULL UNIQUE,
    razon_social TEXT NOT NULL,
    tipo_sostenedor TEXT NOT NULL CHECK (tipo_sostenedor IN (
        'SLEP', 'MUNICIPALIDAD', 'CORPORACION_MUNICIPAL',
        'FUNDACION_SIN_FINES_LUCRO', 'CORPORACION_EDUCACIONAL',
        'SOCIEDAD_PARTICULAR_PAGADA', 'ADM_DELEGADA_DL3166'
    )),
    region TEXT NOT NULL,
    comuna TEXT NOT NULL,
    email_representante TEXT,
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS establecimientos (
    id TEXT PRIMARY KEY,
    sostenedor_id TEXT NOT NULL REFERENCES sostenedores(id) ON DELETE CASCADE,
    rbd INTEGER NOT NULL UNIQUE,
    dv_rbd TEXT NOT NULL,
    nombre TEXT NOT NULL,
    comuna TEXT NOT NULL,
    region TEXT NOT NULL,
    -- Flags booleanos del Perfilador Normativo
    dependencia TEXT NOT NULL CHECK (dependencia IN (
        'MUNICIPAL_SLEP', 'PARTICULAR_SUBVENCIONADO', 'PARTICULAR_PAGADO', 'ADM_DELEGADA'
    )),
    imparte_parvularia INTEGER NOT NULL DEFAULT 0 CHECK (imparte_parvularia IN (0, 1)),
    imparte_basica INTEGER NOT NULL DEFAULT 1 CHECK (imparte_basica IN (0, 1)),
    imparte_media INTEGER NOT NULL DEFAULT 0 CHECK (imparte_media IN (0, 1)),
    tiene_convenio_sep INTEGER NOT NULL DEFAULT 0 CHECK (tiene_convenio_sep IN (0, 1)),
    tiene_pie INTEGER NOT NULL DEFAULT 0 CHECK (tiene_pie IN (0, 1)),
    tiene_jec INTEGER NOT NULL DEFAULT 0 CHECK (tiene_jec IN (0, 1)),
    adscrito_sae INTEGER NOT NULL DEFAULT 0 CHECK (adscrito_sae IN (0, 1)),
    sujeto_compras_publicas INTEGER NOT NULL DEFAULT 0 CHECK (sujeto_compras_publicas IN (0, 1)),
    tiene_cobro_financiamiento_compartido INTEGER NOT NULL DEFAULT 0 CHECK (tiene_cobro_financiamiento_compartido IN (0, 1)),
    matricula_actual INTEGER NOT NULL DEFAULT 0 CHECK (matricula_actual >= 0),
    ive_sinae_pct REAL DEFAULT NULL CHECK (ive_sinae_pct IS NULL OR (ive_sinae_pct >= 0 AND ive_sinae_pct <= 100)),
    categoria_desempeno_agencia TEXT NOT NULL DEFAULT 'SIN_CATEGORIA' CHECK (categoria_desempeno_agencia IN (
        'ALTO', 'MEDIO', 'MEDIO_BAJO', 'INSUFICIENTE', 'SIN_CATEGORIA'
    )),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS usuarios_gestion (
    id TEXT PRIMARY KEY,
    establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE CASCADE,
    rut TEXT NOT NULL,
    nombre_completo TEXT NOT NULL,
    email TEXT NOT NULL,
    cargo TEXT NOT NULL CHECK (cargo IN (
        'SOSTENEDOR', 'DIRECCION', 'UTP', 'INSPECTORIA',
        'CONVIVENCIA', 'PIE', 'FINANZAS', 'ENCARGADO_DATOS'
    )),
    jornada_horas_semanales INTEGER NOT NULL DEFAULT 44 CHECK (jornada_horas_semanales BETWEEN 1 AND 45),
    -- Crítico Ley 21.809: Coordinador de Convivencia con dedicación exclusiva
    dedicacion_exclusiva INTEGER NOT NULL DEFAULT 0 CHECK (dedicacion_exclusiva IN (0, 1)),
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (establecimiento_id, email)
);

CREATE TABLE IF NOT EXISTS anios_escolares (
    id TEXT PRIMARY KEY,
    establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE CASCADE,
    anio INTEGER NOT NULL CHECK (anio BETWEEN 2020 AND 2040),
    fecha_inicio TEXT NOT NULL,
    fecha_termino TEXT NOT NULL,
    utm_referencia_clp INTEGER NOT NULL DEFAULT 69889 CHECK (utm_referencia_clp > 0),
    estado TEXT NOT NULL DEFAULT 'EN_CURSO' CHECK (estado IN ('PLANIFICACION', 'EN_CURSO', 'CERRADO')),
    UNIQUE (establecimiento_id, anio)
);

CREATE TABLE IF NOT EXISTS sesiones_consejo_escolar (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    numero_sesion INTEGER NOT NULL CHECK (numero_sesion >= 1),
    fecha_sesion TEXT NOT NULL,
    tipo_sesion TEXT NOT NULL CHECK (tipo_sesion IN ('ORDINARIA', 'EXTRAORDINARIA', 'CONSTITUCION')),
    quorum_alcanzado INTEGER NOT NULL DEFAULT 1 CHECK (quorum_alcanzado IN (0, 1)),
    temas_tratados TEXT NOT NULL,
    acta_firmada_url TEXT,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (anio_escolar_id, numero_sesion)
);

CREATE TABLE IF NOT EXISTS dotacion_cumplimiento (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    fecha_corte TEXT NOT NULL,
    total_docentes INTEGER NOT NULL DEFAULT 0 CHECK (total_docentes >= 0),
    docentes_cumplen_65_35 INTEGER NOT NULL DEFAULT 0 CHECK (docentes_cumplen_65_35 >= 0),
    pct_horas_no_lectivas_promedio REAL NOT NULL DEFAULT 35.0 CHECK (pct_horas_no_lectivas_promedio BETWEEN 0 AND 100),
    total_personal_establecimiento INTEGER NOT NULL DEFAULT 0 CHECK (total_personal_establecimiento >= 0),
    certificados_inhabilidad_vigentes INTEGER NOT NULL DEFAULT 0 CHECK (certificados_inhabilidad_vigentes >= 0),
    riohs_ley_karin_vigente INTEGER NOT NULL DEFAULT 0 CHECK (riohs_ley_karin_vigente IN (0, 1)),
    fecha_actualizacion_riohs TEXT,
    observaciones TEXT,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- =============================================================================
-- DOMINIO 2: MOTOR NORMATIVO Y EXPOSICIÓN UTM (SIE)
-- =============================================================================

CREATE TABLE IF NOT EXISTS catalogo_normativo (
    codigo TEXT PRIMARY KEY,
    titulo TEXT NOT NULL,
    cuerpo_legal TEXT NOT NULL,
    ambito TEXT NOT NULL CHECK (ambito IN (
        'GOBERNANZA', 'CONVIVENCIA', 'CURRICULAR_EVALUACION',
        'INCLUSION_PIE', 'FINANZAS_SIE', 'INFRAESTRUCTURA_SEGURIDAD',
        'LABORAL_DATOS'
    )),
    cargo_responsable TEXT NOT NULL CHECK (cargo_responsable IN (
        'DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS'
    )),
    severidad_sie TEXT NOT NULL CHECK (severidad_sie IN ('LEVE', 'MENOS_GRAVE', 'GRAVE')),
    utm_min INTEGER NOT NULL CHECK (utm_min >= 0),
    utm_max INTEGER NOT NULL CHECK (utm_max >= utm_min),
    criterio_fiscalizacion_sie TEXT NOT NULL,
    periodicidad TEXT NOT NULL CHECK (periodicidad IN (
        'PERMANENTE', 'MENSUAL', 'TRIMESTRAL', 'ANUAL', 'CUATRIENAL', 'HITO_UNICO'
    )),
    fecha_plazo_adecuacion TEXT,
    -- Flags de aplicabilidad dinámica (Perfilador)
    aplica_municipal_slep INTEGER NOT NULL DEFAULT 1 CHECK (aplica_municipal_slep IN (0, 1)),
    aplica_particular_subv INTEGER NOT NULL DEFAULT 1 CHECK (aplica_particular_subv IN (0, 1)),
    aplica_particular_pagado INTEGER NOT NULL DEFAULT 1 CHECK (aplica_particular_pagado IN (0, 1)),
    aplica_adm_delegada INTEGER NOT NULL DEFAULT 1 CHECK (aplica_adm_delegada IN (0, 1)),
    requiere_parvularia INTEGER NOT NULL DEFAULT 0 CHECK (requiere_parvularia IN (0, 1)),
    requiere_basica_o_media INTEGER NOT NULL DEFAULT 0 CHECK (requiere_basica_o_media IN (0, 1)),
    requiere_sep INTEGER NOT NULL DEFAULT 0 CHECK (requiere_sep IN (0, 1)),
    requiere_pie INTEGER NOT NULL DEFAULT 0 CHECK (requiere_pie IN (0, 1)),
    requiere_compras_publicas INTEGER NOT NULL DEFAULT 0 CHECK (requiere_compras_publicas IN (0, 1)),
    requiere_financiamiento_compartido INTEGER NOT NULL DEFAULT 0 CHECK (requiere_financiamiento_compartido IN (0, 1)),
    vigente INTEGER NOT NULL DEFAULT 1 CHECK (vigente IN (0, 1))
);

CREATE TABLE IF NOT EXISTS cumplimiento_normativo (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    codigo_norma TEXT NOT NULL REFERENCES catalogo_normativo(codigo) ON DELETE RESTRICT,
    estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN (
        'CUMPLE', 'EN_PROCESO', 'INCUMPLIMIENTO', 'NO_APLICA', 'PENDIENTE'
    )),
    porcentaje_avance INTEGER NOT NULL DEFAULT 0 CHECK (porcentaje_avance BETWEEN 0 AND 100),
    fecha_verificacion TEXT,
    verificador_referencia TEXT,
    observacion_interna TEXT,
    actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (anio_escolar_id, codigo_norma)
);

-- =============================================================================
-- DOMINIO 3: GRAFO DOCUMENTAL VERSIONADO (FASE 2 DELTA-AUDIT READY)
-- =============================================================================

CREATE TABLE IF NOT EXISTS documentos_institucionales (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    tipo_documento TEXT NOT NULL CHECK (tipo_documento IN (
        'PEI', 'RICE', 'D67', 'PME_PDF',
        'PLAN_PGCE', 'PLAN_PISE', 'PLAN_FORMACION_CIUDADANA',
        'PLAN_INCLUSION', 'PLAN_SEXUALIDAD_AFECTIVIDAD', 'PLAN_PLFDPD',
        'RIOHS_LEY_KARIN', 'PROTOCOLO_COBRANZA', 'CUENTA_PUBLICA'
    )),
    titulo TEXT NOT NULL,
    version TEXT NOT NULL,
    fecha_aprobacion TEXT,
    sha256_archivo TEXT NOT NULL,
    storage_key TEXT,
    estado_vigencia TEXT NOT NULL DEFAULT 'VIGENTE' CHECK (estado_vigencia IN ('BORRADOR', 'VIGENTE', 'HISTORICO')),
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS documento_secciones (
    id TEXT PRIMARY KEY,
    documento_id TEXT NOT NULL REFERENCES documentos_institucionales(id) ON DELETE CASCADE,
    codigo_seccion TEXT NOT NULL,
    titulo_seccion TEXT NOT NULL,
    pagina_inicio INTEGER NOT NULL CHECK (pagina_inicio >= 1),
    pagina_fin INTEGER NOT NULL CHECK (pagina_fin >= pagina_inicio),
    contenido_texto TEXT NOT NULL,
    sha256_seccion TEXT NOT NULL,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- =============================================================================
-- DOMINIO 4: CICLO PME (4 AÑOS) Y FINANZAS SIE / ATE
-- =============================================================================

CREATE TABLE IF NOT EXISTS pme_ciclos (
    id TEXT PRIMARY KEY,
    establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE CASCADE,
    anio_inicio INTEGER NOT NULL,
    anio_termino INTEGER NOT NULL CHECK (anio_termino = anio_inicio + 3),
    sello_institucional TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO', 'FINALIZADO'))
);

CREATE TABLE IF NOT EXISTS pme_objetivos_estrategicos (
    id TEXT PRIMARY KEY,
    pme_ciclo_id TEXT NOT NULL REFERENCES pme_ciclos(id) ON DELETE CASCADE,
    dimension TEXT NOT NULL CHECK (dimension IN (
        'GESTION_PEDAGOGICA', 'LIDERAZGO', 'CONVIVENCIA_ESCOLAR', 'GESTION_RECURSOS'
    )),
    codigo_eid TEXT NOT NULL, -- Ej: EID-GP-4.2
    descripcion TEXT NOT NULL,
    meta_cuatrienal TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pme_acciones (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    objetivo_estrategico_id TEXT REFERENCES pme_objetivos_estrategicos(id) ON DELETE SET NULL,
    codigo_accion TEXT NOT NULL,
    nombre TEXT NOT NULL,
    dimension TEXT NOT NULL CHECK (dimension IN (
        'GESTION_PEDAGOGICA', 'LIDERAZGO', 'CONVIVENCIA_ESCOLAR', 'GESTION_RECURSOS'
    )),
    subdimension TEXT NOT NULL,
    fuente_financiamiento TEXT NOT NULL CHECK (fuente_financiamiento IN (
        'SEP', 'PIE', 'SUBVENCION_GENERAL', 'PRO_RETENCION', 'MANTENIMIENTO', 'RECURSOS_PROPIOS'
    )),
    cargo_responsable TEXT NOT NULL CHECK (cargo_responsable IN (
        'DIRECCION', 'UTP', 'INSPECTORIA', 'CONVIVENCIA', 'PIE', 'FINANZAS'
    )),
    presupuesto_planificado_clp INTEGER NOT NULL DEFAULT 0 CHECK (presupuesto_planificado_clp >= 0),
    presupuesto_ejecutado_clp INTEGER NOT NULL DEFAULT 0 CHECK (presupuesto_ejecutado_clp >= 0),
    avance_pedagogico_pct INTEGER NOT NULL DEFAULT 0 CHECK (avance_pedagogico_pct BETWEEN 0 AND 100),
    -- Columna generada según escala oficial MINEDUC (0 / 1-25 / 26-50 / 51-75 / 76-100)
    nivel_implementacion_mineduc TEXT GENERATED ALWAYS AS (
        CASE
            WHEN avance_pedagogico_pct = 0 THEN 'NO_IMPLEMENTADA'
            WHEN avance_pedagogico_pct BETWEEN 1 AND 25 THEN 'IMPLEMENTACION_INICIAL'
            WHEN avance_pedagogico_pct BETWEEN 26 AND 50 THEN 'IMPLEMENTACION_INTERMEDIA'
            WHEN avance_pedagogico_pct BETWEEN 51 AND 75 THEN 'IMPLEMENTACION_AVANZADA'
            ELSE 'IMPLEMENTACION_COMPLETA'
        END
    ) STORED,
    fecha_inicio_plan TEXT NOT NULL,
    fecha_termino_plan TEXT NOT NULL,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS pme_hitos_monitoreo (
    id TEXT PRIMARY KEY,
    accion_id TEXT NOT NULL REFERENCES pme_acciones(id) ON DELETE CASCADE,
    periodo TEXT NOT NULL CHECK (periodo IN ('TRIMESTRE_1', 'SEMESTRE_1', 'TRIMESTRE_3', 'CIERRE_ANUAL')),
    fecha_registro TEXT NOT NULL,
    avance_fisico_pct INTEGER NOT NULL CHECK (avance_fisico_pct BETWEEN 0 AND 100),
    monto_ejecutado_acumulado_clp INTEGER NOT NULL CHECK (monto_ejecutado_acumulado_clp >= 0),
    justificacion_desviacion TEXT
);

CREATE TABLE IF NOT EXISTS ingresos_subvencion_mensual (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    asistencia_media_sige_pct REAL NOT NULL CHECK (asistencia_media_sige_pct BETWEEN 0 AND 100),
    declaracion_sige_en_plazo INTEGER NOT NULL DEFAULT 1 CHECK (declaracion_sige_en_plazo IN (0, 1)),
    ingreso_subvencion_general_clp INTEGER NOT NULL DEFAULT 0 CHECK (ingreso_subvencion_general_clp >= 0),
    ingreso_sep_clp INTEGER NOT NULL DEFAULT 0 CHECK (ingreso_sep_clp >= 0),
    ingreso_pie_clp INTEGER NOT NULL DEFAULT 0 CHECK (ingreso_pie_clp >= 0),
    ingreso_pro_retencion_clp INTEGER NOT NULL DEFAULT 0 CHECK (ingreso_pro_retencion_clp >= 0),
    UNIQUE (anio_escolar_id, mes)
);

CREATE TABLE IF NOT EXISTS proveedores_y_ates (
    id TEXT PRIMARY KEY,
    sostenedor_id TEXT NOT NULL REFERENCES sostenedores(id) ON DELETE CASCADE,
    rut_proveedor TEXT NOT NULL,
    razon_social TEXT NOT NULL,
    es_ate INTEGER NOT NULL DEFAULT 0 CHECK (es_ate IN (0, 1)),
    registro_ate_mineduc_vigente INTEGER NOT NULL DEFAULT 0 CHECK (registro_ate_mineduc_vigente IN (0, 1)),
    declaracion_no_persona_relacionada_l20845 INTEGER NOT NULL DEFAULT 0 CHECK (declaracion_no_persona_relacionada_l20845 IN (0, 1)),
    fecha_declaracion_jurada TEXT,
    UNIQUE (sostenedor_id, rut_proveedor)
);

CREATE TABLE IF NOT EXISTS presupuesto_movimientos (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    accion_id TEXT REFERENCES pme_acciones(id) ON DELETE SET NULL, -- NULL detecta descalce SIE
    proveedor_id TEXT REFERENCES proveedores_y_ates(id) ON DELETE SET NULL,
    fuente TEXT NOT NULL CHECK (fuente IN (
        'SEP', 'PIE', 'SUBVENCION_GENERAL', 'PRO_RETENCION', 'MANTENIMIENTO', 'RECURSOS_PROPIOS'
    )),
    cuenta_sie TEXT NOT NULL,
    fecha_egreso TEXT NOT NULL,
    monto_clp INTEGER NOT NULL CHECK (monto_clp > 0),
    numero_documento_tributario TEXT NOT NULL,
    orden_compra_mercado_publico TEXT,
    glosa TEXT NOT NULL,
    estado_rendicion_sie TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (estado_rendicion_sie IN (
        'PENDIENTE', 'RENDIDO', 'OBSERVADO_SIE', 'RECHAZADO_SIE'
    ))
);

CREATE TABLE IF NOT EXISTS evidencias (
    id TEXT PRIMARY KEY,
    accion_id TEXT NOT NULL REFERENCES pme_acciones(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    tipo_verificador TEXT NOT NULL,
    -- 1 = Trámite/Papel (lista asistencia, factura), 2 = Implementación (pauta observación, acta técnica), 3 = Impacto (mejora DIA/SIMCE/reducción brecha)
    nivel_calidad INTEGER NOT NULL CHECK (nivel_calidad IN (1, 2, 3)),
    fecha_carga TEXT NOT NULL,
    sha256_evidencia TEXT,
    validado_por_utp INTEGER NOT NULL DEFAULT 0 CHECK (validado_por_utp IN (0, 1))
);

-- =============================================================================
-- DOMINIO 5: OPERACIÓN CRÍTICA CON RELOJES LEGALES (ANONIMIZADO LEY 21.719)
-- =============================================================================

CREATE TABLE IF NOT EXISTS bitacora_protocolos (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    -- Código estrictamente anonimizado (ej. CONV-2026-014). Sin nombres ni RUTs.
    codigo_caso_anonimo TEXT NOT NULL UNIQUE,
    tipo_protocolo TEXT NOT NULL CHECK (tipo_protocolo IN (
        'MALTRATO_ACOSO_ESCOLAR', 'VIOLENCIA_ADULTO_ESTUDIANTE',
        'VULNERACION_DERECHOS', 'AGRESION_SEXUAL',
        'DESREGULACION_EMOCIONAL_DEC', 'DROGAS_ALCOHOL',
        'ACCIDENTE_ESCOLAR', 'AULA_SEGURA_EXPULSION'
    )),
    fecha_activacion TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'ABIERTO' CHECK (estado IN (
        'ABIERTO', 'EN_INVESTIGACION', 'RESUELTO', 'DERIVADO_TRIBUNAL_OLN', 'CERRADO'
    )),
    -- Relojes y garantías Ley 21.809 y Circular 482/860
    medida_proteccion_dia_1 INTEGER NOT NULL DEFAULT 0 CHECK (medida_proteccion_dia_1 IN (0, 1)),
    tiene_suspension_cautelar INTEGER NOT NULL DEFAULT 0 CHECK (tiene_suspension_cautelar IN (0, 1)),
    dias_habiles_suspension INTEGER NOT NULL DEFAULT 0 CHECK (dias_habiles_suspension >= 0),
    monitoreo_pedagogico_suspension INTEGER NOT NULL DEFAULT 0 CHECK (monitoreo_pedagogico_suspension IN (0, 1)),
    fecha_limite_investigacion TEXT NOT NULL, -- Máximo 2 meses (Ley 21.809)
    es_expulsion_o_cancelacion INTEGER NOT NULL DEFAULT 0 CHECK (es_expulsion_o_cancelacion IN (0, 1)),
    notificado_sie_seremi_5_dias INTEGER NOT NULL DEFAULT 0 CHECK (notificado_sie_seremi_5_dias IN (0, 1)),
    fecha_cierre TEXT,
    observacion_anonimizada TEXT
);

CREATE TABLE IF NOT EXISTS pie_control_cursos (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    curso_codigo TEXT NOT NULL, -- Ej: 4B-A, 2M-B
    nivel_educativo TEXT NOT NULL CHECK (nivel_educativo IN ('PARVULARIA', 'BASICA', 'MEDIA')),
    -- Tope Decreto 170: máx 2 NEEP y 5 NEET por curso (salvo autorización excepcional SECREDUC)
    cantidad_neep INTEGER NOT NULL DEFAULT 0 CHECK (cantidad_neep >= 0),
    cantidad_neet INTEGER NOT NULL DEFAULT 0 CHECK (cantidad_neet >= 0),
    resolucion_excepcional_secreduc INTEGER NOT NULL DEFAULT 0 CHECK (resolucion_excepcional_secreduc IN (0, 1)),
    fudei_al_dia INTEGER NOT NULL DEFAULT 0 CHECK (fudei_al_dia >= 0),
    fudei_vencidos INTEGER NOT NULL DEFAULT 0 CHECK (fudei_vencidos >= 0),
    horas_apoyo_aula_semanales INTEGER NOT NULL DEFAULT 8 CHECK (horas_apoyo_aula_semanales >= 0),
    UNIQUE (anio_escolar_id, curso_codigo)
);

CREATE TABLE IF NOT EXISTS acompanamientos_aula (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    fecha_observacion TEXT NOT NULL,
    curso_codigo TEXT NOT NULL,
    asignatura TEXT NOT NULL,
    dominio_mbe_a_pct INTEGER NOT NULL CHECK (dominio_mbe_a_pct BETWEEN 0 AND 100),
    dominio_mbe_b_pct INTEGER NOT NULL CHECK (dominio_mbe_b_pct BETWEEN 0 AND 100),
    dominio_mbe_c_pct INTEGER NOT NULL CHECK (dominio_mbe_c_pct BETWEEN 0 AND 100),
    dominio_mbe_d_pct INTEGER NOT NULL CHECK (dominio_mbe_d_pct BETWEEN 0 AND 100),
    retroalimentacion_entregada INTEGER NOT NULL DEFAULT 1 CHECK (retroalimentacion_entregada IN (0, 1))
);

CREATE TABLE IF NOT EXISTS indicadores_eficiencia (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
    tasa_asistencia_pct REAL NOT NULL CHECK (tasa_asistencia_pct BETWEEN 0 AND 100),
    tasa_inasistencia_grave_pct REAL NOT NULL CHECK (tasa_inasistencia_grave_pct BETWEEN 0 AND 100),
    tasa_retencion_pct REAL NOT NULL CHECK (tasa_retencion_pct BETWEEN 0 AND 100),
    tasa_aprobacion_proyectada_pct REAL NOT NULL CHECK (tasa_aprobacion_proyectada_pct BETWEEN 0 AND 100),
    UNIQUE (anio_escolar_id, mes)
);

CREATE TABLE IF NOT EXISTS resultados_aprendizaje (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    instrumento TEXT NOT NULL CHECK (instrumento IN (
        'DIA_INICIO', 'DIA_INTERMEDIO', 'DIA_CIERRE', 'SIMCE', 'PAES', 'COBERTURA_CURRICULAR'
    )),
    nivel_evaluado TEXT NOT NULL,
    asignatura TEXT NOT NULL,
    puntaje_o_logro_pct REAL NOT NULL,
    cobertura_estudiantes_pct REAL NOT NULL CHECK (cobertura_estudiantes_pct BETWEEN 0 AND 100),
    fecha_aplicacion TEXT NOT NULL
);

-- =============================================================================
-- DOMINIO 6: AUDITORÍA IA (FASE 2) E INMUTABILIDAD
-- =============================================================================

CREATE TABLE IF NOT EXISTS auditorias_coherencia (
    id TEXT PRIMARY KEY,
    anio_escolar_id TEXT NOT NULL REFERENCES anios_escolares(id) ON DELETE CASCADE,
    modelo_ia TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    documentos_hash_bundle TEXT NOT NULL,
    puntaje_coherencia_global INTEGER NOT NULL CHECK (puntaje_coherencia_global BETWEEN 0 AND 100),
    resumen_ejecutivo TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS hallazgos_coherencia (
    id TEXT PRIMARY KEY,
    auditoria_id TEXT NOT NULL REFERENCES auditorias_coherencia(id) ON DELETE CASCADE,
    tipo_hallazgo TEXT NOT NULL CHECK (tipo_hallazgo IN (
        'CONTRADICCION_NORMATIVA', 'VACIO_PROTOCOLO', 'DESALINEACION_PEI_PME',
        'RIESGO_RENDICION_SIE', 'OBSOLESCENCIA_LEGAL'
    )),
    severidad TEXT NOT NULL CHECK (severidad IN ('CRITICA', 'ALTA', 'MEDIA', 'BAJA')),
    documento_origen TEXT NOT NULL,
    referencia_pagina TEXT,
    norma_relacionada TEXT REFERENCES catalogo_normativo(codigo) ON DELETE SET NULL,
    descripcion TEXT NOT NULL,
    recomendacion_accionable TEXT NOT NULL,
    resuelto INTEGER NOT NULL DEFAULT 0 CHECK (resuelto IN (0, 1))
);

CREATE TABLE IF NOT EXISTS audit_log_inmutable (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    establecimiento_id TEXT NOT NULL,
    usuario_id TEXT,
    accion TEXT NOT NULL,
    entidad TEXT NOT NULL,
    entidad_id TEXT NOT NULL,
    hash_evento TEXT NOT NULL,
    detalle_json TEXT NOT NULL,
    creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Garantía de inmutabilidad append-only a nivel de motor SQLite
CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_update
BEFORE UPDATE ON audit_log_inmutable
BEGIN
    SELECT RAISE(ABORT, 'audit_log_inmutable es append-only: UPDATE prohibido');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_log_no_delete
BEFORE DELETE ON audit_log_inmutable
BEGIN
    SELECT RAISE(ABORT, 'audit_log_inmutable es append-only: DELETE prohibido');
END;

-- =============================================================================
-- ÍNDICES OPERATIVOS
-- =============================================================================
CREATE INDEX IF NOT EXISTS idx_estab_sostenedor ON establecimientos(sostenedor_id);
CREATE INDEX IF NOT EXISTS idx_cumpl_anio ON cumplimiento_normativo(anio_escolar_id, estado);
CREATE INDEX IF NOT EXISTS idx_pme_acc_anio ON pme_acciones(anio_escolar_id, dimension);
CREATE INDEX IF NOT EXISTS idx_presup_anio_acc ON presupuesto_movimientos(anio_escolar_id, accion_id);
CREATE INDEX IF NOT EXISTS idx_proto_anio_estado ON bitacora_protocolos(anio_escolar_id, estado);
CREATE INDEX IF NOT EXISTS idx_pie_anio ON pie_control_cursos(anio_escolar_id);
CREATE INDEX IF NOT EXISTS idx_audit_estab ON audit_log_inmutable(establecimiento_id, creado_en);
