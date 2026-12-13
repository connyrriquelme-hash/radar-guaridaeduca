import type {
  ContextoEvaluacionInstitucional,
  ResultadoEvaluacionInstitucional,
  ResumenCierreAnual,
  SintesisCierreAnualGemini,
} from '../shared/contracts/radar-v2-contracts';
import { ETIQUETAS_DIMENSION_PME } from '../shared/engine/evaluador-institucional';
import { CARGO_LABELS, DEPENDENCIA_LABELS, formatClp } from './formatters';

interface DossierCierrePrintProps {
  contexto: ContextoEvaluacionInstitucional;
  evaluacion: ResultadoEvaluacionInstitucional;
  resumenCierre: ResumenCierreAnual | null;
  sintesisIa: SintesisCierreAnualGemini | null;
}

export function DossierCierrePrint({
  contexto,
  evaluacion,
  resumenCierre,
  sintesisIa,
}: DossierCierrePrintProps) {
  const fechaEmision = new Intl.DateTimeFormat('es-CL', {
    dateStyle: 'long',
  }).format(new Date());

  return (
    <div className="hidden print:block bg-white text-black p-6 text-xs leading-relaxed">
      <div className="border-b-2 border-zinc-900 pb-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-600">
          Radar Inclusivo (por GuaridaEduca) · Dossier de Cierre Anual PME y Borrador de Cuenta Pública
        </p>
        <h1 className="mt-1 text-xl font-bold text-zinc-900">{contexto.perfil.nombre}</h1>
        <p className="mt-0.5 text-xs text-zinc-700">
          RBD {contexto.perfil.rbd}-{contexto.perfil.dv_rbd} ·{' '}
          {DEPENDENCIA_LABELS[contexto.perfil.dependencia]} · {contexto.perfil.comuna},{' '}
          {contexto.perfil.region}
        </p>
        <p className="text-xs text-zinc-600">
          Sostenedor: {contexto.perfil.nombre_sostenedor} (RUT {contexto.perfil.rut_sostenedor}) ·
          Año Escolar {contexto.anio_escolar} · Emitido: {fechaEmision}
        </p>
      </div>

      {/* Balance Financiero por Fuente */}
      {resumenCierre && resumenCierre.balance_fuentes.length > 0 && (
        <div className="mt-5">
          <h2 className="mb-2 text-sm font-bold text-zinc-900">
            1. Balance Presupuestario por Fuente de Financiamiento (SIE)
          </h2>
          <table className="w-full border-collapse border border-zinc-300 text-[11px]">
            <thead>
              <tr className="bg-zinc-100 text-left">
                <th className="border border-zinc-300 p-2">Fuente</th>
                <th className="border border-zinc-300 p-2 text-right">Asignado</th>
                <th className="border border-zinc-300 p-2 text-right">Ejecutado</th>
                <th className="border border-zinc-300 p-2 text-right">Saldo</th>
                <th className="border border-zinc-300 p-2 text-right">% Ejec.</th>
                <th className="border border-zinc-300 p-2 text-right">% RR.HH.</th>
              </tr>
            </thead>
            <tbody>
              {resumenCierre.balance_fuentes.map((f) => (
                <tr key={f.fuente}>
                  <td className="border border-zinc-300 p-2 font-semibold">{f.fuente}</td>
                  <td className="border border-zinc-300 p-2 text-right font-mono">
                    {formatClp(f.asignado_clp)}
                  </td>
                  <td className="border border-zinc-300 p-2 text-right font-mono">
                    {formatClp(f.ejecutado_clp)}
                  </td>
                  <td className="border border-zinc-300 p-2 text-right font-mono">
                    {formatClp(f.saldo_clp)}
                  </td>
                  <td className="border border-zinc-300 p-2 text-right font-mono">
                    {f.ejecucion_pct}%
                  </td>
                  <td className="border border-zinc-300 p-2 text-right font-mono">
                    {f.rrhh_pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Matriz de Concreción PME */}
      {resumenCierre && (
        <div className="mt-5">
          <h2 className="mb-2 text-sm font-bold text-zinc-900">
            2. Matriz de Concreción Anual por Dimensión PME (Índice Global:{' '}
            {evaluacion.indice_concrecion_real_pct}%)
          </h2>
          <table className="w-full border-collapse border border-zinc-300 text-[11px]">
            <thead>
              <tr className="bg-zinc-100 text-left">
                <th className="border border-zinc-300 p-2">Dimensión</th>
                <th className="border border-zinc-300 p-2 text-center">Acciones</th>
                <th className="border border-zinc-300 p-2 text-center">Evidencias N2/N3</th>
                <th className="border border-zinc-300 p-2 text-center">Evidencias N0/N1</th>
                <th className="border border-zinc-300 p-2 text-right">Concreción Real</th>
              </tr>
            </thead>
            <tbody>
              {resumenCierre.matriz_concrecion_dimensiones.map((d) => (
                <tr key={d.dimension}>
                  <td className="border border-zinc-300 p-2 font-semibold">{d.etiqueta}</td>
                  <td className="border border-zinc-300 p-2 text-center">{d.total_acciones}</td>
                  <td className="border border-zinc-300 p-2 text-center">{d.evidencias_n2_n3}</td>
                  <td className="border border-zinc-300 p-2 text-center">{d.evidencias_n1_o_cero}</td>
                  <td className="border border-zinc-300 p-2 text-right font-mono font-bold">
                    {d.concrecion_real_pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Síntesis IA: Cuenta Pública y Evaluación MINEDUC */}
      {sintesisIa && (
        <>
          <div className="mt-5 break-inside-avoid">
            <h2 className="mb-2 text-sm font-bold text-zinc-900">
              3. Borrador de Cuenta Pública Anual ({contexto.anio_escolar})
            </h2>
            <div className="space-y-2.5 rounded border border-zinc-300 p-3">
              <div>
                <h3 className="font-bold text-zinc-900">Gestión Pedagógica y Resultados</h3>
                <p>{sintesisIa.borrador_cuenta_publica.gestion_pedagogica_y_resultados}</p>
              </div>
              <div>
                <h3 className="font-bold text-zinc-900">Convivencia y Clima Escolar</h3>
                <p>{sintesisIa.borrador_cuenta_publica.convivencia_y_clima}</p>
              </div>
              <div>
                <h3 className="font-bold text-zinc-900">Gestión de Recursos y Subvenciones</h3>
                <p>{sintesisIa.borrador_cuenta_publica.gestion_recursos_y_subvenciones}</p>
              </div>
              <div>
                <h3 className="font-bold text-zinc-900">Desafíos Año Siguiente</h3>
                <p>{sintesisIa.borrador_cuenta_publica.desafios_anio_siguiente}</p>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <h2 className="mb-2 text-sm font-bold text-zinc-900">
              4. Balance Ejecutivo por Dimensión PME
            </h2>
            <div className="space-y-2">
              {sintesisIa.balance_dimensiones.map((b) => (
                <div key={b.dimension} className="rounded border border-zinc-300 p-2.5 break-inside-avoid">
                  <div className="font-bold">
                    {ETIQUETAS_DIMENSION_PME[b.dimension]} — Nivel: {b.nivel_concrecion_evaluado}
                  </div>
                  <p className="mt-1">
                    <strong>Logros (N2/N3):</strong> {b.logros_sustentados_n2_n3}
                  </p>
                  <p className="mt-0.5">
                    <strong>Nudos críticos:</strong> {b.nudos_criticos_reales}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {sintesisIa.borrador_evaluacion_anual_mineduc.length > 0 && (
            <div className="mt-5">
              <h2 className="mb-2 text-sm font-bold text-zinc-900">
                5. Justificación Técnica para Plataforma PME MINEDUC
              </h2>
              <table className="w-full border-collapse border border-zinc-300 text-[11px]">
                <thead>
                  <tr className="bg-zinc-100 text-left">
                    <th className="border border-zinc-300 p-2">Acción</th>
                    <th className="border border-zinc-300 p-2">Decisión</th>
                    <th className="border border-zinc-300 p-2">Justificación Técnica</th>
                  </tr>
                </thead>
                <tbody>
                  {sintesisIa.borrador_evaluacion_anual_mineduc.map((a) => (
                    <tr key={a.codigo_accion} className="align-top">
                      <td className="border border-zinc-300 p-2">
                        <strong>{a.codigo_accion}</strong>
                        <div>{a.nombre_accion}</div>
                      </td>
                      <td className="border border-zinc-300 p-2 font-bold">
                        {a.decision_continuidad}
                      </td>
                      <td className="border border-zinc-300 p-2">
                        {a.justificacion_tecnica_mineduc}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5 break-inside-avoid">
            <h2 className="mb-2 text-sm font-bold text-zinc-900">
              6. Top 5 Prioridades Estratégicas Año Siguiente
            </h2>
            <ol className="list-decimal space-y-1 pl-5">
              {sintesisIa.prioridades_estrategicas_proximo_anio.map((p) => (
                <li key={p.prioridad_num}>
                  <strong>{p.foco_estrategico}</strong> ({CARGO_LABELS[p.cargo_responsable]}):{' '}
                  {p.meta_sugerida} — <em>Origen: {p.brecha_dia_o_sie_origen}</em>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}

      <p className="mt-6 border-t border-zinc-300 pt-2 text-[10px] text-zinc-500">
        Dossier generado sin datos personales de estudiantes (Ley N° 21.719).
      </p>
    </div>
  );
}
