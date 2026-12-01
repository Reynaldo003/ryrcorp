// src/pages/SalesForce/SalesForceBI.jsx
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
    Activity, ArrowLeft, ArrowRight, BarChart3, Building2, Car,
    ChevronDown, ChevronRight, Eraser, Funnel, ImageDown, Loader2,
    RefreshCw, Search, Table2, X,
} from "lucide-react";
import {
    Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import html2canvas from "html2canvas-pro";
import { apiSalesforceBI } from "../../lib/apiSalesforce";

/* ==================== CATÁLOGOS Y CONSTANTES ==================== */

const GRUPOS_CANAL = [
    { id: "", label: "Todos" },
    { id: "Digital", label: "Digital" },
    { id: "Piso", label: "Piso" },
    { id: "Tradicional", label: "Tradicional" },
];

const SUBCANALES_TRADICIONAL = [
    { id: "Cambaceo", label: "Cambaceo" },
    { id: "Cartera", label: "Cartera" },
    { id: "Recomendación", label: "Recomendación" },
];

const CONFIG_CRUCE_ACTIVIDADES = {
    prospectos: {
        moduloActividades: "actividades-prospectos",
        obtenerId: (reg) => reg.id_prospecto,
        etiquetaSingular: "prospecto",
    },
    procesos: {
        moduloActividades: "actividades-procesos",
        obtenerId: (reg) => reg.id_proceso_comercial,
        etiquetaSingular: "proceso comercial",
    },
};

const MESES_CORTOS = [
    "ENE", "FEB", "MAR", "ABR", "MAY", "JUN",
    "JUL", "AGO", "SEP", "OCT", "NOV", "DIC",
];

const AGENCIAS_MAP = {
    "2923": "VW Córdoba",
    "2924": "VW Orizaba",
    "2927": "VW Tuxpan",
    "2929": "VW Poza Rica",
    "1905": "VW Tuxtepec",
};

const COLORES_FUNNEL = [
    "#001E50", // 1. LEADS
    "#0A3478", // 2. DESCALIFICADOS
    "#1452B0", // 3. ABIERTOS
    "#2574EA", // 4. CALIFICADOS
];

const COLORES_BARRAS_CANAL = [
    "#001E50",
    "#1677FF",
    "#0D9488",
    "#2563EB",
    "#E89526",
    "#3B82F6",
    "#0284C7",
    "#64748B",
];

const TOOLTIP_STYLE = {
    border: "1px solid #E4E7F0",
    borderRadius: 12,
    boxShadow: "0 12px 30px rgba(0,30,80,.12)",
    fontSize: 12,
};

/* ==================== UTILIDADES ==================== */

function normalizarTexto(str) {
    return String(str ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function nombreAgencia(valor) {
    if (valor === null || valor === undefined || valor === "") return "—";
    const clave = String(valor).trim();
    return AGENCIAS_MAP[clave] || clave;
}

function formatoValor(valor, formato = "numero") {
    const numero = Number(valor || 0);
    if (formato === "moneda") {
        return new Intl.NumberFormat("es-MX", {
            style: "currency",
            currency: "MXN",
            maximumFractionDigits: 0,
        }).format(numero);
    }
    if (formato === "porcentaje") return `${numero.toFixed(1)}%`;
    if (formato === "decimal") {
        return numero.toLocaleString("es-MX", { maximumFractionDigits: 1 });
    }
    return numero.toLocaleString("es-MX", { maximumFractionDigits: 0 });
}

function fechaInput(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function obtenerRangoMes(mes, anio) {
    const anioN = Number(anio) || new Date().getFullYear();
    const mesN = Number(mes);
    if (mesN < 1 || mesN > 12) return { fecha_desde: "", fecha_hasta: "" };
    const desde = new Date(anioN, mesN - 1, 1);
    const hasta = new Date(anioN, mesN, 0);
    return { fecha_desde: fechaInput(desde), fecha_hasta: fechaInput(hasta) };
}

function mostrarCelda(valor, campo) {
    if (valor === null || valor === undefined || valor === "") return "—";
    if (typeof valor === "boolean") return valor ? "Sí" : "No";
    if (["total", "importe", "monto_financiar"].includes(campo)) {
        return formatoValor(valor, "moneda");
    }
    return ["numero_concesionaria", "proceso__numero_concesionaria"].includes(campo)
        ? nombreAgencia(valor) : String(valor);
}

function extraerListaRespuesta(resp) {
    if (Array.isArray(resp)) return resp;
    if (Array.isArray(resp?.registros)) return resp.registros;
    if (Array.isArray(resp?.results)) return resp.results;
    if (Array.isArray(resp?.data)) return resp.data;
    if (Array.isArray(resp?.items)) return resp.items;
    return [];
}

/* ==================== KPI HERO CARD CONSOLIDADO GENERAL ==================== */

function HeroCardConsolidado({
    nombreModulo,
    etiquetaPeriodo,
    grupoCanalActivo,
    onLimpiarGrupoCanal,
    indicadores,
    opcionesAgencias,
    agenciaActiva,
    onSeleccionarAgencia,
    cargandoResumen,
}) {
    const indPrincipal = indicadores[0] || { etiqueta: "TOTAL", valor: null };
    const secundarios = indicadores.slice(1);

    const indCalificados = indicadores.find((i) =>
        ["calificados", "prospectos calificados"].includes(normalizarTexto(i?.etiqueta))
    );
    const totalGlobal = Number(indPrincipal.valor || 0);
    const totalCalificadosGlobal = Number(indCalificados?.valor || 0);
    const efectividadGlobal =
        totalGlobal > 0 ? (totalCalificadosGlobal / totalGlobal) * 100 : 0;

    return (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="relative flex min-h-[145px] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#001E50] via-[#0A2558] to-[#1677FF] p-4 text-white lg:col-span-3">
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,255,255,0.18),transparent_60%)]" />
                    <Car className="pointer-events-none absolute -bottom-4 -right-4 h-32 w-32 -rotate-12 text-white/10" />

                    <div className="relative flex flex-wrap items-center justify-between gap-1.5">
                        <span className="rounded-full bg-black/35 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur-sm">
                            Consolidado General
                        </span>
                        <span className="rounded-full border border-sky-300/30 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                            {etiquetaPeriodo}
                        </span>
                    </div>

                    <div className="relative mt-4 flex items-center gap-2 text-xs font-extrabold tracking-tight text-white">
                        <Building2 className="h-4 w-4 text-sky-300" />
                        <span>VW Automotriz R&R · CRM</span>
                    </div>
                </div>

                <div className="flex flex-col justify-between p-5 lg:col-span-9">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    MÉTRICA GLOBAL
                                </span>
                                <span className="rounded-md border border-emerald-200/70 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                    PostgreSQL en vivo
                                </span>
                                {grupoCanalActivo && (
                                    <button
                                        type="button"
                                        onClick={onLimpiarGrupoCanal}
                                        className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-[#1677FF] hover:bg-blue-100"
                                    >
                                        Canal: {grupoCanalActivo} <X className="h-2.5 w-2.5" />
                                    </button>
                                )}
                            </div>
                            <h2 className="mt-0.5 text-xl font-black tracking-tight text-[#001E50]">
                                Resumen Ejecutivo · {nombreModulo}
                            </h2>
                        </div>

                        <div className="text-right">
                            <div className="text-3xl font-black leading-none tracking-tight text-[#001E50]">
                                {cargandoResumen || indPrincipal.valor === null ? "—" : formatoValor(totalGlobal, indPrincipal.formato)}
                            </div>
                            <div className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                                {indPrincipal.etiqueta}
                            </div>
                        </div>
                    </div>

                    {cargandoResumen ? (
                        <div className="mt-4 flex h-16 items-center gap-2 text-xs font-bold text-[#001E50]">
                            <Loader2 className="h-4 w-4 animate-spin text-[#1677FF]" />
                            Calculando indicadores desde PostgreSQL...
                        </div>
                    ) : (
                        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                            {secundarios.map((ind, idx) => (
                                <div
                                    key={`${ind.etiqueta}-${idx}`}
                                    className="flex flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2.5 text-center"
                                >
                                    <span className="line-clamp-1 text-[10px] font-bold text-slate-500">
                                        {ind.etiqueta}
                                    </span>
                                    <span className="mt-1 text-base font-black text-[#001E50]">
                                        {formatoValor(ind.valor, ind.formato)}
                                    </span>
                                </div>
                            ))}

                            {indCalificados && <div className="col-span-2 flex flex-col justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 sm:col-span-1">
                                <div className="flex items-center justify-between text-[10px] font-bold">
                                    <span className="text-slate-600">Efectividad</span>
                                    <span className="font-black text-[#001E50]">
                                        {efectividadGlobal.toFixed(1)}%
                                    </span>
                                </div>
                                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                                    <div
                                        className="h-full rounded-full bg-[#001E50] transition-all duration-500"
                                        style={{ width: `${Math.min(100, efectividadGlobal)}%` }}
                                    />
                                </div>
                            </div>}
                        </div>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/90 px-5 py-2.5">
                <span className="mr-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Concesionarios:
                </span>
                {["Todos", ...opcionesAgencias].map((item) => {
                    const activa =
                        item === "Todos"
                            ? !agenciaActiva
                            : String(agenciaActiva) === String(item);
                    return (
                        <button
                            key={item}
                            type="button"
                            onClick={() =>
                                onSeleccionarAgencia(item === "Todos" ? "" : String(item))
                            }
                            className={`inline-flex items-center justify-center rounded-full px-3.5 py-1 text-[11px] font-bold transition-all ${activa
                                ? "bg-[#001E50] text-white shadow-sm"
                                : "border border-slate-200 bg-white text-slate-600 hover:border-[#001E50] hover:text-[#001E50]"
                                }`}
                        >
                            {item === "Todos" ? "Todas las agencias" : nombreAgencia(item)}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/* ==================== GRÁFICA DE BARRAS CON FILTRO DE GRUPO DE CANAL ==================== */

function GraficaBarrasCanal({
    datosDetallados,
    datos3Grupos,
    conteoGrupos,
    grupoCanalSeleccionado,
    onSeleccionarGrupoCanal,
    cargando,
    onExportar,
    exportando,
}) {
    const [vista, setVista] = useState("detallado"); // "detallado" | "grupos"
    const datosActivos = vista === "grupos" ? datos3Grupos : datosDetallados;

    const mostrarSubcanalesTradicional =
        grupoCanalSeleccionado === "Tradicional" ||
        ["Cambaceo", "Cartera", "Recomendación"].includes(grupoCanalSeleccionado);

    return (
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full bg-[#001E50] px-3.5 py-1 text-xs font-bold text-white">
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>Prospectos por Canal</span>
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-slate-400">
                            Detalle filtrado; los 3 grupos conservan el total del periodo, agencia y tipo de registro.
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                            <button
                                type="button"
                                onClick={() => setVista("detallado")}
                                className={`rounded-md px-2 py-1 transition ${vista === "detallado"
                                    ? "bg-[#001E50] text-white"
                                    : "text-slate-600 hover:text-[#001E50]"
                                    }`}
                            >
                                Detalle
                            </button>
                            <button
                                type="button"
                                onClick={() => setVista("grupos")}
                                className={`rounded-md px-2 py-1 transition ${vista === "grupos"
                                    ? "bg-[#1677FF] text-white"
                                    : "text-slate-600 hover:text-[#001E50]"
                                    }`}
                            >
                                3 Grupos
                            </button>
                        </div>

                        <button
                            type="button"
                            disabled={exportando}
                            onClick={onExportar}
                            title="Descargar gráfica como PNG"
                            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-[#001E50] transition hover:bg-slate-100 disabled:opacity-50"
                        >
                            <ImageDown className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>

                {/* BARRA DE FILTRO DIRECTO DE GRUPO DE CANAL */}
                <div className="mb-4 space-y-1.5">
                    <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                        {GRUPOS_CANAL.map((gc) => {
                            const activo =
                                grupoCanalSeleccionado === gc.id ||
                                (gc.id === "Tradicional" &&
                                    ["Cambaceo", "Cartera", "Recomendación"].includes(
                                        grupoCanalSeleccionado
                                    ));
                            const totalGrupo = gc.id ? conteoGrupos[gc.id] || 0 : null;

                            return (
                                <button
                                    key={gc.label}
                                    type="button"
                                    onClick={() =>
                                        onSeleccionarGrupoCanal(
                                            grupoCanalSeleccionado === gc.id && gc.id !== "" ? "" : gc.id
                                        )
                                    }
                                    className={`flex flex-col items-center justify-center rounded-lg px-1 py-1 text-[11px] font-extrabold transition-all ${activo
                                        ? "bg-[#1677FF] text-white shadow-sm"
                                        : "text-slate-700 hover:bg-white hover:text-[#001E50]"
                                        }`}
                                >
                                    <span>{gc.label}</span>
                                    {totalGrupo !== null && (
                                        <span
                                            className={`text-[9px] font-bold ${activo ? "text-sky-100" : "text-slate-400"
                                                }`}
                                        >
                                            {totalGrupo.toLocaleString("es-MX")}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {mostrarSubcanalesTradicional && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                                Subcanal:
                            </span>
                            {SUBCANALES_TRADICIONAL.map((sub) => {
                                const activo = grupoCanalSeleccionado === sub.id;
                                const countSub = conteoGrupos[sub.id] || 0;
                                return (
                                    <button
                                        key={sub.id}
                                        type="button"
                                        onClick={() =>
                                            onSeleccionarGrupoCanal(activo ? "Tradicional" : sub.id)
                                        }
                                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${activo
                                            ? "bg-[#001E50] text-white shadow-sm"
                                            : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-[#001E50] hover:text-[#001E50]"
                                            }`}
                                    >
                                        {sub.label} ({countSub.toLocaleString("es-MX")})
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {cargando && !datosActivos.length ? (
                    <div className="flex h-[240px] items-center justify-center gap-2 text-xs font-bold text-[#001E50]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#1677FF]" />
                        Consultando canales en PostgreSQL...
                    </div>
                ) : !datosActivos.length ? (
                    <div className="flex h-[240px] items-center justify-center text-xs font-medium text-slate-400">
                        Sin datos en la columna Canal para este filtro.
                    </div>
                ) : (
                    <div className="h-[250px] w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={datosActivos}
                                layout="vertical"
                                margin={{ top: 5, right: 24, bottom: 5, left: 8 }}
                            >
                                <CartesianGrid
                                    stroke="#E4E7F0"
                                    strokeDasharray="3 3"
                                    horizontal={false}
                                />
                                <XAxis
                                    type="number"
                                    allowDecimals={false}
                                    tick={{ fontSize: 11, fill: "#64748B" }}
                                />
                                <YAxis
                                    dataKey="nombre"
                                    type="category"
                                    width={150}
                                    tick={{ fontSize: 11, fontWeight: 700, fill: "#1A1F3C" }}
                                    tickFormatter={(v) =>
                                        String(v).length > 23 ? `${String(v).slice(0, 22)}…` : v
                                    }
                                />
                                <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(valor) => [
                                        `${formatoValor(valor)} prospectos`,
                                        "Cantidad",
                                    ]}
                                />
                                <Bar
                                    dataKey="total"
                                    name="Prospectos"
                                    radius={[0, 6, 6, 0]}
                                    maxBarSize={26}
                                >
                                    {datosActivos.map((entry, index) => (
                                        <Cell
                                            key={`bar-${entry.nombre}-${index}`}
                                            fill={
                                                COLORES_BARRAS_CANAL[index % COLORES_BARRAS_CANAL.length]
                                            }
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>
        </section>
    );
}

/* ==================== GRÁFICA DE BARRAS POR TIPO DE REGISTRO ==================== */

function GraficaBarrasTipoRegistro({
    datos,
    modulo,
    tipoRegistroSeleccionado,
    onSeleccionarTipoRegistro,
    onExportar,
    exportando,
}) {
    const etiquetaModulo = modulo === "prospectos" ? "prospectos" : "procesos comerciales";

    function seleccionarTipo(valor) {
        if (!valor) return;
        onSeleccionarTipoRegistro(
            tipoRegistroSeleccionado === valor ? "" : valor
        );
    }

    return (
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full bg-[#001E50] px-3.5 py-1 text-xs font-bold text-white">
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>{modulo === "prospectos" ? "Prospectos" : "Procesos comerciales"} por tipo de registro</span>
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-slate-400">
                            Distribución por periodo, concesionaria{modulo === "prospectos" ? " y canal" : ""}. Selecciona una barra para filtrar.
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                        {tipoRegistroSeleccionado && (
                            <button
                                type="button"
                                onClick={() => onSeleccionarTipoRegistro("")}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] font-bold text-slate-600 transition hover:bg-slate-100"
                            >
                                Quitar filtro
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={exportando || !datos.length}
                            onClick={onExportar}
                            title="Descargar gráfica como PNG"
                            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-[#001E50] transition hover:bg-slate-100 disabled:opacity-50"
                        >
                            <ImageDown className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>

                {tipoRegistroSeleccionado && (
                    <div className="mb-3 flex flex-wrap items-center gap-2 text-[10px] font-bold text-slate-500">
                        <span>Filtro activo:</span>
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[#1677FF]">
                            {tipoRegistroSeleccionado}
                        </span>
                    </div>
                )}

                {!datos.length ? (
                    <div className="flex h-[260px] items-center justify-center text-xs font-medium text-slate-400">
                        Sin datos de tipo de registro para los filtros seleccionados.
                    </div>
                ) : (
                    <div className="h-[280px] w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={datos}
                                layout="vertical"
                                margin={{ top: 5, right: 24, bottom: 5, left: 8 }}
                            >
                                <CartesianGrid
                                    stroke="#E4E7F0"
                                    strokeDasharray="3 3"
                                    horizontal={false}
                                />
                                <XAxis
                                    type="number"
                                    allowDecimals={false}
                                    tick={{ fontSize: 11, fill: "#64748B" }}
                                />
                                <YAxis
                                    dataKey="nombre"
                                    type="category"
                                    width={235}
                                    tick={{ fontSize: 10, fontWeight: 700, fill: "#1A1F3C" }}
                                    tickFormatter={(valor) =>
                                        String(valor).length > 34
                                            ? `${String(valor).slice(0, 33)}…`
                                            : valor
                                    }
                                />
                                <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(valor) => [
                                        `${formatoValor(valor)} ${etiquetaModulo}`,
                                        "Cantidad",
                                    ]}
                                />
                                <Bar
                                    dataKey="total"
                                    name={modulo === "prospectos" ? "Prospectos" : "Procesos"}
                                    radius={[0, 6, 6, 0]}
                                    maxBarSize={26}
                                    cursor="pointer"
                                    onClick={(entrada) => {
                                        const valor = entrada?.payload?.valor ?? entrada?.valor;
                                        seleccionarTipo(valor);
                                    }}
                                >
                                    {datos.map((entrada, index) => {
                                        const seleccionado =
                                            Boolean(tipoRegistroSeleccionado) &&
                                            entrada.valor === tipoRegistroSeleccionado;
                                        return (
                                            <Cell
                                                key={`tipo-${entrada.nombre}-${index}`}
                                                fill={
                                                    seleccionado
                                                        ? "#001E50"
                                                        : COLORES_BARRAS_CANAL[index % COLORES_BARRAS_CANAL.length]
                                                }
                                                opacity={
                                                    tipoRegistroSeleccionado && !seleccionado
                                                        ? 0.45
                                                        : 1
                                                }
                                            />
                                        );
                                    })}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>
        </section>
    );
}

/* ==================== COMPONENTE VISUAL DEL FUNNEL DE PROSPECTOS ==================== */

function FunnelProspectosCRM({
    resumen,
    onExportar,
    exportando,
}) {
    const etapas = useMemo(() => {
        const totalLeads = Number(resumen?.funnel?.leads || 0);
        const descalificados = Number(resumen?.funnel?.descalificados || 0);
        const abiertos = Number(resumen?.funnel?.abiertos || 0);
        const calificados = Number(resumen?.funnel?.calificados || 0);

        if (totalLeads === 0) return [];

        const niveles = [
            {
                clave: "leads",
                titulo: "LEADS",
                valor: totalLeads,
                subtitulo: "Etapa inicial · Sumatoria total",
            },
            {
                clave: "descalificados",
                titulo: "DESCALIFICADOS",
                valor: descalificados,
                subtitulo: null,
            },
            {
                clave: "abiertos",
                titulo: "ABIERTOS / OTROS",
                valor: abiertos,
                subtitulo: null,
            },
            {
                clave: "calificados",
                titulo: "CALIFICADOS",
                valor: calificados,
                subtitulo: null,
            },
        ];

        const maxInset = 24;
        const paso = maxInset / niveles.length;

        return niveles.map((nivel, idx) => {
            const pctDelTotal = totalLeads > 0 ? (nivel.valor / totalLeads) * 100 : 0;

            let textoComparativo = nivel.subtitulo;
            if (!textoComparativo && idx > 0) {
                textoComparativo = "Respecto al total de leads";
            }

            return {
                ...nivel,
                color: COLORES_FUNNEL[idx % COLORES_FUNNEL.length],
                pctDelTotal,
                textoComparativo,
                topInset: idx * paso,
                bottomInset: (idx + 1) * paso,
            };
        });
    }, [resumen]);

    if (!etapas.length || etapas[0].valor === 0) {
        return (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex h-64 items-center justify-center text-xs font-medium text-slate-400">
                    Sin datos de prospección para construir el funnel en el periodo o canal seleccionado.
                </div>
            </section>
        );
    }

    return (
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#001E50] px-3.5 py-1 text-xs font-bold text-white">
                        <Funnel className="h-3.5 w-3.5" />
                        <span>Distribución de estados · Prospectos</span>
                    </div>
                    <p className="mt-1 text-[11px] font-medium text-slate-400">
                        Fracción de cada etapa respecto a la sumatoria total de Leads
                    </p>
                </div>

                <button
                    type="button"
                    disabled={exportando}
                    onClick={onExportar}
                    title="Descargar funnel como imagen PNG"
                    className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-[#001E50] transition hover:bg-slate-100 disabled:opacity-50"
                >
                    <ImageDown className="h-3.5 w-3.5" />
                </button>
            </div>

            <div className="my-auto py-1">
                <div className="flex flex-col divide-y divide-white/15">
                    {etapas.map((etapa, idx) => {
                        const clipPath = `polygon(${etapa.topInset}% 0%, ${100 - etapa.topInset
                            }% 0%, ${100 - etapa.bottomInset}% 100%, ${etapa.bottomInset}% 100%)`;

                        const anchoContenido = 100 - etapa.bottomInset * 2 - 6;

                        return (
                            <div
                                key={etapa.clave}
                                className="relative flex h-[74px] w-full items-center justify-center transition-all duration-300 hover:brightness-110"
                            >
                                <div
                                    style={{ clipPath, backgroundColor: etapa.color }}
                                    className="absolute inset-0"
                                />

                                <div
                                    style={{ width: `${anchoContenido}%` }}
                                    className="relative z-10 flex items-center justify-between gap-3 text-white"
                                >
                                    <div className="min-w-0">
                                        <div className="truncate text-xs font-black uppercase tracking-wider sm:text-sm">
                                            {etapa.titulo}
                                        </div>
                                        <div className="truncate text-[10px] font-medium text-sky-100/85">
                                            {etapa.textoComparativo}
                                        </div>
                                    </div>

                                    <div className="shrink-0 text-right">
                                        <div className="text-lg font-black leading-none tracking-tight sm:text-xl">
                                            {formatoValor(etapa.valor)}
                                        </div>
                                        <div className="mt-1 text-[10px] font-extrabold text-sky-200">
                                            {idx === 0 ? "100%" : `${etapa.pctDelTotal.toFixed(1)}%`}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

/* ==================== COMPONENTE PRINCIPAL ==================== */

export default function SalesForceBI({ modulo, nombreModuloActivo, filtros, setFiltros }) {
    const hoy = useMemo(() => new Date(), []);
    const anioActual = hoy.getFullYear();
    const mesActual = hoy.getMonth();
    const anios = useMemo(
        () => Array.from({ length: 5 }, (_, i) => anioActual - i),
        [anioActual]
    );

    // Los filtros compartidos se conservan al cambiar de módulo.
    const { agencia, anioSel, mesSel, fechaDesde, fechaHasta } = filtros;
    const [grupoCanal, setGrupoCanal] = useState("");

    function actualizarFiltros(cambios) {
        setFiltros((prev) => ({ ...prev, ...cambios }));
        setPagina(1);
    }

    // Estados de datos
    const [tipoRegistro, setTipoRegistro] = useState("");
    const [opcionesTiposRegistro, setOpcionesTiposRegistro] = useState([]);
    const soportaTipoRegistro = ["prospectos", "procesos"].includes(modulo);
    const [opcionesAgencias, setOpcionesAgencias] = useState([]);
    const [resumen, setResumen] = useState(null);
    const [resumenActividades, setResumenActividades] = useState(null);
    const [tabla, setTabla] = useState(null);

    const [cargandoResumen, setCargandoResumen] = useState(true);
    const [cargandoTabla, setCargandoTabla] = useState(true);
    const [errorResumen, setErrorResumen] = useState("");
    const [errorTabla, setErrorTabla] = useState("");
    const [errorActividadesResumen, setErrorActividadesResumen] = useState("");

    // Paginación, búsqueda y desplegable de tareas
    const [pagina, setPagina] = useState(1);
    const [buscar, setBuscar] = useState("");
    const [busquedaAplicada, setBusquedaAplicada] = useState("");
    const [recarga, setRecarga] = useState(0);
    const [filasExpandidas, setFilasExpandidas] = useState({});
    const [actividadesCache, setActividadesCache] = useState({});

    const funnelRef = useRef(null);
    const canalBarRef = useRef(null);
    const tipoRegistroBarRef = useRef(null);
    const [exportandoKey, setExportandoKey] = useState(null);

    const filtrosBackend = {
        modulo,
        agencia,
        fecha_desde: fechaDesde,
        fecha_hasta: fechaHasta,
        grupo_canal: grupoCanal,
        tipo_registro: soportaTipoRegistro ? tipoRegistro : "",
    };

    const fechasInvalidas = Boolean(fechaDesde && fechaHasta && fechaDesde > fechaHasta);
    const configCruce = CONFIG_CRUCE_ACTIVIDADES[modulo] || null;
    const soportaActividades = Boolean(configCruce);
    const hayFiltroCanal = Boolean(grupoCanal);
    const hayFiltros = Boolean(
        agencia ||
        hayFiltroCanal ||
        (soportaTipoRegistro && Boolean(tipoRegistro)) ||
        fechaDesde !== `${anioActual}-01-01` ||
        fechaHasta !== `${anioActual}-12-31` ||
        busquedaAplicada
    );

    /* 1. Consulta del Panel Principal (KPIs directos desde PostgreSQL) */
    useEffect(() => {
        let activo = true;
        setCargandoResumen(true);
        setErrorResumen("");
        setErrorActividadesResumen("");
        setResumen(null);
        setResumenActividades(null);

        if (fechasInvalidas) {
            setCargandoResumen(false);
            setErrorResumen("La fecha inicial no puede ser posterior a la final.");
            return;
        }

        const peticiones = [apiSalesforceBI.resumen({ ...filtrosBackend, ligero: "1" })];
        if (configCruce) {
            peticiones.push(
                apiSalesforceBI
                    .resumen({ ...filtrosBackend, modulo: configCruce.moduloActividades, ligero: "1" })
                    .catch((error) => {
                        if (activo) setErrorActividadesResumen(error.message || "No se pudieron consultar los indicadores de actividades.");
                        return null;
                    })
            );
        }

        Promise.all(peticiones)
            .then(([datos, datosAct]) => {
                if (!activo) return;
                setResumen(datos);
                setResumenActividades(datosAct || null);
                setOpcionesAgencias(datos?.opciones_agencias || []);
                setOpcionesTiposRegistro(Array.isArray(datos?.opciones_tipos_registro)
                    ? datos.opciones_tipos_registro : []);
            })
            .catch((error) => {
                if (activo) {
                    setErrorResumen(error.message || "No se pudo consultar el resumen.");
                }
            })
            .finally(() => {
                if (activo) setCargandoResumen(false);
            });

        return () => {
            activo = false;
        };
    }, [modulo, agencia, fechaDesde, fechaHasta, grupoCanal, tipoRegistro, recarga]);

    /* 2. Consulta paginada de la lista de registros */
    useEffect(() => {
        let activo = true;
        setCargandoTabla(true);
        setErrorTabla("");
        setTabla(null);
        setFilasExpandidas({});

        if (fechasInvalidas) {
            setCargandoTabla(false);
            return;
        }

        apiSalesforceBI
            .registros({
                ...filtrosBackend,
                pagina,
                tamano: 25,
                buscar: busquedaAplicada,
            })
            .then((datos) => {
                if (activo) {
                    setTabla(datos);
                }
            })
            .catch((error) => {
                if (activo) {
                    setErrorTabla(error.message || "No se pudieron consultar los registros.");
                }
            })
            .finally(() => {
                if (activo) setCargandoTabla(false);
            });

        return () => {
            activo = false;
        };
    }, [modulo, agencia, fechaDesde, fechaHasta, grupoCanal, tipoRegistro, pagina, busquedaAplicada, recarga]);

    const datosCanalDetallado = resumen?.canales?.detallado || [];
    const datosCanal3Grupos = resumen?.canales?.grupos || [];
    const conteoGruposCanal = resumen?.canales?.conteos || {};
    const datosTipoRegistro = resumen?.tipos_registro || [];

    // Consultar las actividades bajo demanda y por ID exacto, nunca por texto parcial.
    const versionActividades = useRef(0);

    async function cargarActividades(idCruce, paginaAct = 1) {
        if (!configCruce || !idCruce) return;
        const claveFila = String(idCruce);
        const version = versionActividades.current;
        setActividadesCache((prev) => ({
            ...prev,
            [claveFila]: { ...prev[claveFila], cargando: true, error: "" },
        }));
        try {
            const resp = await apiSalesforceBI.registros({
                modulo: configCruce.moduloActividades,
                id_relacion: claveFila,
                pagina: paginaAct,
                tamano: 25,
            });
            if (version !== versionActividades.current) return;
            setActividadesCache((prev) => ({
                ...prev,
                [claveFila]: {
                    cargando: false, cargado: true, error: "",
                    columnas: resp.columnas || [], registros: extraerListaRespuesta(resp),
                    total: resp.total || 0, pagina: resp.pagina || 1, paginas: resp.paginas || 1,
                },
            }));
        } catch (err) {
            if (version !== versionActividades.current) return;
            setActividadesCache((prev) => ({
                ...prev,
                [claveFila]: {
                    ...prev[claveFila], cargando: false, cargado: false,
                    error: err?.message || "No se pudieron cargar las actividades vinculadas."
                },
            }));
        }
    }

    function alternarActividades(registro, fallbackId) {
        if (!configCruce) return;
        const idCruce = configCruce.obtenerId(registro);
        const claveFila = String(idCruce || fallbackId);
        const expandida = Boolean(filasExpandidas[claveFila]);
        setFilasExpandidas((prev) => ({ ...prev, [claveFila]: !expandida }));
        if (!expandida && idCruce && !actividadesCache[claveFila]?.cargado && !actividadesCache[claveFila]?.cargando) {
            cargarActividades(idCruce);
        }
    }

    function actualizarDatos() {
        versionActividades.current += 1;
        setActividadesCache({});
        setRecarga((n) => n + 1);
    }

    async function exportarNodoPNG(ref, key, nombreArchivo) {
        if (!ref?.current) return;
        setExportandoKey(key);
        try {
            if (document.fonts?.ready) await document.fonts.ready;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const canvas = await html2canvas(ref.current, {
                scale: 1.6,
                useCORS: true,
                backgroundColor: "#ffffff",
                logging: false,
            });
            const enlace = document.createElement("a");
            enlace.download = `${nombreArchivo}_${new Date().toISOString().slice(0, 10)}.png`;
            enlace.href = canvas.toDataURL("image/png");
            enlace.click();
        } catch (err) {
            console.error("Error exportando imagen:", err);
        } finally {
            setExportandoKey(null);
        }
    }

    const indicadoresHero = [
        ...(resumen?.indicadores || []),
        ...(resumenActividades?.indicadores || []).slice(0, 2).map((ind) => ({
            ...ind, etiqueta: `${ind.etiqueta} (Act.)`,
        })),
    ];
    const columnasTabla = tabla?.columnas || [];
    const registrosTabla = extraerListaRespuesta(tabla);
    const totalRegistrosTabla = tabla?.total ?? 0;
    const paginasTotalesTabla = tabla?.paginas ?? 1;

    const etiquetaPeriodoActivo = useMemo(() => {
        if (fechaDesde && fechaHasta) {
            if (mesSel === null) return `TODO EL AÑO ${anioSel}`;
            if (typeof mesSel === "number") return `${MESES_CORTOS[mesSel]} ${anioSel}`;
            return `${fechaDesde} — ${fechaHasta}`;
        }
        if (fechaDesde) return `Desde ${fechaDesde}`;
        if (fechaHasta) return `Hasta ${fechaHasta}`;
        return "HISTÓRICO COMPLETO";
    }, [fechaDesde, fechaHasta, mesSel, anioSel]);

    function aplicarAgencia(nuevaAgencia) {
        actualizarFiltros({ agencia: nuevaAgencia });
    }

    function aplicarGrupoCanal(nuevoGrupo) {
        setGrupoCanal(nuevoGrupo);
        setPagina(1);
    }

    function aplicarTipoRegistro(nuevoTipo) {
        setTipoRegistro(nuevoTipo);
        setPagina(1);
    }

    function aplicarMes(mesIndex, anio = anioSel) {
        if (mesIndex === null) {
            actualizarFiltros({
                anioSel: anio, mesSel: null,
                fechaDesde: `${anio}-01-01`, fechaHasta: `${anio}-12-31`
            });
            return;
        }
        const rango = obtenerRangoMes(mesIndex + 1, anio);
        actualizarFiltros({
            anioSel: anio, mesSel: mesIndex,
            fechaDesde: rango.fecha_desde, fechaHasta: rango.fecha_hasta
        });
    }

    function aplicarAnio(nuevoAnioStr) {
        const anio = Number(nuevoAnioStr);
        const mes = typeof mesSel === "number" && !(anio === anioActual && mesSel > mesActual)
            ? mesSel : null;
        aplicarMes(mes, anio);
    }

    function limpiarFiltros() {
        actualizarFiltros({
            agencia: "", anioSel: anioActual, mesSel: null,
            fechaDesde: `${anioActual}-01-01`, fechaHasta: `${anioActual}-12-31`
        });
        setGrupoCanal("");
        setTipoRegistro("");
        setBuscar("");
        setBusquedaAplicada("");
    }

    function limpiarBusqueda() {
        setBuscar("");
        setBusquedaAplicada("");
        setPagina(1);
    }

    function buscarRegistros(evento) {
        evento.preventDefault();
        setPagina(1);
        setBusquedaAplicada(buscar.trim());
    }

    return (
        <div className="min-h-screen bg-[#F8FAFC] text-[#1A1F3C]">
            <main className="space-y-4 py-3 px-1 sm:px-2">
                {/* ENCABEZADO SUPERIOR */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-xl font-extrabold tracking-tight text-[#001E50]">
                            Inteligencia de Negocio · Salesforce CRM
                        </h1>
                        <p className="text-[11px] font-medium text-slate-500">
                            Indicadores calculados desde PostgreSQL · Fuente: archivos Salesforce importados
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={actualizarDatos}
                        disabled={cargandoResumen || cargandoTabla}
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-xl border border-[#001E50]/20 bg-white px-3.5 text-xs font-bold text-[#001E50] shadow-sm transition hover:bg-slate-100 disabled:opacity-50"
                    >
                        {cargandoResumen || cargandoTabla ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        Actualizar
                    </button>
                </div>

                {/* BARRA DE CONTROL DE FECHA */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                    <div className="flex w-full items-center gap-2 overflow-x-auto pb-1 md:w-auto md:pb-0 scrollbar-thin">
                        <div className="relative inline-block shrink-0">
                            <select
                                value={anioSel}
                                onChange={(e) => aplicarAnio(e.target.value)}
                                className="cursor-pointer appearance-none rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 pr-7 text-xs font-bold text-[#001E50] transition hover:bg-slate-200 focus:outline-none"
                            >
                                {anios.map((anio) => (
                                    <option key={anio} value={anio}>
                                        {anio}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-600" />
                        </div>

                        <div className="mx-1 h-4 w-[1px] shrink-0 bg-slate-200" />

                        <button
                            type="button"
                            onClick={() => aplicarMes(null)}
                            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${mesSel === null
                                ? "bg-[#001E50] text-white shadow"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                        >
                            Todo el año
                        </button>

                        <button type="button"
                            onClick={() => actualizarFiltros({ mesSel: "sin_filtro", fechaDesde: "", fechaHasta: "" })}
                            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold ${!fechaDesde && !fechaHasta ? "bg-[#001E50] text-white" : "bg-slate-100 text-slate-600"}`}>
                            Histórico
                        </button>
                        {MESES_CORTOS.map((mes, index) => {
                            const futuro = anioSel === anioActual && index > mesActual;
                            const activo = mesSel === index;
                            return (
                                <button
                                    key={mes}
                                    type="button"
                                    disabled={futuro}
                                    onClick={() => aplicarMes(index)}
                                    className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all ${activo
                                        ? "bg-[#001E50] text-white shadow"
                                        : futuro
                                            ? "cursor-not-allowed bg-slate-50 text-slate-300"
                                            : "text-slate-600 hover:bg-slate-100"
                                        }`}
                                >
                                    {mes}
                                </button>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                            <span>Desde:</span>
                            <input
                                type="date"
                                value={fechaDesde}
                                max={fechaHasta || undefined}
                                onChange={(e) => {
                                    actualizarFiltros({ mesSel: "sin_filtro", fechaDesde: e.target.value });
                                }}
                                className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-[#001E50] outline-none focus:border-[#1677FF]"
                            />
                            <span>Hasta:</span>
                            <input
                                type="date"
                                value={fechaHasta}
                                min={fechaDesde || undefined}
                                onChange={(e) => {
                                    actualizarFiltros({ mesSel: "sin_filtro", fechaHasta: e.target.value });
                                }}
                                className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-[#001E50] outline-none focus:border-[#1677FF]"
                            />
                        </div>

                        {soportaTipoRegistro && (
                            <label className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500">
                                Tipo de registro:
                                <select
                                    value={tipoRegistro}
                                    onChange={(e) => aplicarTipoRegistro(e.target.value)}
                                    className="h-8 max-w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-[#001E50] outline-none focus:border-[#1677FF] sm:max-w-[280px]"
                                >
                                    <option value="">Todos los tipos de registro</option>
                                    {Array.from(new Set([
                                        ...opcionesTiposRegistro,
                                        ...(tipoRegistro ? [tipoRegistro] : []),
                                    ])).map((tipo) => (
                                        <option key={tipo} value={tipo}>{tipo}</option>
                                    ))}
                                </select>
                            </label>
                        )}

                        {hayFiltros && (
                            <button
                                type="button"
                                onClick={limpiarFiltros}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-600 transition hover:bg-slate-100"
                            >
                                <Eraser className="h-3 w-3" /> Restablecer
                            </button>
                        )}
                    </div>
                </div>

                {errorResumen && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-bold text-red-700">
                        {errorResumen}
                    </div>
                )}

                {errorActividadesResumen && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
                        Indicadores de actividades no disponibles: {errorActividadesResumen}
                    </p>
                )}

                {/* KPI HERO CARD CONSOLIDADO GENERAL */}
                <HeroCardConsolidado
                    nombreModulo={nombreModuloActivo}
                    etiquetaPeriodo={etiquetaPeriodoActivo}
                    grupoCanalActivo={grupoCanal}
                    onLimpiarGrupoCanal={() => aplicarGrupoCanal("")}
                    indicadores={indicadoresHero}
                    opcionesAgencias={Array.from(new Set([...opcionesAgencias, ...(agencia ? [agencia] : [])]))}
                    agenciaActiva={agencia}
                    onSeleccionarAgencia={aplicarAgencia}
                    cargandoResumen={cargandoResumen}
                />

                {/* SECCIÓN DE GRÁFICAS DE PROSPECCIÓN: FUNNEL TRAPEZOIDAL + BARRAS CON FILTRO DE GRUPO DE CANAL */}
                {modulo === "prospectos" && !cargandoResumen && resumen && (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        <div ref={funnelRef} className="lg:col-span-6">
                            <FunnelProspectosCRM
                                resumen={resumen}
                                onExportar={() =>
                                    exportarNodoPNG(funnelRef, "funnel", "funnel_prospectos")
                                }
                                exportando={exportandoKey === "funnel"}
                            />
                        </div>

                        <div ref={canalBarRef} className="lg:col-span-6">
                            <GraficaBarrasCanal
                                datosDetallados={datosCanalDetallado}
                                datos3Grupos={datosCanal3Grupos}
                                conteoGrupos={conteoGruposCanal}
                                grupoCanalSeleccionado={grupoCanal}
                                onSeleccionarGrupoCanal={aplicarGrupoCanal}
                                cargando={cargandoResumen}
                                onExportar={() =>
                                    exportarNodoPNG(canalBarRef, "canal", "prospectos_por_canal")
                                }
                                exportando={exportandoKey === "canal"}
                            />
                        </div>
                    </div>
                )}

                {/* DISTRIBUCIÓN POR TIPO DE REGISTRO: PROSPECTOS Y PROCESOS */}
                {soportaTipoRegistro && !cargandoResumen && resumen && (
                    <div ref={tipoRegistroBarRef}>
                        <GraficaBarrasTipoRegistro
                            datos={datosTipoRegistro}
                            modulo={modulo}
                            tipoRegistroSeleccionado={tipoRegistro}
                            onSeleccionarTipoRegistro={aplicarTipoRegistro}
                            onExportar={() =>
                                exportarNodoPNG(
                                    tipoRegistroBarRef,
                                    "tipo-registro",
                                    `${modulo}_por_tipo_de_registro`
                                )
                            }
                            exportando={exportandoKey === "tipo-registro"}
                        />
                    </div>
                )}

                {/* LISTA DE PROSPECTOS / PROCESOS CON CRUCE DESPLEGABLE DE TAREAS */}
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 md:flex-row md:items-center">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="inline-flex items-center gap-2 rounded-full bg-[#001E50] px-3.5 py-1 text-xs font-bold text-white">
                                    <Table2 className="h-3.5 w-3.5" />
                                    <span>Lista · {modulo === "general" ? "Procesos comerciales" : nombreModuloActivo}</span>
                                </div>
                                {soportaActividades && (
                                    <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-[#001E50]">
                                        Haz clic en cualquier fila para desplegar sus tareas vinculadas
                                    </span>
                                )}
                            </div>
                            <p className="mt-1.5 text-xs font-medium text-slate-500">
                                {cargandoTabla || errorTabla || fechasInvalidas ? "—" : Number(totalRegistrosTabla || 0).toLocaleString("es-MX")}{" "}
                                registros encontrados{" "}
                                {hayFiltroCanal
                                    ? `(filtrados por canal: ${grupoCanal})`
                                    : "· Consulta paginada desde PostgreSQL"}
                                {soportaTipoRegistro && tipoRegistro && ` · Tipo: ${tipoRegistro}`}
                            </p>
                        </div>

                        <form onSubmit={buscarRegistros} className="flex w-full gap-2 md:w-80">
                            <div className="relative flex min-w-0 flex-1 items-center">
                                <Search
                                    size={14}
                                    className="pointer-events-none absolute left-3 text-slate-400"
                                />
                                <input
                                    value={buscar}
                                    onChange={(e) => setBuscar(e.target.value)}
                                    placeholder="Buscar por ID, nombre..."
                                    className="h-9 w-full rounded-xl border border-slate-200 pl-8 pr-7 text-xs font-medium text-[#001E50] outline-none transition focus:border-[#1677FF]"
                                />
                                {(buscar || busquedaAplicada) && (
                                    <button
                                        type="button"
                                        onClick={limpiarBusqueda}
                                        className="absolute right-2.5 text-slate-400 hover:text-red-500"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                            <button
                                type="submit"
                                className="h-9 rounded-xl bg-[#001E50] px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0A1340]"
                            >
                                Buscar
                            </button>
                        </form>
                    </div>

                    {errorTabla && (
                        <p className="border-b border-red-100 bg-red-50 px-5 py-3 text-xs font-bold text-red-700">
                            {errorTabla}
                        </p>
                    )}

                    <div className="min-h-[220px] overflow-x-auto">
                        <table className="min-w-full text-left text-[11px]">
                            <thead className="border-b border-slate-200 bg-slate-50 text-[#001E50]">
                                <tr>
                                    {soportaActividades && (
                                        <th className="w-10 px-3 py-3 text-center text-[10px] font-extrabold uppercase tracking-wider">
                                            Tareas
                                        </th>
                                    )}
                                    {columnasTabla.map((columna) => (
                                        <th
                                            key={columna.clave}
                                            className="whitespace-nowrap px-3.5 py-3 text-[10px] font-extrabold uppercase tracking-wider"
                                        >
                                            {columna.etiqueta}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {registrosTabla.map((registro, i) => {
                                    const rowKey = String(
                                        registro.id_prospecto ??
                                        registro.id_proceso_comercial ??
                                        registro.id_actividad ??
                                        registro.id_factura ??
                                        registro.proceso_id ??
                                        registro.id ??
                                        i
                                    );
                                    const idCruce = soportaActividades
                                        ? configCruce.obtenerId(registro)
                                        : null;
                                    const claveFila = String(idCruce || rowKey);
                                    const expandida =
                                        soportaActividades && Boolean(filasExpandidas[claveFila]);
                                    const estadoAct = actividadesCache[claveFila];

                                    return (
                                        <Fragment key={rowKey}>
                                            <tr
                                                onClick={() =>
                                                    soportaActividades && alternarActividades(registro, rowKey)
                                                }
                                                className={`transition ${soportaActividades ? "cursor-pointer" : ""
                                                    } ${expandida
                                                        ? "bg-sky-50/80 font-semibold"
                                                        : "hover:bg-slate-50/90"
                                                    }`}
                                            >
                                                {soportaActividades && (
                                                    <td className="px-3 py-3 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                alternarActividades(registro, rowKey);
                                                            }}
                                                            title="Desplegar tareas vinculadas"
                                                            className={`inline-flex h-6 w-6 items-center justify-center rounded-lg transition ${expandida
                                                                ? "bg-[#001E50] text-white shadow-sm"
                                                                : "bg-slate-100 text-[#001E50] hover:bg-[#1677FF] hover:text-white"
                                                                }`}
                                                        >
                                                            {expandida ? (
                                                                <ChevronDown className="h-3.5 w-3.5" />
                                                            ) : (
                                                                <ChevronRight className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                    </td>
                                                )}

                                                {columnasTabla.map((columna) => (
                                                    <td
                                                        key={columna.clave}
                                                        className="max-w-60 truncate whitespace-nowrap px-3.5 py-3 font-medium text-slate-700"
                                                        title={mostrarCelda(
                                                            registro[columna.clave],
                                                            columna.clave
                                                        )}
                                                    >
                                                        {mostrarCelda(registro[columna.clave], columna.clave)}
                                                    </td>
                                                ))}
                                            </tr>

                                            {/* DESPLEGABLE DE TAREAS / ACTIVIDADES VINCULADAS */}
                                            {expandida && (
                                                <tr className="bg-slate-50/90">
                                                    <td
                                                        colSpan={
                                                            columnasTabla.length +
                                                            (soportaActividades ? 1 : 0)
                                                        }
                                                        className="p-3 sm:px-6 sm:py-4"
                                                    >
                                                        <div className="overflow-hidden rounded-xl border border-[#001E50]/15 bg-white shadow-sm">
                                                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#001E50]/[0.03] px-4 py-2.5">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1677FF] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                                                                        <Activity className="h-3 w-3" />
                                                                        Tareas y actividades vinculadas
                                                                    </span>
                                                                    <span className="text-xs font-bold text-[#001E50]">
                                                                        ID {configCruce.etiquetaSingular}:{" "}
                                                                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-[#1677FF]">
                                                                            {idCruce || "Sin ID"}
                                                                        </code>
                                                                    </span>
                                                                </div>

                                                                {estadoAct?.cargado && (
                                                                    <span className="text-[11px] font-bold text-slate-500">
                                                                        {estadoAct.total}{" "}
                                                                        {estadoAct.total === 1
                                                                            ? "tarea encontrada"
                                                                            : "tareas encontradas"}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {estadoAct?.cargado && estadoAct.paginas > 1 && (
                                                                <div className="flex items-center justify-end gap-2 border-b border-slate-100 px-4 py-2 text-xs">
                                                                    <button type="button" disabled={estadoAct.cargando || estadoAct.pagina <= 1}
                                                                        onClick={() => cargarActividades(idCruce, estadoAct.pagina - 1)}
                                                                        className="rounded border px-2 py-1 disabled:opacity-40">Anterior</button>
                                                                    <span>{estadoAct.pagina} / {estadoAct.paginas}</span>
                                                                    <button type="button" disabled={estadoAct.cargando || estadoAct.pagina >= estadoAct.paginas}
                                                                        onClick={() => cargarActividades(idCruce, estadoAct.pagina + 1)}
                                                                        className="rounded border px-2 py-1 disabled:opacity-40">Siguiente</button>
                                                                </div>
                                                            )}
                                                            {!idCruce ? (
                                                                <p className="p-4 text-xs text-slate-400">
                                                                    Este registro no cuenta con un ID para cruzar tareas.
                                                                </p>
                                                            ) : estadoAct?.cargando ? (
                                                                <div className="flex items-center gap-2 p-4 text-xs font-bold text-[#001E50]">
                                                                    <Loader2 className="h-4 w-4 animate-spin text-[#1677FF]" />
                                                                    Buscando tareas asociadas al ID {idCruce}...
                                                                </div>
                                                            ) : estadoAct?.error ? (
                                                                <p className="p-4 text-xs font-bold text-red-600">
                                                                    {estadoAct.error}
                                                                </p>
                                                            ) : estadoAct?.registros?.length > 0 ? (
                                                                <div className="max-h-72 overflow-x-auto overflow-y-auto">
                                                                    <table className="min-w-full text-left text-[11px]">
                                                                        <thead className="border-b border-slate-200 bg-slate-100/80 text-[#001E50]">
                                                                            <tr>
                                                                                {estadoAct.columnas.map((colAct) => (
                                                                                    <th
                                                                                        key={colAct.clave}
                                                                                        className="whitespace-nowrap px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider"
                                                                                    >
                                                                                        {colAct.etiqueta}
                                                                                    </th>
                                                                                ))}
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-slate-100">
                                                                            {estadoAct.registros.map((act, idxAct) => (
                                                                                <tr
                                                                                    key={String(
                                                                                        act.id_actividad || act.id || idxAct
                                                                                    )}
                                                                                    className="hover:bg-sky-50/40"
                                                                                >
                                                                                    {estadoAct.columnas.map((colAct) => (
                                                                                        <td
                                                                                            key={colAct.clave}
                                                                                            className="max-w-56 truncate whitespace-nowrap px-3 py-2 text-slate-700"
                                                                                            title={mostrarCelda(
                                                                                                act[colAct.clave],
                                                                                                colAct.clave
                                                                                            )}
                                                                                        >
                                                                                            {mostrarCelda(
                                                                                                act[colAct.clave],
                                                                                                colAct.clave
                                                                                            )}
                                                                                        </td>
                                                                                    ))}
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            ) : (
                                                                <p className="p-4 text-xs font-medium text-slate-400">
                                                                    No se encontraron tareas registradas para este{" "}
                                                                    {configCruce.etiquetaSingular}.
                                                                </p>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}

                                {!cargandoTabla && !errorTabla && !fechasInvalidas && !registrosTabla.length && (
                                    <tr>
                                        <td
                                            colSpan={Math.max(
                                                1,
                                                columnasTabla.length +
                                                (soportaActividades ? 1 : 0)
                                            )}
                                            className="p-12 text-center text-xs text-slate-400"
                                        >
                                            No se encontraron registros para los filtros seleccionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        {cargandoTabla && (
                            <div className="flex items-center justify-center gap-2 p-8 text-xs font-bold text-[#001E50]">
                                <Loader2 className="animate-spin" size={16} /> Cargando registros...
                            </div>
                        )}
                    </div>

                    {/* PAGINACIÓN */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-xs text-slate-600">
                        <span className="font-medium">
                            Página{" "}
                            <strong className="text-[#001E50]">
                                {tabla?.pagina || pagina}
                            </strong>{" "}
                            de <strong className="text-[#001E50]">{paginasTotalesTabla}</strong> ·
                            máximo 25 registros por página
                        </span>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setPagina(Math.max(1, (tabla?.pagina || pagina) - 1))}
                                disabled={cargandoTabla || (tabla?.pagina || pagina) <= 1}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#001E50] shadow-sm transition hover:bg-slate-100 disabled:opacity-40"
                            >
                                <ArrowLeft size={14} /> Anterior
                            </button>
                            <button
                                type="button"
                                onClick={() => setPagina((tabla?.pagina || pagina) + 1)}
                                disabled={cargandoTabla || (tabla?.pagina || pagina) >= paginasTotalesTabla}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#001E50] shadow-sm transition hover:bg-slate-100 disabled:opacity-40"
                            >
                                Siguiente <ArrowRight size={14} />
                            </button>
                        </div>
                    </div>
                </section>
            </main>
        </div>
    );
}