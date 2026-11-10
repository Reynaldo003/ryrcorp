// src/pages/SalesForce/SalesForceBI.jsx
import { useEffect, useState } from "react";
import {
    Activity, ArrowLeft, ArrowRight, BarChart3, Database, Filter,
    Loader2, RefreshCw, Search, TrendingUp,
} from "lucide-react";
import {
    Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
    ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { apiSalesforceBI } from "../../lib/apiSalesforce";

const MODULOS = [
    { id: "general", nombre: "Panorama general" },
    { id: "prospectos", nombre: "Prospectos" },
    { id: "procesos", nombre: "Procesos comerciales" },
    { id: "procesos-detalle", nombre: "Detalles (Py)" },
    { id: "actividades-prospectos", nombre: "Actividades de prospectos" },
    { id: "actividades-procesos", nombre: "Actividades de procesos" },
    { id: "facturas", nombre: "Facturación" },
    { id: "entregas", nombre: "Entregas" },
];

const SERIES = [
    { clave: "prospectos", nombre: "Prospectos", color: "#1474E6" },
    { clave: "procesos", nombre: "Procesos", color: "#131E5C" },
    { clave: "facturas", nombre: "Facturas", color: "#059669" },
    { clave: "entregas", nombre: "Entregas", color: "#E89526" },
];

function formatoValor(valor, formato = "numero") {
    const numero = Number(valor || 0);
    if (formato === "moneda") {
        return new Intl.NumberFormat("es-MX", {
            style: "currency", currency: "MXN", maximumFractionDigits: 0,
        }).format(numero);
    }
    if (formato === "porcentaje") return `${numero.toFixed(1)}%`;
    if (formato === "decimal") return numero.toLocaleString("es-MX", { maximumFractionDigits: 1 });
    return numero.toLocaleString("es-MX", { maximumFractionDigits: 0 });
}

function fechaMes(valor) {
    if (!valor) return "";
    const [anio, mes] = valor.split("-");
    const nombre = new Date(Number(anio), Number(mes) - 1, 1)
        .toLocaleString("es-MX", { month: "short" }).replace(".", "");
    return `${nombre} ${String(anio).slice(-2)}`;
}

function mostrarCelda(valor, campo) {
    if (valor === null || valor === undefined || valor === "") return "—";
    if (typeof valor === "boolean") return valor ? "Sí" : "No";
    if (["total", "importe", "monto_financiar"].includes(campo)) return formatoValor(valor, "moneda");
    return String(valor);
}

function TarjetaIndicador({ indicador }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#1474E6]">
                <Database size={18} />
            </div>
            <div className="break-words text-xl font-extrabold tracking-tight text-[#131E5C] sm:text-2xl">
                {formatoValor(indicador.valor, indicador.formato)}
            </div>
            <div className="mt-1 text-xs font-bold text-slate-600">{indicador.etiqueta}</div>
            {indicador.descripcion && <p className="mt-1 text-[10px] text-slate-400">{indicador.descripcion}</p>}
        </div>
    );
}

function TarjetaGrafica({ titulo, descripcion, children }) {
    return (
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="font-vw-header text-sm font-bold text-[#131E5C]">{titulo}</h3>
            {descripcion && <p className="mt-1 text-[11px] text-slate-400">{descripcion}</p>}
            <div className="mt-4">{children}</div>
        </section>
    );
}

function SinDatos() {
    return <div className="flex h-60 items-center justify-center text-xs text-slate-400">Sin datos para el periodo seleccionado.</div>;
}

function Tendencia({ datos, general }) {
    if (!datos?.length) return <SinDatos />;
    const lineas = general ? SERIES : [{ clave: "total", nombre: "Registros", color: "#1474E6" }];
    return (
        <div className="h-[290px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={datos} margin={{ top: 12, right: 10, bottom: 12, left: -20 }}>
                    <CartesianGrid stroke="#E8EEF6" strokeDasharray="4 4" vertical={false} />
                    <XAxis dataKey="periodo" tickFormatter={fechaMes} tick={{ fontSize: 10 }} minTickGap={22} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip labelFormatter={fechaMes} formatter={(valor) => formatoValor(valor)} />
                    {general && <Legend wrapperStyle={{ fontSize: 11 }} />}
                    {lineas.map((linea) => (
                        <Line key={linea.clave} dataKey={linea.clave} name={linea.nombre}
                            stroke={linea.color} strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}

function MontosPorMes({ datos, general }) {
    const campo = general ? "monto_facturado" : "monto";
    if (!datos?.length) return <SinDatos />;
    return (
        <div className="h-[290px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datos} margin={{ top: 10, right: 10, bottom: 10, left: 0 }}>
                    <CartesianGrid stroke="#E8EEF6" strokeDasharray="4 4" vertical={false} />
                    <XAxis dataKey="periodo" tickFormatter={fechaMes} tick={{ fontSize: 10 }} minTickGap={22} />
                    <YAxis tick={{ fontSize: 10 }} width={64} tickFormatter={(v) => new Intl.NumberFormat("es-MX", { notation: "compact" }).format(v)} />
                    <Tooltip labelFormatter={fechaMes} formatter={(v) => formatoValor(v, "moneda")} />
                    <Bar dataKey={campo} name="Monto (MXN)" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function PorAgencia({ datos, general }) {
    if (!datos?.length) return <SinDatos />;
    const columnas = general ? SERIES : [{ clave: "total", nombre: "Registros", color: "#1474E6" }];
    return (
        <div className="h-[290px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datos} margin={{ top: 10, right: 5, bottom: 5, left: -12 }}>
                    <CartesianGrid stroke="#E8EEF6" strokeDasharray="4 4" vertical={false} />
                    <XAxis dataKey="nombre" tick={{ fontSize: 10 }} interval={0} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v) => formatoValor(v)} />
                    {general && <Legend wrapperStyle={{ fontSize: 11 }} />}
                    {columnas.map((columna) => (
                        <Bar key={columna.clave} dataKey={columna.clave} name={columna.nombre}
                            fill={columna.color} maxBarSize={35} radius={[3, 3, 0, 0]} />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function Desglose({ datos }) {
    if (!datos?.length) return <SinDatos />;
    const altura = Math.max(230, datos.length * 33 + 40);
    return (
        <div className="w-full min-w-0" style={{ height: altura }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={datos} margin={{ top: 0, right: 16, bottom: 5, left: 8 }}>
                    <CartesianGrid stroke="#E8EEF6" strokeDasharray="4 4" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                    <YAxis dataKey="nombre" type="category" width={115}
                        tick={{ fontSize: 10 }} tickFormatter={(v) => v.length > 19 ? `${v.slice(0, 18)}…` : v} />
                    <Tooltip formatter={(valor) => formatoValor(valor)} />
                    <Bar dataKey="total" name="Registros" fill="#1474E6" maxBarSize={21} radius={[0, 4, 4, 0]} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function TablaRegistros({ tabla, cargando, error, pagina, onPagina, buscar, onBuscar, onBuscarSubmit }) {
    const columnas = tabla?.columnas || [];
    const registros = tabla?.registros || [];
    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-4 md:flex-row md:items-center">
                <div>
                    <h3 className="font-vw-header text-base font-bold text-[#131E5C]">Vista tabular · {tabla?.modulo === "procesos" ? "Procesos comerciales" : MODULOS.find((m) => m.id === tabla?.modulo)?.nombre || "Registros"}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{Number(tabla?.total || 0).toLocaleString("es-MX")} registros encontrados. Consulta paginada desde PostgreSQL.</p>
                </div>
                <form onSubmit={onBuscarSubmit} className="flex w-full gap-2 md:w-80">
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3">
                        <Search size={15} className="shrink-0 text-slate-400" />
                        <input value={buscar} onChange={(e) => onBuscar(e.target.value)}
                            placeholder="Buscar por ID, nombre..." className="h-9 min-w-0 flex-1 bg-transparent text-xs outline-none" />
                    </div>
                    <button className="rounded-lg bg-[#131E5C] px-3 text-xs font-bold text-white" type="submit">Buscar</button>
                </form>
            </div>
            {error && <p className="border-b border-red-100 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
            <div className="min-h-[160px] overflow-x-auto">
                <table className="min-w-full text-left text-[11px]">
                    <thead className="bg-[#EEF4FB] text-[#33466A]">
                        <tr>{columnas.map((columna) => <th key={columna.clave} className="whitespace-nowrap px-3 py-3 font-bold">{columna.etiqueta}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {registros.map((registro, i) => (
                            <tr key={String(registro.id_prospecto || registro.id_proceso_comercial || registro.id_actividad || registro.id_factura || registro.proceso_id || i)} className="hover:bg-blue-50/50">
                                {columnas.map((columna) => (
                                    <td key={columna.clave} className="max-w-60 truncate whitespace-nowrap px-3 py-3 text-slate-700"
                                        title={mostrarCelda(registro[columna.clave], columna.clave)}>
                                        {mostrarCelda(registro[columna.clave] == 2923 ? "VW Cordoba" : registro[columna.clave] == 2924 ? "VW Orizaba" : registro[columna.clave] == 2927 ? "VW Tuxpan" : registro[columna.clave] == 2929 ? "VW Poza Rica" : registro[columna.clave] == 1905 ? "VW Tuxtepec" : registro[columna.clave], columna.clave)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                        {!cargando && !registros.length && <tr><td colSpan={Math.max(1, columnas.length)} className="p-10 text-center text-slate-400">No se encontraron registros.</td></tr>}
                    </tbody>
                </table>
                {cargando && <div className="flex items-center justify-center gap-2 p-8 text-xs text-blue-700"><Loader2 className="animate-spin" size={16} /> Cargando registros...</div>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-3 text-xs text-slate-600">
                <span>Página {tabla?.pagina || pagina} de {tabla?.paginas || 1} · máximo 25 registros por página</span>
                <div className="flex gap-2">
                    <button type="button" onClick={() => onPagina(Math.max(1, pagina - 1))} disabled={cargando || pagina <= 1}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 font-bold disabled:opacity-40"><ArrowLeft size={14} /> Anterior</button>
                    <button type="button" onClick={() => onPagina(pagina + 1)} disabled={cargando || pagina >= (tabla?.paginas || 1)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 font-bold disabled:opacity-40">Siguiente <ArrowRight size={14} /></button>
                </div>
            </div>
        </section>
    );
}

export default function SalesForceBI() {
    const [modulo, setModulo] = useState("general");
    const [agencia, setAgencia] = useState("");
    const [fechaDesde, setFechaDesde] = useState("");
    const [fechaHasta, setFechaHasta] = useState("");
    const [opcionesAgencias, setOpcionesAgencias] = useState([]);
    const [resumen, setResumen] = useState(null);
    const [tabla, setTabla] = useState(null);
    const [cargandoResumen, setCargandoResumen] = useState(true);
    const [cargandoTabla, setCargandoTabla] = useState(true);
    const [errorResumen, setErrorResumen] = useState("");
    const [errorTabla, setErrorTabla] = useState("");
    const [pagina, setPagina] = useState(1);
    const [buscar, setBuscar] = useState("");
    const [busquedaAplicada, setBusquedaAplicada] = useState("");
    const [recarga, setRecarga] = useState(0);

    const filtros = { modulo, agencia, fecha_desde: fechaDesde, fecha_hasta: fechaHasta };
    const esGeneral = modulo === "general";
    const tieneDinero = esGeneral || ["procesos", "procesos-detalle", "facturas", "entregas"].includes(modulo);

    useEffect(() => {
        let activo = true;
        setCargandoResumen(true);
        setErrorResumen("");
        setResumen(null);
        apiSalesforceBI.resumen(filtros).then((datos) => {
            if (!activo) return;
            setResumen(datos);
            setOpcionesAgencias(datos.opciones_agencias || []);
        }).catch((error) => {
            if (activo) setErrorResumen(error.message || "No se pudo consultar la analítica.");
        }).finally(() => { if (activo) setCargandoResumen(false); });
        return () => { activo = false; };
    }, [modulo, agencia, fechaDesde, fechaHasta, recarga]);

    useEffect(() => {
        let activo = true;
        setCargandoTabla(true);
        setErrorTabla("");
        apiSalesforceBI.registros({ ...filtros, pagina, tamano: 25, buscar: busquedaAplicada }).then((datos) => {
            if (activo) setTabla(datos);
        }).catch((error) => {
            if (activo) setErrorTabla(error.message || "No se pudieron consultar los registros.");
        }).finally(() => { if (activo) setCargandoTabla(false); });
        return () => { activo = false; };
    }, [modulo, agencia, fechaDesde, fechaHasta, pagina, busquedaAplicada, recarga]);

    function seleccionarModulo(nuevoModulo) {
        setModulo(nuevoModulo);
        setPagina(1);
        setBuscar("");
        setBusquedaAplicada("");
        setTabla(null);
    }

    function cambiarFiltro(setter, valor) {
        setter(valor);
        setPagina(1);
        setTabla(null);
    }

    function buscarRegistros(evento) {
        evento.preventDefault();
        setPagina(1);
        setBusquedaAplicada(buscar.trim());
    }

    return (
        <div className="space-y-4 font-vw text-slate-800">
            <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-blue-50 p-3 text-[#1474E6]"><BarChart3 size={28} /></div>
                    <div>
                        <h1 className="font-vw-header text-2xl font-bold text-[#131E5C]">Inteligencia de negocio</h1>
                        <p className="mt-1 text-xs text-slate-500">Indicadores calculados desde PostgreSQL · Fuente: archivos Salesforce importados</p>
                    </div>
                </div>
                <button type="button" onClick={() => setRecarga((n) => n + 1)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50">
                    <RefreshCw size={15} /> Actualizar indicadores
                </button>
            </header>

            <nav className="flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2" aria-label="Áreas de análisis">
                {MODULOS.map((item) => (
                    <button key={item.id} type="button" onClick={() => seleccionarModulo(item.id)}
                        className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${modulo === item.id ? "bg-[#131E5C] text-white" : "text-slate-600 hover:bg-blue-50"}`}>
                        {item.nombre}
                    </button>
                ))}
            </nav>

            <section className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-[#131E5C]"><Filter size={16} /> Filtros</div>
                <label className="flex min-w-36 flex-1 flex-col gap-1 text-[11px] font-bold text-slate-500 sm:max-w-60">
                    Concesionaria
                    <select value={agencia} onChange={(e) => cambiarFiltro(setAgencia, e.target.value)}
                        className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700">
                        <option value="">Todas las concesionarias</option>
                        {opcionesAgencias.map((item) => <option key={item} value={item}>{item == 2923 ? "VW Cordoba" : item == 2924 ? "VW Orizaba" : item == 2927 ? "VW Tuxpan" : item == 2929 ? "VW Poza Rica" : item == 1905 ? "VW Tuxtepec" : item}</option>)}
                    </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-500">
                    Desde
                    <input type="date" value={fechaDesde} max={fechaHasta || undefined}
                        onChange={(e) => cambiarFiltro(setFechaDesde, e.target.value)}
                        className="h-10 rounded-lg border border-slate-200 px-3 text-xs text-slate-700" />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-bold text-slate-500">
                    Hasta
                    <input type="date" value={fechaHasta} min={fechaDesde || undefined}
                        onChange={(e) => cambiarFiltro(setFechaHasta, e.target.value)}
                        className="h-10 rounded-lg border border-slate-200 px-3 text-xs text-slate-700" />
                </label>
                <button type="button" onClick={() => { setAgencia(""); setFechaDesde(""); setFechaHasta(""); setPagina(1); }}
                    className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50">Limpiar filtros</button>
            </section>

            {errorResumen && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-bold text-red-700">{errorResumen}</p>}
            {cargandoResumen ? (
                <div className="flex min-h-64 items-center justify-center gap-3 rounded-2xl bg-white text-sm text-blue-700">
                    <Loader2 className="animate-spin" size={22} /> Consultando indicadores...
                </div>
            ) : resumen ? (
                <>
                    <div className="flex items-center gap-2 text-xs font-bold text-[#131E5C]">
                        <TrendingUp size={17} className="text-[#1474E6]" /> {resumen.titulo}
                        <span className="font-normal text-slate-400">{fechaDesde || "Inicio"} — {fechaHasta || "Actualidad"}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                        {resumen.indicadores.map((indicador) => <TarjetaIndicador key={indicador.etiqueta} indicador={indicador} />)}
                    </div>
                    <div className="grid gap-3 xl:grid-cols-2">
                        <TarjetaGrafica titulo="Evolución mensual" descripcion="Cantidad de registros por mes de su fecha correspondiente">
                            <Tendencia datos={resumen.tendencia} general={esGeneral} />
                        </TarjetaGrafica>
                        <TarjetaGrafica titulo="Comparativo por concesionaria" descripcion="Número de registros, no importes monetarios">
                            <PorAgencia datos={resumen.agencias} general={esGeneral} />
                        </TarjetaGrafica>
                        {tieneDinero && (
                            <TarjetaGrafica titulo={esGeneral || modulo === "facturas" ? "Facturación mensual (MXN)" : "Montos mensuales (MXN)"}
                                descripcion={modulo === "procesos" ? "Importes de oportunidades, no ventas" : modulo === "procesos-detalle" ? "Montos a financiar, no ventas" : modulo === "entregas" ? "Valor de entregas; no se suma a facturación" : "Suma de total de facturas"}>
                                <MontosPorMes datos={resumen.tendencia} general={esGeneral} />
                            </TarjetaGrafica>
                        )}
                        {resumen.desgloses.map((grupo) => (
                            <TarjetaGrafica key={grupo.titulo} titulo={grupo.titulo} descripcion="Principales categorías por cantidad">
                                <Desglose datos={grupo.datos} />
                            </TarjetaGrafica>
                        ))}
                    </div>
                    <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-xs text-slate-600">
                        <Activity size={16} className="shrink-0 text-[#1474E6]" /> {resumen.nota}
                    </div>
                </>
            ) : null}

            <TablaRegistros tabla={tabla} cargando={cargandoTabla} error={errorTabla}
                pagina={pagina} onPagina={setPagina} buscar={buscar} onBuscar={setBuscar}
                onBuscarSubmit={buscarRegistros} />
        </div>
    );
}
