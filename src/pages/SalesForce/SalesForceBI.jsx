// src/pages/SalesForce/SalesForceBI.jsx
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
    Activity, ArrowLeft, ArrowRight, BarChart3, Building2,
    ChevronDown, ChevronRight, Eraser, Funnel, Globe, ImageDown,
    Layers, Loader2, RefreshCw, Search, Store, Table2, UserCheck, Users, X,
} from "lucide-react";
import {
    Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import html2canvas from "html2canvas-pro";
import { apiSalesforceBI } from "../../lib/apiSalesforce";

/* ==================== CATÁLOGOS Y CONSTANTES ==================== */

const SUBMODULOS_PROSPECCION = [
    { id: "Piso", label: "Piso", Icon: Store },
    { id: "Digital", label: "Digital", Icon: Globe },
    { id: "Tradicional", label: "Tradicional", Icon: Users },
];

const CATEGORIAS_TIPO_REGISTRO = [
    "Autos Nuevos",
    "Autos Usados",
    "Flotillas",
];

const GRUPOS_CANAL = [
    { id: "", label: "Todos", Icon: Layers },
    { id: "Digital", label: "Digital", Icon: Globe },
    { id: "Piso", label: "Piso", Icon: Store },
    { id: "Tradicional", label: "Tradicional", Icon: Users },
];

const SUBCANALES_TRADICIONAL = [
    { id: "Cambaceo", label: "Cambaceo", Icon: UserCheck },
    { id: "Cartera", label: "Cartera", Icon: Building2 },
    { id: "Recomendación", label: "Recomendación", Icon: Users },
];

const CONFIG_CRUCE_ACTIVIDADES = {
    prospectos: {
        moduloActividades: "actividades-prospectos",
        obtenerId: (reg) => reg?.id_prospecto,
        etiquetaSingular: "prospecto",
    },
    procesos: {
        moduloActividades: "actividades-procesos",
        obtenerId: (reg) => reg?.id_proceso_comercial,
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
    "2927": "VW Poza Rica",
    "2929": "VW Tuxpan",
    "1905": "VW Tuxtepec",
};

const COLORES_FUNNEL = [
    "#001E50",
    "#0A3478",
    "#1452B0",
    "#2574EA",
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

/* ==================== UTILIDADES SEGURAS ==================== */

function textoError(err, fallback = "Ocurrió un error inesperado.") {
    if (!err) return "";
    if (typeof err === "string") return err;
    if (typeof err?.message === "string" && err.message.trim()) return err.message;
    if (typeof err?.error === "string" && err.error.trim()) return err.error;
    if (typeof err?.detail === "string" && err.detail.trim()) return err.detail;
    try {
        const serializado = JSON.stringify(err);
        if (serializado && serializado !== "{}") return serializado;
    } catch {
        // Ignorar errores de serialización
    }
    return fallback;
}

function textoSeguro(valor, fallback = "—") {
    if (valor === null || valor === undefined || valor === "") return fallback;
    if (typeof valor === "string" || typeof valor === "number" || typeof valor === "boolean") {
        return String(valor);
    }
    if (valor instanceof Error) {
        return valor.message || fallback;
    }
    if (typeof valor === "object") {
        if (typeof valor.message === "string" && valor.message.trim()) return valor.message;
        if (typeof valor.label === "string" && valor.label.trim()) return valor.label;
        if (typeof valor.nombre === "string" && valor.nombre.trim()) return valor.nombre;
        try {
            return JSON.stringify(valor);
        } catch {
            return fallback;
        }
    }
    return fallback;
}

function numeroSeguro(valor, fallback = 0) {
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : fallback;
    if (typeof valor === "string") {
        const limpio = valor.replace(/[^0-9.-]/g, "");
        const n = Number(limpio);
        return Number.isFinite(n) ? n : fallback;
    }
    return fallback;
}

function normalizarTexto(str) {
    return textoSeguro(str, "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

function unificarTipoRegistro(valorRaw) {
    const limpio = normalizarTexto(valorRaw);
    if (!limpio) return "";

    if (
        limpio === "flotillas vw" ||
        limpio === "flotillas" ||
        limpio.includes("flotilla")
    ) {
        return "Flotillas";
    }

    if (
        limpio === "autos usados vw" ||
        limpio === "vw usados vw" ||
        limpio === "autos usados vw digital" ||
        limpio.includes("usado") ||
        limpio.includes("seminuevo")
    ) {
        return "Autos Usados";
    }

    if (
        limpio === "autos nuevos vw" ||
        limpio === "autos nuevos vw digital o telefonico" ||
        limpio.includes("nuevo")
    ) {
        return "Autos Nuevos";
    }

    return "Autos Nuevos";
}

function obtenerCampoTipoRegistro(registro) {
    if (!registro || typeof registro !== "object") return "";
    const clavesPosibles = [
        "tipo_registro",
        "tipo de registro",
        "Tipo de Registro",
        "tipo_de_registro",
        "tipo_de_registro_de_prospecto",
        "tipo de registro de prospecto",
        "Tipo de registro de prospecto",
        "record_type",
        "recordType",
        "tipo",
        "categoria",
    ];
    for (const clave of clavesPosibles) {
        if (registro[clave] !== undefined && registro[clave] !== null && registro[clave] !== "") {
            return textoSeguro(registro[clave], "");
        }
    }
    const llaveDinamica = Object.keys(registro).find((k) => {
        const norm = normalizarTexto(k).replaceAll("_", " ");
        return (
            norm === "tipo de registro" ||
            norm === "tipo registro" ||
            norm === "record type" ||
            norm.includes("tipo de registro")
        );
    });
    return llaveDinamica ? textoSeguro(registro[llaveDinamica], "") : "";
}

function esColumnaComentario(clave) {
    const norm = normalizarTexto(clave).replaceAll("_", " ");
    return (
        norm === "comentarios" ||
        norm === "comentario" ||
        norm === "comments" ||
        norm === "comment" ||
        norm.includes("comentario") ||
        clave === "Unnamed: 35" ||
        clave === "Unnamed: 36"
    );
}

function obtenerCampoComentarios(actividad) {
    if (!actividad || typeof actividad !== "object") return "—";

    const posiblesCampos = [
        "comentarios",
        "Comentarios",
        "Unnamed: 35",
        "Unnamed: 36",
        "comentario",
        "Comentario",
        "comments",
        "comment",
    ];

    for (const campo of posiblesCampos) {
        if (
            actividad[campo] !== undefined &&
            actividad[campo] !== null &&
            String(actividad[campo]).trim() !== ""
        ) {
            return textoSeguro(actividad[campo], "—");
        }
    }

    const llaveDinamica = Object.keys(actividad).find((k) => esColumnaComentario(k));
    if (
        llaveDinamica &&
        actividad[llaveDinamica] !== undefined &&
        actividad[llaveDinamica] !== null &&
        String(actividad[llaveDinamica]).trim() !== ""
    ) {
        return textoSeguro(actividad[llaveDinamica], "—");
    }

    return "—";
}

function nombreAgencia(valor) {
    const texto = textoSeguro(valor, "");
    if (!texto) return "—";
    const clave = texto.trim();
    return AGENCIAS_MAP[clave] || clave;
}

function formatoValor(valor, formato = "numero") {
    const numero = numeroSeguro(valor, 0);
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
    const texto = textoSeguro(valor, "—");
    return ["numero_concesionaria", "proceso__numero_concesionaria"].includes(campo)
        ? nombreAgencia(texto)
        : texto;
}

function extraerListaRespuesta(resp) {
    if (Array.isArray(resp)) return resp;
    if (Array.isArray(resp?.registros)) return resp.registros;
    if (Array.isArray(resp?.results)) return resp.results;
    if (Array.isArray(resp?.data)) return resp.data;
    if (Array.isArray(resp?.items)) return resp.items;
    return [];
}

function extraerFuenteAsesores(resumenObj) {
    if (!resumenObj || typeof resumenObj !== "object") return [];
    const candidatos = [
        resumenObj.asesores_propietario,
        resumenObj.asesores_por_propietario,
        resumenObj.propietario_del_prospecto,
        resumenObj["propietario del prospecto"],
        resumenObj["Propietario del prospecto"],
        resumenObj.por_propietario_del_prospecto,
        resumenObj.por_propietario,
        resumenObj.propietarios,
        resumenObj.asesores,
        resumenObj.por_asesor,
        resumenObj.ranking_asesores,
        resumenObj.responsables,
        resumenObj.por_responsable,
        resumenObj.graficas?.asesores_propietario,
        resumenObj.graficas?.propietario_del_prospecto,
        resumenObj.graficas?.propietarios,
        resumenObj.graficas?.asesores,
        resumenObj.series?.asesores_propietario,
        resumenObj.series?.propietario_del_prospecto,
        resumenObj.series?.propietarios,
        resumenObj.series?.asesores,
    ];

    for (const cand of candidatos) {
        if (Array.isArray(cand) && cand.length > 0) return cand;
        if (Array.isArray(cand?.datos) && cand.datos.length > 0) return cand.datos;
        if (Array.isArray(cand?.items) && cand.items.length > 0) return cand.items;
        if (cand && typeof cand === "object" && !Array.isArray(cand)) {
            const entradas = Object.entries(cand).filter(
                ([, v]) => typeof v === "number" || (!Number.isNaN(Number(v)) && v !== "")
            );
            if (entradas.length > 0) {
                return entradas.map(([nombre, total]) => ({
                    nombre,
                    total: Number(total) || 0,
                }));
            }
        }
    }
    return [];
}

function obtenerNombreAsesorRegistro(reg) {
    if (!reg || typeof reg !== "object") return "Sin asignar";
    const candidato =
        reg.propietario_del_prospecto ??
        reg["propietario del prospecto"] ??
        reg["Propietario del prospecto"] ??
        reg.propietario ??
        reg.asesor ??
        reg.responsable ??
        reg.alias_del_propietario_del_prospecto ??
        reg["Alias del propietario del prospecto"] ??
        reg.creado_por;
    const limpio = String(candidato ?? "").trim();
    return limpio || "Sin asignar";
}

function agruparRegistrosPorAsesor(lista) {
    if (!Array.isArray(lista) || !lista.length) return [];
    const mapa = new Map();
    for (const fila of lista) {
        const asesor = obtenerNombreAsesorRegistro(fila);
        mapa.set(asesor, (mapa.get(asesor) || 0) + 1);
    }
    return Array.from(mapa.entries())
        .map(([nombre, total]) => ({ nombre, valor: nombre, total }))
        .sort((a, b) => b.total - a.total);
}

function normalizarSerieBarras(fuente) {
    if (!Array.isArray(fuente)) return [];
    return fuente
        .map((item, idx) => {
            if (typeof item === "string") {
                return { nombre: item.trim(), valor: item.trim(), total: 0 };
            }
            const nombre = textoSeguro(
                item?.nombre ??
                item?.propietario_del_prospecto ??
                item?.["propietario del prospecto"] ??
                item?.["Propietario del prospecto"] ??
                item?.propietario ??
                item?.asesor ??
                item?.responsable ??
                item?.usuario ??
                item?.vendedor ??
                item?.tipo_registro ??
                item?.["tipo de registro"] ??
                item?.valor ??
                item?.etiqueta ??
                item?.label,
                `Elemento ${idx + 1}`
            ).trim();
            const valor = textoSeguro(
                item?.valor ??
                item?.propietario_del_prospecto ??
                item?.asesor ??
                item?.tipo_registro ??
                item?.["tipo de registro"] ??
                item?.nombre,
                nombre
            ).trim();
            const total = numeroSeguro(
                item?.total ??
                item?.cantidad ??
                item?.prospectos ??
                item?.conteo ??
                item?.count ??
                item?.valor_numerico,
                0
            );
            return {
                nombre,
                valor,
                total,
            };
        })
        .filter((d) => d.nombre);
}

/* ==================== PANEL ÚNICO: TOTAL DE LEADS ==================== */

function PanelTotalLeads({
    nombreModulo,
    submoduloActivo,
    asesorActivo,
    onLimpiarAsesor,
    etiquetaPeriodo,
    grupoCanalActivo,
    onLimpiarGrupoCanal,
    tipoRegistroActivo,
    onLimpiarTipoRegistro,
    totalLeads,
    opcionesAgencias,
    agenciaActiva,
    onSeleccionarAgencia,
    cargandoResumen,
}) {
    const tituloSubmodulo = submoduloActivo
        ? `${textoSeguro(nombreModulo, "Módulo")} · ${textoSeguro(submoduloActivo)}`
        : textoSeguro(nombreModulo, "Módulo");

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1677FF] px-3 py-1 text-[11px] font-extrabold text-white shadow-sm">
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>{tituloSubmodulo}</span>
                        </span>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                            {textoSeguro(etiquetaPeriodo)}
                        </span>

                        {grupoCanalActivo && (
                            <button
                                type="button"
                                onClick={onLimpiarGrupoCanal}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1677FF] px-2.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-[#1264D6]"
                            >
                                Canal: {textoSeguro(grupoCanalActivo)} <X className="h-2.5 w-2.5" />
                            </button>
                        )}
                        {tipoRegistroActivo && (
                            <button
                                type="button"
                                onClick={onLimpiarTipoRegistro}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1677FF] px-2.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-[#1264D6]"
                            >
                                Tipo: {textoSeguro(tipoRegistroActivo)} <X className="h-2.5 w-2.5" />
                            </button>
                        )}
                        {asesorActivo && (
                            <button
                                type="button"
                                onClick={onLimpiarAsesor}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1677FF] px-2.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-[#1264D6]"
                            >
                                Asesor: {textoSeguro(asesorActivo)} <X className="h-2.5 w-2.5" />
                            </button>
                        )}
                    </div>

                    <div className="mt-2.5 flex items-baseline gap-3">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                            Total de Leads
                        </span>
                        <span className="text-3xl font-black tracking-tight text-[#001E50]">
                            {cargandoResumen ? (
                                <Loader2 className="inline h-6 w-6 animate-spin text-[#1677FF]" />
                            ) : (
                                formatoValor(totalLeads)
                            )}
                        </span>
                    </div>
                </div>

                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    VW Automotriz R&R · CRM
                </span>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span className="mr-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Concesionarios:
                </span>
                {["Todos", ...opcionesAgencias].map((item, i) => {
                    const valorItem = textoSeguro(item, "");
                    const activa =
                        valorItem === "Todos"
                            ? !agenciaActiva
                            : String(agenciaActiva) === valorItem;
                    return (
                        <button
                            key={`${valorItem}-${i}`}
                            type="button"
                            onClick={() =>
                                onSeleccionarAgencia(valorItem === "Todos" ? "" : valorItem)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-bold transition-all ${activa
                                ? "bg-[#1677FF] text-white shadow-sm"
                                : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-[#1677FF] hover:text-[#1677FF]"
                                }`}
                        >
                            <Building2 className="h-3 w-3 shrink-0" />
                            <span>{valorItem === "Todos" ? "Todas las agencias" : nombreAgencia(valorItem)}</span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}

/* ==================== GRÁFICA DE BARRAS POR CANAL ==================== */

function GraficaBarrasCanal({
    submoduloActivo,
    datosDetallados,
    datos3Grupos,
    cargando,
    onExportar,
    exportando,
}) {
    const [vista, setVista] = useState("detallado");
    const datosActivos = vista === "grupos" ? datos3Grupos : datosDetallados;

    return (
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full bg-[#1677FF] px-3.5 py-1 text-xs font-bold text-white shadow-sm">
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>
                                Prospectos por Canal {submoduloActivo ? `· ${textoSeguro(submoduloActivo)}` : ""}
                            </span>
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-slate-400">
                            {submoduloActivo
                                ? `Desglose del submódulo ${textoSeguro(submoduloActivo)} según los filtros superiores.`
                                : "Desglose por canal según los filtros superiores."}
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <div className="flex rounded-full border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                            <button
                                type="button"
                                onClick={() => setVista("detallado")}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${vista === "detallado"
                                    ? "bg-[#1677FF] text-white"
                                    : "text-slate-600 hover:text-[#1677FF]"
                                    }`}
                            >
                                <Layers className="h-3 w-3" />
                                <span>Detalle</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setVista("grupos")}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition ${vista === "grupos"
                                    ? "bg-[#1677FF] text-white"
                                    : "text-slate-600 hover:text-[#1677FF]"
                                    }`}
                            >
                                <Users className="h-3 w-3" />
                                <span>3 Grupos</span>
                            </button>
                        </div>

                        <button
                            type="button"
                            disabled={exportando}
                            onClick={onExportar}
                            title="Descargar gráfica como PNG"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#1677FF] text-white shadow-sm transition hover:bg-[#1264D6] disabled:opacity-50"
                        >
                            <ImageDown className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>

                {cargando && !datosActivos.length ? (
                    <div className="flex h-[250px] items-center justify-center gap-2 text-xs font-bold text-[#001E50]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#1677FF]" />
                        Consultando canales en PostgreSQL...
                    </div>
                ) : !datosActivos.length ? (
                    <div className="flex h-[250px] items-center justify-center text-xs font-medium text-slate-400">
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
                                    tickFormatter={(v) => {
                                        const s = textoSeguro(v, "");
                                        return s.length > 23 ? `${s.slice(0, 22)}…` : s;
                                    }}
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
                                            key={`bar-${textoSeguro(entry?.nombre, "canal")}-${index}`}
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

/* ==================== GRÁFICA DE BARRAS POR ASESOR ==================== */

function GraficaBarrasAsesor({
    datos,
    submoduloActivo,
    asesorSeleccionado,
    onSeleccionarAsesor,
    cargando,
    onExportar,
    exportando,
}) {
    const alturaGrafica = useMemo(() => {
        if (!datos?.length) return 300;
        return Math.max(300, datos.length * 36 + 56);
    }, [datos?.length]);

    function alternarAsesor(nombre) {
        const limpio = textoSeguro(nombre, "");
        if (!limpio) return;
        onSeleccionarAsesor(asesorSeleccionado === limpio ? "" : limpio);
    }

    return (
        <section className="flex w-full flex-col justify-between overflow-visible rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="overflow-visible">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full bg-[#1677FF] px-3.5 py-1 text-xs font-bold text-white shadow-sm">
                            <Users className="h-3.5 w-3.5" />
                            <span>
                                Prospectos por Asesor (Propietario del Prospecto)
                                {submoduloActivo ? ` · ${textoSeguro(submoduloActivo)}` : ""}
                            </span>
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-slate-400">
                            Total acumulado por &ldquo;Propietario del Prospecto&rdquo; sobre el universo filtrado · Filtra &ldquo;Responsable&rdquo; en actividades.
                        </p>
                    </div>

                    <button
                        type="button"
                        disabled={exportando || !datos?.length}
                        onClick={onExportar}
                        title="Descargar gráfica de asesores como PNG"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#1677FF] text-white shadow-sm transition hover:bg-[#1264D6] disabled:opacity-50"
                    >
                        <ImageDown className="h-3.5 w-3.5" />
                    </button>
                </div>

                {cargando && !datos?.length ? (
                    <div className="flex h-[280px] items-center justify-center gap-2 text-xs font-bold text-[#001E50]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#1677FF]" />
                        Consultando &ldquo;Propietario del Prospecto&rdquo;...
                    </div>
                ) : !datos?.length ? (
                    <div className="flex h-[280px] items-center justify-center text-center text-xs font-medium text-slate-400">
                        Sin datos de &ldquo;Propietario del Prospecto&rdquo; para los filtros seleccionados.
                    </div>
                ) : (
                    <div style={{ height: `${alturaGrafica}px` }} className="w-full min-w-0 overflow-visible">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={datos}
                                layout="vertical"
                                margin={{ top: 8, right: 32, bottom: 16, left: 8 }}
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
                                    width={210}
                                    interval={0}
                                    tick={{ fontSize: 11, fontWeight: 700, fill: "#1A1F3C" }}
                                    tickFormatter={(v) => {
                                        const s = textoSeguro(v, "");
                                        return s.length > 30 ? `${s.slice(0, 29)}…` : s;
                                    }}
                                />
                                <Tooltip
                                    contentStyle={TOOLTIP_STYLE}
                                    formatter={(valor) => [
                                        `${formatoValor(valor)} prospectos`,
                                        "Propietario del Prospecto",
                                    ]}
                                />
                                <Bar
                                    dataKey="total"
                                    name="Prospectos"
                                    radius={[0, 6, 6, 0]}
                                    maxBarSize={26}
                                    cursor="pointer"
                                    onClick={(entrada) => {
                                        const nombre = entrada?.payload?.nombre ?? entrada?.nombre;
                                        alternarAsesor(nombre);
                                    }}
                                >
                                    {datos.map((entry, index) => {
                                        const seleccionado =
                                            Boolean(asesorSeleccionado) &&
                                            entry.nombre === asesorSeleccionado;
                                        return (
                                            <Cell
                                                key={`asesor-${textoSeguro(entry?.nombre, "asesor")}-${index}`}
                                                fill={
                                                    seleccionado
                                                        ? "#001E50"
                                                        : COLORES_BARRAS_CANAL[index % COLORES_BARRAS_CANAL.length]
                                                }
                                                opacity={
                                                    asesorSeleccionado && !seleccionado ? 0.45 : 1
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

/* ==================== GRÁFICA DE BARRAS POR TIPO DE REGISTRO ==================== */

function GraficaBarrasTipoRegistro({
    datos,
    modulo,
    submoduloActivo,
    tipoRegistroSeleccionado,
    onSeleccionarTipoRegistro,
    onExportar,
    exportando,
}) {
    const etiquetaModulo = modulo === "prospectos" ? "prospectos" : "procesos comerciales";

    return (
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full bg-[#1677FF] px-3.5 py-1 text-xs font-bold text-white shadow-sm">
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>
                                {modulo === "prospectos" ? "Prospectos" : "Procesos comerciales"} por tipo de registro
                                {submoduloActivo ? ` · ${textoSeguro(submoduloActivo)}` : ""}
                            </span>
                        </div>
                        <p className="mt-1 text-[11px] font-medium text-slate-400">
                            3 categorías unificadas: Autos Nuevos (+ desviaciones), Autos Usados y Flotillas VW.
                        </p>
                    </div>

                    <button
                        type="button"
                        disabled={exportando || !datos.length}
                        onClick={onExportar}
                        title="Descargar gráfica como PNG"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#1677FF] text-white shadow-sm transition hover:bg-[#1264D6] disabled:opacity-50"
                    >
                        <ImageDown className="h-3.5 w-3.5" />
                    </button>
                </div>

                {!datos.length ? (
                    <div className="flex h-[240px] items-center justify-center text-xs font-medium text-slate-400">
                        Sin datos de tipo de registro para los filtros seleccionados.
                    </div>
                ) : (
                    <div className="h-[240px] w-full min-w-0">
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
                                    width={180}
                                    tick={{ fontSize: 11, fontWeight: 700, fill: "#1A1F3C" }}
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
                                    maxBarSize={28}
                                    cursor="pointer"
                                    onClick={(entrada) => {
                                        const cat = entrada?.payload?.valor || entrada?.payload?.nombre || entrada?.nombre;
                                        if (!cat || !onSeleccionarTipoRegistro) return;
                                        const esMismo =
                                            Boolean(tipoRegistroSeleccionado) &&
                                            normalizarTexto(tipoRegistroSeleccionado) === normalizarTexto(cat);
                                        onSeleccionarTipoRegistro(esMismo ? "" : cat);
                                    }}
                                >
                                    {datos.map((entrada, index) => {
                                        const seleccionado =
                                            Boolean(tipoRegistroSeleccionado) &&
                                            normalizarTexto(entrada?.valor || entrada?.nombre) ===
                                            normalizarTexto(tipoRegistroSeleccionado);
                                        return (
                                            <Cell
                                                key={`tipo-${textoSeguro(entrada?.nombre, "tipo")}-${index}`}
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
    submoduloActivo,
    onExportar,
    exportando,
}) {
    const etapas = useMemo(() => {
        const totalLeads = numeroSeguro(resumen?.funnel?.leads, 0);
        const descalificados = numeroSeguro(resumen?.funnel?.descalificados, 0);
        const abiertos = numeroSeguro(resumen?.funnel?.abiertos, 0);
        const calificados = numeroSeguro(resumen?.funnel?.calificados, 0);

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
                    Sin datos de prospección para construir el funnel en el submódulo o periodo seleccionado.
                </div>
            </section>
        );
    }

    return (
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#1677FF] px-3.5 py-1 text-xs font-bold text-white shadow-sm">
                        <Funnel className="h-3.5 w-3.5" />
                        <span>
                            Distribución de estados · Prospectos {submoduloActivo ? `· ${textoSeguro(submoduloActivo)}` : ""}
                        </span>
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
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#1677FF] text-white shadow-sm transition hover:bg-[#1264D6] disabled:opacity-50"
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

    const { agencia, anioSel, mesSel, fechaDesde, fechaHasta } = filtros || {};
    const esModuloProspectos = modulo === "prospectos";

    const [submoduloProspeccion, setSubmoduloProspeccion] = useState("Piso");
    const [grupoCanal, setGrupoCanal] = useState("");
    const [asesorSeleccionado, setAsesorSeleccionado] = useState("");
    const [tipoRegistro, setTipoRegistro] = useState("");

    const soportaTipoRegistro = ["prospectos", "procesos"].includes(modulo);
    const [opcionesAgencias, setOpcionesAgencias] = useState([]);
    const [resumen, setResumen] = useState(null);
    const [tabla, setTabla] = useState(null);
    const [registrosUniversoAsesores, setRegistrosUniversoAsesores] = useState([]);
    const [cargandoAsesores, setCargandoAsesores] = useState(false);

    const [cargandoResumen, setCargandoResumen] = useState(true);
    const [cargandoTabla, setCargandoTabla] = useState(true);
    const [errorResumen, setErrorResumen] = useState("");
    const [errorTabla, setErrorTabla] = useState("");

    const [pagina, setPagina] = useState(1);
    const [buscar, setBuscar] = useState("");
    const [busquedaAplicada, setBusquedaAplicada] = useState("");
    const [recarga, setRecarga] = useState(0);
    const [filasExpandidas, setFilasExpandidas] = useState({});
    const [actividadesCache, setActividadesCache] = useState({});

    const funnelRef = useRef(null);
    const canalBarRef = useRef(null);
    const asesorBarRef = useRef(null);
    const tipoRegistroBarRef = useRef(null);
    const [exportandoKey, setExportandoKey] = useState(null);

    function actualizarFiltros(cambios) {
        setFiltros((prev) => ({ ...(prev || {}), ...cambios }));
        setPagina(1);
    }

    const canalEfectivo = esModuloProspectos
        ? (grupoCanal || submoduloProspeccion)
        : grupoCanal;

    const tipoRegistroEfectivo = soportaTipoRegistro ? tipoRegistro : "";

    const filtrosBackend = useMemo(() => ({
        modulo,
        agencia: textoSeguro(agencia, ""),
        fecha_desde: textoSeguro(fechaDesde, ""),
        fecha_hasta: textoSeguro(fechaHasta, ""),
        grupo_canal: textoSeguro(canalEfectivo, ""),
        ...(tipoRegistroEfectivo ? { tipo_registro: tipoRegistroEfectivo } : {}),
        ...(esModuloProspectos ? { submodulo: submoduloProspeccion } : {}),
        ...(asesorSeleccionado ? { asesor: asesorSeleccionado, propietario: asesorSeleccionado } : {}),
    }), [
        modulo,
        agencia,
        fechaDesde,
        fechaHasta,
        canalEfectivo,
        tipoRegistroEfectivo,
        esModuloProspectos,
        submoduloProspeccion,
        asesorSeleccionado,
    ]);

    const fechasInvalidas = Boolean(fechaDesde && fechaHasta && fechaDesde > fechaHasta);
    const configCruce = CONFIG_CRUCE_ACTIVIDADES[modulo] || null;
    const soportaActividades = Boolean(configCruce);
    const hayFiltroCanal = Boolean(grupoCanal);
    const hayFiltros = Boolean(
        agencia ||
        hayFiltroCanal ||
        Boolean(asesorSeleccionado) ||
        Boolean(tipoRegistroEfectivo) ||
        fechaDesde !== `${anioActual}-01-01` ||
        fechaHasta !== `${anioActual}-12-31` ||
        busquedaAplicada
    );

    /* 1. Consulta del Panel Principal */
    useEffect(() => {
        let activo = true;
        setCargandoResumen(true);
        setErrorResumen("");
        setResumen(null);

        if (fechasInvalidas) {
            setCargandoResumen(false);
            setErrorResumen("La fecha inicial no puede ser posterior a la final.");
            return;
        }

        apiSalesforceBI
            .resumen({ ...filtrosBackend, ligero: "1" })
            .then((datos) => {
                if (!activo) return;
                setResumen(datos && typeof datos === "object" ? datos : null);
                setOpcionesAgencias(Array.isArray(datos?.opciones_agencias) ? datos.opciones_agencias : []);
            })
            .catch((error) => {
                if (activo) {
                    setErrorResumen(textoError(error, "No se pudo consultar el resumen."));
                }
            })
            .finally(() => {
                if (activo) setCargandoResumen(false);
            });

        return () => {
            activo = false;
        };
    }, [filtrosBackend, fechasInvalidas, recarga]);

    /* 2. Consulta paginada de la lista visualizable en tabla */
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
                    setTabla(datos && typeof datos === "object" ? datos : null);
                }
            })
            .catch((error) => {
                if (activo) {
                    setErrorTabla(textoError(error, "No se pudieron consultar los registros."));
                }
            })
            .finally(() => {
                if (activo) setCargandoTabla(false);
            });

        return () => {
            activo = false;
        };
    }, [filtrosBackend, pagina, busquedaAplicada, fechasInvalidas, recarga]);

    /* 3. Consulta completa (multipágina, independiente de la lista visible de 25 filas) para gráfica de asesores */
    const serieAsesoresDesdeResumen = useMemo(() => {
        const desdeResumen = normalizarSerieBarras(extraerFuenteAsesores(resumen));
        if (desdeResumen.length > 0) return desdeResumen;
        if (Array.isArray(resumen?.desgloses) && resumen.desgloses.length > 0) {
            return normalizarSerieBarras(resumen.desgloses);
        }
        return [];
    }, [resumen]);

    useEffect(() => {
        if (!esModuloProspectos || fechasInvalidas || !resumen) {
            setRegistrosUniversoAsesores([]);
            setCargandoAsesores(false);
            return;
        }
        if (serieAsesoresDesdeResumen.length > 0) {
            setRegistrosUniversoAsesores([]);
            setCargandoAsesores(false);
            return;
        }

        let activo = true;
        setCargandoAsesores(true);

        async function cargarUniversoCompleto() {
            const tamanoLote = 500;
            const maxPaginas = 120;
            const acumulado = [];

            const primeraResp = await apiSalesforceBI.registros({
                ...filtrosBackend,
                pagina: 1,
                tamano: tamanoLote,
                buscar: busquedaAplicada,
            });
            if (!activo) return [];

            const primeraLista = extraerListaRespuesta(primeraResp);
            acumulado.push(...primeraLista);

            const totalServidor = numeroSeguro(primeraResp?.total, acumulado.length);
            const paginasServidor = numeroSeguro(primeraResp?.paginas, 1);
            const tamanoRealPagina = primeraLista.length > 0 ? primeraLista.length : tamanoLote;

            const paginasEstimadasPorTotal =
                totalServidor > acumulado.length
                    ? Math.ceil(totalServidor / tamanoRealPagina)
                    : 1;
            const limitePaginas = Math.min(
                Math.max(paginasServidor, paginasEstimadasPorTotal),
                maxPaginas
            );

            for (let p = 2; p <= limitePaginas; p += 1) {
                if (!activo) return [];
                if (totalServidor > 0 && acumulado.length >= totalServidor) break;

                const respPag = await apiSalesforceBI.registros({
                    ...filtrosBackend,
                    pagina: p,
                    tamano: tamanoLote,
                    buscar: busquedaAplicada,
                });
                if (!activo) return [];

                const listaPag = extraerListaRespuesta(respPag);
                if (!listaPag.length) break;
                acumulado.push(...listaPag);

                if (listaPag.length < tamanoRealPagina) break;
            }

            return acumulado;
        }

        cargarUniversoCompleto()
            .then((listaTotal) => {
                if (activo) setRegistrosUniversoAsesores(listaTotal);
            })
            .catch(() => {
                if (activo) setRegistrosUniversoAsesores([]);
            })
            .finally(() => {
                if (activo) setCargandoAsesores(false);
            });

        return () => {
            activo = false;
        };
    }, [esModuloProspectos, fechasInvalidas, resumen, serieAsesoresDesdeResumen, filtrosBackend, busquedaAplicada, recarga]);

    useEffect(() => {
        versionActividades.current += 1;
        setActividadesCache({});
    }, [asesorSeleccionado, submoduloProspeccion, tipoRegistroEfectivo, grupoCanal, agencia, fechaDesde, fechaHasta]);

    const columnasTabla = Array.isArray(tabla?.columnas) ? tabla.columnas : [];
    const registrosCrudosTabla = extraerListaRespuesta(tabla);

    const registrosTabla = useMemo(() => {
        if (!soportaTipoRegistro || !tipoRegistroEfectivo) return registrosCrudosTabla;
        const objetivo = unificarTipoRegistro(tipoRegistroEfectivo);
        return registrosCrudosTabla.filter((reg) => {
            const rawTipo = obtenerCampoTipoRegistro(reg);
            if (!rawTipo) return true;
            return unificarTipoRegistro(rawTipo) === objetivo;
        });
    }, [registrosCrudosTabla, soportaTipoRegistro, tipoRegistroEfectivo]);

    const datosCanalDetallado = useMemo(() => {
        const base = Array.isArray(resumen?.canales?.detallado) ? resumen.canales.detallado : [];
        if (base.length > 0) return base;
        if (tipoRegistroEfectivo && registrosTabla.length > 0) {
            const mapa = new Map();
            for (const reg of registrosTabla) {
                const canalVal = textoSeguro(
                    reg?.canal ?? reg?.subcanal ?? reg?.grupo_canal ?? submoduloProspeccion,
                    submoduloProspeccion || "General"
                );
                mapa.set(canalVal, (mapa.get(canalVal) || 0) + 1);
            }
            return Array.from(mapa.entries()).map(([nombre, total]) => ({ nombre, total }));
        }
        return [];
    }, [resumen, tipoRegistroEfectivo, registrosTabla, submoduloProspeccion]);

    const datosCanal3Grupos = useMemo(() => {
        const base = Array.isArray(resumen?.canales?.grupos) ? resumen.canales.grupos : [];
        if (base.length > 0) return base;
        if (datosCanalDetallado.length > 0) return datosCanalDetallado;
        return [];
    }, [resumen, datosCanalDetallado]);

    const conteoGruposCanal = resumen?.canales?.conteos && typeof resumen.canales.conteos === "object"
        ? resumen.canales.conteos
        : {};

    const datosTipoRegistro = useMemo(() => {
        const fuenteTipos =
            resumen?.tipos_registro ??
            resumen?.tiposDeRegistro ??
            resumen?.por_tipo_registro ??
            [];
        const serie = normalizarSerieBarras(fuenteTipos);
        const acumulados = {
            "Autos Nuevos": 0,
            "Autos Usados": 0,
            "Flotillas": 0,
        };

        for (const item of serie) {
            const cat = unificarTipoRegistro(item.valor || item.nombre);
            if (cat && acumulados[cat] !== undefined) {
                acumulados[cat] += numeroSeguro(item.total, 0);
            }
        }

        return CATEGORIAS_TIPO_REGISTRO.map((cat) => ({
            nombre: cat,
            valor: cat,
            total: acumulados[cat],
        }));
    }, [resumen]);

    const conteoTipoSeleccionado = useMemo(() => {
        if (!tipoRegistroEfectivo) return null;
        const encontrado = datosTipoRegistro.find(
            (d) => normalizarTexto(d.nombre) === normalizarTexto(tipoRegistroEfectivo)
        );
        return encontrado ? numeroSeguro(encontrado.total, 0) : null;
    }, [datosTipoRegistro, tipoRegistroEfectivo]);

    const totalLeads = useMemo(() => {
        if (tipoRegistroEfectivo && conteoTipoSeleccionado !== null && conteoTipoSeleccionado > 0) {
            return conteoTipoSeleccionado;
        }
        if (resumen?.funnel?.leads !== undefined && numeroSeguro(resumen.funnel.leads, 0) > 0) {
            return numeroSeguro(resumen.funnel.leads, 0);
        }
        if (tipoRegistroEfectivo && registrosTabla.length > 0) {
            return numeroSeguro(tabla?.total, registrosTabla.length);
        }
        const primerIndicador = Array.isArray(resumen?.indicadores) ? resumen.indicadores[0] : null;
        return numeroSeguro(primerIndicador?.valor, 0);
    }, [resumen, tipoRegistroEfectivo, conteoTipoSeleccionado, registrosTabla, tabla]);

    const funnelEfectivo = useMemo(() => {
        const base = resumen?.funnel || {};
        const leadsRes = numeroSeguro(base.leads, 0);
        if (leadsRes > 0) return base;

        if (totalLeads > 0) {
            let calificados = 0;
            let descalificados = 0;
            let abiertos = 0;

            for (const reg of registrosTabla) {
                const estado = normalizarTexto(
                    reg?.estado_de_prospecto ?? reg?.["estado de prospecto"] ?? reg?.estado ?? ""
                );
                const esCalificado = Boolean(reg?.calificado) || estado.includes("calific");
                const esDescalificado = estado.includes("descalific");

                if (esCalificado) calificados += 1;
                else if (esDescalificado) descalificados += 1;
                else abiertos += 1;
            }

            if (calificados + descalificados + abiertos === 0) {
                abiertos = totalLeads;
            }

            return {
                leads: totalLeads,
                descalificados,
                abiertos,
                calificados,
            };
        }

        return base;
    }, [resumen, totalLeads, registrosTabla]);

    const datosAsesores = useMemo(() => {
        if (serieAsesoresDesdeResumen.length > 0) {
            return [...serieAsesoresDesdeResumen].sort((a, b) => b.total - a.total);
        }

        const baseFiltrada = soportaTipoRegistro && tipoRegistroEfectivo
            ? registrosUniversoAsesores.filter((reg) => {
                const rawTipo = obtenerCampoTipoRegistro(reg);
                if (!rawTipo) return true;
                return unificarTipoRegistro(rawTipo) === unificarTipoRegistro(tipoRegistroEfectivo);
            })
            : registrosUniversoAsesores;

        if (baseFiltrada.length > 0) {
            return agruparRegistrosPorAsesor(baseFiltrada);
        }

        return [];
    }, [serieAsesoresDesdeResumen, registrosUniversoAsesores, soportaTipoRegistro, tipoRegistroEfectivo]);

    const opcionesAsesores = useMemo(() => {
        const nombres = datosAsesores.map((d) => textoSeguro(d?.nombre, "")).filter(Boolean);
        if (asesorSeleccionado && !nombres.includes(asesorSeleccionado)) {
            return [asesorSeleccionado, ...nombres];
        }
        return nombres;
    }, [datosAsesores, asesorSeleccionado]);

    const versionActividades = useRef(0);

    async function cargarActividades(idCruce, paginaAct = 1) {
        if (!configCruce || !idCruce) return;
        const claveFila = textoSeguro(idCruce, "");
        if (!claveFila) return;
        const version = versionActividades.current;
        setActividadesCache((prev) => ({
            ...prev,
            [claveFila]: { ...prev[claveFila], cargando: true, error: "" },
        }));
        try {
            const resp = await apiSalesforceBI.registros({
                modulo: configCruce.moduloActividades,
                id_relacion: claveFila,
                ...(asesorSeleccionado ? { responsable: asesorSeleccionado, asesor: asesorSeleccionado } : {}),
                ...(canalEfectivo ? { grupo_canal: canalEfectivo } : {}),
                pagina: paginaAct,
                tamano: 25,
            });
            if (version !== versionActividades.current) return;

            const colsBase = Array.isArray(resp?.columnas) ? [...resp.columnas] : [];
            const tieneComentarios = colsBase.some((c) => esColumnaComentario(c?.clave) || esColumnaComentario(c?.etiqueta));
            const cols = tieneComentarios
                ? colsBase
                : [...colsBase, { clave: "comentarios", etiqueta: "Comentarios" }];

            setActividadesCache((prev) => ({
                ...prev,
                [claveFila]: {
                    cargando: false,
                    cargado: true,
                    error: "",
                    columnas: cols,
                    registros: extraerListaRespuesta(resp),
                    total: numeroSeguro(resp?.total, 0),
                    pagina: numeroSeguro(resp?.pagina, 1),
                    paginas: numeroSeguro(resp?.paginas, 1),
                },
            }));
        } catch (err) {
            if (version !== versionActividades.current) return;
            setActividadesCache((prev) => ({
                ...prev,
                [claveFila]: {
                    ...prev[claveFila],
                    cargando: false,
                    cargado: false,
                    error: textoError(err, "No se pudieron cargar las actividades vinculadas."),
                },
            }));
        }
    }

    function alternarActividades(registro, fallbackId) {
        if (!configCruce) return;
        const idCruce = configCruce.obtenerId(registro);
        const claveFila = textoSeguro(idCruce || fallbackId, "");
        if (!claveFila) return;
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
            console.error("Error exportando imagen:", textoError(err));
        } finally {
            setExportandoKey(null);
        }
    }

    const totalRegistrosTabla =
        soportaTipoRegistro && tipoRegistroEfectivo && conteoTipoSeleccionado !== null && conteoTipoSeleccionado > 0
            ? conteoTipoSeleccionado
            : numeroSeguro(tabla?.total, registrosTabla.length);
    const paginasTotalesTabla = Math.max(1, numeroSeguro(tabla?.paginas, 1));

    const etiquetaPeriodoActivo = useMemo(() => {
        if (fechaDesde && fechaHasta) {
            if (mesSel === null) return `TODO EL AÑO ${textoSeguro(anioSel, String(anioActual))}`;
            if (typeof mesSel === "number" && MESES_CORTOS[mesSel]) {
                return `${MESES_CORTOS[mesSel]} ${textoSeguro(anioSel, String(anioActual))}`;
            }
            return `${textoSeguro(fechaDesde)} — ${textoSeguro(fechaHasta)}`;
        }
        if (fechaDesde) return `Desde ${textoSeguro(fechaDesde)}`;
        if (fechaHasta) return `Hasta ${textoSeguro(fechaHasta)}`;
        return "HISTÓRICO COMPLETO";
    }, [fechaDesde, fechaHasta, mesSel, anioSel, anioActual]);

    function aplicarSubmodulo(nuevoSub) {
        setSubmoduloProspeccion(nuevoSub);
        setGrupoCanal("");
        setPagina(1);
    }

    function aplicarAgencia(nuevaAgencia) {
        actualizarFiltros({ agencia: nuevaAgencia });
    }

    function aplicarGrupoCanal(nuevoGrupo) {
        setGrupoCanal(nuevoGrupo);
        setPagina(1);
    }

    function aplicarAsesor(nuevoAsesor) {
        setAsesorSeleccionado(nuevoAsesor);
        setPagina(1);
    }

    function aplicarTipoRegistro(nuevoTipo) {
        setTipoRegistro(nuevoTipo ? unificarTipoRegistro(nuevoTipo) : "");
        setPagina(1);
    }

    function aplicarMes(mesIndex, anio = anioSel) {
        if (mesIndex === null) {
            actualizarFiltros({
                anioSel: anio,
                mesSel: null,
                fechaDesde: `${anio}-01-01`,
                fechaHasta: `${anio}-12-31`,
            });
            return;
        }
        const rango = obtenerRangoMes(mesIndex + 1, anio);
        actualizarFiltros({
            anioSel: anio,
            mesSel: mesIndex,
            fechaDesde: rango.fecha_desde,
            fechaHasta: rango.fecha_hasta,
        });
    }

    function aplicarAnio(nuevoAnioStr) {
        const anio = Number(nuevoAnioStr);
        const mes = typeof mesSel === "number" && !(anio === anioActual && mesSel > mesActual)
            ? mesSel
            : null;
        aplicarMes(mes, anio);
    }

    function limpiarFiltros() {
        actualizarFiltros({
            agencia: "",
            anioSel: anioActual,
            mesSel: null,
            fechaDesde: `${anioActual}-01-01`,
            fechaHasta: `${anioActual}-12-31`,
        });
        setGrupoCanal("");
        setAsesorSeleccionado("");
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

    const mostrarSubcanalesTradicional =
        submoduloProspeccion === "Tradicional" ||
        grupoCanal === "Tradicional" ||
        ["Cambaceo", "Cartera", "Recomendación"].includes(grupoCanal);

    const sufijoArchivo = esModuloProspectos
        ? `_${normalizarTexto(submoduloProspeccion)}`
        : "";

    return (
        <div className="min-h-screen bg-[#F8FAFC] text-[#1A1F3C]">
            <main className="space-y-4 py-3 px-1 sm:px-2">
                {/* ENCABEZADO SUPERIOR + SUBMÓDULOS */}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="text-xl font-extrabold tracking-tight text-[#001E50]">
                            Inteligencia de Negocio · Salesforce CRM
                        </h1>
                        <p className="text-[11px] font-medium text-slate-500">
                            Indicadores calculados desde PostgreSQL · Fuente: archivos Salesforce importados
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {esModuloProspectos && (
                            <div
                                role="tablist"
                                aria-label="Submódulos de prospectos y actividades"
                                className="inline-flex flex-wrap items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm"
                            >
                                {SUBMODULOS_PROSPECCION.map((sub) => {
                                    const IconoSub = sub.Icon;
                                    const activo = submoduloProspeccion === sub.id;
                                    return (
                                        <button
                                            key={sub.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={activo}
                                            onClick={() => aplicarSubmodulo(sub.id)}
                                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all ${activo
                                                ? "bg-[#1677FF] text-white shadow-sm"
                                                : "text-slate-600 hover:bg-slate-100 hover:text-[#1677FF]"
                                                }`}
                                        >
                                            <IconoSub className="h-3.5 w-3.5 shrink-0" />
                                            <span>{sub.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={actualizarDatos}
                            disabled={cargandoResumen || cargandoTabla}
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-[#1677FF] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#1264D6] disabled:opacity-50"
                        >
                            {cargandoResumen || cargandoTabla ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            <span>Actualizar</span>
                        </button>
                    </div>
                </div>

                {/* BARRA SUPERIOR UNIFICADA DE TODOS LOS FILTROS */}
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 xl:w-auto xl:pb-0 scrollbar-thin">
                            <div className="relative inline-block shrink-0">
                                <select
                                    value={anioSel ?? anioActual}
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

                            <div className="mx-0.5 h-4 w-[1px] shrink-0 bg-slate-200" />

                            <button
                                type="button"
                                onClick={() => aplicarMes(null)}
                                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${mesSel === null
                                    ? "bg-[#1677FF] text-white shadow-sm"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    }`}
                            >
                                Todo el año
                            </button>

                            <button
                                type="button"
                                onClick={() => actualizarFiltros({ mesSel: "sin_filtro", fechaDesde: "", fechaHasta: "" })}
                                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${!fechaDesde && !fechaHasta ? "bg-[#1677FF] text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                            >
                                Histórico
                            </button>

                            {MESES_CORTOS.map((mes, index) => {
                                const futuro = (anioSel ?? anioActual) === anioActual && index > mesActual;
                                const activo = mesSel === index;
                                return (
                                    <button
                                        key={mes}
                                        type="button"
                                        disabled={futuro}
                                        onClick={() => aplicarMes(index)}
                                        className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-bold transition-all ${activo
                                            ? "bg-[#1677FF] text-white shadow-sm"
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

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-500">
                            <span>Desde:</span>
                            <input
                                type="date"
                                value={textoSeguro(fechaDesde, "")}
                                max={fechaHasta || undefined}
                                onChange={(e) => {
                                    actualizarFiltros({ mesSel: "sin_filtro", fechaDesde: e.target.value });
                                }}
                                className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-[#001E50] outline-none focus:border-[#1677FF]"
                            />
                            <span>Hasta:</span>
                            <input
                                type="date"
                                value={textoSeguro(fechaHasta, "")}
                                min={fechaDesde || undefined}
                                onChange={(e) => {
                                    actualizarFiltros({ mesSel: "sin_filtro", fechaHasta: e.target.value });
                                }}
                                className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-[#001E50] outline-none focus:border-[#1677FF]"
                            />
                        </div>
                    </div>

                    {/* Fila 2: Filtro por Canal, Tipo de Registro, Asesor y Restablecer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                Canal:
                            </span>
                            {GRUPOS_CANAL.map((gc) => {
                                const IconoCanal = gc.Icon;
                                const activo =
                                    grupoCanal === gc.id ||
                                    (gc.id === "Tradicional" &&
                                        ["Cambaceo", "Cartera", "Recomendación"].includes(grupoCanal));
                                const totalGrupo = gc.id ? numeroSeguro(conteoGruposCanal?.[gc.id], 0) : null;

                                return (
                                    <button
                                        key={gc.label}
                                        type="button"
                                        onClick={() =>
                                            aplicarGrupoCanal(grupoCanal === gc.id && gc.id !== "" ? "" : gc.id)
                                        }
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold transition-all ${activo
                                            ? "bg-[#1677FF] text-white shadow-sm"
                                            : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#1677FF] hover:text-[#1677FF]"
                                            }`}
                                    >
                                        <IconoCanal className="h-3.5 w-3.5 shrink-0" />
                                        <span>{gc.label}</span>
                                        {totalGrupo !== null && (
                                            <span
                                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${activo ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                                                    }`}
                                            >
                                                {totalGrupo.toLocaleString("es-MX")}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}

                            {mostrarSubcanalesTradicional &&
                                SUBCANALES_TRADICIONAL.map((sub) => {
                                    const IconoSub = sub.Icon;
                                    const activo = grupoCanal === sub.id;
                                    const countSub = numeroSeguro(conteoGruposCanal?.[sub.id], 0);
                                    return (
                                        <button
                                            key={sub.id}
                                            type="button"
                                            onClick={() => aplicarGrupoCanal(activo ? "" : sub.id)}
                                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition-all ${activo
                                                ? "bg-[#1677FF] text-white shadow-sm"
                                                : "border border-slate-200 bg-white text-slate-600 hover:border-[#1677FF] hover:text-[#1677FF]"
                                                }`}
                                        >
                                            <IconoSub className="h-3 w-3 shrink-0" />
                                            <span>{sub.label}</span>
                                            <span className="text-[10px] opacity-80">
                                                ({countSub.toLocaleString("es-MX")})
                                            </span>
                                        </button>
                                    );
                                })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {soportaTipoRegistro && (
                                <div className="flex flex-wrap items-center gap-1 rounded-full border border-slate-200 bg-slate-50 p-1">
                                    <button
                                        type="button"
                                        onClick={() => aplicarTipoRegistro("")}
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${!tipoRegistro
                                            ? "bg-[#1677FF] text-white shadow-sm"
                                            : "text-slate-600 hover:text-[#1677FF]"
                                            }`}
                                    >
                                        <Layers className="h-3 w-3 shrink-0" />
                                        <span>Todos</span>
                                    </button>
                                    {datosTipoRegistro.map((item) => {
                                        const cat = textoSeguro(item?.nombre, "");
                                        const activo = normalizarTexto(tipoRegistro) === normalizarTexto(cat);
                                        return (
                                            <button
                                                key={cat}
                                                type="button"
                                                onClick={() => aplicarTipoRegistro(activo ? "" : cat)}
                                                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold transition ${activo
                                                    ? "bg-[#1677FF] text-white shadow-sm"
                                                    : "text-slate-700 hover:bg-white hover:text-[#1677FF]"
                                                    }`}
                                            >
                                                <span>{cat}</span>
                                                <span className={`rounded-full px-1.5 py-0.5 text-[9px] leading-none ${activo ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"}`}>
                                                    {formatoValor(item?.total)}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {esModuloProspectos && (
                                <select
                                    aria-label="Filtrar por asesor"
                                    value={asesorSeleccionado}
                                    onChange={(e) => aplicarAsesor(e.target.value)}
                                    className="h-8 max-w-[220px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-[#001E50] outline-none focus:border-[#1677FF]"
                                >
                                    <option value="">Todos los asesores</option>
                                    {opcionesAsesores.map((nombre) => (
                                        <option key={nombre} value={nombre}>
                                            {nombre}
                                        </option>
                                    ))}
                                </select>
                            )}

                            {hayFiltros && (
                                <button
                                    type="button"
                                    onClick={limpiarFiltros}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#1677FF] px-3.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-[#1264D6]"
                                >
                                    <Eraser className="h-3 w-3" />
                                    <span>Restablecer</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {errorResumen && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-bold text-red-700">
                        {textoError(errorResumen)}
                    </div>
                )}

                {/* PANEL ÚNICO: TOTAL DE LEADS */}
                <PanelTotalLeads
                    nombreModulo={textoSeguro(nombreModuloActivo, "Módulo")}
                    submoduloActivo={esModuloProspectos ? submoduloProspeccion : ""}
                    asesorActivo={asesorSeleccionado}
                    onLimpiarAsesor={() => aplicarAsesor("")}
                    etiquetaPeriodo={etiquetaPeriodoActivo}
                    grupoCanalActivo={grupoCanal}
                    onLimpiarGrupoCanal={() => aplicarGrupoCanal("")}
                    tipoRegistroActivo={tipoRegistro}
                    onLimpiarTipoRegistro={() => aplicarTipoRegistro("")}
                    totalLeads={totalLeads}
                    opcionesAgencias={Array.from(new Set([...opcionesAgencias, ...(agencia ? [agencia] : [])]))}
                    agenciaActiva={agencia}
                    onSeleccionarAgencia={aplicarAgencia}
                    cargandoResumen={cargandoResumen}
                />

                {/* SECCIÓN DE GRÁFICAS DE PROSPECCIÓN POR SUBMÓDULO: FUNNEL + CANAL */}
                {esModuloProspectos && !cargandoResumen && resumen && (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                        <div ref={funnelRef} className="lg:col-span-6">
                            <FunnelProspectosCRM
                                resumen={{ ...(resumen || {}), funnel: funnelEfectivo }}
                                submoduloActivo={submoduloProspeccion}
                                onExportar={() =>
                                    exportarNodoPNG(funnelRef, "funnel", `funnel_prospectos${sufijoArchivo}`)
                                }
                                exportando={exportandoKey === "funnel"}
                            />
                        </div>

                        <div ref={canalBarRef} className="lg:col-span-6">
                            <GraficaBarrasCanal
                                submoduloActivo={submoduloProspeccion}
                                datosDetallados={datosCanalDetallado}
                                datos3Grupos={datosCanal3Grupos}
                                cargando={cargandoResumen}
                                onExportar={() =>
                                    exportarNodoPNG(canalBarRef, "canal", `prospectos_por_canal${sufijoArchivo}`)
                                }
                                exportando={exportandoKey === "canal"}
                            />
                        </div>
                    </div>
                )}

                {/* GRÁFICA COMPLETA POR ASESOR ("Propietario del Prospecto") */}
                {esModuloProspectos && !cargandoResumen && resumen && (
                    <div ref={asesorBarRef} className="w-full overflow-visible">
                        <GraficaBarrasAsesor
                            datos={datosAsesores}
                            submoduloActivo={submoduloProspeccion}
                            asesorSeleccionado={asesorSeleccionado}
                            onSeleccionarAsesor={aplicarAsesor}
                            cargando={cargandoResumen || cargandoAsesores}
                            onExportar={() =>
                                exportarNodoPNG(asesorBarRef, "asesor", `prospectos_por_asesor${sufijoArchivo}`)
                            }
                            exportando={exportandoKey === "asesor"}
                        />
                    </div>
                )}

                {/* DISTRIBUCIÓN POR TIPO DE REGISTRO */}
                {soportaTipoRegistro && !cargandoResumen && resumen && (
                    <div ref={tipoRegistroBarRef}>
                        <GraficaBarrasTipoRegistro
                            datos={datosTipoRegistro}
                            modulo={modulo}
                            submoduloActivo={esModuloProspectos ? submoduloProspeccion : ""}
                            tipoRegistroSeleccionado={tipoRegistro}
                            onSeleccionarTipoRegistro={aplicarTipoRegistro}
                            onExportar={() =>
                                exportarNodoPNG(
                                    tipoRegistroBarRef,
                                    "tipo-registro",
                                    `${modulo}_por_tipo_de_registro${sufijoArchivo}`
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
                                <div className="inline-flex items-center gap-2 rounded-full bg-[#1677FF] px-3.5 py-1 text-xs font-bold text-white shadow-sm">
                                    <Table2 className="h-3.5 w-3.5" />
                                    <span>
                                        Lista · {modulo === "general" ? "Procesos comerciales" : textoSeguro(nombreModuloActivo, "Módulo")}
                                        {esModuloProspectos ? ` · ${textoSeguro(submoduloProspeccion)}` : ""}
                                    </span>
                                </div>
                                {soportaActividades && (
                                    <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-[#001E50]">
                                        Haz clic en cualquier fila para desplegar sus tareas vinculadas
                                    </span>
                                )}
                            </div>
                            <p className="mt-1.5 text-xs font-medium text-slate-500">
                                {cargandoTabla || errorTabla || fechasInvalidas
                                    ? "—"
                                    : numeroSeguro(totalRegistrosTabla, 0).toLocaleString("es-MX")}{" "}
                                registros encontrados{" "}
                                {esModuloProspectos && `(submódulo: ${textoSeguro(submoduloProspeccion)}) `}
                                {asesorSeleccionado && `(asesor / responsable: ${textoSeguro(asesorSeleccionado)}) `}
                                {hayFiltroCanal && `(subcanal/grupo: ${textoSeguro(grupoCanal)}) `}
                                {soportaTipoRegistro && tipoRegistro && `· Tipo: ${textoSeguro(tipoRegistro)}`}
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
                                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1677FF] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[#1264D6]"
                            >
                                <Search className="h-3.5 w-3.5" />
                                <span>Buscar</span>
                            </button>
                        </form>
                    </div>

                    {errorTabla && (
                        <p className="border-b border-red-100 bg-red-50 px-5 py-3 text-xs font-bold text-red-700">
                            {textoError(errorTabla)}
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
                                    {columnasTabla.map((columna, idxCol) => (
                                        <th
                                            key={`${textoSeguro(columna?.clave, "col")}-${idxCol}`}
                                            className="whitespace-nowrap px-3.5 py-3 text-[10px] font-extrabold uppercase tracking-wider"
                                        >
                                            {textoSeguro(columna?.etiqueta, "Columna")}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {registrosTabla.map((registro, i) => {
                                    const rowKey = textoSeguro(
                                        registro?.id_prospecto ??
                                        registro?.id_proceso_comercial ??
                                        registro?.id_actividad ??
                                        registro?.id_factura ??
                                        registro?.proceso_id ??
                                        registro?.id,
                                        String(i)
                                    );
                                    const idCruce = soportaActividades
                                        ? configCruce.obtenerId(registro)
                                        : null;
                                    const claveFila = textoSeguro(idCruce || rowKey, String(i));
                                    const expandida =
                                        soportaActividades && Boolean(filasExpandidas[claveFila]);
                                    const estadoAct = actividadesCache[claveFila];

                                    return (
                                        <Fragment key={`${rowKey}-${i}`}>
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
                                                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition ${expandida
                                                                ? "bg-[#1677FF] text-white shadow-sm"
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

                                                {columnasTabla.map((columna, idxCelda) => {
                                                    const claveCol = textoSeguro(columna?.clave, "");
                                                    const celdaTexto = mostrarCelda(
                                                        registro?.[claveCol],
                                                        claveCol
                                                    );
                                                    return (
                                                        <td
                                                            key={`${claveCol}-${idxCelda}`}
                                                            className="max-w-60 truncate whitespace-nowrap px-3.5 py-3 font-medium text-slate-700"
                                                            title={celdaTexto}
                                                        >
                                                            {celdaTexto}
                                                        </td>
                                                    );
                                                })}
                                            </tr>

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
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1677FF] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                                                                        <Activity className="h-3 w-3" />
                                                                        Tareas y actividades vinculadas
                                                                    </span>
                                                                    <span className="text-xs font-bold text-[#001E50]">
                                                                        ID {configCruce.etiquetaSingular}:{" "}
                                                                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-[#1677FF]">
                                                                            {textoSeguro(idCruce, "Sin ID")}
                                                                        </code>
                                                                    </span>
                                                                    {asesorSeleccionado && (
                                                                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                                                            Responsable: {textoSeguro(asesorSeleccionado)}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {estadoAct?.cargado && (
                                                                    <span className="text-[11px] font-bold text-slate-500">
                                                                        {numeroSeguro(estadoAct.total, 0)}{" "}
                                                                        {numeroSeguro(estadoAct.total, 0) === 1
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
                                                                    <span>{numeroSeguro(estadoAct.pagina, 1)} / {numeroSeguro(estadoAct.paginas, 1)}</span>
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
                                                                    Buscando tareas asociadas al ID {textoSeguro(idCruce)}...
                                                                </div>
                                                            ) : estadoAct?.error ? (
                                                                <p className="p-4 text-xs font-bold text-red-600">
                                                                    {textoError(estadoAct.error)}
                                                                </p>
                                                            ) : estadoAct?.registros?.length > 0 ? (
                                                                <div className="max-h-72 overflow-x-auto overflow-y-auto">
                                                                    <table className="min-w-full text-left text-[11px]">
                                                                        <thead className="border-b border-slate-200 bg-slate-100/80 text-[#001E50]">
                                                                            <tr>
                                                                                {(estadoAct.columnas || []).map((colAct, idxActCol) => (
                                                                                    <th
                                                                                        key={`${textoSeguro(colAct?.clave, "actcol")}-${idxActCol}`}
                                                                                        className="whitespace-nowrap px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider"
                                                                                    >
                                                                                        {textoSeguro(colAct?.etiqueta, "Columna")}
                                                                                    </th>
                                                                                ))}
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-slate-100">
                                                                            {estadoAct.registros.map((act, idxAct) => (
                                                                                <tr
                                                                                    key={`${textoSeguro(act?.id_actividad ?? act?.id, String(idxAct))}-${idxAct}`}
                                                                                    className="hover:bg-sky-50/40"
                                                                                >
                                                                                    {(estadoAct.columnas || []).map((colAct, idxActCelda) => {
                                                                                        const claveAct = textoSeguro(colAct?.clave, "");
                                                                                        const esComentario =
                                                                                            esColumnaComentario(claveAct) ||
                                                                                            esColumnaComentario(colAct?.etiqueta);

                                                                                        const textoAct = esComentario
                                                                                            ? obtenerCampoComentarios(act)
                                                                                            : mostrarCelda(act?.[claveAct], claveAct);

                                                                                        return (
                                                                                            <td
                                                                                                key={`${claveAct}-${idxActCelda}`}
                                                                                                className={`px-3 py-2 text-slate-700 ${esComentario
                                                                                                    ? "min-w-[260px] max-w-md whitespace-normal break-words font-normal text-slate-600"
                                                                                                    : "max-w-56 truncate whitespace-nowrap font-medium"
                                                                                                    }`}
                                                                                                title={textoAct}
                                                                                            >
                                                                                                {textoAct}
                                                                                            </td>
                                                                                        );
                                                                                    })}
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

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-xs text-slate-600">
                        <span className="font-medium">
                            Página{" "}
                            <strong className="text-[#001E50]">
                                {numeroSeguro(tabla?.pagina, pagina)}
                            </strong>{" "}
                            de <strong className="text-[#001E50]">{paginasTotalesTabla}</strong> ·
                            máximo 25 registros por página
                        </span>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setPagina(Math.max(1, numeroSeguro(tabla?.pagina, pagina) - 1))}
                                disabled={cargandoTabla || numeroSeguro(tabla?.pagina, pagina) <= 1}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1677FF] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#1264D6] disabled:opacity-40"
                            >
                                <ArrowLeft size={14} /> Anterior
                            </button>
                            <button
                                type="button"
                                onClick={() => setPagina(numeroSeguro(tabla?.pagina, pagina) + 1)}
                                disabled={cargandoTabla || numeroSeguro(tabla?.pagina, pagina) >= paginasTotalesTabla}
                                className="inline-flex items-center gap-1 rounded-full bg-[#1677FF] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#1264D6] disabled:opacity-40"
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