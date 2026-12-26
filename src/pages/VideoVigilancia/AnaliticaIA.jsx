//src/pages/VideoVigilancia/AnaliticaIA.jsx
import { useEffect, useMemo, useState } from "react";
import {
    Activity, BarChart3, Camera, Clock, Info, MapPin,
    RefreshCw, ScanLine, TrendingUp, Users, WifiOff,
} from "lucide-react";
import useAnaliticaIA from "./useAnaliticaIA";
import {
    filtrarMuestras, formatoHora, formatoNumero, resumirMuestras, resumirZonas,
    GraficaOcupacion, GraficaOcupacionZonas, GraficaOcupacionIntervalos,
    GraficaPermanenciaZonas, GraficaMapaTemporal, GraficaDistribucionOcupacion,
} from "./GraficasIA";

const ESTADOS = {
    conectando: { texto: "Conectando", color: "bg-amber-400 animate-pulse", estilo: "bg-amber-50 text-amber-700" },
    en_vivo: { texto: "En análisis", color: "bg-emerald-500", estilo: "bg-emerald-50 text-emerald-700" },
    error: { texto: "Sin conexión", color: "bg-red-500", estilo: "bg-red-50 text-red-700" },
    sin_acceso: { texto: "Sin acceso", color: "bg-red-500", estilo: "bg-red-50 text-red-700" },
};

const PERIODOS = [
    { minutos: 15, texto: "15 min" },
    { minutos: 60, texto: "1 hora" },
    { minutos: 240, texto: "4 horas" },
    { minutos: 1440, texto: "24 horas" },
];

function indicador(valor, unidad = "") {
    return valor === null || valor === undefined ? "—" : `${formatoNumero.format(valor)}${unidad}`;
}

function TarjetaIndicador({ icono: Icono, titulo, valor, detalle }) {
    return (
        <article className="min-w-0 rounded-2xl border border-[#E4E7F0] bg-white p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug text-[#515778]">{titulo}</p>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#131E5C]/5 text-[#131E5C]">
                    <Icono className="h-4 w-4" aria-hidden="true" />
                </span>
            </div>

            <p className="mt-2 text-2xl font-extrabold tracking-tight text-[#131E5C] tabular-nums sm:text-3xl">
                {valor}
            </p>

            <p className="mt-1 text-xs leading-relaxed text-[#515778]">{detalle}</p>
        </article>
    );
}

function Panel({ titulo, descripcion, children }) {
    return (
        <section className="min-w-0 rounded-2xl border border-[#E4E7F0] bg-white p-4 sm:p-5">
            <div className="mb-4">
                <h3 className="text-sm font-bold text-[#1A1F3C] sm:text-base">{titulo}</h3>
                {descripcion && <p className="mt-1 text-xs leading-relaxed text-[#515778]">{descripcion}</p>}
            </div>

            {children}
        </section>
    );
}

function BotonVista({ activa, onClick, icono: Icono, children }) {
    return (
        <button
            type="button"
            aria-pressed={activa}
            onClick={onClick}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#131E5C] px-3 py-2.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#131E5C] ${activa ? "bg-[#131E5C] text-white" : "bg-white text-[#131E5C] hover:bg-[#F7F8FC]"}`}
        >
            <Icono className="h-4 w-4 shrink-0" aria-hidden="true" />
            {children}
        </button>
    );
}

function VisualizacionCamara({ datos, estado, reconectar }) {
    const configuracion = ESTADOS[estado];
    const imagen = datos?.imagen;

    return (
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
            <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#131E5C]/5 text-[#131E5C]">
                        <ScanLine className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                        <h2 className="font-bold text-[#1A1F3C]">Sala de ventas</h2>
                        <p className="mt-0.5 text-xs text-[#515778]">Canal 401 · Detección de personas y mapa de calor</p>
                    </div>
                </div>

                <span role="status" className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${configuracion.estilo}`}>
                    <span className={`h-2 w-2 rounded-full ${configuracion.color}`} />
                    {configuracion.texto}
                </span>
            </header>

            <div className="relative aspect-video overflow-hidden bg-[#0A1340]">
                {imagen ? (
                    <img
                        src={`data:image/jpeg;base64,${imagen}`}
                        alt="Detección y mapa de calor de la sala de ventas"
                        className="h-full w-full object-contain"
                    />
                ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-white">
                        {estado === "conectando" ? <Camera className="h-8 w-8 text-white/60" /> : <WifiOff className="h-8 w-8 text-white/60" />}
                        <p className="text-sm font-semibold">
                            {estado === "conectando" ? "Esperando resultados de IA" : "Imagen no disponible"}
                        </p>
                        {estado === "error" && <p className="text-xs text-white/70">Reintentando conexión automáticamente.</p>}
                        {estado !== "conectando" && (
                            <button
                                type="button"
                                onClick={reconectar}
                                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/40 px-4 py-2 text-xs font-semibold hover:bg-white/10"
                            >
                                <RefreshCw className="h-4 w-4" /> Reconectar
                            </button>
                        )}
                    </div>
                )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-[#515778] sm:px-5">
                <span>Imagen procesada por el servicio de IA</span>
                <div className="flex items-center gap-2">
                    Menor
                    <span className="h-2 w-24 rounded-full bg-gradient-to-r from-blue-600 via-green-400 via-yellow-400 to-red-600" aria-hidden="true" />
                    Mayor intensidad
                </div>
            </footer>
        </section>
    );
}

function EstadoZonas({ zonas }) {
    const permanencias = zonas.filter(zona => zona.permanencia_minutos !== null);
    const maxima = Math.max(0, ...permanencias.map(zona => zona.permanencia_minutos));

    return (
        <Panel titulo="Ocupación actual por zona" descripcion="Personas visibles y permanencia acumulada del servicio">
            {zonas.length ? (
                <div className="space-y-4">
                    {zonas.map(zona => (
                        <div key={zona.nombre} className="border-b border-[#E4E7F0] pb-3 last:border-b-0 last:pb-0">
                            <div className="flex items-start justify-between gap-3">
                                <p className="text-sm font-bold text-[#1A1F3C]">{zona.nombre}</p>
                                <span className="shrink-0 rounded-md bg-[#131E5C]/5 px-2 py-1 text-xs font-bold text-[#131E5C] tabular-nums">
                                    {indicador(zona.personas)} pers.
                                </span>
                            </div>

                            <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs text-[#515778]">
                                <span>Permanencia acumulada</span>
                                <strong className="font-semibold tabular-nums">{indicador(zona.permanencia_minutos, " pers-min")}</strong>
                            </div>

                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#F0F2F8]">
                                <div
                                    className="h-full rounded-full bg-[#131E5C] transition-[width] duration-300 motion-reduce:transition-none"
                                    style={{ width: `${maxima && zona.permanencia_minutos !== null ? zona.permanencia_minutos / maxima * 100 : 0}%` }}
                                />
                            </div>
                        </div>
                    ))}

                    <p className="text-xs text-[#515778]">Barras relativas a la zona de mayor permanencia; no representan capacidad.</p>
                </div>
            ) : (
                <p className="py-10 text-center text-sm text-[#515778]">Sin información válida de las zonas.</p>
            )}
        </Panel>
    );
}

function VistaTiempoReal({ datos, muestras, estado, reconectar }) {
    const zonas = datos?.zonas || [];
    const zonasConConteo = zonas.filter(zona => zona.personas !== null);
    const zonasOcupadas = zonasConConteo.filter(zona => zona.personas > 0).length;
    const permanenciaTotal = zonas.length && zonas.every(zona => zona.permanencia_minutos !== null)
        ? zonas.reduce((total, zona) => total + zona.permanencia_minutos, 0)
        : null;

    const resumen = useMemo(() => resumirMuestras(muestras), [muestras]);
    const zonaPrincipal = zonasConConteo.reduce((mayor, zona) => !mayor || zona.personas > mayor.personas ? zona : mayor, null);

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
                <TarjetaIndicador icono={Users} titulo="Personas visibles" valor={indicador(datos?.personas)} detalle="Detecciones simultáneas en la cámara" />
                <TarjetaIndicador
                    icono={MapPin}
                    titulo="Zonas ocupadas"
                    valor={zonasConConteo.length ? `${zonasOcupadas}/${zonasConConteo.length}` : "—"}
                    detalle={zonas.length ? `${zonasConConteo.length} de ${zonas.length} zonas con conteo válido` : "Sin datos de zonas"}
                />
                <TarjetaIndicador icono={Clock} titulo="Permanencia acumulada" valor={indicador(permanenciaTotal, " pers-min")} detalle="Suma de los contadores de las zonas" />
                <TarjetaIndicador
                    icono={TrendingUp}
                    titulo="Pico observado"
                    valor={indicador(resumen.pico)}
                    detalle={resumen.timestampPico ? `A las ${formatoHora(resumen.timestampPico)} · Últimos 30 min` : "Últimos 30 minutos"}
                />
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
                <VisualizacionCamara datos={datos} estado={estado} reconectar={reconectar} />
                <EstadoZonas zonas={zonas} />
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <Panel titulo="Ocupación en el tiempo" descripcion="Personas visibles en los últimos 30 minutos">
                    <GraficaOcupacion muestras={muestras} />
                </Panel>

                <Panel titulo="Personas por zona" descripcion="Comparación de la ocupación instantánea">
                    <GraficaOcupacionZonas zonas={zonas} />
                </Panel>
            </div>

            {zonaPrincipal?.personas > 0 && (
                <div className="flex items-start gap-3 rounded-xl border border-[#E4E7F0] bg-white p-4">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#131E5C]" />
                    <div>
                        <p className="text-sm font-bold text-[#1A1F3C]">Mayor ocupación actual: {zonaPrincipal.nombre}</p>
                        <p className="mt-1 text-xs text-[#515778]">
                            {zonaPrincipal.personas} personas visibles en esta zona. La presencia no significa que sean clientes ni que estén recibiendo atención.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}

function ResumenZonasBI({ zonas }) {
    return (
        <Panel titulo="Resumen por zona" descripcion="Comparación de los indicadores observados en el periodo seleccionado">
            {zonas.length ? (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[510px] border-collapse text-left text-sm">
                        <thead>
                            <tr className="border-b border-[#E4E7F0] text-xs text-[#515778]">
                                <th scope="col" className="px-3 py-3 font-semibold">Zona</th>
                                <th scope="col" className="px-3 py-3 text-right font-semibold">Personas promedio</th>
                                <th scope="col" className="px-3 py-3 text-right font-semibold">% muestras ocupadas</th>
                                <th scope="col" className="px-3 py-3 text-right font-semibold">Pers-min observados</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4E7F0]">
                            {zonas.map(zona => (
                                <tr key={zona.nombre}>
                                    <th scope="row" className="px-3 py-3 font-semibold text-[#1A1F3C]">{zona.nombre}</th>
                                    <td className="px-3 py-3 text-right text-[#515778] tabular-nums">{indicador(zona.promedio)}</td>
                                    <td className="px-3 py-3 text-right text-[#515778] tabular-nums">{indicador(zona.ocupacion, "%")}</td>
                                    <td className="px-3 py-3 text-right font-semibold text-[#131E5C] tabular-nums">{indicador(zona.permanencia)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <p className="py-8 text-center text-sm text-[#515778]">Aún no hay registros de zonas en el periodo.</p>
            )}

            <p className="mt-3 text-xs leading-relaxed text-[#515778]">
                El porcentaje indica la proporción de muestras válidas donde se detectó al menos una persona; no equivale a una medición exacta del tiempo de atención.
            </p>
        </Panel>
    );
}

function IndicadoresPendientes() {
    const pendientes = [
        { titulo: "Entradas y salidas", detalle: "Requiere detectar cruces de una línea virtual con dirección de movimiento." },
        { titulo: "Duración individual de visitas", detalle: "Requiere registrar eventos de entrada y salida vinculados al seguimiento." },
        { titulo: "Conversión comercial", detalle: "Requiere vincular visitas y resultados del CRM de forma autorizada." },
    ];

    return (
        <Panel titulo="Indicadores comerciales por integrar" descripcion="La API actual no proporciona estos eventos">
            <div className="grid gap-3 md:grid-cols-3">
                {pendientes.map(item => (
                    <div key={item.titulo} className="rounded-xl border border-[#E4E7F0] bg-[#F7F8FC] p-4">
                        <span className="text-xs font-bold text-amber-700">Pendiente de backend</span>
                        <p className="mt-2 text-sm font-bold text-[#1A1F3C]">{item.titulo}</p>
                        <p className="mt-1 text-xs leading-relaxed text-[#515778]">{item.detalle}</p>
                    </div>
                ))}
            </div>
        </Panel>
    );
}

function VistaHistorica({ muestras, ahora, minutos, setMinutos }) {
    const periodo = useMemo(() => filtrarMuestras(muestras, minutos, ahora), [muestras, minutos, ahora]);
    const resumen = useMemo(() => resumirMuestras(periodo), [periodo]);
    const zonas = useMemo(() => resumirZonas(periodo), [periodo]);
    const permanencias = zonas.filter(zona => zona.permanencia !== null);
    const permanencia = permanencias.length
        ? permanencias.reduce((total, zona) => total + zona.permanencia, 0)
        : null;

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="font-bold text-[#1A1F3C]">Histórico BI de la sesión</h2>
                    <p className="mt-1 text-xs text-[#515778]">
                        {periodo.length ? `${formatoHora(periodo[0].timestamp)} – ${formatoHora(periodo.at(-1).timestamp)} · ${periodo.length} muestras válidas` : "Sin muestras disponibles en el periodo"}
                    </p>
                </div>

                <div className="flex flex-wrap gap-1 rounded-xl border border-[#E4E7F0] bg-white p-1" aria-label="Periodo de análisis">
                    {PERIODOS.map(({ minutos: valor, texto }) => (
                        <button
                            key={valor}
                            type="button"
                            aria-pressed={minutos === valor}
                            onClick={() => setMinutos(valor)}
                            className={`min-h-10 rounded-lg px-3 py-2 text-xs font-bold transition ${minutos === valor ? "bg-[#131E5C] text-white" : "text-[#515778] hover:bg-[#F7F8FC]"}`}
                        >
                            {texto}
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-[#E4E7F0] bg-white px-4 py-3 text-xs leading-relaxed text-[#515778]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#131E5C]" aria-hidden="true" />
                <p>Historial temporal generado en el navegador. Conserva hasta 24 horas de muestras mientras esta vista de Analítica IA está abierta. No se guardan imágenes ni existe persistencia histórica en Django todavía.</p>
            </div>

            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
                <TarjetaIndicador icono={Users} titulo="Ocupación promedio" valor={indicador(resumen.promedio)} detalle="Promedio de personas por muestra" />
                <TarjetaIndicador icono={TrendingUp} titulo="Pico de ocupación" valor={indicador(resumen.pico)} detalle={resumen.timestampPico ? `Registrado a las ${formatoHora(resumen.timestampPico)}` : "Sin observaciones"} />
                <TarjetaIndicador icono={Clock} titulo="Permanencia observada" valor={indicador(permanencia, " pers-min")} detalle="Incrementos válidos de los contadores de zona" />
                <TarjetaIndicador icono={Activity} titulo="Muestras válidas" valor={indicador(resumen.cantidad)} detalle="Muestreo aproximado cada 5 segundos" />
            </div>

            <Panel titulo="Evolución de ocupación" descripcion="Serie temporal de personas visibles. Usa el selector inferior para ampliar el intervalo.">
                <GraficaOcupacion muestras={periodo} zoom />
            </Panel>

            <div className="grid items-start gap-5 xl:grid-cols-2">
                <Panel titulo="Ocupación promedio por intervalo" descripcion="Identifica las franjas con mayor presencia observada, no entradas únicas.">
                    <GraficaOcupacionIntervalos muestras={periodo} />
                </Panel>

                <Panel titulo="Ranking de permanencia por zona" descripcion="Incrementos observados en los contadores de minutos-persona">
                    <GraficaPermanenciaZonas zonas={zonas} />
                </Panel>
            </div>

            <Panel titulo="Mapa de calor temporal por zona" descripcion="Compara la ocupación promedio de las zonas a lo largo del periodo.">
                <GraficaMapaTemporal muestras={periodo} />
            </Panel>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
                <Panel titulo="Distribución de ocupación" descripcion="Porcentaje de muestras según el número de personas visibles simultáneamente">
                    <GraficaDistribucionOcupacion muestras={periodo} />
                </Panel>
                <ResumenZonasBI zonas={zonas} />
            </div>

            <IndicadoresPendientes />
        </div>
    );
}

export default function AnaliticaIA() {
    const { datos, muestras, estado, mensaje, ultimaConexion, reconectar } = useAnaliticaIA();
    const [vista, setVista] = useState("tiempo_real");
    const [minutos, setMinutos] = useState(60);
    const [reloj, setReloj] = useState(Date.now());

    useEffect(() => {
        const temporizador = setInterval(() => setReloj(Date.now()), 5000);
        return () => clearInterval(temporizador);
    }, []);

    const ahora = Math.max(reloj, muestras.at(-1)?.timestamp || 0);
    const muestrasRecientes = useMemo(() => filtrarMuestras(muestras, 30, ahora), [muestras, ahora]);
    const estadoActual = ESTADOS[estado];

    return (
        <section className="mx-auto max-w-[1760px] space-y-5">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold text-[#515778]">Videovigilancia / Sala de ventas</p>
                    <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#131E5C] sm:text-3xl">
                        Inteligencia comercial
                    </h2>
                    <p className="mt-1 text-sm text-[#515778]">Monitoreo de ocupación y análisis histórico de zonas</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <span role="status" className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ${estadoActual.estilo}`}>
                        <span className={`h-2 w-2 rounded-full ${estadoActual.color}`} />
                        {estadoActual.texto}
                    </span>
                    <button
                        type="button"
                        onClick={reconectar}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#131E5C] bg-white px-3 py-2 text-xs font-bold text-[#131E5C] transition hover:bg-[#131E5C] hover:text-white"
                    >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reconectar
                    </button>
                </div>
            </header>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7F0] pb-4">
                <nav className="flex flex-wrap gap-2" aria-label="Vistas de analítica">
                    <BotonVista activa={vista === "tiempo_real"} onClick={() => setVista("tiempo_real")} icono={Activity}>Tiempo real</BotonVista>
                    <BotonVista activa={vista === "historico"} onClick={() => setVista("historico")} icono={BarChart3}>Histórico BI</BotonVista>
                </nav>

                <p className="text-xs text-[#515778]">
                    Última consulta válida: {formatoHora(ultimaConexion, true)}
                </p>
            </div>

            {mensaje && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 p-3 text-xs leading-relaxed text-red-700">
                    <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                        {mensaje}
                        {estado === "error" && " Se reintentará automáticamente."}
                    </div>
                </div>
            )}

            {vista === "tiempo_real" ? (
                <VistaTiempoReal datos={datos} muestras={muestrasRecientes} estado={estado} reconectar={reconectar} />
            ) : (
                <VistaHistorica muestras={muestras} ahora={ahora} minutos={minutos} setMinutos={setMinutos} />
            )}
        </section>
    );
}
