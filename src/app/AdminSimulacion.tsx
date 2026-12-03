import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import axios from "axios";
import { adminService } from "../services/admin.service";
import type { AccionSimulacion, SimulacionVista } from "../types/api.types";
import { errorMessage } from "../utils/errors";
import SimulacionBarra, { type EtapaSimulacion } from "../components/SimulacionBarra";
import BloqueIntro from "./BloqueIntro";
import Lectura from "./Lectura";
import BloqueCierre from "./BloqueCierre";

const etapaInicial = (v: SimulacionVista): EtapaSimulacion =>
  v.cabecera || v.contenido_especial ? "intro" : "leccion";

/**
 * Simulación del administrador: recorre los 30 días con las mismas pantallas que ve
 * el paciente (introducción del bloque, lección y cierre) usando solo /admin/simulacion.
 * No envía respuestas ni toca el plan de ningún paciente.
 */
export default function AdminSimulacion() {
  const navigate = useNavigate();
  const [vista, setVista] = useState<SimulacionVista | null>(null);
  const [etapa, setEtapa] = useState<EtapaSimulacion>("leccion");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mostrar = (v: SimulacionVista) => {
    setVista(v);
    setEtapa(etapaInicial(v));
  };

  const cargar = useCallback(async () => {
    setError(null);
    try {
      mostrar(await adminService.getSimulacion());
    } catch (e) {
      setError(errorMessage(e, "No se pudo cargar la simulación."));
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const ejecutar = async (accion: AccionSimulacion) => {
    if (!vista || ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      mostrar(await adminService.accionSimulacion(accion, vista.version));
    } catch (e) {
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        await cargar();
      } else {
        setError(errorMessage(e, "No se pudo cambiar el día de la simulación."));
      }
    } finally {
      setOcupado(false);
    }
  };

  const salir = () => navigate("/admin");

  if (!vista) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-background px-4 text-center">
        {error ? (
          <>
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <div className="flex gap-2">
              <button type="button" onClick={cargar} className="rounded-xl border border-border px-4 py-2 text-sm">Reintentar</button>
              <button type="button" onClick={salir} className="rounded-xl bg-foreground px-4 py-2 text-sm text-background">Volver al panel</button>
            </div>
          </>
        ) : (
          <span role="status" aria-label="Cargando simulación" className="h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        )}
      </div>
    );
  }

  const tieneIntro = !!(vista.cabecera || vista.contenido_especial);
  const tieneCierre = !!vista.conclusion;
  const siguienteDia = () => (vista.dia_actual >= 30 ? salir() : ejecutar("avanzar"));
  const barra = (
    <SimulacionBarra
      dia={vista.dia_actual}
      etapa={etapa}
      tieneIntro={tieneIntro}
      tieneCierre={tieneCierre}
      ocupado={ocupado}
      error={error}
      onEtapa={setEtapa}
      onAnterior={() => ejecutar("retroceder")}
      onSiguiente={() => ejecutar("avanzar")}
      onReiniciar={() => ejecutar("reiniciar")}
      onSalir={salir}
    />
  );
  const key = `${vista.dia_actual}-${vista.version}-${etapa}`;

  if (etapa === "intro" && tieneIntro) {
    return (
      <BloqueIntro key={key} simulacion={{
        barra,
        cabecera: vista.cabecera,
        contenidoEspecial: vista.contenido_especial,
        diaActual: vista.dia_actual,
        onContinuar: () => setEtapa("leccion"),
        onVolver: salir,
      }} />
    );
  }

  if (etapa === "cierre" && vista.conclusion) {
    return (
      <BloqueCierre key={key} simulacion={{
        barra,
        conclusion: vista.conclusion,
        diaActual: vista.dia_actual,
        onContinuar: siguienteDia,
        onVolver: salir,
      }} />
    );
  }

  if (!vista.leccion) {
    return (
      <div className="flex h-dvh flex-col bg-background">
        {barra}
        <p className="m-auto px-4 text-center text-sm text-muted-foreground">No hay contenido cargado para el día {vista.dia_actual}.</p>
      </div>
    );
  }

  return (
    <Lectura key={key} simulacion={{
      barra,
      leccion: { ...vista.leccion, dia_actual: vista.dia_actual },
      conclusion: vista.conclusion,
      onContinuar: () => (vista.conclusion ? setEtapa("cierre") : siguienteDia()),
      onVolver: salir,
    }} />
  );
}
