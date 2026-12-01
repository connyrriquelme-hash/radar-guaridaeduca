-- =============================================================================
-- RADAR GUARIDAEDUCA — Catálogo Normativo Educacional Chileno 2026
-- Migración: 0002_seed_catalogo_normativo_cl_2026.sql
-- Rangos UTM oficiales Art. 73 Ley 20.529 (SAC/SIE):
--   LEVE: 1 - 50 UTM | MENOS_GRAVE: 51 - 500 UTM | GRAVE: 501 - 1000 UTM
-- =============================================================================

INSERT OR REPLACE INTO catalogo_normativo (
    codigo, titulo, cuerpo_legal, ambito, cargo_responsable,
    severidad_sie, utm_min, utm_max, criterio_fiscalizacion_sie,
    periodicidad, fecha_plazo_adecuacion,
    aplica_municipal_slep, aplica_particular_subv, aplica_particular_pagado, aplica_adm_delegada,
    requiere_parvularia, requiere_basica_o_media, requiere_sep, requiere_pie,
    requiere_compras_publicas, requiere_financiamiento_compartido, vigente
) VALUES
-- 1. Circular 482 (Básica y Media, vigente tras derogación de REX 781/782 por REX 324/2026)
(
    'SIE-CIRC-482',
    'Reglamento Interno y de Convivencia Escolar (RICE) Básica/Media',
    'Circular N° 482 SIE (vigente tras REX 324/2026 que deroga REX 781/782)',
    'CONVIVENCIA', 'CONVIVENCIA', 'GRAVE', 501, 1000,
    'RICE actualizado, ajustado a derechos y garantías constitucionales, publicado en sitio web/SIGE y socializado anualmente con la comunidad.',
    'ANUAL', '2026-03-31',
    1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1
),
-- 2. Circular 860 (Educación Parvularia, vigente tras REX 324/2026)
(
    'SIE-CIRC-860',
    'Reglamento Interno Educación Parvularia (Nivel Parvulario)',
    'Circular N° 860 SIE (vigente tras REX 324/2026)',
    'CONVIVENCIA', 'DIRECCION', 'GRAVE', 501, 1000,
    'Reglamento Interno diferenciado o capítulo explícito para Educación Parvularia con enfoque de derechos del niño, muda, alimentación y buen trato.',
    'ANUAL', '2026-03-31',
    1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1
),
-- 3. Los 7 Protocolos Obligatorios (Circular 482/860)
(
    'SIE-PROT-7-OBL',
    'Anexo de 7 Protocolos de Actuación Obligatorios en RICE',
    'Circular N° 482 / Circular N° 860 SIE',
    'CONVIVENCIA', 'CONVIVENCIA', 'GRAVE', 501, 1000,
    'Existencia, vigencia y activación trazable de protocolos: maltrato/acoso, violencia adulto-estudiante, vulneración derechos, agresión sexual, drogas/alcohol, accidentes escolares y salidas pedagógicas.',
    'PERMANENTE', NULL,
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 4. Circular 586 (DEC - Desregulación Emocional y Conductual, Ley TEA 21.545)
(
    'SIE-CIRC-586-DEC',
    'Protocolo de Desregulación Emocional y Conductual (DEC) y Ley TEA',
    'Circular N° 586 SIE / Ley N° 21.545',
    'CONVIVENCIA', 'CONVIVENCIA', 'GRAVE', 501, 1000,
    'Protocolo DEC obligatorio para TODOS los establecimientos (incluidos Particulares Pagados), con equipo de respuesta capacitado, bitácora y plan de acompañamiento.',
    'PERMANENTE', NULL,
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 5. Ley 21.801 ("Modo Aula" celulares y 5 excepciones)
(
    'LEY-21801-MODO-AULA',
    'Regulación de Dispositivos Móviles ("Modo Aula") y sus 5 Excepciones',
    'Ley N° 21.801 (Regulación uso de celulares en establecimientos)',
    'CONVIVENCIA', 'INSPECTORIA', 'MENOS_GRAVE', 51, 500,
    'Incorporación en RICE de restricción de celulares en aula respetando las 5 excepciones legales (salud, NEE/TEA, emergencia, uso pedagógico autorizado y seguridad/traslado).',
    'ANUAL', '2026-06-30',
    1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1
),
-- 6. Ley 21.809 — Coordinador de Convivencia con Dedicación Exclusiva
(
    'LEY-21809-COORD-EXCL',
    'Coordinador de Convivencia Educativa con Dedicación Exclusiva',
    'Ley N° 21.809 (Ley de Convivencia, Buen Trato y Bienestar)',
    'CONVIVENCIA', 'DIRECCION', 'GRAVE', 501, 1000,
    'Designación formal de Coordinador de Convivencia con dedicación exclusiva según matrícula/dependencia, sin sobrecarga de jefatura o inspectoría incompatible.',
    'PERMANENTE', '2026-03-01',
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 7. Ley 21.809 — Debido Proceso, Tope 15 días Suspensión y 2 Meses Investigación
(
    'LEY-21809-DEBIDO-PROC',
    'Debido Proceso: Medidas Día 1, Tope 15 Días Suspensión y 2 Meses Investigación',
    'Ley N° 21.809 / DFL N° 2 Art. 6 letra d)',
    'CONVIVENCIA', 'CONVIVENCIA', 'GRAVE', 501, 1000,
    'Medida de protección desde el día 1, suspensión cautelar <= 15 días hábiles con monitoreo pedagógico efectivo, cierre investigación <= 2 meses y notificación SIE/SEREMI en 5 días hábiles ante expulsiones.',
    'PERMANENTE', NULL,
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 8. Ley 21.809 — Entrega formal de RICE y PGCE en Matrícula + Actualización PGCE cada 4 años
(
    'LEY-21809-ENTREGA-MATR',
    'Entrega Comprobable de RICE y PGCE en Matrícula y Actualización Cuatrienal',
    'Ley N° 21.809',
    'CONVIVENCIA', 'INSPECTORIA', 'MENOS_GRAVE', 51, 500,
    'Registro firmado o digital verificable de entrega de RICE y PGCE al apoderado en el acto de matrícula, y actualización participativa del PGCE al menos cada 4 años.',
    'ANUAL', '2026-03-15',
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 9. Decreto 67 — Reglamento de Evaluación, Calificación y Promoción
(
    'DEC-67-EVALUACION',
    'Reglamento de Evaluación, Calificación y Promoción Escolar',
    'Decreto Supremo N° 67/2018 MINEDUC',
    'CURRICULAR_EVALUACION', 'UTP', 'MENOS_GRAVE', 51, 500,
    'Reglamento D.67 vigente con criterios de evaluación formativa, procedimientos ante inasistencias/plagio, eximición prohibida y comité de acompañamiento a riesgo de repitencia.',
    'ANUAL', '2026-03-31',
    1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1
),
-- 10. Decreto 83 — Adecuación Curricular y DUA
(
    'DEC-83-DUA',
    'Diversificación de la Enseñanza (DUA) y Adecuaciones Curriculares (PACI)',
    'Decreto Exento N° 83/2015 MINEDUC',
    'INCLUSION_PIE', 'UTP', 'MENOS_GRAVE', 51, 500,
    'Planificaciones diversificadas bajo principios DUA y Planes de Adecuación Curricular Individual (PACI) documentados para estudiantes con NEE en Parvularia y Básica.',
    'PERMANENTE', NULL,
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 11. Decreto 170 — Programa de Integración Escolar (Cupos 2 NEEP / 5 NEET y FUDEI)
(
    'DEC-170-PIE-FUDEI',
    'Control de Cupos PIE (Máx. 2 NEEP / 5 NEET) y Vigencia FUDEI',
    'Decreto Supremo N° 170/2009 MINEDUC',
    'INCLUSION_PIE', 'PIE', 'GRAVE', 501, 1000,
    'Cumplimiento estricto de cupos por curso (máx. 2 NEEP y 5 NEET salvo resolución SECREDUC), Formularios Únicos de Evaluación Integral (FUDEI) vigentes y horas de apoyo en aula común.',
    'ANUAL', '2026-04-30',
    1, 1, 0, 1, 0, 0, 0, 1, 0, 0, 1
),
-- 12. Decreto 373 — Estrategia de Transición Educativa (Parvularia -> Básica)
(
    'DEC-373-TRANSICION',
    'Estrategia de Transición Educativa (ETE) Parvularia a 1° Básico',
    'Decreto Exento N° 373/2017 MINEDUC',
    'CURRICULAR_EVALUACION', 'UTP', 'LEVE', 1, 50,
    'Plan articulado de transición entre NT2 y 1° Básico integrado al PME con evidencias de trabajo colaborativo entre educadoras y docentes.',
    'ANUAL', '2026-04-15',
    1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1
),
-- 13. Plan de Gestión de Convivencia Educativa (PGCE)
(
    'PLAN-PGCE',
    'Plan de Gestión de la Convivencia Educativa (PGCE)',
    'Ley N° 20.536 / Ley N° 21.809',
    'CONVIVENCIA', 'CONVIVENCIA', 'MENOS_GRAVE', 51, 500,
    'PGCE anual con metas, responsables, presupuesto, cronograma y evidencias de ejecución alineadas al PME y consultadas con el Consejo Escolar.',
    'ANUAL', '2026-04-30',
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 14. Plan Integral de Seguridad Escolar (PISE)
(
    'PLAN-PISE',
    'Plan Integral de Seguridad Escolar (PISE) y Simulacros',
    'REX N° 51/2001 MINEDUC / SENAPRED',
    'INFRAESTRUCTURA_SEGURIDAD', 'INSPECTORIA', 'GRAVE', 501, 1000,
    'PISE actualizado con Comité de Seguridad constituido, zonas de seguridad señalizadas, extintores vigentes y actas de simulacros de evacuación (mínimo semestral).',
    'ANUAL', '2026-04-30',
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 15. Plan de Formación Ciudadana
(
    'PLAN-FORM-CIUD',
    'Plan de Formación Ciudadana',
    'Ley N° 20.911',
    'CURRICULAR_EVALUACION', 'UTP', 'MENOS_GRAVE', 51, 500,
    'Plan público integrado al PME con acciones concretas en los niveles impartidos, participación del Centro de Estudiantes y reporte de ejecución.',
    'ANUAL', '2026-04-30',
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 16. Plan de Apoyo a la Inclusión
(
    'PLAN-INCLUSION',
    'Plan de Apoyo a la Inclusión Escolar',
    'Ley N° 20.845 (Ley de Inclusión)',
    'INCLUSION_PIE', 'UTP', 'MENOS_GRAVE', 51, 500,
    'Estrategias institucionales para eliminar barreras de aprendizaje y participación, no discriminación arbitraria y acompañamiento socioeducativo.',
    'ANUAL', '2026-04-30',
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 17. Plan de Sexualidad, Afectividad y Género
(
    'PLAN-SEX-AFECT',
    'Programa de Educación en Sexualidad, Afectividad y Género',
    'Ley N° 20.418',
    'CONVIVENCIA', 'CONVIVENCIA', 'MENOS_GRAVE', 51, 500,
    'Programa vigente acorde al PEI para enseñanza media (y recomendable en básica), informado a padres/apoderados y con registro de implementación.',
    'ANUAL', '2026-04-30',
    1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1
),
-- 18. Plan Local de Formación para el Desarrollo Profesional Docente (PLFDPD)
(
    'PLAN-PLFDPD',
    'Plan Local de Formación para el Desarrollo Profesional Docente (PLFDPD)',
    'Ley N° 20.903 (Sistema de Desarrollo Profesional Docente)',
    'CURRICULAR_EVALUACION', 'UTP', 'MENOS_GRAVE', 51, 500,
    'Plan local construido participativamente con docentes, vinculado al diagnóstico PME y articulado con horas no lectivas (65/35).',
    'ANUAL', '2026-04-30',
    1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 19. Consejo Escolar (Mínimo 4 sesiones anuales - Decreto 24)
(
    'GOB-CONSEJO-ESC',
    'Constitución y Sesiones del Consejo Escolar (Mínimo 4 Anuales)',
    'Ley N° 19.979 / Decreto Supremo N° 24/2005',
    'GOBERNANZA', 'DIRECCION', 'MENOS_GRAVE', 51, 500,
    'Constitución dentro de los primeros 3 meses del año escolar y realización de al menos 4 sesiones anuales con actas firmadas por estamentos.',
    'TRIMESTRAL', '2026-05-31',
    1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 20. Cuenta Pública Anual del Director/Sostenedor
(
    'GOB-CUENTA-PUB',
    'Cuenta Pública Anual de Gestión Educativa y Financiera',
    'Ley N° 20.529 / DFL N° 2',
    'GOBERNANZA', 'DIRECCION', 'LEVE', 1, 50,
    'Rendición pública anual ante la comunidad escolar con resultados de aprendizaje, eficiencia interna, uso de recursos y avance del PME.',
    'ANUAL', '2026-04-30',
    1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 21. Declaración Mensual de Asistencia SIGE
(
    'FIN-SIGE-ASIST',
    'Declaración Mensual de Asistencia y Matrícula en SIGE',
    'DFL N° 2/1998 Subvenciones / Circular SIE Asistencia',
    'FINANZAS_SIE', 'INSPECTORIA', 'GRAVE', 501, 1000,
    'Coincidencia exacta entre libro de clases digital/físico y declaración mensual SIGE dentro de plazo legal; inconsistencias constituyen infracción grave con reintegro.',
    'MENSUAL', NULL,
    1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 22. Rendición de Cuentas SIE (SEP / PIE / Subvención General)
(
    'FIN-REND-SIE-SEP',
    'Rendición de Cuentas SIE de Recursos SEP y Fines Educativos',
    'Ley N° 20.248 (SEP) / Ley N° 20.845 / Circular Rendición SIE',
    'FINANZAS_SIE', 'FINANZAS', 'GRAVE', 501, 1000,
    'Todo egreso SEP debe imputarse a una acción PME vigente, contar con respaldo tributario, acreditación ATE si corresponde y declaración de no persona relacionada.',
    'ANUAL', '2027-03-31',
    1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1
),
-- 23. Compras Públicas / Mercado Público (Solo Municipal / SLEP)
(
    'FIN-MERCADO-PUB',
    'Contratación y Adquisiciones vía Mercado Público (Ley de Compras)',
    'Ley N° 19.886 / Ley N° 21.634 (Modernización Compras Públicas)',
    'FINANZAS_SIE', 'FINANZAS', 'GRAVE', 501, 1000,
    'Licitaciones, convenios marco y tratos directos fundados emitidos mediante plataforma Mercado Público con trazabilidad de orden de compra y recepción conforme.',
    'PERMANENTE', NULL,
    1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1
),
-- 24. Ley Karin (21.643) — RIOHS y Protocolo Prevención Acoso Laboral/Sexual
(
    'LAB-LEY-KARIN',
    'RIOHS Actualizado y Protocolo de Prevención Ley Karin (Acoso/Violencia Laboral)',
    'Ley N° 21.643 (Código del Trabajo)',
    'LABORAL_DATOS', 'DIRECCION', 'MENOS_GRAVE', 51, 500,
    'Reglamento Interno de Orden, Higiene y Seguridad (RIOHS) actualizado con protocolo de prevención, canales de denuncia seguros y difusión a toda la dotación.',
    'PERMANENTE', NULL,
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 25. Ley 21.719 — Adecuación Protección de Datos Personales
(
    'DAT-LEY-21719',
    'Gobernanza y Privacidad por Diseño de Datos Personales (Ley 21.719)',
    'Ley N° 21.719 (Agencia de Protección de Datos Personales)',
    'LABORAL_DATOS', 'DIRECCION', 'MENOS_GRAVE', 51, 500,
    'Minimización y anonimización de datos sensibles de menores (NEE/PIE, convivencia, salud), registro de actividades de tratamiento y consentimiento informado.',
    'HITO_UNICO', '2026-12-01',
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
),
-- 26. Ley 20.903 — Proporción Horas Lectivas / No Lectivas (65/35) y Certificados de Inhabilidad
(
    'LAB-65-35-INHABIL',
    'Proporción 65/35 Docente y Certificados de Inhabilidad para Trabajar con Menores',
    'Ley N° 20.903 / Ley N° 20.594',
    'LABORAL_DATOS', 'DIRECCION', 'GRAVE', 501, 1000,
    'Cumplimiento de relación 65% lectivo / 35% no lectivo (en subvencionados) y consulta vigente en Registro Nacional de Inhabilidades para el 100% del personal.',
    'PERMANENTE', NULL,
    1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1
);
