import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Command,
  CornerDownLeft,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buscarEnPaletaComandos,
  type CategoriaComandoPaleta,
  type ItemComandoPaleta,
} from '../utils/mapa-coherencia';

interface PaletaComandosProps {
  abierta: boolean;
  items: readonly ItemComandoPaleta[];
  onCerrar: () => void;
  onAlternar: () => void;
  onEjecutar: (item: ItemComandoPaleta) => void;
}

const ETIQUETA_CATEGORIA: Record<
  CategoriaComandoPaleta,
  { titulo: string; icon: typeof BookOpen }
> = {
  NORMA: { titulo: 'Normas y Leyes SIE', icon: BookOpen },
  ACCION_PME: { titulo: 'Acciones PME y Relojes', icon: ClipboardCheck },
  ACCION_RAPIDA: { titulo: 'Acciones Rápidas', icon: Sparkles },
};

export function PaletaComandos({
  abierta,
  items,
  onCerrar,
  onAlternar,
  onEjecutar,
}: PaletaComandosProps) {
  const [consulta, setConsulta] = useState('');
  const [indiceActivo, setIndiceActivo] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listaRef = useRef<HTMLDivElement | null>(null);

  // Atajo global Ctrl + K / Cmd + K
  useEffect(() => {
    const manejarTeclaGlobal = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onAlternar();
        return;
      }

      if (!abierta) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onCerrar();
      }
    };

    window.addEventListener('keydown', manejarTeclaGlobal);
    return () => window.removeEventListener('keydown', manejarTeclaGlobal);
  }, [abierta, onAlternar, onCerrar]);

  // Al abrir, limpiar búsqueda y enfocar el input
  useEffect(() => {
    if (!abierta) return;
    setConsulta('');
    setIndiceActivo(0);
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [abierta]);

  const resultados = useMemo(
    () => buscarEnPaletaComandos(items, consulta, 6),
    [items, consulta]
  );

  // Asegurar índice válido al cambiar resultados
  useEffect(() => {
    setIndiceActivo(0);
  }, [consulta]);

  const grupos = useMemo(() => {
    const orden: CategoriaComandoPaleta[] = ['NORMA', 'ACCION_PME', 'ACCION_RAPIDA'];
    let offset = 0;
    return orden
      .map((cat) => {
        const filtrados = resultados.filter((r) => r.categoria === cat);
        const grupo = {
          categoria: cat,
          inicio: offset,
          items: filtrados,
        };
        offset += filtrados.length;
        return grupo;
      })
      .filter((g) => g.items.length > 0);
  }, [resultados]);

  // Mantener visible el ítem activo al navegar con teclado
  useEffect(() => {
    if (!abierta || resultados.length === 0) return;
    const activeItem = resultados[indiceActivo];
    if (!activeItem) return;
    const el = listaRef.current?.querySelector<HTMLElement>(
      `[data-cmd-id="${CSS.escape(activeItem.id)}"]`
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [abierta, indiceActivo, resultados]);

  if (!abierta) return null;

  const itemActivo = resultados[indiceActivo] ?? null;

  const manejarTecladoInput = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (resultados.length > 0) {
        setIndiceActivo((prev) => (prev + 1) % resultados.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (resultados.length > 0) {
        setIndiceActivo((prev) => (prev - 1 + resultados.length) % resultados.length);
      }
    } else if (e.key === 'Enter') {
      if (itemActivo) {
        e.preventDefault();
        onEjecutar(itemActivo);
        onCerrar();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCerrar();
    }
  };

  return (
    <div
      className="radar-animate-backdrop fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-[10vh] backdrop-blur-xs print:hidden"
      onClick={onCerrar}
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos"
    >
      <div
        className="radar-card-elevated radar-animate-modal flex max-h-[76vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera de búsqueda */}
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            onKeyDown={manejarTecladoInput}
            placeholder="Buscar normas SIE, leyes (ej. TEA, RICE, D.67), acciones PME o comandos..."
            aria-label="Buscar en paleta de comandos"
            aria-controls="paleta-comandos-lista"
            aria-activedescendant={itemActivo ? `paleta-opt-${itemActivo.id}` : undefined}
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar paleta de comandos"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Lista de resultados agrupados */}
        <div
          ref={listaRef}
          id="paleta-comandos-lista"
          role="listbox"
          aria-label="Resultados de paleta de comandos"
          className="flex-1 overflow-y-auto p-2.5"
        >
          {resultados.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Sin coincidencias para &ldquo;{consulta}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Prueba con códigos legales (RICE, TEA, D.67, 21.801), dimensiones PME o acciones rápidas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {grupos.map((grupo) => {
                const meta = ETIQUETA_CATEGORIA[grupo.categoria];
                const Icon = meta.icon;
                return (
                  <div key={grupo.categoria} className="space-y-1">
                    <div className="radar-meta-label flex items-center gap-1.5 px-2.5 pt-1">
                      <Icon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                      <span>{meta.titulo}</span>
                    </div>
                    {grupo.items.map((item, idxLocal) => {
                      const idxGlobal = grupo.inicio + idxLocal;
                      const seleccionado = idxGlobal === indiceActivo;
                      return (
                        <button
                          key={item.id}
                          id={`paleta-opt-${item.id}`}
                          data-cmd-id={item.id}
                          type="button"
                          role="option"
                          aria-selected={seleccionado}
                          onMouseEnter={() => setIndiceActivo(idxGlobal)}
                          onClick={() => {
                            onEjecutar(item);
                            onCerrar();
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors duration-100 ${
                            seleccionado
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {item.titulo}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                              {item.subtitulo}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {item.badge && (
                              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                                {item.badge}
                              </span>
                            )}
                            {seleccionado && (
                              <CornerDownLeft
                                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pie con ayudas de teclado */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
                ↑↓
              </kbd>
              Navegar
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
                Enter
              </kbd>
              Ejecutar
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
                Esc
              </kbd>
              Cerrar
            </span>
          </div>
          <span className="inline-flex items-center gap-1 font-medium text-[var(--text-muted)]">
            <Command className="h-3 w-3" aria-hidden="true" />
            Radar Inclusivo · Búsqueda instantánea
          </span>
        </div>
      </div>
    </div>
  );
}
