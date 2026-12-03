import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Clapperboard, RotateCcw, X } from "lucide-react";

/** Props que reciben las pantallas del paciente cuando se muestran dentro de la simulación de administrador. */
export interface ModoSimulacion {
  barra: ReactNode;
  onContinuar: () => void;
  onVolver: () => void;
}

export type EtapaSimulacion = "intro" | "leccion" | "cierre";

interface Props {
  dia: number;
  etapa: EtapaSimulacion;
  tieneIntro: boolean;
  tieneCierre: boolean;
  ocupado: boolean;
  error: string | null;
  onEtapa: (etapa: EtapaSimulacion) => void;
  onAnterior: () => void;
  onSiguiente: () => void;
  onReiniciar: () => void;
  onSalir: () => void;
}

const boton = "inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40";

export default function SimulacionBarra({ dia, etapa, tieneIntro, tieneCierre, ocupado, error, onEtapa, onAnterior, onSiguiente, onReiniciar, onSalir }: Props) {
  const etapas = [
    { id: "intro" as const, label: "Introducción", disponible: tieneIntro },
    { id: "leccion" as const, label: "Lección", disponible: true },
    { id: "cierre" as const, label: "Cierre", disponible: tieneCierre },
  ].filter((e) => e.disponible);

  return (
    <div role="region" aria-label="Controles de simulación" className="flex-shrink-0 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-black">
          <Clapperboard size={12} aria-hidden="true" /> Simulación
        </span>
        <span className="text-xs font-semibold text-foreground">Día {dia} de 30</span>
        <span className="hidden text-[11px] text-muted-foreground md:inline">No guarda respuestas ni afecta planes reales</span>
        {etapas.length > 1 && (
          <div role="group" aria-label="Pantalla del día" className="flex gap-1">
            {etapas.map((e) => (
              <button key={e.id} type="button" aria-pressed={etapa === e.id} onClick={() => onEtapa(e.id)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${etapa === e.id ? "bg-amber-500 text-black" : "text-muted-foreground hover:bg-secondary"}`}>
                {e.label}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" className={boton} onClick={onAnterior} disabled={ocupado || dia <= 1}>
            <ChevronLeft size={14} aria-hidden="true" /> Anterior
          </button>
          <button type="button" className={boton} onClick={onSiguiente} disabled={ocupado || dia >= 30}>
            Siguiente <ChevronRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className={boton} onClick={onReiniciar} disabled={ocupado || dia <= 1} aria-label="Volver al día 1">
            <RotateCcw size={13} aria-hidden="true" /> Día 1
          </button>
          <button type="button" className={boton} onClick={onSalir} aria-label="Salir de la simulación">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {error && <p role="alert" className="mx-auto mt-1 max-w-5xl text-xs text-destructive">{error}</p>}
    </div>
  );
}
