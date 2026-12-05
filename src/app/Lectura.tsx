import { useState, useEffect, useRef, type ReactNode } from "react";
import { useNavigate, useParams, useLocation } from "react-router";
import { ChevronLeft, ChevronDown, ChevronUp, BookOpen, ShieldCheck, Pill, CheckSquare, CheckCircle2, Square, Send, Lightbulb, Star, Calculator } from "lucide-react";
import { detalleSuplemento, separarSuplementos, urlSuplemento, TEXTO_COMPRA_SUPLEMENTOS } from "@/constants/suplementos";
import { useToneColors } from "@/hooks/useToneColors";
import Secciones from "@/components/ui/Secciones";
import TablaInfo from "@/components/ui/TablaInfo";
import TablaCampo, { tablaCompleta } from "@/components/ui/TablaCampo";
import RespuestaConVoz from "@/components/ui/RespuestaConVoz";
import { planService } from "../services/plan.service";
import api from "../services/api";
import type { Leccion, CampoRespuesta } from "../types/api.types";
import Footer from "../components/layout/Footer";
import type { ModoSimulacion } from "../components/SimulacionBarra";
import { useAuth } from "../context/AuthContext";
import { activityDraftKey, lessonSignature, readActivityDraft, saveActivityDraft, removeActivityDraft, type ActivityDraft } from "../services/activityDraft";


type SimulacionLectura = ModoSimulacion & { leccion: Leccion; conclusion: string | null };

export default function Lectura({ simulacion }: { simulacion?: SimulacionLectura } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { diaNumero } = useParams();
  const [completedView, setCompletedView] = useState(false);
  const readOnly = !!diaNumero || completedView;
  const navState = location.state as { leccion?: Leccion; savedAnswers?: { id: string; valor: any; tipo: string }[]; returnTo?: string } | null;
  const returnTo = navState?.returnTo || "/dashboard";
  const [scrollPct, setScrollPct] = useState(0);
  const [leccion, setLeccion] = useState<Leccion | null>(null);
  const [conclusion, setConclusion] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [savedAnswers, setSavedAnswers] = useState<{ id: string; valor: any; tipo: string }[]>([]);
  const [completando, setCompletando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [instruccionAbierta, setInstruccionAbierta] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<{ key: string; data: ActivityDraft } | null>(null);
  const [draftStatus, setDraftStatus] = useState<"saved" | "error" | null>(null);
  const tone = useToneColors("green");

  const persistDraft = () => {
    const draft = draftRef.current;
    if (draft) {
      setDraftStatus(saveActivityDraft(draft.key, draft.data) ? "saved" : "error");
    }
  };

  const setAnswer = (id: string, value: any) => {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    if (draftRef.current) {
      draftRef.current.data.answers = next;
      persistDraft();
    }
  };

  // Scroll progress
  useEffect(() => {
    if (readOnly) return;
    const el = contentRef.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      if (timer) clearTimeout(timer);
      const draft = draftRef.current;
      if (draft) saveActivityDraft(draft.key, draft.data);
    };
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      const range = scrollHeight - clientHeight;
      setScrollPct(range <= 0 ? 100 : Math.round((scrollTop / range) * 100));
      if (draftRef.current) {
        draftRef.current.data.scrollTop = scrollTop;
        if (timer) clearTimeout(timer);
        timer = setTimeout(persistDraft, 300);
      }
    };
    el.scrollTop = draftRef.current?.data.scrollTop ?? 0;
    onScroll();
    el.addEventListener("scroll", onScroll);
    window.addEventListener("pagehide", flush);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [loading, readOnly]);

  // Load lesson from API
  useEffect(() => {
    let active = true;
    const loadLesson = async () => {
      if (simulacion) {
        // Simulación de admin: el contenido viene de /admin/simulacion; sin borradores ni envío.
        setLeccion(simulacion.leccion);
        setConclusion(simulacion.conclusion);
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setLoadError(false);
        setCompletedView(false);
        setSavedAnswers([]);
        setAnswers({});
        setConclusion(null);
        draftRef.current = null;

        if (diaNumero) {
          if (navState?.leccion) {
            setLeccion(navState.leccion);
            if (navState.savedAnswers) {
              setSavedAnswers(navState.savedAnswers);
            }
            return;
          }

          const dayNum = parseInt(diaNumero!, 10);
          const response = await api.get('/plan/days');
          if (!active) return;
          const allDays = response.data.dias || [];
          const targetDay = allDays.find((d: any) => d.dia_numero === dayNum);
          if (targetDay && targetDay.leccion) {
            setLeccion({
              dia_actual: targetDay.dia_numero,
              titulo: targetDay.leccion.titulo,
              tipo: targetDay.leccion.tipo,
              emociones_objetivo: targetDay.leccion.emociones_objetivo,
              respuesta_tipo: targetDay.leccion.respuesta_tipo,
              campos_respuesta: targetDay.leccion.campos_respuesta ?? [],
              datos_leccion: targetDay.leccion.datos_leccion
            });
            if (targetDay.respuesta_usuario) {
              setSavedAnswers(targetDay.respuesta_usuario);
            }
          }
          return;
        }

        const todayData = await planService.getTodayPlan();
        if (!active) return;
        if (todayData.leccion) {
          if (user) {
            const key = activityDraftKey(user.id, todayData.dia_actual);
            const signature = lessonSignature(todayData.leccion);
            const draft = readActivityDraft(key, signature);
            draftRef.current = {
              key,
              data: draft ?? { signature, answers: {}, scrollTop: 0 },
            };
            setAnswers(draftRef.current.data.answers);
            if (draft) setDraftStatus("saved");
          }
          // dia_actual viene en la raíz de /plan/today; lo copiamos a la lección porque la
          // pantalla de cierre lo usa para saber qué bloque termina.
          setLeccion({ ...todayData.leccion, dia_actual: todayData.dia_actual });
          setConclusion(todayData.conclusion ?? null);
        } else {
          // Si ya se completó hoy, la lección viene como null en /today.
          // La buscamos en el historial completo de días para que el usuario pueda releerla.
          const response = await api.get('/plan/days');
          if (!active) return;
          const allDays = response.data.dias || [];
          const todayLesson = allDays.filter((d: any) => d.completado).sort((a: any, b: any) => b.dia_numero - a.dia_numero)[0];
          if (todayLesson && todayLesson.leccion) {
            setCompletedView(true);
            setSavedAnswers(todayLesson.respuesta_usuario ?? []);
            setLeccion({
              dia_actual: todayLesson.dia_numero,
              titulo: todayLesson.leccion.titulo,
              tipo: todayLesson.leccion.tipo,
              emociones_objetivo: todayLesson.leccion.emociones_objetivo,
              respuesta_tipo: todayLesson.leccion.respuesta_tipo,
              campos_respuesta: todayLesson.leccion.campos_respuesta ?? [],
              datos_leccion: todayLesson.leccion.datos_leccion
            });
          }
        }
      } catch (err) {
        console.error("Error al cargar la lectura del día:", err);
        if (active) { setLeccion(null); setLoadError(true); }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadLesson();
    return () => { active = false; };
  }, [diaNumero, user?.id, retry]);

  const handleComplete = async () => {
    if (completando || !leccion) return;
    if (simulacion) {
      simulacion.onContinuar();
      return;
    }

    if (leccion.campos_respuesta && leccion.campos_respuesta.length > 0) {
      const faltan = leccion.campos_respuesta.filter(c => {
        const v = answers[c.id];
        if (c.tipo === 'tabla') return !tablaCompleta(c, v);
        if (c.tipo === 'escala') return v === undefined;
        if (c.tipo === 'accion') return !v;
        return v === undefined || (typeof v === 'string' && !v.trim());
      });
      if (faltan.length > 0) {
        setError(`Completá: ${faltan.map(c => c.etiqueta).join(', ')}`);
        return;
      }
    }

    setCompletando(true);
    setError(null);
    try {
      const respuesta_usuario = leccion.campos_respuesta?.length
        ? leccion.campos_respuesta.map(c => ({
          id: c.id,
          valor: answers[c.id],
          tipo: c.tipo
        }))
        : undefined;

      // Si el día tiene conclusión → ir a BloqueCierre sin completar aún
      if (conclusion) {
        navigate("/bloque-cierre", {
          state: {
            diaActual: leccion.dia_actual,
            conclusion,
            respuesta_usuario,
          },
        });
        return;
      }

      await planService.completeDay(respuesta_usuario);
      if (draftRef.current) {
        removeActivityDraft(draftRef.current.key);
        draftRef.current = null;
      }
      navigate(returnTo);
    } catch (err) {
      console.error("Error al completar actividad:", err);
      setError("No se pudo completar la actividad. Tus respuestas se conservan; inténtalo de nuevo.");
    } finally {
      setCompletando(false);
    }
  };

  const canContinue = scrollPct >= 80;

  const renderCampo = (campo: CampoRespuesta, idx: number) => {
    if (!leccion) return null;
    return (
    <div key={campo.id} className="flex items-start gap-4">
      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 font-['Lora'] text-lg font-bold"
        style={{ backgroundColor: tone.soft, color: tone.color }}>
        {idx + 1}
      </div>
      <div className="flex-1 pt-1.5 min-w-0">
        <p className="text-sm font-medium text-foreground mb-2" style={{ whiteSpace: 'pre-line' }}>{campo.etiqueta}</p>
        {campo.tipo === 'tabla' && (
          <TablaCampo
            campo={campo}
            valor={answers[campo.id]}
            onChange={(v) => setAnswer(campo.id, v)}
            tone={tone}
          />
        )}
        {campo.tipo === 'escala' && (
          <div className="bg-background rounded-xl p-2 md:p-4">
            <div className="grid grid-cols-5 gap-2 md:grid-cols-10 md:gap-1.5 justify-items-center mb-3">
              {Array.from({ length: (campo.max ?? 10) - (campo.min ?? 1) + 1 }, (_, i) => (campo.min ?? 1) + i).map((val) => {
                const selected = answers[campo.id] === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAnswer(campo.id, val)}
                    className="w-full aspect-square max-w-[52px] rounded-xl font-mono font-semibold text-sm transition-all hover:scale-105"
                    style={{
                      backgroundColor: selected ? tone.text : tone.bg,
                      color: selected ? tone.bg : tone.text,
                        border: `2px solid ${selected ? tone.color : tone.soft}`,
                    }}>
                    {val}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground text-center">Selecciona una opción</p>
</div>
        )}

        {leccion.dia_actual === 25 && campo.tipo === 'escala' && idx === 3 && (
            <div className="mt-6 p-4 rounded-xl bg-card border border-border">
              <div className="flex items-center gap-2 mb-2">
                <Calculator size={18} style={{ color: tone.color }} />
                <span className="font-semibold text-sm" style={{ color: tone.text }}>Resumen de Agotamiento</span>
              </div>
              <div className="grid grid-cols-4 gap-3 mb-3">
                {leccion.campos_respuesta
                  .filter(c => c.tipo === 'escala')
                  .map((c, i) => (
                    <div key={c.id} className="text-center p-2 rounded-lg" style={{ backgroundColor: tone.bg }}>
                      <p className="text-xs text-muted-foreground mb-1">{c.etiqueta.split('—')[0]?.trim() || `Señal ${i + 1}`}</p>
                      <p className="text-2xl font-bold font-mono" style={{ color: answers[c.id] !== undefined ? tone.color : tone.text }}>
                        {answers[c.id] ?? '—'}
                      </p>
                    </div>
                  ))}
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span style={{ color: tone.text }}>Total</span>
                  <span className="font-bold font-mono" style={{ color: tone.color }}>
                    {(() => {
                      const escalaIds = leccion.campos_respuesta?.filter(c => c.tipo === 'escala').map(c => c.id) || [];
                      const total = escalaIds.reduce((sum, id) => sum + (answers[id] || 0), 0);
                      return `${total}/40`;
                    })()}
                  </span>
                </div>
                <div className="px-3 py-2 rounded-lg text-sm font-medium" style={{
                  backgroundColor: (() => {
                    const escalaIds = leccion.campos_respuesta?.filter(c => c.tipo === 'escala').map(c => c.id) || [];
                    const total = escalaIds.reduce((sum, id) => sum + (answers[id] || 0), 0);
                    if (total <= 15) return '#dcfce7';
                    if (total <= 25) return '#fef3c7';
                    return '#fee2e2';
                  })(),
                  color: (() => {
                    const escalaIds = leccion.campos_respuesta?.filter(c => c.tipo === 'escala').map(c => c.id) || [];
                    const total = escalaIds.reduce((sum, id) => sum + (answers[id] || 0), 0);
                    if (total <= 15) return '#166534';
                    if (total <= 25) return '#854d0e';
                    return '#991b1b';
                  })()
                }}>
                  {(() => {
                    const escalaIds = leccion.campos_respuesta?.filter(c => c.tipo === 'escala').map(c => c.id) || [];
                    const total = escalaIds.reduce((sum, id) => sum + (answers[id] || 0), 0);
                    if (total <= 15) return '✅ Energía óptima — Continúa tu rutina normal';
                    if (total <= 25) return '⚠️ Fatiga moderada — Implementa descanso activo';
                    return '🔴 Agotamiento significativo — Descanso obligatorio';
                  })()}
              </div>
            </div>
          </div>
        )}
        {(campo.tipo === 'texto' || campo.tipo === 'reflexion') && (
          <RespuestaConVoz
            tone={tone}
            label={campo.etiqueta}
            value={answers[campo.id] ?? ''}
            onChange={(value) => setAnswer(campo.id, value)}
          />
        )}
        {campo.tipo === 'accion' && (
          <button
            type="button"
            onClick={() => setAnswer(campo.id, !answers[campo.id])}
            className="flex items-center gap-3 p-3 rounded-xl w-full text-left transition-all hover:shadow-sm border"
            style={{
              backgroundColor: answers[campo.id] ? tone.bg : 'var(--secondary)',
              borderColor: answers[campo.id] ? tone.color : 'var(--border)'
            }}>
            {answers[campo.id] ? (
              <CheckSquare size={18} style={{ color: tone.color }} />
            ) : (
              <Square size={18} className="text-muted-foreground" />
            )}
            <span className="text-sm" style={{ color: answers[campo.id] ? 'var(--foreground)' : 'var(--muted-foreground)' }}>
              {answers[campo.id] ? 'Completado' : 'Marcar como hecho'}
            </span>
          </button>
        )}
      </div>
    </div>
    );
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
      </div>
    );
  }

  if (!leccion) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-background px-4 text-center">
        <BookOpen size={48} className="text-muted-foreground mb-4" />
        <h2 className="text-lg font-semibold text-foreground">{loadError ? "No se pudo cargar la lectura" : "Lectura no disponible"}</h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">{loadError ? "Revisa tu conexión e inténtalo de nuevo. Tu borrador se conserva." : "No se encontró contenido activo para hoy. Asegúrate de tener un plan iniciado."}</p>
        {loadError && <button onClick={() => setRetry(n => n + 1)} className="mt-4 rounded-xl border border-border px-4 py-2 text-sm">Reintentar</button>}
        <button onClick={() => navigate("/dashboard")} className="mt-4 px-4 py-2 bg-foreground text-background text-xs font-semibold rounded-xl">Volver al Dashboard</button>
      </div>
    );
  }

  return (
    <div className="h-dvh flex flex-col bg-background" style={{ fontFamily: "'Inter', sans-serif" }}>

      {simulacion?.barra}

      {/* Header */}
      <header className="bg-card border-b border-border px-5 py-3 flex items-center gap-4 flex-shrink-0">
        <button aria-label="Volver" onClick={() => (simulacion ? simulacion.onVolver() : navigate(returnTo))} className="text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md flex items-center justify-center" style={{ backgroundColor: tone.soft }}>
              <ShieldCheck size={11} style={{ color: tone.color }} />
            </div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Día {leccion.dia_actual} · {leccion.tipo}
            </p>
          </div>
          <p className="text-sm font-semibold text-foreground truncate mt-0.5">{leccion.titulo}</p>
        </div>
      </header>

      {/* Progress bar */}
      {!readOnly && (
        <div className="h-1 bg-secondary flex-shrink-0">
          <div className="h-full transition-all duration-300" style={{ width: `${scrollPct}%`, backgroundColor: tone.color }} />
        </div>
      )}

      {/* Reading content */}
      <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-5 py-8">

          {/* Intro badge */}
          <div className="flex items-center gap-2 mb-6">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ backgroundColor: tone.soft }}>
              <BookOpen size={13} style={{ color: tone.color }} />
            </div>
            <span className="text-xs font-mono font-semibold" style={{ color: tone.text }}>
              Lectura del día
            </span>
          </div>

          {/* Title */}
          <h1 className="font-['Lora'] text-3xl font-semibold text-foreground leading-tight mb-6">
            {leccion.titulo}
          </h1>

          {/* Concepto / Cita */}
          {leccion.datos_leccion?.concepto && (
            <div className="rounded-2xl p-5 mb-8" style={{ backgroundColor: tone.bg, borderLeft: `4px solid ${tone.color}` }}>
              <div className="flex items-center gap-2 mb-3">
                <Lightbulb size={14} style={{ color: tone.color }} />
                <p className="text-[10px] font-mono uppercase tracking-wider" style={{ color: tone.text }}>Concepto del día</p>
              </div>
              <p className="font-['Lora'] text-lg italic text-foreground leading-relaxed" style={{ whiteSpace: 'pre-line' }}>
                "{leccion.datos_leccion.concepto}"
              </p>
            </div>
          )}

          {/* Cuerpo principal del contenido: secciones tituladas o párrafo corrido */}
          {leccion.datos_leccion?.secciones?.length ? (
            <div className="mb-8">
              <Secciones secciones={leccion.datos_leccion.secciones} tone={tone} />
            </div>
          ) : leccion.datos_leccion?.contenido && (
            <div className="space-y-5 mb-8">
              <p className="text-base text-muted-foreground leading-relaxed" style={{ fontFamily: "'Lora', serif", whiteSpace: 'pre-line' }}>
                {leccion.datos_leccion.contenido}
              </p>
            </div>
          )}

          {/* Principio Clave */}
          {(leccion.datos_leccion?.principio_secciones?.length || leccion.datos_leccion?.tablas_info?.length) && (
            <div className="bg-card rounded-2xl border border-border p-5 mb-8">
              <div className="flex items-center gap-2 mb-3">
                <Star size={14} style={{ color: tone.color }} />
                <p className="text-[10px] font-mono uppercase tracking-wider" style={{ color: tone.text }}>Principio Clave</p>
              </div>
              <div className="space-y-5">
                {leccion.datos_leccion?.principio_secciones?.length ? (
                  <Secciones secciones={leccion.datos_leccion.principio_secciones} tone={tone} compacto />
                ) : leccion.datos_leccion?.principio && (
                  <p className="text-sm font-['Lora'] text-muted-foreground leading-relaxed" style={{ whiteSpace: 'pre-line' }}>
                    {leccion.datos_leccion.principio}
                  </p>
                )}
                {leccion.datos_leccion?.tablas_info?.map((t, i) => (
                  <TablaInfo key={i} tabla={t} />
                ))}
              </div>
            </div>
          )}

          {/* Ejercicio del día */}
          {!readOnly && draftStatus && (
            <p role="status" className={`text-xs mb-4 ${draftStatus === "error" ? "text-destructive" : "text-muted-foreground"}`}>
              {draftStatus === "saved"
                ? "Progreso guardado automáticamente en este navegador. Puedes salir y continuar después."
                : "No se pudo guardar el borrador en este navegador. Mantén esta página abierta hasta completar la actividad."}
            </p>
          )}
          {leccion.datos_leccion?.ejercicio && (
            <div className="bg-card rounded-2xl border border-border p-5 mb-8">
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-2">Ejercicio del día</p>
              <h3 className="text-sm font-semibold text-foreground mb-3">{leccion.datos_leccion.ejercicio.nombre}</h3>
              {leccion.datos_leccion.ejercicio.instruccion_colapsable ? (
                <div className="mb-5">
                  <button
                    type="button"
                    onClick={() => setInstruccionAbierta(a => !a)}
                    className="flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-80"
                    style={{ color: tone.color }}
                    aria-expanded={instruccionAbierta}
                  >
                    {instruccionAbierta ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    {instruccionAbierta ? "Ocultar protocolo" : "Ver protocolo completo"}
                  </button>
                  <div
                    className="grid transition-all duration-300 ease-out"
                    style={{ gridTemplateRows: instruccionAbierta ? "1fr" : "0fr" }}
                  >
                    <div className="overflow-hidden">
                      <p className="text-sm text-muted-foreground leading-relaxed pt-3" style={{ whiteSpace: "pre-line" }}>
                        {leccion.datos_leccion.ejercicio.instruccion}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mb-5 leading-relaxed" style={{ whiteSpace: 'pre-line' }}>{leccion.datos_leccion.ejercicio.instruccion}</p>
              )}


              {readOnly && savedAnswers.length > 0 && (
                <div className="space-y-4">
                  {savedAnswers.map((saved, idx) => {
                    const campo = leccion.campos_respuesta?.find(c => c.id === saved.id);
                    const pasoTexto = leccion.datos_leccion?.ejercicio?.pasos?.[idx]?.texto;
                    return (
                      <div key={saved.id} className="flex items-start gap-4">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 font-['Lora'] text-lg font-bold"
                          style={{ backgroundColor: tone.soft, color: tone.color }}>
                          {idx + 1}
                        </div>
                        <div className="flex-1 pt-1.5 min-w-0">
                          <p className="text-sm font-medium text-foreground mb-2" style={{ whiteSpace: 'pre-line' }}>{campo?.etiqueta || pasoTexto || saved.id}</p>
                          {saved.tipo === 'tabla' && (
                            campo ? (
                              <TablaCampo campo={campo} valor={saved.valor} readOnly tone={tone} legacyTexto={typeof saved.valor === 'string' ? saved.valor : undefined} />
                            ) : (
                              <div className="rounded-xl p-3 text-sm italic text-muted-foreground leading-relaxed" style={{ backgroundColor: tone.bg, borderLeft: `3px solid ${tone.color}` }}>
                                "{typeof saved.valor === 'string' ? saved.valor : 'Respuesta guardada'}"
                              </div>
                            )
                          )}
                          {saved.tipo === 'escala' && (
                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-2.5 rounded-full" style={{ backgroundColor: tone.bg }}>
                                <div className="h-full rounded-full" style={{ width: `${((saved.valor as number) / 10) * 100}%`, backgroundColor: tone.color }} />
                              </div>
                              <span className="text-sm font-mono font-bold" style={{ color: tone.color }}>{saved.valor}</span>
                            </div>
                          )}
                          {(saved.tipo === 'texto' || saved.tipo === 'reflexion') && (
                            <RespuestaConVoz tone={tone} label={campo?.etiqueta || pasoTexto || saved.id} value={String(saved.valor ?? '')} readOnly />
                          )}
                          {saved.tipo === 'accion' && (
                            <div className="flex items-center gap-2">
                              {saved.valor ? (
                                <CheckCircle2 size={16} style={{ color: tone.color }} />
                              ) : (
                                <Square size={16} className="text-muted-foreground" />
                              )}
                              <span className="text-sm" style={{ color: saved.valor ? tone.color : 'var(--muted-foreground)' }}>
                                {saved.valor ? 'Completado' : 'No completado'}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!readOnly && leccion.campos_respuesta && leccion.campos_respuesta.length > 0 && (
                <div className="space-y-4">
                  {(() => {
                    const nodes: ReactNode[] = [];
                    let buf: { campo: CampoRespuesta; idx: number }[] = [];
                    const flush = () => {
                      if (!buf.length) return;
                      if (buf.length === 1) {
                        nodes.push(renderCampo(buf[0].campo, buf[0].idx));
                      } else {
                        const first = buf[0].idx;
                        nodes.push(
                          <div key={`grid-${first}`} className="grid md:grid-cols-2 gap-4 w-full">
                            {buf.map(({ campo, idx }) => renderCampo(campo, idx))}
                          </div>
                        );
                      }
                      buf = [];
                    };
                    leccion.campos_respuesta.forEach((campo, idx) => {
                      if (campo.layout === 'grid') buf.push({ campo, idx });
                      else { flush(); nodes.push(renderCampo(campo, idx)); }
                    });
                    flush();
                    return nodes;
                  })()}
                </div>
              )}
            </div>
          )}

          {/* Suplementación recomendada */}
          {leccion.datos_leccion?.suplementacion && leccion.datos_leccion.suplementacion.length > 0 && (
            <div className="bg-card rounded-2xl border border-border p-5 mb-8">
              <div className="flex items-center gap-2 mb-1">
                <Pill size={14} style={{ color: tone.color }} />
                <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Suplementación recomendada</p>
              </div>
              <p className="text-[10px] text-muted-foreground/70 italic mb-4 leading-tight">
                * Estas son recomendaciones complementarias, siempre consulta a tu médico o nutricionista.
              </p>
              <p className="text-[10px] text-muted-foreground mb-4">{TEXTO_COMPRA_SUPLEMENTOS}</p>
              <div className="space-y-3">
                {separarSuplementos(leccion.datos_leccion.suplementacion).map((sup, idx: number) => {
                  const url = urlSuplemento(sup.nombre);
                  const Tarjeta = url ? "a" : "div";
                  return (
                    <Tarjeta key={idx}
                      className={`flex items-start gap-3 p-3 rounded-xl${url ? " cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0" : ""}`}
                      style={{ backgroundColor: tone.bg }}
                      {...(url ? {
                        href: url,
                        target: "_blank",
                        rel: "noopener noreferrer",
                        "aria-label": `Comprar ${sup.nombre} en The Vitamin Shoppe Paraguay (se abre en otra pestaña)`,
                      } : {})}>
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: tone.soft }}>
                        <Pill size={13} style={{ color: tone.color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground">{sup.nombre}</p>
                        {(sup.dosis || sup.horario) && (
                          <p className="text-xs text-muted-foreground mt-0.5">{detalleSuplemento(sup)}</p>
                        )}
                        <p className="text-xs text-muted-foreground mt-1">{sup.beneficio}</p>
                      </div>
                    </Tarjeta>
                  )
                })}
              </div>
            </div>
          )}


          {/* CTA */}
          {!readOnly && (
            <div className="sticky bottom-0 pb-6 mt-8">
              {error && (
                <p className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive mb-3">
                  {error}
                </p>
              )}
              <div className={`transition-all duration-500 ${canContinue ? "opacity-100 translate-y-0" : "opacity-40 translate-y-2"}`}>
                <button
                  disabled={!canContinue || completando}
                  onClick={handleComplete}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-sm font-semibold text-background transition-all hover:opacity-90 disabled:cursor-not-allowed shadow-lg"
                  style={{ backgroundColor: tone.text, color: tone.bg }}>
                  {completando
                    ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    : conclusion
                      ? <><Send size={15} /> Continuar a reflexión final</>
                      : <><Send size={15} /> Completar actividad</>
                  }
                </button>
                {!canContinue && (
                  <p className="text-center text-xs font-mono text-muted-foreground mt-2">
                    Continúa leyendo para desbloquear ({scrollPct}%)
                  </p>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
      <Footer />
    </div>
  );
}
