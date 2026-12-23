import { useEffect, useRef, useState } from "react";
import { AudioLines, BarChart3, CalendarDays, ChevronDown, Clock3, FileText, Headphones, List, Mic, Play, Plus, RefreshCw, Smile, Trash2, X } from "lucide-react";
import { useAuth } from "../../auth/AuthContext";
import { apiEncuestasVoz } from "../../lib/apiEncuestasVoz";

const estados = {
  pendiente: "Pendiente",
  procesando: "En proceso",
  transcribiendo: "Transcribiendo",
  analizando: "Analizando",
  completado: "Completado",
  error_temporal: "Reintento programado",
  error: "Error de procesamiento",
};
const enCola = ["pendiente", "procesando", "transcribiendo", "analizando", "error_temporal"];
const mensajesProceso = {
  pendiente: ["Respuesta guardada", "En breve comenzará el procesamiento. No necesitas hacer nada."],
  transcribiendo: ["Transcribiendo la grabación…", "Estamos convirtiendo la voz del cliente en texto."],
  procesando: ["Procesando la respuesta…", "El resultado aparecerá aquí automáticamente."],
  analizando: ["Analizando los comentarios…", "Estamos revisando la experiencia del cliente. El resultado aparecerá aquí automáticamente."],
  error_temporal: ["Reintentaremos automáticamente", "La respuesta está guardada; no necesitas volver a enviarla."],
};
const aspectos = ["atencion", "seguimiento", "citas", "calidad", "precio"];
const etiquetas = { atencion: "Atención", seguimiento: "Seguimiento", citas: "Citas", calidad: "Calidad", precio: "Precio" };
const fecha = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });
const boton = "inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-[#131E5C] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60";
const panel = "rounded-xl border border-slate-200 bg-white shadow-sm";
const encuestaPublica = import.meta.env.VITE_ENCUESTA_VOZ_URL;
const tonos = {
  Satisfecho: "bg-emerald-50 text-emerald-800",
  Neutral: "bg-slate-100 text-slate-700",
  Mixto: "bg-amber-50 text-amber-800",
  Insatisfecho: "bg-red-50 text-red-800",
  "Sin evaluar": "bg-slate-50 text-slate-600",
};
const etiquetasAspectos = {
  agendamiento: "Agendamiento de cita", atencion_asesor: "Atención del asesor",
  precio: "Precio", calidad_servicio: "Calidad", experiencia_general: "Experiencia general",
};
const secciones = {
  aspectos_positivos: "Aspectos positivos", aspectos_negativos: "Aspectos negativos",
  motivos_inconformidad: "Motivos de inconformidad", areas_oportunidad: "Áreas de oportunidad",
  recomendaciones: "Recomendaciones de seguimiento", evidencias: "Fragmentos de la respuesta",
};

function AnalisisIA({ analisis }) {
  const datos = analisis.resultado;
  return (
    <div className="mt-3 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2 py-1 font-semibold ${tonos[datos.clasificacion]}`}>{datos.clasificacion}</span>
        {datos.puntuacion != null && <span>{puntuacionSobreCinco(datos.puntuacion)}/5 · Estimación de IA</span>}
        {datos.requiere_seguimiento && <span className="font-semibold text-amber-800">Requiere seguimiento</span>}
      </div>
      <p className="break-words">{datos.resumen}</p>
      <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white px-3">
        {Object.entries(etiquetasAspectos).map(([clave, titulo]) => {
          const aspecto = datos.aspectos[clave];
          return (
            <div key={clave} className="space-y-1 py-2">
              <dt className="font-semibold">{titulo}</dt>
              <dd>{aspecto.clasificacion}{aspecto.puntuacion != null && ` · ${puntuacionSobreCinco(aspecto.puntuacion)}/5`}</dd>
              {aspecto.justificacion && <dd>{aspecto.justificacion}</dd>}
              {aspecto.evidencia && <dd className="break-words italic">«{aspecto.evidencia}»</dd>}
            </div>
          );
        })}
      </dl>
      {Object.entries(secciones).map(([clave, titulo]) => datos[clave]?.length > 0 && (
        <div key={clave}>
          <h4 className="font-semibold">{titulo}</h4>
          <ul className="list-disc space-y-1 break-words pl-5">
            {datos[clave].map((texto, indice) => {
              const aspecto = clave === "motivos_inconformidad" && Object.hasOwn(etiquetasAspectos, texto)
                ? datos.aspectos[texto] : null;
              return <li key={indice}>{aspecto?.justificacion || (Object.hasOwn(etiquetasAspectos, texto) ? etiquetasAspectos[texto] : texto)}</li>;
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

const formatoPuntuacion = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

function puntuacionSobreCinco(valor) {
  return valor == null ? "—" : formatoPuntuacion.format(valor / 20);
}

function duracionTexto(valor) {
  const segundos = Math.round(Number(valor) || 0);
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, "0")}`;
}

function Indicador({ icon, tono, valor, etiqueta }) {
  const Icon = icon;
  return (
    <div className={`${panel} flex items-center gap-4 px-4 py-4`}>
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tono}`}><Icon size={22} aria-hidden="true" /></span>
      <div><p className="text-xl font-extrabold tabular-nums text-slate-950">{valor}</p><p className="text-sm text-slate-600">{etiqueta}</p></div>
    </div>
  );
}

function BloqueDetalle({ icon, titulo, children }) {
  const Icon = icon;
  return (
    <details open className="group overflow-hidden rounded-xl bg-[#f5f7fc]">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-bold text-[#131E5C] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 [&::-webkit-details-marker]:hidden">
        <Icon size={17} aria-hidden="true" /> {titulo}
        <ChevronDown size={17} className="ml-auto group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="px-4 pb-4 text-sm text-slate-700">{children}</div>
    </details>
  );
}

function mensaje(error) {
  if (error.status === 403) return "No tienes permiso para consultar encuestas de voz.";
  if (error.status === 404) return "No se encontró la información. Verifica que el módulo esté habilitado en el servidor.";
  return "No se pudo cargar la información. Intenta nuevamente.";
}

function AudioPrivado({ id, duracion }) {
  const reproductor = useRef(null);
  const [solicitud, setSolicitud] = useState(0);
  const [audio, setAudio] = useState({});

  useEffect(() => {
    if (!solicitud) return;
    const controller = new AbortController();
    let url;
    apiEncuestasVoz.audio(id, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setAudio({ solicitud, url });
    }).catch((error) => {
      if (!controller.signal.aborted) setAudio({ solicitud, error: error.message });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, solicitud]);

  const cargando = solicitud > 0 && audio.solicitud !== solicitud;
  return (
    <section aria-label="Grabación" className="rounded-xl bg-[#f0f3fa] px-3 py-2">
      {audio.url ? (
        <div className="flex flex-wrap items-center gap-2">
          <audio ref={reproductor} controls src={audio.url} className="min-w-0 flex-1" aria-label="Grabación de la respuesta" />
          <select className={boton} defaultValue="1" aria-label="Velocidad de reproducción"
            onChange={(evento) => { reproductor.current.playbackRate = Number(evento.target.value); }}>
            <option value="0.75">0.75×</option><option value="1">1×</option>
            <option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option>
          </select>
        </div>
      ) : (
        <button type="button" className="flex w-full items-center gap-3 rounded-md text-left text-sm font-semibold text-[#131E5C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700" disabled={cargando} onClick={() => setSolicitud(solicitud + 1)}>
          <span className="grid size-9 place-items-center rounded-full bg-[#131E5C] text-white"><Play size={15} fill="currentColor" aria-hidden="true" /></span>
          {cargando ? "Cargando audio…" : audio.error ? "Reintentar audio" : "Cargar audio"}
          <span className="ml-auto tabular-nums text-slate-600">{duracionTexto(duracion)}</span>
        </button>
      )}
      {audio.error && !cargando && <p role="alert" className="mt-2 text-sm text-red-700">{audio.error}</p>}
    </section>
  );
}

function Detalle({ id, revision, estado, actualizado, onCambio }) {
  const [resultado, setResultado] = useState(null);
  const [accion, setAccion] = useState("");
  const [errorAccion, setErrorAccion] = useState("");
  const [avisoAccion, setAvisoAccion] = useState("");
  const { hasAnyPermission } = useAuth();

  useEffect(() => {
    let vigente = true;
    apiEncuestasVoz.detalle(id).then((encuesta) => {
      if (vigente) setResultado({ revision, encuesta });
    }).catch((error) => {
      if (vigente) setResultado({ revision, error: mensaje(error) });
    });
    return () => { vigente = false; };
  }, [id, revision, estado, actualizado]);

  if (resultado?.revision !== revision) return <p role="status">Cargando respuesta…</p>;
  if (resultado.error) return <p role="alert" className="text-red-700">{resultado.error}</p>;

  const { encuesta } = resultado;
  const { analisis } = encuesta;
  async function ejecutarAccion(tipo) {
    const eliminar = tipo === "eliminar";
    if (eliminar && !window.confirm("¿Eliminar la encuesta completa? Se borrarán el registro, el audio, la transcripción y el análisis. Esta acción no se puede deshacer.")) return;
    setAccion(tipo);
    setErrorAccion("");
    setAvisoAccion("");
    try {
      await apiEncuestasVoz[tipo](id);
      if (!eliminar) {
        setResultado({ revision, encuesta: { ...encuesta, estado_analisis: "pendiente", analisis: null } });
        setAvisoAccion("Análisis en cola. El resultado aparecerá aquí cuando termine.");
      }
      onCambio(id, tipo);
    } catch (error) {
      const mensajes = {
        403: "No tienes permiso para realizar esta acción.",
        404: "La encuesta o la acción no está disponible en el servidor.",
        405: "La acción todavía no está habilitada en el servidor.",
        409: "El análisis está en curso. Espera a que termine.",
      };
      setErrorAccion(mensajes[error.status] ||
        (eliminar ? "No se pudo eliminar la encuesta." : "No se pudo volver a programar el análisis."));
    } finally {
      setAccion("");
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <p className="font-semibold text-[#131E5C]">{encuesta.nombre_cliente || "Respuesta anónima"}</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} aria-hidden="true" />{fecha.format(new Date(encuesta.creado))}</span>
          <span className="inline-flex items-center gap-1.5"><Clock3 size={14} aria-hidden="true" />Duración: {duracionTexto(encuesta.duracion_segundos)}</span>
          {encuesta.agencia && <span>{encuesta.agencia}</span>}
        </div>
      </header>
      {encuesta.audio_url ? (
        <AudioPrivado id={id} duracion={encuesta.duracion_segundos} />
      ) : <p role="status" className="text-sm text-slate-600">Esta respuesta no tiene grabación.</p>}
      {hasAnyPermission(["USUARIOS_ADMIN"]) && (
        <div className="flex flex-wrap gap-2">
          {estado === "error" && <button type="button" className={boton} onClick={() => ejecutarAccion("regenerar")} disabled={Boolean(accion)}>
            <RefreshCw size={16} aria-hidden="true" /> {accion === "regenerar" ? "Programando…" : "Regenerar análisis"}
          </button>}
          <button type="button" className={`${boton} text-red-700`} onClick={() => ejecutarAccion("eliminar")} disabled={Boolean(accion)}>
            <Trash2 size={16} aria-hidden="true" /> {accion === "eliminar" ? "Eliminando…" : "Eliminar encuesta"}
          </button>
          {errorAccion && <p role="alert" className="w-full text-sm text-red-700">{errorAccion}</p>}
          {avisoAccion && estado === "pendiente" && <p role="status" className="w-full text-sm text-slate-600">{avisoAccion}</p>}
        </div>
      )}
      <BloqueDetalle icon={FileText} titulo="Transcripción">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
          {encuesta.transcripcion || "Esta respuesta aún no tiene transcripción."}
        </p>
      </BloqueDetalle>
      <BloqueDetalle icon={BarChart3} titulo="Análisis de satisfacción">
        {mensajesProceso[estado] ? (
          <div role="status" className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3">
            <RefreshCw size={17} aria-hidden="true" className={`mt-0.5 shrink-0 text-[#131E5C] ${estado === "error_temporal" ? "" : "motion-safe:animate-spin"}`} />
            <div>
              <p className="font-semibold text-[#131E5C]">{mensajesProceso[estado][0]}</p>
              <p className="mt-1 text-sm text-slate-600">{mensajesProceso[estado][1]}</p>
            </div>
          </div>
        ) : (
          <p className="mt-1 text-sm text-slate-600">{estados[estado] || "Sin estado"}</p>
        )}
        {hasAnyPermission(["USUARIOS_ADMIN"]) && encuesta.error_analisis && ["error", "error_temporal"].includes(encuesta.estado_analisis) && (
          <p className="mt-1 text-sm text-slate-600">Código del worker: {encuesta.error_analisis}</p>
        )}
        {analisis?.resultado?.clasificacion ? <AnalisisIA analisis={analisis} /> : analisis?.sentimiento && (
          <div className="mt-3 space-y-3 text-sm">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div><dt>Puntuación estimada</dt><dd className="font-semibold">{analisis.puntuacion_estimada == null ? "Sin estimación" : `${analisis.puntuacion_estimada}/5`}</dd></div>
              <div><dt>Sentimiento</dt><dd className="font-semibold capitalize">{analisis.sentimiento ?? "Sin estimación"}</dd></div>
              {aspectos.map((aspecto) => (
                <div key={aspecto}>
                  <dt>{etiquetas[aspecto]}</dt>
                  <dd className="font-semibold">{analisis[aspecto] == null ? "No mencionado" : `${analisis[aspecto]}/5`}</dd>
                </div>
              ))}
            </dl>
            {analisis.resumen && <p className="break-words">{analisis.resumen}</p>}
            {Array.isArray(analisis.inconformidades) && analisis.inconformidades.length > 0 && (
              <div>
                <h4 className="font-semibold">Inconformidades</h4>
                <ul className="list-disc space-y-1 pl-5">
                  {analisis.inconformidades.map((texto, index) => <li key={index}>{texto}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </BloqueDetalle>
    </div>
  );
}

export default function EncuestasVoz() {
  const [revision, setRevision] = useState(0);
  const [resultado, setResultado] = useState(null);
  const [seleccion, setSeleccion] = useState(null);
  const [periodo, setPeriodo] = useState("30");
  const [verTodas, setVerTodas] = useState(false);
  const [sucursal, setSucursal] = useState("");
  const [clasificacion, setClasificacion] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("");

  useEffect(() => {
    let vigente = true;
    apiEncuestasVoz.listar().then((datos) => {
      if (vigente) setResultado({ revision, filas: Array.isArray(datos) ? datos : datos.results ?? [] });
    }).catch((error) => {
      if (vigente) setResultado({ revision, error: mensaje(error) });
    });
    return () => { vigente = false; };
  }, [revision]);

  const consultaLista = resultado?.revision === revision && Boolean(resultado.filas);
  const hayPendientes = Boolean(resultado?.filas?.some((fila) => enCola.includes(fila.estado_analisis)));
  useEffect(() => {
    if (!consultaLista) return;
    let vigente = true;
    let enCurso = false;
    const intervalo = setInterval(async () => {
      if (enCurso || document.hidden) return;
      enCurso = true;
      try {
        const datos = await apiEncuestasVoz.listar();
        if (vigente) setResultado({ revision, filas: Array.isArray(datos) ? datos : datos.results ?? [] });
      } catch {
        // Se conserva la última vista disponible y se reintenta en el próximo ciclo.
      } finally {
        enCurso = false;
      }
    }, hayPendientes ? 5000 : 20000);
    return () => { vigente = false; clearInterval(intervalo); };
  }, [consultaLista, hayPendientes, revision]);

  const cargando = resultado?.revision !== revision;
  const desde = new Date();
  desde.setDate(desde.getDate() - Number(periodo));
  const filas = (resultado?.filas ?? []).filter((fila) => periodo === "todos" || new Date(fila.creado) >= desde);
  const sucursales = [...new Set(filas.map((fila) => fila.agencia).filter(Boolean))].sort();
  const filtradas = filas.filter((fila) => (!sucursal || fila.agencia === sucursal)
    && (!clasificacion || fila.analisis?.clasificacion === clasificacion)
    && (!estadoFiltro || fila.estado_analisis === estadoFiltro));
  const visibles = verTodas ? filtradas : filtradas.slice(0, 5);
  const seleccionada = seleccion !== false && (filas.find((fila) => fila.id_encuesta_voz === seleccion) || filtradas[0]);
  const id = seleccionada?.id_encuesta_voz;
  function actualizarRespuesta(idActualizado, tipo) {
    setResultado((actual) => ({
      ...actual,
      filas: tipo === "eliminar"
        ? actual.filas.filter((fila) => fila.id_encuesta_voz !== idActualizado)
        : actual.filas.map((fila) => fila.id_encuesta_voz === idActualizado
          ? { ...fila, estado_analisis: "pendiente", analisis: null }
          : fila),
    }));
  }
  const analizadas = filas.filter((fila) => fila.estado_analisis === "completado");
  const evaluadas = analizadas.filter(({ analisis }) => analisis?.clasificacion && analisis.clasificacion !== "Sin evaluar");
  const porcentaje = evaluadas.length
    ? `${Math.round(evaluadas.filter(({ analisis }) => analisis.clasificacion === "Satisfecho").length * 100 / evaluadas.length)} %`
    : "—";

  return (
    <main className="mx-auto max-w-[1440px] rounded-2xl bg-[#f7f9fc] px-4 py-5 text-slate-950 md:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="grid size-13 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-800"><Mic size={25} aria-hidden="true" /></span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Encuestas de voz</h1>
            <p className="mt-1 text-sm text-slate-600">Escucha las respuestas y consulta la experiencia de tus clientes.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${boton} bg-white`}>
            <CalendarDays size={16} aria-hidden="true" />
            <select aria-label="Periodo de respuestas" value={periodo} onChange={(evento) => { setPeriodo(evento.target.value); setSeleccion(null); setVerTodas(false); }}>
              <option value="7">Últimos 7 días</option>
              <option value="30">Últimos 30 días</option>
              <option value="90">Últimos 90 días</option>
              <option value="todos">Todas las fechas</option>
            </select>
          </label>
          <button type="button" className={`${boton} bg-white`} disabled={cargando} onClick={() => setRevision(revision + 1)}>
            <RefreshCw size={16} aria-hidden="true" /> Actualizar
          </button>
          {encuestaPublica && <a href={encuestaPublica} target="_blank" rel="noreferrer" className={`${boton} border-transparent bg-[#131E5C] text-white hover:bg-indigo-900`}><Plus size={16} aria-hidden="true" /> Nueva encuesta</a>}
        </div>
      </header>
      {cargando ? <p role="status">Cargando encuestas…</p> : resultado.error ? (
        <p role="alert" className="text-red-700">{resultado.error}</p>
      ) : (
        <>
          <section aria-label="Indicadores del periodo" className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Indicador icon={Headphones} tono="bg-indigo-100 text-indigo-800" valor={filas.length} etiqueta="Respuestas totales" />
            <Indicador icon={Smile} tono="bg-slate-100 text-slate-700" valor={porcentaje} etiqueta={`Satisfechos · ${evaluadas.length} evaluadas`} />
            <Indicador icon={FileText} tono="bg-slate-100 text-slate-700" valor={analizadas.length} etiqueta="Analizadas" />
            <Indicador icon={Clock3} tono="bg-slate-100 text-slate-700" valor={filas.filter((fila) => enCola.includes(fila.estado_analisis)).length} etiqueta="Pendientes y en proceso" />
            <Indicador icon={List} tono="bg-slate-100 text-slate-700" valor={analizadas.filter((fila) => fila.analisis?.requiere_seguimiento).length} etiqueta="Requieren seguimiento" />
          </section>
          <div className={`grid gap-4 ${id ? "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
            <section className={`${panel} min-w-0 p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <h2 className="flex items-center gap-2 text-lg font-bold"><List size={18} className="text-indigo-800" aria-hidden="true" />{verTodas ? "Todas las respuestas" : "Respuestas recientes"}</h2>
                {filtradas.length > 5 && <button type="button" className={boton} onClick={() => setVerTodas(!verTodas)}>{verTodas ? "Ver recientes" : "Ver todas"}</button>}
              </div>
              <div className="flex flex-wrap gap-2 py-3">
                <select className={boton} aria-label="Sucursal" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
                  <option value="">Todas las sucursales</option>{sucursales.map((nombre) => <option key={nombre}>{nombre}</option>)}
                </select>
                <select className={boton} aria-label="Clasificación" value={clasificacion} onChange={(e) => setClasificacion(e.target.value)}>
                  <option value="">Todas las clasificaciones</option>{Object.keys(tonos).map((clase) => <option key={clase}>{clase}</option>)}
                </select>
                <select className={boton} aria-label="Estado" value={estadoFiltro} onChange={(e) => setEstadoFiltro(e.target.value)}>
                  <option value="">Todos los estados</option>{Object.entries(estados).map(([clave, texto]) => <option key={clave} value={clave}>{texto}</option>)}
                </select>
              </div>
              {!filtradas.length ? <p className="py-5 text-sm text-slate-600">No hay respuestas que coincidan con los filtros.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[410px] text-left text-sm">
                    <thead className="text-xs text-slate-600"><tr>{["Fecha y hora", "Sucursal", "Duración", "Satisfacción", "Estado", "IA /5", "Acciones"].map((texto) => <th key={texto} scope="col" className="px-2 py-3">{texto}</th>)}</tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibles.map((fila) => {
                        const clase = fila.analisis?.clasificacion;
                        return (
                          <tr key={fila.id_encuesta_voz} className={id === fila.id_encuesta_voz ? "bg-[#eef2fc]" : "hover:bg-slate-50"}>
                            <td className="px-2 py-2">
                              <button type="button" aria-pressed={id === fila.id_encuesta_voz} onClick={() => setSeleccion(fila.id_encuesta_voz)} className="flex items-center gap-2 rounded text-left focus-visible:outline-2 focus-visible:outline-blue-700">
                                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-indigo-200 text-indigo-800"><AudioLines size={15} aria-hidden="true" /></span>
                                <time dateTime={fila.creado}>{fecha.format(new Date(fila.creado))}</time>
                              </button>
                            </td>
                            <td className="px-2 py-2">{fila.agencia || "—"}</td>
                            <td className="px-2 py-2 tabular-nums">{fila.audio_url ? duracionTexto(fila.duracion_segundos) : "—"}</td>
                            <td className="px-2 py-2"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${tonos[clase] || tonos["Sin evaluar"]}`}>{clase || "—"}</span></td>
                            <td className="px-2 py-2 text-xs text-slate-600">{estados[fila.estado_analisis] || "Sin estado"}</td>
                            <td className="px-2 py-2 tabular-nums">{puntuacionSobreCinco(fila.analisis?.puntuacion_porcentual)}</td>
                            <td className="px-2 py-2"><button className={boton} type="button" onClick={() => setSeleccion(fila.id_encuesta_voz)}>Ver</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            {id && <aside className={`${panel} min-w-0 p-4`} aria-label="Detalle de la respuesta">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Detalle de la respuesta</h2>
                <button type="button" className={boton} aria-label="Cerrar detalle" onClick={() => setSeleccion(false)}><X size={16} aria-hidden="true" /></button>
              </div>
              <Detalle key={id} id={id} revision={revision} estado={seleccionada.estado_analisis} actualizado={seleccionada.analisis?.actualizado} onCambio={actualizarRespuesta} />
            </aside>}
          </div>
        </>
      )}
    </main>
  );
}
