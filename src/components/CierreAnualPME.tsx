import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Printer,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  ContextoEvaluacionInstitucional,
  ResumenCierreAnual,
  SintesisCierreAnualGemini,
} from '../shared/contracts/radar-v2-contracts';
import { ETIQUETAS_DIMENSION_PME } from '../shared/engine/evaluador-institucional';
import {
  descargarPlantillaCsv,
  parseCsvAccionesPme,
  parseCsvEficienciaInterna,
  parseCsvFinanzasSie,
  parseCsvResultadosAprendizaje,
  type ErrorFilaCsv,
} from '../utils/csv-importer';
import { CARGO_LABELS, formatClp } from './formatters';

interface CierreAnualPMEProps {
  contexto: ContextoEvaluacionInstitucional;
  esColegioRealD1: boolean;
  autenticado: boolean;
  motorIaInfo?: { proveedor: 'groq' | 'gemini' | 'ninguno'; modelo: string | null };
  resumenCierre: ResumenCierreAnual | null;
  sintesisIa: SintesisCierreAnualGemini | null;
  onResumenActualizado: (r: ResumenCierreAnual) => void;
  onSintesisActualizada: (s: SintesisCierreAnualGemini) => void;
  onEvidenciaCargada: (accionId: string, nivel: 1 | 2 | 3, titulo: string) => void;
  onRequiereLogin: () => void;
  onExportarDossierPdf: () => void;
}

type SubTab = 'csv' | 'finanzas' | 'aprendizajes' | 'dossier';
type TipoCsv = 'pme' | 'finanzas' | 'eficiencia' | 'resultados';

async function sha256ArchivoCliente(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function CierreAnualPME({
  contexto,
  esColegioRealD1,
  autenticado,
  motorIaInfo,
  resumenCierre,
  sintesisIa,
  onResumenActualizado,
  onSintesisActualizada,
  onEvidenciaCargada,
  onRequiereLogin,
  onExportarDossierPdf,
}: CierreAnualPMEProps) {
  const [subTab, setSubTab] = useState<SubTab>('finanzas');

  // Estado CSV
  const [tipoCsv, setTipoCsv] = useState<TipoCsv>('pme');
  const [previewFilas, setPreviewFilas] = useState<unknown[]>([]);
  const [erroresCsv, setErroresCsv] = useState<ErrorFilaCsv[]>([]);
  const [archivoCsvNombre, setArchivoCsvNombre] = useState<string>('');
  const [importando, setImportando] = useState(false);
  const [mensajeCsv, setMensajeCsv] = useState<string | null>(null);

  // Estado Evidencias
  const [evAccionId, setEvAccionId] = useState<string>(contexto.acciones_pme[0]?.id ?? '');
  const [evTitulo, setEvTitulo] = useState('');
  const [evTipo, setEvTipo] = useState('Pauta Observación MBE / Informe DIA');
  const [evNivel, setEvNivel] = useState<1 | 2 | 3>(2);
  const [evUrl, setEvUrl] = useState('');
  const [evHash, setEvHash] = useState('');
  const [guardandoEv, setGuardandoEv] = useState(false);
  const [mensajeEv, setMensajeEv] = useState<string | null>(null);

  // Estado Síntesis IA
  const [generandoIa, setGenerandoIa] = useState(false);
  const [errorIa, setErrorIa] = useState<string | null>(null);
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null);

  useEffect(() => {
    if (contexto.acciones_pme.length > 0 && !contexto.acciones_pme.some((a) => a.id === evAccionId)) {
      setEvAccionId(contexto.acciones_pme[0].id);
    }
  }, [contexto.acciones_pme, evAccionId]);

  // Cargar resumen determinístico desde backend
  const recargarResumen = async () => {
    try {
      const res = await fetch(`/api/cierre/${encodeURIComponent(contexto.perfil.id)}/resumen`);
      if (res.ok) {
        const json = (await res.json()) as { resumen?: ResumenCierreAnual };
        if (json.resumen) onResumenActualizado(json.resumen);
      }
    } catch {
      // Silencioso en modo offline
    }
  };

  useEffect(() => {
    void recargarResumen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contexto.perfil.id]);

  const manejarArchivoCsv = async (file: File) => {
    setMensajeCsv(null);
    const texto = await file.text();
    setArchivoCsvNombre(file.name);

    if (tipoCsv === 'pme') {
      const r = parseCsvAccionesPme(texto);
      setPreviewFilas(r.filasValidas);
      setErroresCsv(r.errores);
    } else if (tipoCsv === 'finanzas') {
      const r = parseCsvFinanzasSie(texto);
      setPreviewFilas(r.filasValidas);
      setErroresCsv(r.errores);
    } else if (tipoCsv === 'eficiencia') {
      const r = parseCsvEficienciaInterna(texto);
      setPreviewFilas(r.filasValidas);
      setErroresCsv(r.errores);
    } else {
      const r = parseCsvResultadosAprendizaje(texto);
      setPreviewFilas(r.filasValidas);
      setErroresCsv(r.errores);
    }
  };

  const importarCsvEnD1 = async () => {
    if (!autenticado) {
      onRequiereLogin();
      return;
    }
    if (previewFilas.length === 0) return;

    setImportando(true);
    setMensajeCsv(null);
    try {
      const endpoint =
        tipoCsv === 'pme'
          ? '/api/importar/pme'
          : tipoCsv === 'finanzas'
            ? '/api/importar/finanzas'
            : '/api/importar/resultados';

      const payload =
        tipoCsv === 'eficiencia'
          ? {
              establecimiento_id: contexto.perfil.id,
              anio_escolar: contexto.anio_escolar,
              eficiencia: previewFilas,
              resultados: [],
            }
          : tipoCsv === 'resultados'
            ? {
                establecimiento_id: contexto.perfil.id,
                anio_escolar: contexto.anio_escolar,
                eficiencia: [],
                resultados: previewFilas,
              }
            : {
                establecimiento_id: contexto.perfil.id,
                anio_escolar: contexto.anio_escolar,
                filas: previewFilas,
              };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onRequiereLogin();
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        importadas?: number;
        descalces_detectados?: number;
        importadas_eficiencia?: number;
        importadas_resultados?: number;
      };
      if (!res.ok) {
        setMensajeCsv(`Error: ${json.error ?? 'No se pudo importar en D1'}`);
        return;
      }

      const count =
        json.importadas ??
        (json.importadas_eficiencia ?? 0) + (json.importadas_resultados ?? 0);
      const extra =
        json.descalces_detectados && json.descalces_detectados > 0
          ? ` (${json.descalces_detectados} gasto(s) sin acción PME marcados como descalce SIE)`
          : '';
      setMensajeCsv(`Importación exitosa: ${count} fila(s) guardadas en D1${extra}.`);
      setPreviewFilas([]);
      await recargarResumen();
    } catch {
      setMensajeCsv('Error de red al importar hacia Cloudflare D1.');
    } finally {
      setImportando(false);
    }
  };

  const guardarEvidencia = async () => {
    if (!evAccionId || evTitulo.trim().length < 4) return;
    if (!autenticado) {
      onRequiereLogin();
      return;
    }

    setGuardandoEv(true);
    setMensajeEv(null);
    try {
      const res = await fetch('/api/evidencias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          establecimiento_id: contexto.perfil.id,
          accion_id: evAccionId,
          titulo: evTitulo.trim(),
          tipo_verificador: evTipo.trim(),
          nivel_calidad: evNivel,
          url_o_referencia: evUrl.trim(),
          sha256_evidencia: evHash,
        }),
      });
      if (res.status === 401) {
        onRequiereLogin();
        return;
      }
      if (!res.ok) {
        setMensajeEv('No se pudo registrar la evidencia.');
        return;
      }
      onEvidenciaCargada(evAccionId, evNivel, evTitulo.trim());
      setEvTitulo('');
      setEvUrl('');
      setEvHash('');
      setMensajeEv(`Evidencia Nivel ${evNivel} registrada; Índice de Concreción Real recalculado.`);
      await recargarResumen();
    } catch {
      setMensajeEv('Error de red al guardar evidencia.');
    } finally {
      setGuardandoEv(false);
    }
  };

  const generarBalanceConIa = async () => {
    if (!autenticado) {
      onRequiereLogin();
      return;
    }
    setGenerandoIa(true);
    setErrorIa(null);
    try {
      const res = await fetch('/api/cierre/sintesis-ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contexto }),
      });
      if (res.status === 401) {
        onRequiereLogin();
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        sintesis?: SintesisCierreAnualGemini;
      };
      if (!res.ok || !json.sintesis) {
        setErrorIa(json.error ?? 'No se pudo generar la síntesis de cierre con IA.');
        return;
      }
      onSintesisActualizada(json.sintesis);
    } catch {
      setErrorIa('Error de red al invocar /api/cierre/sintesis-ia.');
    } finally {
      setGenerandoIa(false);
    }
  };

  const copiarTexto = async (key: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoKey(key);
      setTimeout(() => setCopiadoKey(null), 1800);
    } catch {
      // Sin acceso a portapapeles
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y Sub-navegación */}
      <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Cierre Anual PME, Finanzas SIE y Cuenta Pública ({contexto.anio_escolar})
            </h2>
            <p className="text-xs text-zinc-400">
              Carga planillas Excel/CSV, audita concentración RR.HH. y descalces SIE, valida evidencias N1/N2/N3 y genera el dossier anual
            </p>
          </div>
          <button
            type="button"
            onClick={onExportarDossierPdf}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#2C3042] bg-[#0F1117] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#b57edc]/60 lg:self-center"
          >
            <Printer className="h-4 w-4 text-[#b57edc]" />
            Exportar Dossier de Cierre Anual (PDF)
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#232634] pt-4">
          {(
            [
              ['csv', '1. Carga de Datos (CSV)', FileSpreadsheet],
              ['finanzas', '2. Finanzas y Subvenciones SIE', Coins],
              ['aprendizajes', '3. Aprendizajes (DIA/SIGE) y Evidencias', BarChart3],
              ['dossier', '4. Dossier de Cierre y Cuenta Pública', Sparkles],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#b57edc] text-[#0A0A0C]'
                    : 'border border-[#262938] bg-[#0F1117] text-zinc-300 hover:border-[#b57edc]/50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: CARGA DE DATOS (CSV) */}
      {subTab === 'csv' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
            <h3 className="text-sm font-semibold text-zinc-100">
              Plantillas CSV Compatibles con Excel en Español de Chile (UTF-8 BOM + punto y coma)
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Descarga una plantilla, complétala en Excel y súbela aquí para validar fila por fila con Zod antes de guardar en D1.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {(
                [
                  ['pme', 'Acciones PME', 'Código, Dimensión, EID, Fuente, Presupuesto, % Avance'],
                  ['finanzas', 'Movimientos SIE', 'Fecha, Acción PME, RUT Proveedor, Doc., Monto CLP'],
                  ['eficiencia', 'Eficiencia SIGE', 'Matrícula, Retiros, Asistencia, Aprobación, Repitencia'],
                  ['resultados', 'Resultados DIA / SIMCE', 'DIA Inicio/Intermedio/Cierre, Logro y Niveles'],
                ] as const
              ).map(([key, titulo, desc]) => (
                <div
                  key={key}
                  className={`rounded-lg border p-3.5 transition ${
                    tipoCsv === key
                      ? 'border-[#b57edc] bg-[#b57edc]/10'
                      : 'border-[#232634] bg-[#0F1117]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setTipoCsv(key);
                        setPreviewFilas([]);
                        setErroresCsv([]);
                        setArchivoCsvNombre('');
                      }}
                      className="text-left text-xs font-semibold text-zinc-100"
                    >
                      {titulo}
                    </button>
                    <button
                      type="button"
                      onClick={() => descargarPlantillaCsv(key)}
                      className="inline-flex items-center gap-1 rounded border border-[#2C3042] bg-[#14161D] px-2 py-1 text-[10px] font-medium text-[#d3aef0] hover:border-[#b57edc]"
                    >
                      <Download className="h-3 w-3" />
                      Plantilla
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-400">{desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-3 rounded-lg border border-dashed border-[#34384E] bg-[#0F1117] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-xs font-semibold text-zinc-100">
                  Importar planilla de tipo: <span className="uppercase text-[#d3aef0]">{tipoCsv}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  {archivoCsvNombre
                    ? `Archivo cargado: ${archivoCsvNombre} (${previewFilas.length} válidas, ${erroresCsv.length} con error)`
                    : 'Acepta archivos .csv separados por punto y coma (;) o coma (,)'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2C3042] bg-[#14161D] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-[#b57edc]">
                  <FileUp className="h-4 w-4 text-[#b57edc]" />
                  Seleccionar CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void manejarArchivoCsv(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={previewFilas.length === 0 || importando}
                  onClick={() => void importarCsvEnD1()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#b57edc] px-4 py-2 text-xs font-semibold text-[#0A0A0C] disabled:opacity-40"
                >
                  {importando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  Guardar {previewFilas.length} fila(s) en D1
                </button>
              </div>
            </div>

            {!esColegioRealD1 && (
              <p className="mt-2.5 text-[11px] text-amber-300">
                Nota: Para persistir CSV masivos en D1, registra primero un establecimiento propio en "Perfilador y Matriz SIE" (+ Registrar establecimiento propio).
              </p>
            )}

            {mensajeCsv && (
              <div className="mt-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                {mensajeCsv}
              </div>
            )}

            {erroresCsv.length > 0 && (
              <div className="mt-3 rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200">
                <div className="font-semibold">Errores de validación Zod detectados ({erroresCsv.length}):</div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px]">
                  {erroresCsv.slice(0, 8).map((err, i) => (
                    <li key={i}>
                      <strong>Fila {err.fila}:</strong> {err.mensaje}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {previewFilas.length > 0 && (
              <div className="mt-4 overflow-x-auto rounded-lg border border-[#232634]">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="bg-[#0F1117] text-zinc-400">
                      {Object.keys(previewFilas[0] as Record<string, unknown>).map((k) => (
                        <th key={k} className="border-b border-[#232634] px-3 py-2 font-mono">
                          {k}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E212E]">
                    {previewFilas.slice(0, 6).map((fila, idx) => (
                      <tr key={idx}>
                        {Object.values(fila as Record<string, unknown>).map((v, j) => (
                          <td key={j} className="px-3 py-2 text-zinc-200">
                            {String(v ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: FINANZAS Y SUBVENCIONES SIE */}
      {subTab === 'finanzas' && resumenCierre && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {resumenCierre.balance_fuentes.map((f) => (
              <div key={f.fuente} className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-[#b57edc]/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#d3aef0]">
                    {f.fuente}
                  </span>
                  <span className="font-mono text-sm font-bold text-zinc-100">
                    {f.ejecucion_pct}% ejecutado
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs">
                  <div className="flex justify-between text-zinc-400">
                    <span>Asignado:</span>
                    <span className="font-mono text-zinc-200">{formatClp(f.asignado_clp)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Ejecutado:</span>
                    <span className="font-mono text-emerald-300">{formatClp(f.ejecutado_clp)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Saldo proyectado:</span>
                    <span className="font-mono text-amber-300">{formatClp(f.saldo_clp)}</span>
                  </div>
                </div>

                <div className="mt-3 border-t border-[#232634] pt-3">
                  <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                    <span>Concentración en RR.HH.</span>
                    <span className="font-mono text-zinc-200">{f.rrhh_pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full rounded-full ${
                        f.rrhh_pct > 75 ? 'bg-amber-400' : 'bg-[#b57edc]'
                      }`}
                      style={{ width: `${Math.min(100, f.rrhh_pct)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Alertas de Descalce SIE y ATE Ley 20.845 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-red-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  Gastos Sin Acción PME Vinculada ({resumenCierre.gastos_sin_accion_pme.length})
                </h3>
              </div>
              {resumenCierre.gastos_sin_accion_pme.length === 0 ? (
                <p className="mt-3 flex items-center gap-2 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> Sin descalces SIE detectados.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {resumenCierre.gastos_sin_accion_pme.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-xs"
                    >
                      <div className="flex justify-between font-mono">
                        <span className="text-red-300">
                          {g.fuente} · {g.numero_documento}
                        </span>
                        <span className="font-bold text-red-200">{formatClp(g.monto_clp)}</span>
                      </div>
                      <p className="mt-1 text-zinc-300">{g.glosa}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-zinc-100">
                  Proveedores ATE sin Declaración Ley 20.845 ({resumenCierre.proveedores_ate_pendientes_l20845.length})
                </h3>
              </div>
              {resumenCierre.proveedores_ate_pendientes_l20845.length === 0 ? (
                <p className="mt-3 flex items-center gap-2 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> Todos los proveedores ATE cumplen declaración de no persona relacionada.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {resumenCierre.proveedores_ate_pendientes_l20845.map((a) => (
                    <div
                      key={a.rut_proveedor}
                      className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs"
                    >
                      <div className="font-semibold text-amber-200">{a.razon_social}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                        RUT {a.rut_proveedor} · Registro ATE: {a.registro_ate_vigente ? 'Vigente' : 'Pendiente'} · Decl. Ley 20.845: Pendiente
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: APRENDIZAJES (DIA/SIGE) Y EVIDENCIAS N1/N2/N3 */}
      {subTab === 'aprendizajes' && resumenCierre && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Trayectoria DIA */}
            <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
              <h3 className="text-sm font-semibold text-zinc-100">
                Trayectoria DIA (Inicio → Intermedio → Cierre)
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#232634] text-[11px] text-zinc-500">
                      <th className="py-2 pr-3">Asignatura / Nivel</th>
                      <th className="py-2 pr-3 text-right">Inicio</th>
                      <th className="py-2 pr-3 text-right">Intermedio</th>
                      <th className="py-2 pr-3 text-right">Cierre</th>
                      <th className="py-2 text-right">Var.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E212E]">
                    {resumenCierre.trayectoria_dia.map((t, i) => (
                      <tr key={i}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-zinc-100">{t.asignatura}</div>
                          <div className="text-[11px] text-zinc-500">{t.nivel}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-zinc-300">
                          {t.dia_inicio_pct !== null ? `${t.dia_inicio_pct}%` : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-zinc-300">
                          {t.dia_intermedio_pct !== null ? `${t.dia_intermedio_pct}%` : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold text-emerald-300">
                          {t.dia_cierre_pct !== null ? `${t.dia_cierre_pct}%` : '—'}
                        </td>
                        <td className="py-2.5 text-right font-mono text-[#d3aef0]">
                          {t.variacion_pts !== null
                            ? `${t.variacion_pts >= 0 ? '+' : ''}${t.variacion_pts} pts`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Eficiencia Interna SIGE */}
            <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
              <h3 className="text-sm font-semibold text-zinc-100">
                Eficiencia Interna SIGE (Asistencia, Retención y Aprobación)
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#232634] text-[11px] text-zinc-500">
                      <th className="py-2 pr-3">Período</th>
                      <th className="py-2 pr-3 text-right">Asist.</th>
                      <th className="py-2 pr-3 text-right">Inasist. Grave</th>
                      <th className="py-2 pr-3 text-right">Aprob.</th>
                      <th className="py-2 text-right">Retiros</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E212E]">
                    {resumenCierre.eficiencia_interna.map((e, i) => (
                      <tr key={i}>
                        <td className="py-2.5 pr-3 font-medium text-zinc-100">{e.periodo}</td>
                        <td className="py-2.5 pr-3 text-right font-mono text-emerald-300">
                          {e.asistencia_promedio_pct}%
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-amber-300">
                          {e.inasistencia_grave_pct}%
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-zinc-200">
                          {e.aprobacion_pct}%
                        </td>
                        <td className="py-2.5 text-right font-mono text-zinc-400">{e.retiros}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Panel Rápido de Carga de Evidencias N1 / N2 / N3 */}
          <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
            <h3 className="text-sm font-semibold text-zinc-100">
              Cargar y Validar Evidencia PME (Recalcula Índice de Concreción Real)
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4 text-xs">
              <div>
                <label className="text-zinc-400">Acción PME</label>
                <select
                  value={evAccionId}
                  onChange={(e) => setEvAccionId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#262938] bg-[#0A0A0C] px-3 py-2 text-zinc-100"
                >
                  {contexto.acciones_pme.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.codigo_accion} — {a.nombre.slice(0, 36)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-zinc-400">Título del Verificador</label>
                <input
                  value={evTitulo}
                  onChange={(e) => setEvTitulo(e.target.value)}
                  placeholder="Ej. Comparativo DIA Intermedio-Cierre"
                  className="mt-1 w-full rounded-lg border border-[#262938] bg-[#0A0A0C] px-3 py-2 text-zinc-100"
                />
              </div>
              <div>
                <label className="text-zinc-400">Nivel de Calidad</label>
                <select
                  value={evNivel}
                  onChange={(e) => setEvNivel(Number(e.target.value) as 1 | 2 | 3)}
                  className="mt-1 w-full rounded-lg border border-[#262938] bg-[#0A0A0C] px-3 py-2 text-zinc-100"
                >
                  <option value={3}>Nivel 3 · Impacto (×1.00)</option>
                  <option value={2}>Nivel 2 · Implementación (×0.85)</option>
                  <option value={1}>Nivel 1 · Trámite/Papel (×0.55)</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-400">Archivo (SHA-256) o Enlace</label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    value={evUrl}
                    onChange={(e) => setEvUrl(e.target.value)}
                    placeholder="URL o selecciona archivo"
                    className="w-full rounded-lg border border-[#262938] bg-[#0A0A0C] px-2.5 py-2 text-zinc-100"
                  />
                  <label className="inline-flex cursor-pointer items-center rounded-lg border border-[#2C3042] bg-[#0F1117] px-2.5 text-zinc-300 hover:border-[#b57edc]">
                    <FileUp className="h-4 w-4" />
                    <input
                      type="file"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const h = await sha256ArchivoCliente(f);
                          setEvHash(h);
                          setEvUrl(f.name);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                <input
                  value={evTipo}
                  onChange={(e) => setEvTipo(e.target.value)}
                  className="rounded border border-[#262938] bg-[#0A0A0C] px-2.5 py-1 text-zinc-300"
                  placeholder="Tipo verificador"
                />
                {evHash && <span className="font-mono text-emerald-300">SHA-256: {evHash.slice(0, 14)}…</span>}
              </div>
              <button
                type="button"
                disabled={guardandoEv || evTitulo.trim().length < 4}
                onClick={() => void guardarEvidencia()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#b57edc] px-4 py-2 text-xs font-semibold text-[#0A0A0C] disabled:opacity-40"
              >
                {guardandoEv && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Registrar Evidencia y Recalcular
              </button>
            </div>
            {mensajeEv && (
              <p className="mt-2.5 text-xs text-emerald-300">{mensajeEv}</p>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: DOSSIER DE CIERRE Y CUENTA PÚBLICA (IA) */}
      {subTab === 'dossier' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#b57edc]/35 bg-gradient-to-r from-[#b57edc]/15 via-[#14161D] to-[#14161D] p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Generador IA de Balance Anual PME y Borrador de Cuenta Pública
                  </h3>
                  <span className="rounded-full border border-[#b57edc]/40 bg-[#b57edc]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#e2c6f7]">
                    Motor IA: {motorIaInfo?.modelo ?? 'Sin configurar'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-300">
                  Envía únicamente indicadores agregados determinísticos (cero datos personales) al motor IA activo para redactar el dossier traspasable a la Plataforma MINEDUC.
                </p>
              </div>
              <button
                type="button"
                disabled={generandoIa}
                onClick={() => void generarBalanceConIa()}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#b57edc] px-4 py-2.5 text-xs font-semibold text-[#0A0A0C] hover:bg-[#c695e9] disabled:opacity-50"
              >
                {generandoIa ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generando Dossier con IA...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generar Balance Anual PME y Cuenta Pública con IA
                  </>
                )}
              </button>
            </div>

            {errorIa && (
              <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                {errorIa}
              </div>
            )}
          </div>

          {sintesisIa && (
            <div className="space-y-4">
              {/* Borrador Cuenta Pública Editable */}
              <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
                <h3 className="mb-3 text-sm font-semibold text-zinc-100">
                  Borrador de Cuenta Pública Anual (Editable y listo para copiar)
                </h3>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {(
                    [
                      ['gestion_pedagogica_y_resultados', 'Gestión Pedagógica y Resultados'],
                      ['convivencia_y_clima', 'Convivencia y Clima Escolar'],
                      ['gestion_recursos_y_subvenciones', 'Gestión de Recursos y Subvenciones'],
                      ['desafios_anio_siguiente', 'Desafíos Año Siguiente'],
                    ] as const
                  ).map(([campo, titulo]) => (
                    <div key={campo} className="rounded-lg border border-[#232634] bg-[#0F1117] p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#d3aef0]">{titulo}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void copiarTexto(campo, sintesisIa.borrador_cuenta_publica[campo])
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#2C3042] px-2 py-0.5 text-[10px] text-zinc-300"
                        >
                          {copiadoKey === campo ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copiar
                            </>
                          )}
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        value={sintesisIa.borrador_cuenta_publica[campo]}
                        onChange={(e) =>
                          onSintesisActualizada({
                            ...sintesisIa,
                            borrador_cuenta_publica: {
                              ...sintesisIa.borrador_cuenta_publica,
                              [campo]: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded border border-[#262938] bg-[#0A0A0C] p-2.5 text-xs leading-relaxed text-zinc-200 focus:border-[#b57edc] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Balance por Dimensión PME */}
              <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
                <h3 className="mb-3 text-sm font-semibold text-zinc-100">
                  Balance Ejecutivo por Dimensión PME
                </h3>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {sintesisIa.balance_dimensiones.map((b) => (
                    <div key={b.dimension} className="rounded-lg border border-[#232634] bg-[#0F1117] p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-100">
                          {ETIQUETAS_DIMENSION_PME[b.dimension]}
                        </span>
                        <span className="rounded bg-[#b57edc]/15 px-2 py-0.5 font-mono text-[10px] text-[#d3aef0]">
                          {b.nivel_concrecion_evaluado}
                        </span>
                      </div>
                      <p className="mt-2 text-emerald-300/90">
                        <strong>Logros (N2/N3):</strong> {b.logros_sustentados_n2_n3}
                      </p>
                      <p className="mt-1.5 text-amber-300/90">
                        <strong>Nudos críticos:</strong> {b.nudos_criticos_reales}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Borrador Evaluación Anual Plataforma MINEDUC */}
              <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
                <h3 className="mb-3 text-sm font-semibold text-zinc-100">
                  Justificación Técnica Traspasable a Plataforma PME MINEDUC
                </h3>
                <div className="space-y-2.5">
                  {sintesisIa.borrador_evaluacion_anual_mineduc.map((a) => (
                    <div
                      key={a.codigo_accion}
                      className="rounded-lg border border-[#232634] bg-[#0F1117] p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-semibold text-[#d3aef0]">
                            {a.codigo_accion}
                          </span>{' '}
                          <span className="font-medium text-zinc-100">{a.nombre_accion}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                            {a.decision_continuidad}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void copiarTexto(a.codigo_accion, a.justificacion_tecnica_mineduc)
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#2C3042] px-2 py-0.5 text-[10px] text-zinc-300"
                          >
                            {copiadoKey === a.codigo_accion ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Copiar
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-zinc-300">{a.justificacion_tecnica_mineduc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top 5 Prioridades Estratégicas */}
              <div className="rounded-xl border border-[#232634] bg-[#14161D] p-5">
                <h3 className="mb-3 text-sm font-semibold text-zinc-100">
                  Top 5 Prioridades Estratégicas para el Próximo Año Escolar
                </h3>
                <div className="space-y-2">
                  {sintesisIa.prioridades_estrategicas_proximo_anio.map((p) => (
                    <div
                      key={p.prioridad_num}
                      className="flex items-start gap-3 rounded-lg border border-[#232634] bg-[#0F1117] p-3 text-xs"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#b57edc]/20 font-mono text-xs font-bold text-[#d3aef0]">
                        {p.prioridad_num}
                      </span>
                      <div>
                        <div className="font-semibold text-zinc-100">
                          {p.foco_estrategico}{' '}
                          <span className="ml-1 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-normal text-zinc-300">
                            {CARGO_LABELS[p.cargo_responsable]}
                          </span>
                        </div>
                        <p className="mt-0.5 text-zinc-300">{p.meta_sugerida}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          Origen: {p.brecha_dia_o_sie_origen}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
