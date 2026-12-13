import type {
  CargoResponsable,
  ContextoEvaluacionInstitucional,
  ResultadoEvaluacionInstitucional,
} from '../shared/contracts/radar-v2-contracts';
import type { ResultadoAuditoriaUI } from './AuditoriaDocumentalIA';
import { CARGO_LABELS, DEPENDENCIA_LABELS, formatClp } from './formatters';

interface InformeEjecutivoPrintProps {
  contexto: ContextoEvaluacionInstitucional;
  evaluacion: ResultadoEvaluacionInstitucional;
  auditoriaIa: ResultadoAuditoriaUI | null;
}

const CARGOS: CargoResponsable[] = [
  'DIRECCION',
  'UTP',
  'INSPECTORIA',
  'CONVIVENCIA',
  'PIE',
  'FINANZAS',
];

export function InformeEjecutivoPrint({
  contexto,
  evaluacion,
  auditoriaIa,
}: InformeEjecutivoPrintProps) {
  const fechaEmision = new Intl.DateTimeFormat('es-CL', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());

  return (
    <div className="hidden print:block bg-white text-black p-6 text-xs leading-relaxed">
      {/* Encabezado Institucional */}
      <div className="border-b-2 border-zinc-900 pb-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">
              Radar Inclusivo (por GuaridaEduca) · Informe Ejecutivo de Cumplimiento SIE y Concreción PME
            </p>
            <h1 className="mt-1 text-xl font-bold text-zinc-900">{contexto.perfil.nombre}</h1>
            <p className="mt-0.5 text-xs text-zinc-700">
              RBD {contexto.perfil.rbd}-{contexto.perfil.dv_rbd} ·{' '}
              {DEPENDENCIA_LABELS[contexto.perfil.dependencia]} · {contexto.perfil.comuna},{' '}
              {contexto.perfil.region}
            </p>
            <p className="text-xs text-zinc-600">
              Sostenedor: {contexto.perfil.nombre_sostenedor} (RUT {contexto.perfil.rut_sostenedor})
            </p>
          </div>
          <div className="text-right text-[11px] text-zinc-600">
            <p>
              <strong>Año Escolar:</strong> {contexto.anio_escolar} (Mes {evaluacion.mes_escolar})
            </p>
            <p>
              <strong>Emitido:</strong> {fechaEmision}
            </p>
            <p className="mt-1 font-semibold text-zinc-900">
              Semáforo Global: {evaluacion.semaforo_global}
            </p>
          </div>
        </div>
      </div>

      {/* KPIs Principales */}
      <div className="mt-5 grid grid-cols-4 gap-3">
        <div className="rounded border border-zinc-300 p-3">
          <div className="text-[10px] uppercase text-zinc-600">Concreción Real PME</div>
          <div className="mt-1 text-lg font-bold text-zinc-900">
            {evaluacion.indice_concrecion_real_pct}%
          </div>
          <div className="text-[10px] text-zinc-600">
            Bruto declarado: {evaluacion.avance_pedagogico_bruto_pct}%
          </div>
        </div>
        <div className="rounded border border-zinc-300 p-3">
          <div className="text-[10px] uppercase text-zinc-600">Exposición Máx. SIE</div>
          <div className="mt-1 text-lg font-bold text-red-700">
            {evaluacion.exposicion_sie_utm_max.toLocaleString('es-CL')} UTM
          </div>
          <div className="text-[10px] text-zinc-700">
            {formatClp(evaluacion.exposicion_sie_clp_max)}
          </div>
        </div>
        <div className="rounded border border-zinc-300 p-3">
          <div className="text-[10px] uppercase text-zinc-600">Cumplimiento Normativo</div>
          <div className="mt-1 text-lg font-bold text-zinc-900">
            {evaluacion.cumplimiento_normativo_pct}%
          </div>
          <div className="text-[10px] text-zinc-600">
            {evaluacion.obligaciones_cumplidas_count}/{evaluacion.obligaciones_aplicables_count}{' '}
            normas
          </div>
        </div>
        <div className="rounded border border-zinc-300 p-3">
          <div className="text-[10px] uppercase text-zinc-600">Ejecución Financiera</div>
          <div className="mt-1 text-lg font-bold text-zinc-900">
            {evaluacion.ejecucion_financiera_global_pct}%
          </div>
          <div className="text-[10px] text-zinc-600">
            {evaluacion.alertas.length} alertas motor SIE
          </div>
        </div>
      </div>

      {/* Resumen Ejecutivo IA (si existe auditoría cargada) */}
      {auditoriaIa && (
        <div className="mt-5 rounded border border-zinc-300 p-4 break-inside-avoid">
          <h2 className="text-sm font-bold text-zinc-900">
            Auditoría Documental Cruzada con IA ({auditoriaIa.modelo_ia ?? 'Motor IA Normativo'})
          </h2>
          <p className="mt-1.5 text-xs text-zinc-800">{auditoriaIa.auditoria.resumen_ejecutivo}</p>
          <div className="mt-3 grid grid-cols-4 gap-2 text-[11px]">
            <div>
              <strong>Coherencia Global:</strong> {auditoriaIa.auditoria.puntaje_coherencia_global}%
            </div>
            <div>
              <strong>Cumplimiento Normativo:</strong>{' '}
              {auditoriaIa.auditoria.puntaje_cumplimiento_normativo}%
            </div>
            <div>
              <strong>Coherencia Inclusiva:</strong>{' '}
              {auditoriaIa.auditoria.puntaje_coherencia_inclusiva}%
            </div>
            <div>
              <strong>Exposición IA:</strong> {auditoriaIa.exposicion_utm_max} UTM (
              {formatClp(auditoriaIa.exposicion_clp_max)})
            </div>
          </div>
        </div>
      )}

      {/* Tabla Priorizada de Hallazgos IA con Cláusulas Remediales */}
      {auditoriaIa && auditoriaIa.hallazgos.length > 0 && (
        <div className="mt-5">
          <h2 className="mb-2 text-sm font-bold text-zinc-900">
            Hallazgos Documentales Priorizados y Cláusulas Remediales (Consejo Escolar)
          </h2>
          <table className="w-full border-collapse border border-zinc-300 text-[11px]">
            <thead>
              <tr className="bg-zinc-100 text-left">
                <th className="border border-zinc-300 p-2">Código / Sev.</th>
                <th className="border border-zinc-300 p-2">Origen / Pág.</th>
                <th className="border border-zinc-300 p-2">Hallazgo y Cláusula Remedial</th>
                <th className="border border-zinc-300 p-2">Cargo / Estado</th>
              </tr>
            </thead>
            <tbody>
              {auditoriaIa.hallazgos.map((h) => (
                <tr key={h.id} className="align-top">
                  <td className="border border-zinc-300 p-2 font-mono">
                    <strong>{h.codigo_hallazgo}</strong>
                    <div>{h.severidad}</div>
                    {h.utm_max_estimada > 0 && <div>{h.utm_max_estimada} UTM</div>}
                  </td>
                  <td className="border border-zinc-300 p-2">
                    <div>{h.documento_origen}</div>
                    <div className="text-zinc-600">
                      {h.referencia_pagina} ({h.articulo_referencia})
                    </div>
                  </td>
                  <td className="border border-zinc-300 p-2">
                    <p className="font-semibold text-zinc-900">{h.descripcion}</p>
                    <p className="mt-1 italic text-zinc-700">
                      Cláusula remedial: {h.clausula_remedial_consejo_escolar}
                    </p>
                  </td>
                  <td className="border border-zinc-300 p-2">
                    <div>{CARGO_LABELS[h.cargo_responsable]}</div>
                    <div className="mt-1 font-mono text-[10px]">{h.estado_resolucion}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Alertas Operativas del Motor SIE */}
      <div className="mt-5">
        <h2 className="mb-2 text-sm font-bold text-zinc-900">
          Alertas Operativas del Motor Determinístico ({evaluacion.alertas.length})
        </h2>
        <table className="w-full border-collapse border border-zinc-300 text-[11px]">
          <thead>
            <tr className="bg-zinc-100 text-left">
              <th className="border border-zinc-300 p-2">Severidad</th>
              <th className="border border-zinc-300 p-2">Cargo</th>
              <th className="border border-zinc-300 p-2">Descripción y Acción Sugerida</th>
              <th className="border border-zinc-300 p-2 text-right">UTM Máx.</th>
            </tr>
          </thead>
          <tbody>
            {evaluacion.alertas.map((a) => (
              <tr key={a.id} className="align-top">
                <td className="border border-zinc-300 p-2 font-semibold">{a.severidad}</td>
                <td className="border border-zinc-300 p-2">{CARGO_LABELS[a.cargo_responsable]}</td>
                <td className="border border-zinc-300 p-2">
                  <div className="font-semibold">{a.titulo}</div>
                  <div>{a.descripcion}</div>
                  <div className="mt-1 text-zinc-700">Acción: {a.accion_sugerida}</div>
                </td>
                <td className="border border-zinc-300 p-2 text-right font-mono">
                  {a.utm_max > 0 ? `${a.utm_max} UTM` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cuadro de Responsables por Cargo */}
      <div className="mt-5 break-inside-avoid">
        <h2 className="mb-2 text-sm font-bold text-zinc-900">
          Cuadro Resumen de Responsables por Cargo
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {CARGOS.map((cargo) => {
            const countAlertas = evaluacion.alertas.filter(
              (a) => a.cargo_responsable === cargo
            ).length;
            const countIa =
              auditoriaIa?.hallazgos.filter((h) => h.cargo_responsable === cargo).length ?? 0;
            return (
              <div key={cargo} className="rounded border border-zinc-300 p-2.5 break-inside-avoid">
                <div className="font-bold text-zinc-900">{CARGO_LABELS[cargo]}</div>
                <div className="text-[11px] text-zinc-700">
                  Alertas motor: <strong>{countAlertas}</strong> · Hallazgos IA:{' '}
                  <strong>{countIa}</strong>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-6 border-t border-zinc-300 pt-2 text-[10px] text-zinc-500">
        Documento generado conforme a privacidad por diseño Ley N° 21.719 (sin nombres ni RUTs de estudiantes).
      </p>
    </div>
  );
}
