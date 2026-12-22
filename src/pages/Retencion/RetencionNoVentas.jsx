// src/pages/Retencion/RetencionNoVentas.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { ChatDrawer } from "../Digitales/DigitalesBandeja";
import {
    LINEAS_WHATSAPP,
    obtenerNumerosWhatsAppUsuario,
    obtenerEtiquetaLinea,
} from "../../config/lineasWhatsApp";
import { createPortal } from "react-dom";
import ReactECharts from "echarts-for-react";
import * as echarts from "echarts";
import {
    Activity,
    BarChart3,
    Car,
    CarFront,
    Cake,
    CircleX,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    Gauge,
    Mail,
    MapPin,
    MessageCircle,
    Phone,
    PhoneCall,
    Plus,
    RefreshCw,
    Search,
    Table2,
    Trash2,
    TrendingUp,
    Wallet,
    Wrench,
    X,
    FileSpreadsheet,
    WalletCards,
    XCircle,
} from "lucide-react";
import * as XLSX from "xlsx";


import {
    apiRetencion,
    obtenerOpcionesRetencionNoVentas,
    obtenerOrdenesRetencion,
} from "../../lib/apiRetencion";

const NAVY = "#131E5C";
const ACCENT = "#378ADD";

// Las agencias de servicio se obtienen dinámicamente desde las opciones del backend.

const AGENCIAS_VW_GRUPO = [
    "VW Cordoba",
    "VW Orizaba",
    "VW Poza Rica",
    "VW Tuxtepec",
    "VW Tuxpan",
];

const WHATSAPP_NUMERO_SERVICIO_CBA = "522711076834";
const WHATSAPP_NUMERO_SERVICIO_OBA = "522721831635";
const STORAGE_LINEA_RETENCION = "retencion_numero_servicio_activo";

// Mantiene las dos líneas conocidas como respaldo y agrega automáticamente
// las líneas de servicio/postventa registradas en la configuración central.
const LINEAS_WHATSAPP_SERVICIO_BASE = [
    { numero: WHATSAPP_NUMERO_SERVICIO_CBA, etiqueta: "Servicio Córdoba" },
    { numero: WHATSAPP_NUMERO_SERVICIO_OBA, etiqueta: "Servicio Orizaba" },
];

const LINEAS_WHATSAPP_SERVICIO_CONFIG = Object.keys(LINEAS_WHATSAPP || {})
    .map((numero) => ({
        numero: normalizaTelefonoMx(numero),
        etiqueta: obtenerEtiquetaLinea(numero),
    }))
    .filter((linea) => /servicio|postventa|posventa/i.test(linea.etiqueta || ""));

const LINEAS_WHATSAPP_SERVICIO = Array.from(
    new Map(
        [...LINEAS_WHATSAPP_SERVICIO_BASE, ...LINEAS_WHATSAPP_SERVICIO_CONFIG]
            .filter((linea) => linea.numero)
            .map((linea) => [linea.numero, linea])
    ).values()
);

const NUMEROS_WHATSAPP_SERVICIO = LINEAS_WHATSAPP_SERVICIO.map((linea) => linea.numero);


const SEGMENTO_COLORS = ["#378ADD", "#1D9E75", "#D85A30", "#7F77DD", "#D4537E", "#F0A500"];
const ESTADO_COLORS = {
    "Retenido / Activo": "#1D9E75",
    "En riesgo / Semiactivo": "#F0A500",
    "Desertor / Perdido": "#D85A30",
};

const CATEGORIAS_RETENCION = [
    "Retenido / Activo",
    "En riesgo / Semiactivo",
    "Desertor / Perdido",
];

// Meses calendario COMPLETOS desde la última OS. Misma ventana que Django:
// hasta 12 = retenido, 13-18 = riesgo, más de 18 = perdido.
function restarMesesFecha(fecha, cantidad) {
    const year = fecha.getFullYear();
    const month = fecha.getMonth() - cantidad;
    const ultimoDia = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(fecha.getDate(), ultimoDia));
}
function calcularRetencionNoVentas(fechaUltimaOS, fechaAnalisis = new Date()) {
    const fecha = parseFechaLocal(fechaUltimaOS);
    if (!fecha) return { meses: null, categoria: "Sin datos" };
    const hoy = new Date(fechaAnalisis.getFullYear(), fechaAnalisis.getMonth(), fechaAnalisis.getDate());
    let meses = Math.max(0, (hoy.getFullYear() - fecha.getFullYear()) * 12 + hoy.getMonth() - fecha.getMonth());
    if (meses > 0 && fecha > restarMesesFecha(hoy, meses)) meses -= 1;
    const categoria = meses <= 12 ? CATEGORIAS_RETENCION[0]
        : meses <= 18 ? CATEGORIAS_RETENCION[1] : CATEGORIAS_RETENCION[2];
    return { meses, categoria };
}

const MESES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const SEMANAS = Array.from({ length: 52 }, (_, i) => i + 1);
const ANIO_ACTUAL = String(new Date().getFullYear());

// NUEVO: opciones de estado de contacto (solo visual por ahora)
const CONTACTO_OPCIONES = [
    "Sin contactar",
    "Contactado No Responde",
    "Contactado Con Respuesta",
];

// NUEVO: estados de las tareas del cliente
const ESTADO_TAREA_LABELS = {
    pendiente: "Pendiente",
    en_progreso: "En progreso",
    completada: "Completada",
    cancelada: "Cancelada",
};

const ESTADO_TAREA_COLORS = {
    pendiente: { bg: "#94a3b81a", text: "#64748b" },
    en_progreso: { bg: `${ACCENT}1a`, text: ACCENT },
    completada: { bg: "#1D9E751a", text: "#1D9E75" },
    cancelada: { bg: "#D85A301a", text: "#D85A30" },
};

// ---- Tooltip compartido para ECharts (estilo consistente con el resto del CRM) ----
const ECHART_TOOLTIP_BASE = {
    backgroundColor: "#ffffff",
    borderColor: "#e5e7eb",
    borderWidth: 1,
    borderRadius: 12,
    padding: [10, 14],
    textStyle: { color: "#334155", fontSize: 12, fontWeight: 600 },
    extraCssText: "box-shadow: 0 8px 24px rgba(19,30,92,.12);",
};

function parseFechaLocal(fecha) {
    if (!fecha) return null;
    const partes = String(fecha).split("-").map(Number);
    if (partes.length < 3) return null;
    const [anio, mes, dia] = partes;
    if (!anio || !mes || !dia) return null;
    return new Date(anio, mes - 1, dia);
}

// Días naturales completos desde la última OS hasta la fecha local actual.
// Fechas ausentes, imposibles o futuras no se convierten en números engañosos.
function diasSinServicio(fechaUltimaOS, hoy = new Date()) {
    const texto = String(fechaUltimaOS || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
    const [anio, mes, dia] = texto.split("-").map(Number);
    const fecha = new Date(anio, mes - 1, dia);
    if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null;
    const inicioUTC = Date.UTC(anio, mes - 1, dia);
    const hoyUTC = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    return inicioUTC > hoyUTC ? null : Math.round((hoyUTC - inicioUTC) / 86400000);
}

// Cada mes equivale a 30 días completos: 0-29 días = 0 meses.
function mesesDesdeUltimaOS30(fechaUltimaOS, hoy = new Date()) {
    const dias = diasSinServicio(fechaUltimaOS, hoy);
    return dias === null ? null : Math.floor(dias / 30);
}

function obtenerSemana(fecha) {
    const date = parseFechaLocal(fecha);
    if (!date) return 0;
    const inicio = new Date(date.getFullYear(), 0, 1);
    const dias = Math.floor((date - inicio) / 86400000);
    return Math.ceil((dias + inicio.getDay() + 1) / 7);
}

function numeroSeguro(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
    const limpio = String(valor).replaceAll(",", "").replace(/[^0-9.\-]/g, "");
    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : 0;
}

function normalizarTexto(valor) {
    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function normalizaTelefonoMx(telefono) {
    const digits = String(telefono || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("521") && digits.length === 13) return `52${digits.slice(3)}`;
    if (digits.length === 10) return `52${digits}`;
    if (digits.length === 12 && digits.startsWith("52")) return digits;
    return digits;
}

function formateaTelUi(telefono) {
    const digits = normalizaTelefonoMx(telefono);
    if (!digits) return "";
    if (digits.length === 12 && digits.startsWith("52")) {
        const nacional = digits.slice(2);
        return `+52 ${nacional.slice(0, 3)} ${nacional.slice(3, 6)} ${nacional.slice(6)}`;
    }
    return `+${digits}`;
}

function obtenerRolUsuario(user) {
    const rol =
        user?.rol ??
        user?.role ??
        user?.rol_usuario ??
        user?.tipo_usuario ??
        "";

    if (typeof rol === "string") {
        return normalizarTexto(rol);
    }

    return normalizarTexto(
        rol?.nombre ||
        rol?.name ||
        rol?.descripcion ||
        ""
    );
}

function obtenerPermisosUsuario(user) {
    const permisos = Array.isArray(user?.permisos)
        ? user.permisos
        : [];

    return permisos
        .map((permiso) => {
            if (typeof permiso === "string") {
                return normalizarTexto(permiso);
            }

            return normalizarTexto(
                permiso?.codigo ||
                permiso?.nombre ||
                permiso?.name ||
                ""
            );
        })
        .filter(Boolean);
}

function obtenerEtiquetaLineaServicio(numero) {
    return LINEAS_WHATSAPP_SERVICIO.find((linea) => linea.numero === normalizaTelefonoMx(numero))?.etiqueta || "Línea de servicio";
}

function moneda(valor) {
    return numeroSeguro(valor).toLocaleString("es-MX", {
        style: "currency",
        currency: "MXN",
        maximumFractionDigits: 0,
    });
}

function moneda_compacta(valor) {
    const n = numeroSeguro(valor);
    if (Math.abs(n) >= 1000000) return `$${(n / 1000000).toFixed(1)}M`;
    if (Math.abs(n) >= 1000) return `$${(n / 1000).toFixed(0)}k`;
    return moneda(n);
}

function numero(valor) {
    return numeroSeguro(valor).toLocaleString("es-MX");
}

function promedio(total, cantidad) {
    if (!cantidad) return 0;
    return total / cantidad;
}

function formatDate(fecha) {
    const date = parseFechaLocal(fecha);
    if (!date) return "—";
    return date.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatTelefono(telefono) {
    const limpio = String(telefono || "").trim();
    if (!limpio) return "";
    return `+52 ${limpio}`;
}

function iniciales(nombre) {
    const partes = String(nombre || "").trim().split(/\s+/).filter(Boolean);
    if (partes.length === 0) return "?";
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

function mapearOrden(item) {
    const fechaBase = item.fecha_ultima_os || item.fecha_venta;
    const fechaParseada = parseFechaLocal(fechaBase);
    const retencion = calcularRetencionNoVentas(item.fecha_ultima_os);

    return {
        id: item.vin,
        vin: item.vin || "",
        agencia: item.agencia || "Sin agencia",
        fecha_venta: item.fecha_venta || "",
        fecha_salida: item.fecha_salida || "",
        numero_nota: item.numero_nota || "",
        total_nota: numeroSeguro(item.total_nota_numero ?? item.total_nota),
        marca: item.marca || "Sin marca",
        modelo_codigo: item.modelo_codigo || "",
        modelo_nombre: item.modelo_nombre || "Sin modelo",
        condicion_vehiculo: item.condicion_vehiculo || "",
        nombre_cliente: item.nombre_cliente || "Sin cliente",
        cumpleanos:
            item.cumpleaños ??
            item.cumpleanos ??
            item.Cumpleaños ??
            item.Cumpleanos ??
            "",
        telefono_cliente: item.telefono_cliente || "",
        telefono_cliente2: item.telefono_cliente2 || "",
        telefono_cliente3: item.telefono_cliente3 || "",
        correo_cliente: item.correo_cliente || "",
        ultima_orden_servicio: item.ultima_orden_servicio || "",
        tipo_orden: item.tipo_orden || "",
        subtipo_orden: item.subtipo_orden || "Sin subtipo",
        fecha_primera_os: item.fecha_primera_os || "",
        fecha_ultima_os: item.fecha_ultima_os || "",
        situacion_os: item.situacion_os || "Sin situación",
        cliente_vehiculo: item.cliente_vehiculo || "",
        placa_vehiculo: item.placa_vehiculo || "",
        kilometraje: item.kilometraje || "",
        medio_contacto: item.medio_contacto || "Sin dato",
        total_ultimo_servicio: numeroSeguro(item.total_ultimo_servicio_numero ?? item.total_ultimo_servicio),
        estado_actividad: retencion.categoria,
        meses_desde_venta: retencion.meses,
        segmento: retencion.categoria,
        anio: fechaParseada ? fechaParseada.getFullYear() : 0,
        mes: fechaParseada ? fechaParseada.getMonth() + 1 : 0,
        semana: obtenerSemana(fechaBase),
    };
}

function estadoBadgeClass(estado) {
    const valor = normalizarTexto(estado);
    if (valor === "retenido / activo") return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
    if (valor === "en riesgo / semiactivo") return "bg-amber-50 text-amber-700 ring-1 ring-amber-200";
    if (valor === "desertor / perdido") return "bg-rose-50 text-rose-700 ring-1 ring-rose-200";
    return "bg-slate-100 text-slate-600 ring-1 ring-slate-200";
}
// ---- Cumpleaños ----

function diasParaCumpleanos(fechaCumpleanos) {
    const fecha = parseFechaLocal(fechaCumpleanos);

    if (!fecha) return null;

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    let proximoCumpleanos = new Date(
        hoy.getFullYear(),
        fecha.getMonth(),
        fecha.getDate()
    );

    proximoCumpleanos.setHours(0, 0, 0, 0);

    if (proximoCumpleanos < hoy) {
        proximoCumpleanos = new Date(
            hoy.getFullYear() + 1,
            fecha.getMonth(),
            fecha.getDate()
        );

        proximoCumpleanos.setHours(0, 0, 0, 0);
    }

    return Math.round(
        (proximoCumpleanos.getTime() - hoy.getTime()) / 86400000
    );
}

function obtenerEstadoCumpleanos(fechaCumpleanos) {
    const dias = diasParaCumpleanos(fechaCumpleanos);

    if (dias === null || dias > 5) {
        return null;
    }

    if (dias === 0) {
        return {
            dias,
            texto: "Cumpleaños hoy",
            clase: "border-green-600 bg-green-100 text-green-700",
        };
    }

    if (dias <= 3) {
        return {
            dias,
            texto:
                dias === 1
                    ? "Cumpleaños mañana"
                    : `Cumpleaños en ${dias} días`,
            clase: "border-amber-200 bg-amber-50 text-amber-600",
        };
    }

    return {
        dias,
        texto: `Cumpleaños en ${dias} días`,
        clase: "border-blue-200 bg-blue-50 text-blue-600",
    };
}


// ---- Indicadores compactos, estilo Servicio / Citas ----
function KpiCard({ icon: Icon, label, value, sub, color }) {
    return (
        <div className="group flex min-h-[220px] flex-col rounded-2xl border border-[#DCE3EF] bg-white p-4 shadow-[0_2px_5px_rgba(7,29,73,0.05)] transition hover:border-[#BACBE4] hover:shadow-md">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#071D49] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                </span>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            </div>
            <div className="flex flex-1 flex-col items-center justify-center py-5 text-center">
                <div className="max-w-full break-words text-[clamp(1.3rem,1.6vw,1.85rem)] font-black tracking-tight text-[#071D49]">
                    {value}
                </div>
                <div className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {sub}
                </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-full w-full rounded-full" style={{ backgroundColor: color }} />
            </div>
        </div>
    );
}

// ---- Medidor semicircular de retorno: escala 0 a 100 %, sin meta inventada ----
function KpiRetorno({ porcentaje, activos, total }) {
    const pct = Number.isFinite(porcentaje)
        ? Math.max(0, Math.min(100, porcentaje))
        : 0;
    const angulo = Math.PI * (1 - pct / 100);
    const agujaX = 110 + 69 * Math.cos(angulo);
    const agujaY = 112 - 69 * Math.sin(angulo);

    return (
        <div className="flex min-h-[220px] flex-col items-center rounded-2xl border border-[#DCE3EF] bg-white px-3 py-4 shadow-[0_2px_5px_rgba(7,29,73,0.05)] transition hover:border-[#BACBE4] hover:shadow-md">
            <div className="self-start rounded-full bg-[#071D49] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                Retorno
            </div>
            <svg
                className="mt-1 w-full max-w-[220px]"
                viewBox="0 0 220 128"
                role="img"
                aria-label={`Porcentaje de retorno: ${pct.toFixed(1)} por ciento`}
            >
                <path
                    d="M 22 112 A 88 88 0 0 1 198 112"
                    fill="none"
                    stroke="#EAF0F7"
                    strokeWidth="16"
                    strokeLinecap="round"
                />
                <path
                    d="M 22 112 A 88 88 0 0 1 198 112"
                    fill="none"
                    stroke="#36BAEE"
                    strokeWidth="16"
                    strokeLinecap="round"
                    pathLength="100"
                    strokeDasharray={`${pct} 100`}
                />
                <line
                    x1="110"
                    y1="112"
                    x2={agujaX}
                    y2={agujaY}
                    stroke="#0879E8"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                />
                <circle cx="110" cy="112" r="9" fill="white" stroke="#0879E8" strokeWidth="4" />
                <text x="13" y="126" fontSize="10" fill="#8091AD">0</text>
                <text x="106" y="17" textAnchor="middle" fontSize="10" fill="#8091AD">50</text>
                <text x="199" y="126" textAnchor="middle" fontSize="10" fill="#8091AD">100</text>
            </svg>
            <div className="-mt-1 text-center">
                <div className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-[#42628B]">
                    Retorno de servicio
                </div>
                <div className="mt-1 text-xl font-black text-[#071D49]">
                    {pct.toFixed(1)}%
                </div>
                <div className="mt-1 text-[10px] font-semibold text-slate-500">
                    {numero(activos)} de {numero(total)} vehículos
                </div>
            </div>
        </div>
    );
}


// ---- Filtros ----
function PillSelect({ value, onChange, children, icon: Icon }) {
    return (
        <div className="relative w-full">
            {Icon ? (
                <Icon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            ) : null}

            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className={`h-9 w-full appearance-none rounded-full border border-slate-200 bg-white py-1 ${Icon ? "pl-7" : "pl-3"
                    } pr-7 text-[11px] font-bold text-slate-600 outline-none transition hover:border-slate-300 focus:ring-2 focus:ring-blue-100`}
            >
                {children}
            </select>

            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
        </div>
    );
}

// ---- Tabla ----
function TablaClientes({ datos, totalRegistros, pagina, totalPaginas, cargando, onCambiarPagina, onAbrirDetalle, onAbrirChat }) {
    const [fechaHoy, setFechaHoy] = useState(() => new Date());
    useEffect(() => {
        const intervalo = setInterval(() => setFechaHoy(new Date()), 60000);
        return () => clearInterval(intervalo);
    }, []);
    const datosTabla = useMemo(() => {
        const ordenados = [...datos].sort((a, b) => {
            const diasA = diasParaCumpleanos(a.cumpleanos);
            const diasB = diasParaCumpleanos(b.cumpleanos);

            const cumpleProximoA =
                diasA !== null && diasA >= 0 && diasA <= 5;

            const cumpleProximoB =
                diasB !== null && diasB >= 0 && diasB <= 5;

            if (cumpleProximoA && !cumpleProximoB) return -1;
            if (!cumpleProximoA && cumpleProximoB) return 1;

            if (cumpleProximoA && cumpleProximoB) {
                return diasA - diasB;
            }

            return 0;
        });
        return ordenados;
    }, [datos]);

    return (
        <div className="overflow-hidden rounded-2xl border bg-white"
            style={{ borderColor: "#E4E7F0", boxShadow: "0 4px 16px rgba(19,30,92,.04)" }}>
            <div className="flex items-center justify-between border-b px-5 py-3"
                style={{ borderColor: "#E4E7F0" }}>
                <div className="text-sm font-extrabold" style={{ color: NAVY }}>
                    {totalRegistros.toLocaleString("es-MX")} vehículos
                </div>

                {totalPaginas > 1 ? (
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={cargando || pagina <= 1}
                            onClick={() => onCambiarPagina(pagina - 1)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="min-w-[100px] text-center text-xs font-semibold text-slate-600">
                            Página {pagina} de {totalPaginas}
                        </span>
                        <button
                            type="button"
                            disabled={cargando || pagina >= totalPaginas}
                            onClick={() => onCambiarPagina(pagina + 1)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                ) : null}
            </div>

            <div className="max-h-[62vh] overflow-auto overscroll-contain" role="region" aria-label="Tabla de vehículos de retención" tabIndex={0}>
                <table className="min-w-[1450px] table-fixed text-sm">
                    <colgroup>
                        <col className="w-[8%]" />
                        <col className="w-[17%]" />
                        <col className="w-[11%]" />
                        <col className="w-[10%]" />
                        <col className="w-[14%]" />
                        <col className="w-[7%]" />
                        <col className="w-[9%]" />
                        <col className="w-[9%]" />
                        <col className="w-[8%]" />
                        <col className="w-[9%]" />
                        <col className="w-[6%]" />
                    </colgroup>
                    <thead className="sticky top-0 z-10">
                        <tr className="text-left" style={{ backgroundColor: NAVY }}>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Dealer</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Cliente</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Vehículo</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">
                                    Tipo de OS
                                </div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Segmento de retención</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5 text-right" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center justify-end gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Meses sin OS</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Primera OS</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Última OS</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5 text-right" style={{ backgroundColor: NAVY }}>
                                <div className="flex flex-col items-center justify-center text-center text-[9px] font-bold uppercase leading-tight tracking-normal text-white">
                                    <span className="whitespace-nowrap">MESES DESDE EL</span>
                                    <span className="whitespace-nowrap">ÚLTIMO SERVICIO</span>
                                </div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5 text-right" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center justify-end gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Total servicio</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5 text-center" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Acciones</div>
                            </th>
                        </tr>
                    </thead>

                    <tbody>
                        {datosTabla.map((item, index) => (
                            <tr
                                key={`${item.vin}-${index}`}
                                onDoubleClick={() => onAbrirDetalle(item)}
                                className="cursor-pointer transition-colors odd:bg-white even:bg-[#EAF1FF] hover:bg-blue-50/70 active:bg-blue-100/70"
                                title="Ver detalle del vehículo"
                            >
                                <td className="border-b border-r border-slate-100 px-3 py-2.5">
                                    <span className="block truncate text-xs font-bold text-slate-600">{item.agencia}</span>
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5">
                                    <div className="flex items-center gap-2.5">
                                        <div
                                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white"
                                            style={{ backgroundColor: NAVY }}
                                        >
                                            {iniciales(item.nombre_cliente)}
                                        </div>

                                        <div className="min-w-0">
                                            <div className="flex items-start gap-2">
                                                <div
                                                    className="max-w-[260px] font-bold leading-4 text-slate-800"
                                                    style={{
                                                        display: "-webkit-box",
                                                        WebkitLineClamp: 2,
                                                        WebkitBoxOrient: "vertical",
                                                        overflow: "hidden",
                                                    }}
                                                    title={item.nombre_cliente}
                                                >
                                                    {item.nombre_cliente}
                                                </div>

                                                {(() => {
                                                    const cumple = obtenerEstadoCumpleanos(item.cumpleanos);

                                                    if (!cumple) return null;

                                                    return (
                                                        <div
                                                            title={cumple.texto}
                                                            className={`flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${cumple.clase}`}
                                                        >
                                                            <Cake className="h-3.5 w-3.5" />
                                                            <span>{cumple.texto}</span>
                                                        </div>
                                                    );
                                                })()}
                                            </div>


                                            <div className="truncate text-xs text-slate-400">
                                                {item.telefono_cliente ? formatTelefono(item.telefono_cliente) : "Sin teléfono"}
                                            </div>
                                            {item.telefono_cliente2 ? (
                                                <div className="truncate text-xs text-slate-400">
                                                    {formatTelefono(item.telefono_cliente2)}
                                                </div>
                                            ) : null}
                                            {item.telefono_cliente3 ? (
                                                <div className="truncate text-xs text-slate-400">
                                                    {formatTelefono(item.telefono_cliente3)}
                                                </div>
                                            ) : null}
                                            <div className="truncate text-xs text-slate-400">
                                                {item.correo_cliente || "Sin correo"}
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5">
                                    <div className="truncate font-semibold text-slate-700">
                                        {item.marca} {item.modelo_nombre}
                                    </div>
                                    <div className="truncate text-xs text-slate-400">{item.vin || "—"}</div>
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
                                    {item.tipo_orden || "—"}
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5">
                                    <span className={`inline-block rounded-full px-2 py-1 text-[11px] font-bold ${estadoBadgeClass(item.segmento)}`}>
                                        {item.segmento}
                                    </span>
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-right font-semibold text-slate-600">
                                    {item.meses_desde_venta ?? "—"}
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-xs text-slate-600 whitespace-nowrap" title="Fecha de alta al parque (primera OS registrada)">
                                    {formatDate(item.fecha_primera_os)}
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-slate-600">
                                    <div className="truncate">{item.ultima_orden_servicio || "—"}</div>
                                    <div className="text-xs text-slate-400">{formatDate(item.fecha_ultima_os)}</div>
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-right font-semibold text-slate-600 tabular-nums">
                                    {mesesDesdeUltimaOS30(item.fecha_ultima_os, fechaHoy) ?? "—"}
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-right font-black text-slate-800">
                                    {moneda(item.total_ultimo_servicio)}
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5">
                                    <div className="flex items-center justify-center">
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onAbrirChat(item);
                                            }}

                                            title="Enviar mensaje"
                                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700"
                                        >
                                            <MessageCircle className="h-4 w-4" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}

                        {datosTabla.length === 0 ? (
                            <tr>
                                <td colSpan={11} className="px-4 py-14 text-center text-slate-400">
                                    Sin resultados para los filtros seleccionados.
                                </td>
                            </tr>
                        ) : null}
                    </tbody>
                </table>
            </div>

            {cargando ? (
                <div className="flex items-center justify-center gap-2 border-t px-5 py-3 text-xs font-semibold text-slate-400" style={{ borderColor: "#E4E7F0", backgroundColor: "#F7F8FC" }}>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-blue-500" />
                    Cargando página {pagina}…
                </div>
            ) : (
                <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    style={{ borderColor: "#E4E7F0", backgroundColor: "#F7F8FC" }}>
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-500">
                                {totalRegistros.toLocaleString("es-MX")} vehículos
                            </span>
                        </div>
                    </div>
                    {totalPaginas > 1 ? (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={cargando || pagina <= 1}
                                onClick={() => onCambiarPagina(1)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                title="Ir a la primera página"
                            >
                                <ChevronLeft className="h-4 w-4" />
                                <span className="sr-only">Primera</span>
                            </button>
                            <button
                                type="button"
                                disabled={cargando || pagina <= 1}
                                onClick={() => onCambiarPagina(pagina - 1)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                title="Página anterior"
                            >
                                <ChevronLeft className="h-4 w-4 -ml-1" />
                            </button>
                            <span className="min-w-[100px] text-center text-xs font-semibold text-slate-600">
                                Página {pagina} de {totalPaginas}
                            </span>
                            <button
                                type="button"
                                disabled={cargando || pagina >= totalPaginas}
                                onClick={() => onCambiarPagina(pagina + 1)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                title="Página siguiente"
                            >
                                <ChevronRight className="h-4 w-4 -mr-1" />
                            </button>
                            <button
                                type="button"
                                disabled={cargando || pagina >= totalPaginas}
                                onClick={() => onCambiarPagina(totalPaginas)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                title="Ir a la última página"
                            >
                                <ChevronRight className="h-4 w-4" />
                                <span className="sr-only">Última</span>
                            </button>
                        </div>
                    ) : null}
                </div>
            )}
        </div>
    );
}

// ---- Ranking con barras de progreso ----
const RANK_COLORS = ["#F0A500", "#94a3b8", "#D85A30"];

function RankList({ items, from, to, valueFormatter = numero, startRank = 0, max: maxOverride, mostrarPorcentaje = false }) {
    const max = maxOverride ?? (items.reduce((acc, i) => Math.max(acc, i.value), 1) || 1);
    const totalRanking = items.reduce((acc, item) => acc + Number(item.value || 0), 0);

    return (
        <div className="space-y-3.5">
            {items.map((item, index) => {
                const pct = Math.max((item.value / max) * 100, 4);
                const rank = startRank + index;
                const rankColor = RANK_COLORS[rank] || NAVY;
                return (
                    <div key={item.name} className="flex items-center gap-3">
                        <div
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white"
                            style={{ backgroundColor: rankColor }}
                        >
                            {rank + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center justify-between gap-2">
                                <span className="truncate text-xs font-bold text-slate-600">{item.name}</span>
                                <span className="shrink-0 text-xs font-black text-slate-800">
                                    {valueFormatter(item.value)}
                                    {mostrarPorcentaje && totalRanking > 0 ? (
                                        <span className="ml-1.5 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-600">
                                            {(100 * item.value / totalRanking).toFixed(1)}%
                                        </span>
                                    ) : null}
                                </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                    className="h-full rounded-full transition-all"
                                    style={{
                                        width: `${pct}%`,
                                        background: `linear-gradient(90deg, ${from}, ${to})`,
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

// ---- Tarjeta de resumen de segmento ----
function TarjetaSegmento({ icon: Icon, label, value, color, children }) {
    return (
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 transition hover:shadow-lg hover:shadow-slate-200/60">
            <div
                className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-[0.08] transition duration-300 group-hover:scale-110"
                style={{ backgroundColor: color }}
            />
            <div className="relative flex items-center gap-3">
                <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${color}18`, color }}
                >
                    <Icon className="h-5 w-5" />
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    {label}
                </div>
            </div>
            {children ? (
                <div className="relative mt-4">{children}</div>
            ) : (
                <div className="relative mt-4 text-3xl font-black text-slate-800">{value}</div>
            )}
        </div>
    );
}

function DesgloseSegmento({ datos, segmento }) {
    const porModeloEstado = useMemo(() => {
        const map = new Map();
        datos.forEach((item) => {
            const clave = item.modelo_nombre || "Sin modelo";
            if (!map.has(clave)) map.set(clave, { name: clave, Retenido: 0, Riesgo: 0, Desertor: 0 });
            const actual = map.get(clave);
            if (item.estado_actividad === CATEGORIAS_RETENCION[0]) actual.Retenido += 1;
            else if (item.estado_actividad === CATEGORIAS_RETENCION[1]) actual.Riesgo += 1;
            else actual.Desertor += 1;
        });
        return Array.from(map.values())
            .sort((a, b) => (b.Retenido + b.Riesgo + b.Desertor) - (a.Retenido + a.Riesgo + a.Desertor))
            .slice(0, 10)
            .reverse();
    }, [datos]);

    const desglose = useMemo(() => {
        return [...datos]
            .sort((a, b) => String(b.fecha_ultima_os).localeCompare(String(a.fecha_ultima_os)))
            .slice(0, 150);
    }, [datos]);

    const opcionModeloEstado = useMemo(() => {
        const nombres = porModeloEstado.map((d) => d.name);
        return {
            grid: { left: 8, right: 24, top: 8, bottom: 8, containLabel: true },
            tooltip: {
                trigger: "axis",
                axisPointer: { type: "shadow" },
                ...ECHART_TOOLTIP_BASE,
            },
            legend: {
                data: ["Retenido", "En riesgo", "Desertor"],
                bottom: 0,
                itemWidth: 12,
                itemHeight: 12,
                icon: "circle",
                textStyle: { fontSize: 11, color: "#64748b", fontWeight: 600 },
            },
            xAxis: {
                type: "value",
                axisLine: { show: false },
                axisTick: { show: false },
                splitLine: { lineStyle: { color: "#f1f5f9" } },
                axisLabel: { color: "#94a3b8", fontSize: 11 },
            },
            yAxis: {
                type: "category",
                data: nombres,
                axisLine: { show: false },
                axisTick: { show: false },
                axisLabel: { color: "#475569", fontSize: 11, fontWeight: 600 },
            },
            series: [
                {
                    name: "Retenido",
                    type: "bar",
                    stack: "estado",
                    barWidth: 16,
                    data: porModeloEstado.map((d) => d.Retenido),
                    itemStyle: {
                        color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                            { offset: 0, color: "#6BB3F0" },
                            { offset: 1, color: ACCENT },
                        ]),
                    },
                },
                {
                    name: "En riesgo",
                    type: "bar",
                    stack: "estado",
                    barWidth: 16,
                    data: porModeloEstado.map((d) => d.Riesgo),
                    itemStyle: { color: "#F0A500" },
                },
                {
                    name: "Desertor",
                    type: "bar",
                    stack: "estado",
                    barWidth: 16,
                    data: porModeloEstado.map((d) => d.Desertor),
                    itemStyle: { color: "#D85A30", borderRadius: [0, 8, 8, 0] },
                },
            ],
        };
    }, [porModeloEstado]);

    return (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
                <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                    Retención por modelo
                </p>
                <p className="mb-4 text-sm text-slate-400">
                    Retenidos, en riesgo y desertores por modelo · {segmento}
                </p>

                <ReactECharts
                    option={opcionModeloEstado}
                    style={{ height: Math.max(280, porModeloEstado.length * 34) }}
                    notMerge
                />
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white xl:col-span-3">
                <div className="border-b border-slate-100 px-5 py-3">
                    <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                        Desglose de la información
                    </p>
                    <p className="text-sm text-slate-400">Órdenes de Servicio por VIN · {segmento}</p>
                </div>
                <div className="max-h-[360px] overflow-y-auto">
                    <table className="min-w-full text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-50">
                            <tr className="text-left font-bold uppercase tracking-wide text-slate-400">
                                <th className="px-4 py-2">Fecha OS</th>
                                <th className="px-4 py-2">Tipo OS</th>
                                <th className="px-4 py-2">Modelo</th>
                                <th className="px-4 py-2">Nombre</th>
                                <th className="px-4 py-2">Chasis</th>
                                <th className="px-4 py-2">Fecha Emisión</th>
                            </tr>
                        </thead>
                        <tbody>
                            {desglose.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                                        Sin datos para este segmento.
                                    </td>
                                </tr>
                            ) : (
                                desglose.map((item, index) => (
                                    <tr key={`${item.vin}-${index}`} className="border-t border-slate-50 hover:bg-slate-50">
                                        <td className="px-4 py-2 text-slate-600">{formatDate(item.fecha_ultima_os)}</td>
                                        <td className="px-4 py-2 text-slate-600">{item.tipo_orden || "—"}</td>
                                        <td className="px-4 py-2 font-semibold text-slate-700">{item.modelo_nombre}</td>
                                        <td className="px-4 py-2 text-slate-600">{item.nombre_cliente}</td>
                                        <td className="px-4 py-2 text-slate-400">{item.vin || "—"}</td>
                                        <td className="px-4 py-2 text-slate-600">{formatDate(item.fecha_venta)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}


// Encabezado común de las gráficas, inspirado en Gestión de Negocio.
function EncabezadoGrafica({ icono: Icon, titulo, descripcion, dato }) {
    return (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/80 pb-3">
            <div className="min-w-0">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#071D49] px-3 py-1.5 text-[11px] font-extrabold text-white">
                    <Icon className="h-3.5 w-3.5" />{titulo}
                </span>
                <p className="mt-2 text-xs text-slate-500">{descripcion}</p>
            </div>
            {dato !== undefined && dato !== null ? (
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-[#071D49]">
                    {dato}
                </span>
            ) : null}
        </div>
    );
}


// Familia comercial: agrupa versiones del mismo modelo sin alterar el catálogo original.
// Para nombres no reconocidos se utiliza el texto completo, evitando clasificaciones inventadas.
const FAMILIAS_MODELO_RETENCION = [
    "SAVEIRO", "JETTA", "VENTO", "TIGUAN", "TAOS", "VIRTUS", "TERA", "NIVUS",
    "CROSS SPORT", "T-CROSS", "GOLF", "POLO", "AMAROK", "TRANSPORTER",
    "CADDY", "CRAFTER", "PASSAT", "TOUAREG", "CROSSFOX", "UP!", "BEETLE",
    "BORA", "POINTER", "GOL", "POLO", "VERSA", "SENTRA", "MARCH",
    "KICKS", "FRONTIER", "NP300", "RIO", "FORTE", "SPORTAGE", "SELTOS",
    "CRETA", "TUCSON", "CIVIC", "CR-V", "COROLLA", "HILUX", "RAV4",
];

function familiaModeloRetencion(nombre) {
    const original = String(nombre || "Sin modelo").trim();
    const normalizado = normalizarTexto(original).toUpperCase();
    const tokens = normalizado.replace(/[^A-Z0-9!\- ]/g, " ").split(/\s+/).filter(Boolean);
    for (const modelo of FAMILIAS_MODELO_RETENCION) {
        const buscado = modelo.split(/\s+/);
        if (tokens.some((t, i) => buscado.every((parte, j) => tokens[i + j] === parte))) {
            return modelo;
        }
    }
    return original;
}

function FichaVehiculosGrafica({ titulo, registros, onCerrar, onAbrirDetalle }) {
    return (
        <div className="mt-3 overflow-hidden rounded-xl border border-blue-200 bg-blue-50/40">
            <div className="flex items-center justify-between gap-3 border-b border-blue-100 px-3 py-2.5">
                <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-[#071D49]">{titulo}</div>
                    <p className="text-[10px] font-medium text-slate-500">{numero(registros.length)} vehículos · página cargada</p>
                </div>
                <button type="button" onClick={onCerrar} aria-label="Cerrar desglose" className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50">
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                {registros.length === 0 ? (
                    <p className="px-3 py-5 text-center text-xs text-slate-500">Sin vehículos en este desglose.</p>
                ) : registros.map((item, index) => (
                    <div key={`${item.vin || item.id}-${index}`} className="flex flex-wrap items-center justify-between gap-2 bg-white/80 px-3 py-2.5 hover:bg-blue-50">
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-[11px] font-bold text-[#071D49]" title={`${item.marca} ${item.modelo_nombre}`}>
                                {item.marca} {item.modelo_nombre}
                            </div>
                            <div className="truncate text-[10px] text-slate-500">{item.vin || "Sin VIN"} · {item.agencia}</div>
                            <div className="truncate text-[10px] text-slate-500">{item.nombre_cliente} · Última OS: {formatDate(item.fecha_ultima_os)}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                            <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${estadoBadgeClass(item.estado_actividad)}`}>{item.estado_actividad}</span>
                            <button type="button" onClick={() => onAbrirDetalle(item)} className="rounded-lg bg-[#071D49] px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-blue-800">
                                Ver ficha
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function VistaGraficas({ datos, segmento, onAbrirDetalle }) {
    const porMes = useMemo(() => {
        const map = new Map();
        datos.forEach((item) => {
            if (!item.anio || !item.mes) return;
            const key = `${item.anio}-${String(item.mes).padStart(2, "0")}`;
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    name: `${MESES[item.mes - 1]?.slice(0, 3) || "Mes"} ${item.anio}`,
                    vehiculos: 0,
                    total_servicio: 0,
                });
            }
            const actual = map.get(key);
            actual.vehiculos += 1;
            actual.total_servicio += item.total_ultimo_servicio;
        });
        return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    }, [datos]);

    const porSegmento = useMemo(() => {
        const map = new Map();
        datos.forEach((item) => {
            const clave = item.segmento || "Sin segmento";
            map.set(clave, (map.get(clave) || 0) + 1);
        });
        return Array.from(map.entries())
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);
    }, [datos]);

    const porDealer = useMemo(() => {
        const map = new Map();
        datos.forEach((item) => {
            const clave = item.agencia || "Sin dealer";
            if (!map.has(clave)) map.set(clave, { name: clave, vehiculos: 0, total_servicio: 0 });
            const actual = map.get(clave);
            actual.vehiculos += 1;
            actual.total_servicio += item.total_ultimo_servicio;
        });
        return Array.from(map.values()).sort((a, b) => b.vehiculos - a.vehiculos).slice(0, 10);
    }, [datos]);

    const porEstado = useMemo(() => {
        const map = new Map(CATEGORIAS_RETENCION.map((categoria) => [categoria, 0]));
        datos.forEach((item) => {
            const clave = item.estado_actividad || "Sin datos";
            map.set(clave, (map.get(clave) || 0) + 1);
        });
        return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
    }, [datos]);

    const porMarca = useMemo(() => {
        const map = new Map();
        datos.forEach((item) => {
            const clave = item.marca || "Sin marca";
            map.set(clave, (map.get(clave) || 0) + 1);
        });
        return Array.from(map.entries())
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 8);
    }, [datos]);

    // NUEVO: distribución por modelo
    const porModelo = useMemo(() => {
        const map = new Map();
        datos.forEach((item) => {
            const clave = item.modelo_nombre || "Sin modelo";
            map.set(clave, (map.get(clave) || 0) + 1);
        });
        return Array.from(map.entries())
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 10);
    }, [datos]);

    const totalSegmentos = porSegmento.reduce((acc, i) => acc + i.value, 0);
    const totalEstados = porEstado.reduce((acc, i) => acc + i.value, 0);

    // Fechas de la última OS de los registros visibles; nunca se presenta como total histórico.
    const periodosDisponibles = useMemo(() => {
        const claves = datos
            .map((item) => String(item.fecha_ultima_os || "").slice(0, 7))
            .filter((clave) => /^\d{4}-(0[1-9]|1[0-2])$/.test(clave));
        return [...new Set(claves)].sort((a, b) => b.localeCompare(a));
    }, [datos]);
    const [periodoElegido, setPeriodoElegido] = useState("");
    const periodoDiario = periodosDisponibles.includes(periodoElegido)
        ? periodoElegido : (periodosDisponibles[0] || "");
    // Meses ordenados de más reciente a más antiguo; las flechas recorren las opciones del desplegable.
    const indicePeriodo = periodosDisponibles.indexOf(periodoDiario);
    const puedeIrMesAnterior = indicePeriodo >= 0 && indicePeriodo < periodosDisponibles.length - 1;
    const puedeIrMesSiguiente = indicePeriodo > 0;
    const actividadDiaria = useMemo(() => {
        if (!periodoDiario) return [];
        const [anio, mes] = periodoDiario.split("-").map(Number);
        const diasMes = new Date(anio, mes, 0).getDate();
        const conteos = Array(diasMes).fill(0);
        datos.forEach((item) => {
            const fecha = String(item.fecha_ultima_os || "");
            if (!fecha.startsWith(`${periodoDiario}-`)) return;
            const dia = Number(fecha.slice(8, 10));
            if (dia >= 1 && dia <= diasMes) conteos[dia - 1] += 1;
        });
        return conteos.map((vehiculos, indice) => ({ dia: indice + 1, vehiculos }));
    }, [datos, periodoDiario]);
    const totalPeriodo = actividadDiaria.reduce((acc, item) => acc + item.vehiculos, 0);
    const diaMayor = Math.max(0, ...actividadDiaria.map((item) => item.vehiculos));
    const nombrePeriodo = periodoDiario ? `${MESES[Number(periodoDiario.slice(5, 7)) - 1]} ${periodoDiario.slice(0, 4)}` : "Sin fechas de OS";

    const opcionActividadDiaria = useMemo(() => ({
        grid: { left: 8, right: 12, top: 24, bottom: 22, containLabel: true },
        tooltip: {
            ...ECHART_TOOLTIP_BASE,
            trigger: "axis",
            axisPointer: { type: "shadow", shadowStyle: { color: "#eaf2ff" } },
            formatter: (params) => {
                const item = params?.[0];
                return item ? `Día ${item.axisValue}<br/><b>${numero(item.value)} vehículos con última OS</b>` : "";
            },
        },
        xAxis: {
            type: "category",
            data: actividadDiaria.map((item) => String(item.dia)),
            axisTick: { show: false },
            axisLine: { lineStyle: { color: "#dfe7f2" } },
            axisLabel: { interval: 0, fontSize: 10, color: "#61728b" },
        },
        yAxis: {
            type: "value", minInterval: 1,
            axisLine: { show: false }, axisTick: { show: false },
            axisLabel: { color: "#94a3b8", fontSize: 10 },
            splitLine: { lineStyle: { color: "#eef2f7", type: "dashed" } },
        },
        series: [{
            type: "bar", name: "Última OS", barMaxWidth: 21,
            data: actividadDiaria.map((item) => ({
                value: item.vehiculos,
                itemStyle: {
                    color: item.vehiculos === diaMayor && diaMayor > 0 ? "#1682f4" : "#071D49",
                    borderRadius: [5, 5, 0, 0],
                },
            })),
            label: {
                show: true, position: "top", fontSize: 10, fontWeight: 700, color: "#071D49",
                formatter: (p) => p.value > 0 ? String(p.value) : "",
            },
        }],
        animationDuration: 600,
    }), [actividadDiaria, diaMayor]);

    const totalDealer = porDealer.reduce((acc, item) => acc + item.vehiculos, 0);
    const COLORES_DEALER = ["#378ADD", "#1D9E75", "#7F77DD", "#F0A500"];

    // Dona de vehículos por agencia. Utiliza los registros ya cargados en esta página.
    const opcionPorDealer = useMemo(() => ({
        tooltip: {
            ...ECHART_TOOLTIP_BASE,
            trigger: "item",
            formatter: (p) => `${p.marker} ${p.name}: <b>${numero(p.value)} vehículos (${p.percent}%)</b>`,
        },
        series: [{
            name: "Vehículos por dealer",
            type: "pie",
            radius: ["63%", "83%"],
            center: ["50%", "50%"],
            padAngle: 4,
            itemStyle: { borderRadius: 8, borderColor: "#fff", borderWidth: 2 },
            label: { show: false },
            labelLine: { show: false },
            data: porDealer.map((item, index) => ({
                name: item.name,
                value: item.vehiculos,
                itemStyle: { color: COLORES_DEALER[index % COLORES_DEALER.length] },
            })),
        }],
        graphic: [{
            type: "text",
            left: "center",
            top: "middle",
            style: {
                text: `${numero(totalDealer)}\nvehículos`,
                fill: NAVY,
                fontWeight: 800,
                fontSize: 19,
                lineHeight: 23,
                textAlign: "center",
                textVerticalAlign: "middle",
            },
        }],
    }), [porDealer, totalDealer]);

    // ---- Opción ECharts: Vehículos por mes (área + línea, doble eje) ----
    const opcionPorMes = useMemo(() => ({
        grid: { left: 8, right: 8, top: 40, bottom: 30, containLabel: true },
        legend: {
            top: 0,
            right: 0,
            itemWidth: 12,
            itemHeight: 12,
            icon: "circle",
            textStyle: { fontSize: 12, color: "#64748b", fontWeight: 600 },
        },
        tooltip: {
            trigger: "axis",
            ...ECHART_TOOLTIP_BASE,
            formatter: (params) => {
                const nombre = params?.[0]?.axisValue || "";
                const filas = params
                    .map((p) => {
                        const val = p.seriesName === "Total servicio" ? moneda(p.value) : numero(p.value);
                        return `<div style="display:flex;align-items:center;gap:6px;margin-top:2px;">${p.marker}<span style="color:#64748b;font-weight:600;">${p.seriesName}:</span><span style="color:#1e293b;font-weight:800;">${val}</span></div>`;
                    })
                    .join("");
                return `<div style="font-weight:800;color:#1e293b;margin-bottom:4px;">${nombre}</div>${filas}`;
            },
        },
        xAxis: {
            type: "category",
            data: porMes.map((d) => d.name),
            boundaryGap: false,
            axisLine: { lineStyle: { color: "#e5e7eb" } },
            axisTick: { show: false },
            axisLabel: { color: "#94a3b8", fontSize: 11 },
        },
        yAxis: [
            {
                type: "value",
                name: "Vehículos",
                axisLine: { show: false },
                axisTick: { show: false },
                splitLine: { lineStyle: { color: "#f1f5f9" } },
                axisLabel: { color: "#94a3b8", fontSize: 11 },
            },
            {
                type: "value",
                name: "Servicio",
                axisLine: { show: false },
                axisTick: { show: false },
                splitLine: { show: false },
                axisLabel: { color: "#94a3b8", fontSize: 11, formatter: (v) => moneda_compacta(v) },
            },
        ],
        series: [
            {
                name: "Vehículos",
                type: "line",
                smooth: true,
                symbol: "circle",
                symbolSize: 7,
                showSymbol: false,
                lineStyle: { width: 3, color: ACCENT },
                itemStyle: { color: ACCENT },
                areaStyle: {
                    color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                        { offset: 0, color: `${ACCENT}59` },
                        { offset: 1, color: `${ACCENT}00` },
                    ]),
                },
                data: porMes.map((d) => d.vehiculos),
                animationDuration: 900,
            },
            {
                name: "Total servicio",
                type: "line",
                yAxisIndex: 1,
                smooth: true,
                showSymbol: false,
                lineStyle: { width: 3, color: "#1D9E75" },
                itemStyle: { color: "#1D9E75" },
                areaStyle: {
                    color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                        { offset: 0, color: "#1D9E7540" },
                        { offset: 1, color: "#1D9E7500" },
                    ]),
                },
                data: porMes.map((d) => d.total_servicio),
                animationDuration: 900,
                animationDelay: 150,
            },
        ],
    }), [porMes]);

    // ---- Opción ECharts: Distribución por segmento (dona con total al centro) ----
    const opcionPorSegmento = useMemo(() => ({
        tooltip: {
            trigger: "item",
            ...ECHART_TOOLTIP_BASE,
            formatter: (p) => `${p.marker}<span style="color:#64748b;font-weight:600;">${p.name}:</span> <span style="color:#1e293b;font-weight:800;">${numero(p.value)} (${p.percent}%)</span>`,
        },
        series: [
            {
                type: "pie",
                radius: ["58%", "82%"],
                center: ["50%", "50%"],
                padAngle: 3,
                itemStyle: { borderRadius: 8 },
                label: { show: false },
                labelLine: { show: false },
                data: porSegmento.map((d, i) => ({
                    name: d.name,
                    value: d.value,
                    itemStyle: { color: SEGMENTO_COLORS[i % SEGMENTO_COLORS.length] },
                })),
                animationType: "scale",
                animationEasing: "elasticOut",
                animationDuration: 900,
            },
        ],
        graphic: {
            elements: [
                {
                    type: "text",
                    left: "center",
                    top: "middle",
                    style: {
                        text: `${numero(totalSegmentos)}\nvehículos`,
                        textAlign: "center",
                        fill: NAVY,
                        fontSize: 20,
                        fontWeight: 900,
                        lineHeight: 20,
                    },
                },
            ],
        },
    }), [porSegmento, totalSegmentos]);

    // ---- Opción ECharts: Estado de actividad (dona compacta con centro) ----
    const opcionPorEstado = useMemo(() => ({
        tooltip: {
            trigger: "item",
            ...ECHART_TOOLTIP_BASE,
            formatter: (p) => `${p.marker}<span style="color:#64748b;font-weight:600;">${p.name}:</span> <span style="color:#1e293b;font-weight:800;">${numero(p.value)} (${p.percent}%)</span>`,
        },
        series: [
            {
                type: "pie",
                radius: ["55%", "80%"],
                padAngle: 3,
                itemStyle: { borderRadius: 8 },
                label: { show: false },
                labelLine: { show: false },
                data: porEstado.map((d) => ({
                    name: d.name,
                    value: d.value,
                    itemStyle: { color: ESTADO_COLORS[d.name] || "#94a3b8" },
                })),
                animationType: "scale",
                animationEasing: "elasticOut",
                animationDuration: 900,
            },
        ],
        graphic: {
            elements: [
                {
                    type: "text",
                    left: "center",
                    top: "middle",
                    style: {
                        text: `${numero(totalEstados)}\nautos`,
                        textAlign: "center",
                        fill: NAVY,
                        fontSize: 18,
                        fontWeight: 900,
                        lineHeight: 18,
                    },
                },
            ],
        },
    }), [porEstado, totalEstados]);

    // Interacciones locales a Gráficas: no cambian filtros globales ni realizan consultas nuevas.
    const [dealerExpandido, setDealerExpandido] = useState("");
    const [segmentoExpandido, setSegmentoExpandido] = useState("");
    const [estadoExpandido, setEstadoExpandido] = useState("");
    const [marcaExpandida, setMarcaExpandida] = useState("");
    const [diaExpandido, setDiaExpandido] = useState(null);
    const [mesExpandido, setMesExpandido] = useState("");
    const [busquedaModelo, setBusquedaModelo] = useState("");
    const [modeloExpandido, setModeloExpandido] = useState("");
    const [versionExpandida, setVersionExpandida] = useState("");

    const familias = useMemo(() => {
        const grupos = new Map();
        for (const item of datos) {
            const familia = familiaModeloRetencion(item.modelo_nombre);
            if (!grupos.has(familia)) grupos.set(familia, { nombre: familia, registros: [], versiones: new Map() });
            const grupo = grupos.get(familia);
            grupo.registros.push(item);
            const version = String(item.modelo_nombre || "Sin modelo").trim();
            if (!grupo.versiones.has(version)) grupo.versiones.set(version, []);
            grupo.versiones.get(version).push(item);
        }
        return [...grupos.values()].sort((a, b) => b.registros.length - a.registros.length || a.nombre.localeCompare(b.nombre));
    }, [datos]);
    const familiasVisibles = familias.filter((grupo) => normalizarTexto(grupo.nombre).includes(normalizarTexto(busquedaModelo)) || [...grupo.versiones.keys()].some((v) => normalizarTexto(v).includes(normalizarTexto(busquedaModelo))));
    const totalGraficas = datos.length;
    const activosGraficas = datos.filter((item) => item.estado_actividad === CATEGORIAS_RETENCION[0]).length;
    const gruposEstado = datos.filter((item) => normalizarTexto(item.estado_actividad) === normalizarTexto(estadoExpandido));
    const gruposDealer = datos.filter((item) => item.agencia === dealerExpandido);
    const gruposSegmento = datos.filter((item) => item.segmento === segmentoExpandido);
    const gruposMarca = datos.filter((item) => item.marca === marcaExpandida);
    const gruposDia = diaExpandido === null ? [] : datos.filter((item) => String(item.fecha_ultima_os || "") === `${periodoDiario}-${String(diaExpandido).padStart(2, "0")}`);
    const gruposMes = !mesExpandido ? [] : datos.filter((item) => `${item.anio}-${String(item.mes).padStart(2, "0")}` === mesExpandido);

    const interaccionDonas = {
        dealer: { click: (param) => setDealerExpandido((anterior) => anterior === param.name ? "" : param.name) },
        segmento: { click: (param) => setSegmentoExpandido((anterior) => anterior === param.name ? "" : param.name) },
        estado: { click: (param) => setEstadoExpandido((anterior) => anterior === param.name ? "" : param.name) },
    };

    return (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-4 py-2.5 ring-1 ring-slate-200">
                <span className="text-sm font-extrabold text-[#071D49]">Análisis de retención</span>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{numero(datos.length)} vehículos analizados</span>
            </div>
            {segmento !== "Todos" ? <DesgloseSegmento datos={datos} segmento={segmento} /> : null}

            {/* Actividad diaria como la gráfica de Gestión de Negocio */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                        <span className="inline-flex items-center gap-2 rounded-full bg-[#071D49] px-3 py-1.5 text-[11px] font-extrabold text-white">
                            <Activity className="h-3.5 w-3.5" /> Comportamiento diario · Última OS
                        </span>
                        <p className="mt-2 text-xs text-slate-500">Fecha de la última orden de servicio de los registros visibles</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[11px] font-bold text-[#071D49]">
                            {numero(totalPeriodo)} vehículos en el período
                        </span>
                        <label className="text-xs font-semibold text-slate-500" htmlFor="periodo-grafica-retencion">Período</label>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setPeriodoElegido(periodosDisponibles[indicePeriodo + 1])}
                                disabled={!puedeIrMesAnterior}
                                title="Mes anterior disponible"
                                aria-label="Ir al mes anterior disponible"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#071D49] transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </button>
                            <select
                                id="periodo-grafica-retencion"
                                value={periodoDiario}
                                onChange={(e) => setPeriodoElegido(e.target.value)}
                                disabled={!periodosDisponibles.length}
                                className="h-8 min-w-[130px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-[#071D49] outline-none focus:ring-2 focus:ring-blue-100"
                            >
                                {!periodosDisponibles.length ? <option value="">Sin datos</option> : null}
                                {periodosDisponibles.map((periodo) => (
                                    <option key={periodo} value={periodo}>
                                        {MESES[Number(periodo.slice(5, 7)) - 1]} {periodo.slice(0, 4)}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                onClick={() => setPeriodoElegido(periodosDisponibles[indicePeriodo - 1])}
                                disabled={!puedeIrMesSiguiente}
                                title="Mes siguiente disponible"
                                aria-label="Ir al mes siguiente disponible"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#071D49] transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                </div>
                <div className="mt-3 rounded-xl border border-slate-100 bg-white p-2">
                    {actividadDiaria.length > 0 ? (
                        <ReactECharts option={opcionActividadDiaria} style={{ height: 260 }} notMerge onEvents={{ click: (param) => setDiaExpandido((anterior) => anterior === Number(param.name) ? null : Number(param.name)) }} />
                    ) : (
                        <div className="flex h-[210px] items-center justify-center text-sm text-slate-400">No hay fechas de última OS en esta página</div>
                    )}
                    <p className="pb-1 text-center text-[11px] font-semibold text-slate-400">{nombrePeriodo} · Haz clic en una barra para ver los vehículos del día</p>
                    {diaExpandido !== null ? <FichaVehiculosGrafica titulo={`Última OS · ${diaExpandido} de ${nombrePeriodo}`} registros={gruposDia} onCerrar={() => setDiaExpandido(null)} onAbrirDetalle={onAbrirDetalle} /> : null}
                </div>
            </section>

            {/* Columnas independientes: cada tarjeta conserva su altura natural y no deja paneles estirados. */}
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
                <div className="min-w-0 space-y-4">
                    {/* Dealer: dona y desglose en una misma tarjeta */}
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <EncabezadoGrafica icono={CarFront} titulo="Vehículos por dealer" descripcion="Distribución por concesionario" dato={`${numero(totalDealer)} vehículos`} />
                        {totalDealer > 0 ? (
                            <div className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-100 bg-white p-2 sm:grid-cols-2">
                                <ReactECharts option={opcionPorDealer} style={{ height: 255, width: "100%" }} notMerge onEvents={interaccionDonas.dealer} />
                                <div className="space-y-3">
                                    {porDealer.map((item, index) => {
                                        const pct = totalDealer ? 100 * item.vehiculos / totalDealer : 0;
                                        const color = COLORES_DEALER[index % COLORES_DEALER.length];
                                        return (
                                            <button key={item.name} type="button" aria-expanded={dealerExpandido === item.name} onClick={() => setDealerExpandido((actual) => actual === item.name ? "" : item.name)} className={`w-full rounded-xl border px-3 py-3 text-left transition hover:border-blue-300 hover:bg-blue-50 ${dealerExpandido === item.name ? "border-blue-300 bg-blue-50" : "border-slate-100 bg-slate-50/80"}`}>
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex min-w-0 items-center gap-2 text-xs font-extrabold text-[#071D49]">
                                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                                        <span className="truncate" title={item.name}>{item.name}</span>
                                                    </div>
                                                    <span className="text-sm font-black text-[#071D49]">{pct.toFixed(1)}%</span>
                                                </div>
                                                <div className="mt-1 text-xs font-medium text-slate-500">{numero(item.vehiculos)} vehículos</div>
                                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                                                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                                                </div>
                                                <div className="mt-2 text-[10px] font-semibold text-blue-700">{dealerExpandido === item.name ? "Ocultar vehículos ↑" : "Ver vehículos y modelos ↓"}</div>
                                            </button>
                                        );
                                    })}
                                </div>
                                {dealerExpandido ? <div className="sm:col-span-2"><FichaVehiculosGrafica titulo={`Agencia · ${dealerExpandido}`} registros={gruposDealer} onCerrar={() => setDealerExpandido("")} onAbrirDetalle={onAbrirDetalle} /></div> : null}
                            </div>
                        ) : (
                            <div className="flex h-[240px] items-center justify-center text-sm text-slate-400">Sin vehículos para mostrar</div>
                        )}
                    </section>

                    {/* Modelos -> versiones -> VIN: despliegue similar al Inventario de Gestión de Negocio */}
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <EncabezadoGrafica icono={CarFront} titulo="Modelos y versiones" descripcion="Haz clic en un modelo para desplegar sus versiones y vehículos" dato={`${familias.length} familias`} />
                        <div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3">
                            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <input value={busquedaModelo} onChange={(e) => setBusquedaModelo(e.target.value)} placeholder="Buscar modelo o versión..." className="h-9 min-w-0 flex-1 bg-transparent text-xs text-slate-700 outline-none" />
                            {busquedaModelo ? <button type="button" onClick={() => setBusquedaModelo("")} aria-label="Limpiar búsqueda"><X className="h-3.5 w-3.5 text-slate-500" /></button> : null}
                        </div>
                        <div className="max-h-[475px] space-y-2 overflow-y-auto pr-1">
                            {familiasVisibles.length === 0 ? <p className="py-8 text-center text-xs text-slate-500">Sin modelos coincidentes</p> : null}
                            {familiasVisibles.map((grupo, indice) => {
                                const abierto = modeloExpandido === grupo.nombre;
                                const proporcion = totalGraficas ? 100 * grupo.registros.length / totalGraficas : 0;
                                const versiones = [...grupo.versiones.entries()].sort((a, b) => b[1].length - a[1].length);
                                return (
                                    <div key={grupo.nombre} className={`overflow-hidden rounded-xl border transition ${abierto ? "border-blue-300 bg-blue-50/40" : "border-slate-200 bg-slate-50/50"}`}>
                                        <button type="button" aria-expanded={abierto} onClick={() => { setModeloExpandido(abierto ? "" : grupo.nombre); setVersionExpandida(""); }} className="w-full px-3 py-3 text-left hover:bg-blue-50">
                                            <div className="flex items-center gap-2">
                                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#071D49] text-white">{abierto ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</span>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-extrabold text-[#071D49]">
                                                        <span className="truncate" title={grupo.nombre}>{grupo.nombre}</span>
                                                        <span className="shrink-0">{numero(grupo.registros.length)} vehículos · {proporcion.toFixed(1)}%</span>
                                                    </div>
                                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                                                        <div className="h-full rounded-full bg-gradient-to-r from-[#071D49] to-[#1682F4]" style={{ width: `${proporcion}%` }} />
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="mt-1 pl-9 text-[10px] font-medium text-slate-500">{versiones.length} {versiones.length === 1 ? "versión registrada" : "versiones registradas"}</div>
                                        </button>
                                        {abierto ? (
                                            <div className="space-y-2 border-t border-blue-100 bg-white p-2 sm:p-3">
                                                {versiones.map(([version, vehiculos]) => {
                                                    const llave = `${grupo.nombre}::${version}`;
                                                    const ver = versionExpandida === llave;
                                                    return (
                                                        <div key={version} className="rounded-lg border border-slate-200 bg-slate-50/70">
                                                            <button type="button" aria-expanded={ver} onClick={() => setVersionExpandida(ver ? "" : llave)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-blue-50">
                                                                {ver ? <ChevronDown className="h-4 w-4 shrink-0 text-blue-700" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />}
                                                                <span className="min-w-0 flex-1 text-[11px] font-bold text-slate-700" title={version}>{version}</span>
                                                                <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">{numero(vehiculos.length)} veh.</span>
                                                            </button>
                                                            {ver ? <div className="px-2 pb-2"><FichaVehiculosGrafica titulo={`${grupo.nombre} · ${version}`} registros={vehiculos} onCerrar={() => setVersionExpandida("")} onAbrirDetalle={onAbrirDetalle} /></div> : null}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ) : null}
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                </div>
                <div className="min-w-0 space-y-4">
                    {/* Segmento: dona y lista con las proporciones */}
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <EncabezadoGrafica icono={Car} titulo="Distribución por segmento de retención" descripcion="Retenidos (0–12), en riesgo (13–18) y desertores (+18 meses)" dato={`${numero(totalSegmentos)} vehículos`} />
                        <div className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-100 bg-white p-2 sm:grid-cols-2">
                            <ReactECharts option={opcionPorSegmento} style={{ height: 255, width: "100%" }} notMerge onEvents={interaccionDonas.segmento} />
                            <div className="space-y-2">
                                {porSegmento.map((item, index) => {
                                    const pct = totalSegmentos ? item.value / totalSegmentos * 100 : 0;
                                    const color = SEGMENTO_COLORS[index % SEGMENTO_COLORS.length];
                                    return (
                                        <button key={item.name} type="button" aria-expanded={segmentoExpandido === item.name} onClick={() => setSegmentoExpandido((actual) => actual === item.name ? "" : item.name)} className={`w-full rounded-lg border px-3 py-2.5 text-left transition hover:border-blue-300 ${segmentoExpandido === item.name ? "border-blue-300 bg-blue-50" : "border-slate-100 bg-slate-50/80"}`}>
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex min-w-0 items-center gap-2 text-xs font-bold text-slate-700">
                                                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                                    <span className="truncate">{item.name}</span>
                                                </div>
                                                <span className="text-xs font-extrabold text-[#071D49]">{pct.toFixed(1)}%</span>
                                            </div>
                                            <div className="mt-1 text-[11px] text-slate-500">{numero(item.value)} vehículos · ver detalle</div>
                                        </button>
                                    );
                                })}
                            </div>
                            {segmentoExpandido ? <div className="sm:col-span-2"><FichaVehiculosGrafica titulo={`Segmento · ${segmentoExpandido}`} registros={gruposSegmento} onCerrar={() => setSegmentoExpandido("")} onAbrirDetalle={onAbrirDetalle} /></div> : null}
                        </div>
                    </section>

                    {/* Estado: dona y porcentaje por actividad */}
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <EncabezadoGrafica icono={Activity} titulo="Ventanas de inactividad" descripcion="Meses completos desde la última orden de servicio" dato={`${numero(totalEstados)} vehículos`} />
                        <div className="rounded-xl border border-slate-100 bg-white p-2">
                            <ReactECharts option={opcionPorEstado} style={{ height: 185 }} notMerge onEvents={interaccionDonas.estado} />
                            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {porEstado.map((item) => {
                                    const pct = totalEstados ? 100 * item.value / totalEstados : 0;
                                    const esActivo = item.name === CATEGORIAS_RETENCION[0];
                                    const color = ESTADO_COLORS[item.name] || "#94a3b8";
                                    const Icon = esActivo ? CheckCircle2 : XCircle;
                                    return (
                                        <button key={item.name} type="button" aria-expanded={estadoExpandido === item.name} onClick={() => setEstadoExpandido((actual) => actual === item.name ? "" : item.name)} className="rounded-xl border border-slate-100 p-3 text-left transition hover:border-blue-300" style={{ backgroundColor: `${color}0d` }}>
                                            <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-600">
                                                <Icon className="h-4 w-4" style={{ color }} />{item.name}
                                            </div>
                                            <div className="mt-2 text-2xl font-black" style={{ color }}>{pct.toFixed(1)}%</div>
                                            <div className="text-xs font-medium text-slate-500">{numero(item.value)} vehículos · ver detalle</div>
                                        </button>
                                    );
                                })}
                            </div>
                            {estadoExpandido ? <FichaVehiculosGrafica titulo={`Estado · ${estadoExpandido}`} registros={gruposEstado} onCerrar={() => setEstadoExpandido("")} onAbrirDetalle={onAbrirDetalle} /> : null}
                        </div>
                    </section>

                    {/* Ranking de marcas con desglose interactivo */}
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-2">
                        <EncabezadoGrafica icono={BarChart3} titulo="Vehículos por marca" descripcion="Selecciona una marca para revisar sus modelos y vehículos" dato={`${porMarca.length} marcas`} />
                        <div className="max-h-[355px] space-y-2 overflow-y-auto rounded-xl border border-slate-100 bg-white p-3">
                            {porMarca.map((item, index) => {
                                const pct = totalGraficas ? 100 * item.value / totalGraficas : 0;
                                const activo = marcaExpandida === item.name;
                                return (
                                    <button key={item.name} type="button" aria-expanded={activo} onClick={() => setMarcaExpandida((anterior) => anterior === item.name ? "" : item.name)} className={`w-full rounded-lg border px-3 py-2 text-left transition hover:bg-blue-50 ${activo ? "border-blue-300 bg-blue-50" : "border-slate-100"}`}>
                                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#071D49]">
                                            <span><span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#071D49] text-[10px] text-white">{index + 1}</span>{item.name}</span>
                                            <span className="shrink-0">{numero(item.value)} veh. · {pct.toFixed(1)}%</span>
                                        </div>
                                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-gradient-to-r from-[#071D49] to-[#1682F4]" style={{ width: `${pct}%` }} /></div>
                                    </button>
                                );
                            })}
                        </div>
                        {marcaExpandida ? <FichaVehiculosGrafica titulo={`Marca · ${marcaExpandida}`} registros={gruposMarca} onCerrar={() => setMarcaExpandida("")} onAbrirDetalle={onAbrirDetalle} /> : null}
                    </section>
                </div>
            </div>
            <div className="mt-4">
                {/* Evolución por mes y monto de servicio */}
                <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-2">
                    <EncabezadoGrafica icono={TrendingUp} titulo="Evolución por mes" descripcion="Vehículos y monto de último servicio por mes de referencia" dato={`${porMes.length} períodos`} />
                    <div className="rounded-xl border border-slate-100 bg-white p-2">
                        <ReactECharts option={opcionPorMes} style={{ height: 290 }} notMerge onEvents={{ click: (param) => { const entrada = porMes[param.dataIndex]; if (entrada) setMesExpandido((actual) => actual === entrada.key ? "" : entrada.key); } }} />
                        <p className="px-2 pb-2 text-center text-[10px] text-slate-400">Haz clic en un punto de la gráfica para ver sus vehículos</p>
                        {mesExpandido ? <FichaVehiculosGrafica titulo={`Mes · ${mesExpandido}`} registros={gruposMes} onCerrar={() => setMesExpandido("")} onAbrirDetalle={onAbrirDetalle} /> : null}
                    </div>
                </section>

            </div>

            <p className="px-1 text-[11px] font-medium text-slate-500">
                Las gráficas se calculan con los registros cargados del filtro seleccionado. Los KPI superiores provienen del resumen general; durante la carga progresiva, los totales pueden diferir.
            </p>
        </div>
    );
}

// ---- Tarjeta de tarea individual (editable) ----

function TareaCard({ tarea, onActualizar, onEliminar }) {
    const [titulo, setTitulo] = useState(tarea.titulo);
    const [formaContacto, setFormaContacto] = useState(tarea.forma_contacto || "");
    const [motivoContacto, setMotivoContacto] = useState(tarea.motivo_contacto || "");
    const [resultado, setResultado] = useState(tarea.resultado || "");
    const [comentarios, setComentarios] = useState(tarea.descripcion || "");
    const [fechaTarea, setFechaTarea] = useState(tarea.fecha_limite || "");
    const colores = ESTADO_TAREA_COLORS[tarea.estado] || ESTADO_TAREA_COLORS.pendiente;

    useEffect(() => {
        setTitulo(tarea.titulo);
        setFormaContacto(tarea.forma_contacto || "");
        setMotivoContacto(tarea.motivo_contacto || "");
        setResultado(tarea.resultado || "");
        setComentarios(tarea.descripcion || "");
        setFechaTarea(tarea.fecha_limite || "");
    }, [tarea.id, tarea.titulo, tarea.forma_contacto, tarea.motivo_contacto, tarea.resultado, tarea.descripcion, tarea.fecha_limite]);

    function guardarCampo(campo, valorNuevo, valorAnterior) {
        const limpio = typeof valorNuevo === "string" ? valorNuevo.trim() : valorNuevo;
        if (limpio !== (valorAnterior || "")) onActualizar(tarea.id, { [campo]: limpio });
    }

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:shadow-md">
            <div className="flex items-start justify-between gap-2">
                <input
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    onBlur={() => guardarCampo("titulo", titulo, tarea.titulo)}
                    placeholder="Título de la tarea"
                    className="min-w-0 flex-1 rounded-lg bg-transparent text-sm font-bold text-slate-800 outline-none transition focus:bg-slate-50"
                />
                <button
                    type="button"
                    onClick={() => onEliminar(tarea.id)}
                    title="Eliminar tarea"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-500"
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Forma de contacto
                    </label>
                    <input
                        value={formaContacto}
                        onChange={(e) => setFormaContacto(e.target.value)}
                        onBlur={() => guardarCampo("forma_contacto", formaContacto, tarea.forma_contacto)}
                        placeholder="Llamada, WhatsApp..."
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 outline-none transition focus:bg-white focus:ring-2 focus:ring-blue-100"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Motivo de contacto
                    </label>
                    <input
                        value={motivoContacto}
                        onChange={(e) => setMotivoContacto(e.target.value)}
                        onBlur={() => guardarCampo("motivo_contacto", motivoContacto, tarea.motivo_contacto)}
                        placeholder="Servicio, recompra..."
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 outline-none transition focus:bg-white focus:ring-2 focus:ring-blue-100"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Resultado
                    </label>
                    <input
                        value={resultado}
                        onChange={(e) => setResultado(e.target.value)}
                        onBlur={() => guardarCampo("resultado", resultado, tarea.resultado)}
                        placeholder="Contestó, agendó cita..."
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 outline-none transition focus:bg-white focus:ring-2 focus:ring-blue-100"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Fecha de tarea
                    </label>
                    <input
                        type="date"
                        value={fechaTarea}
                        onChange={(e) => setFechaTarea(e.target.value)}
                        onBlur={() => guardarCampo("fecha_limite", fechaTarea, tarea.fecha_limite)}
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 outline-none transition focus:bg-white focus:ring-2 focus:ring-blue-100"
                    />
                </div>
            </div>

            <div className="mt-2">
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                    Comentarios
                </label>
                <textarea
                    value={comentarios}
                    onChange={(e) => setComentarios(e.target.value)}
                    onBlur={() => guardarCampo("descripcion", comentarios, tarea.descripcion)}
                    placeholder="Agregar comentarios..."
                    rows={2}
                    className="w-full resize-none rounded-lg bg-transparent text-xs text-slate-500 outline-none transition focus:bg-slate-50"
                />
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
                <select
                    value={tarea.estado}
                    onChange={(e) => onActualizar(tarea.id, { estado: e.target.value })}
                    className="h-7 appearance-none rounded-full border-none px-3 text-[11px] font-bold outline-none"
                    style={{ backgroundColor: colores.bg, color: colores.text }}
                >
                    {Object.entries(ESTADO_TAREA_LABELS).map(([valor, label]) => (
                        <option key={valor} value={valor}>
                            {label}
                        </option>
                    ))}
                </select>
                <span className="text-[11px] font-medium text-slate-400">
                    {formatDate(String(tarea.created_at || "").slice(0, 10))}
                </span>
            </div>
        </div>
    );
}

// ---- Apartado de tareas del cliente (dentro del modal) ----
function TareasCliente({ telefono, tareas, loading, error, onCrear, onActualizar, onEliminar }) {
    return (
        <div className="mb-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4" style={{ color: NAVY }} />
                    <span className="text-sm font-extrabold" style={{ color: NAVY }}>
                        Tareas
                    </span>
                    {telefono ? (
                        <span className="text-xs font-medium text-slate-400">
                            · {formatTelefono(telefono)}
                        </span>
                    ) : null}
                </div>
                <button
                    type="button"
                    onClick={onCrear}
                    disabled={!telefono}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                    style={{ backgroundColor: NAVY }}
                >
                    <Plus className="h-3.5 w-3.5" />
                    Nueva tarea
                </button>
            </div>

            <div className="p-4">
                {!telefono ? (
                    <div className="py-6 text-center text-sm font-medium text-slate-400">
                        Este cliente no tiene teléfono registrado, no se pueden ligar tareas.
                    </div>
                ) : loading ? (
                    <div className="py-6 text-center text-sm font-semibold text-slate-400">
                        Cargando tareas...
                    </div>
                ) : error ? (
                    <div className="py-4 text-sm font-bold text-red-600">{error}</div>
                ) : tareas.length === 0 ? (
                    <div className="py-6 text-center text-sm font-medium text-slate-400">
                        Sin tareas para este cliente todavía.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {tareas.map((tarea) => (
                            <TareaCard
                                key={tarea.id}
                                tarea={tarea}
                                onActualizar={onActualizar}
                                onEliminar={onEliminar}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

// ---- Modal de historial ----
function DetalleModal({
    open,
    cliente,
    historial,
    loading,
    error,
    tareas,
    loadingTareas,
    errorTareas,
    onCrearTarea,
    onActualizarTarea,
    onEliminarTarea,
    onClose,
}) {
    if (!open) return null;

    return createPortal(
        <div className="fixed inset-0 z-[100]">
            <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
            <div className="absolute inset-0 flex items-end justify-center p-3 sm:items-center">
                <div className="w-full max-w-5xl overflow-hidden rounded-2xl border border-[#131E5C]/20 bg-white shadow-2xl">
                    <div className="flex items-center justify-between gap-3 px-5 py-4" style={{ backgroundColor: NAVY }}>
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-black text-white">
                                {iniciales(cliente?.nombre_cliente)}
                            </div>
                            <div className="min-w-0">
                                <div className="truncate text-lg font-extrabold text-white">
                                    {cliente?.nombre_cliente || "Detalle del cliente"}
                                </div>
                                <div className="truncate text-xs font-semibold text-white/70">
                                    VIN: {cliente?.vin || "—"}
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={onClose}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
                            aria-label="Cerrar"
                        >
                            <X className="h-5 w-5" />
                        </button>
                    </div>

                    <div className="max-h-[78vh] overflow-y-auto bg-slate-50 p-5">
                        {cliente ? (
                            <div className="mb-5 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
                                <InfoItem icon={Phone} label="Teléfono" value={cliente.telefono_cliente} />
                                <InfoItem icon={Mail} label="Correo" value={cliente.correo_cliente} />
                                <InfoItem icon={Car} label="Vehículo" value={`${cliente.marca} ${cliente.modelo_nombre}`} />
                                <InfoItem icon={MapPin} label="Placa" value={cliente.placa_vehiculo} />
                                <InfoItem icon={Wrench} label="Dealer" value={cliente.agencia} />
                                <InfoItem icon={PhoneCall} label="Medio de contacto" value={cliente.medio_contacto} />
                            </div>
                        ) : null}

                        {/* NUEVO: apartado de tareas ligado al teléfono del cliente */}
                        <TareasCliente
                            telefono={cliente?.telefono_cliente}
                            tareas={tareas}
                            loading={loadingTareas}
                            error={errorTareas}
                            onCrear={onCrearTarea}
                            onActualizar={onActualizarTarea}
                            onEliminar={onEliminarTarea}
                        />

                        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                            <div className="border-b border-slate-200 px-4 py-3 text-sm font-extrabold text-[#131E5C]">
                                Historial de órdenes de servicio
                                {!loading && !error && historial.length > 0 ? (
                                    <div className="mt-1 text-xs font-medium text-slate-500">
                                        Fecha de alta al parque (primera OS): {formatDate(
                                            cliente?.fecha_primera_os || historial.map((os) => os.fecha_os).filter(Boolean).sort()[0]
                                        )} · {historial.length} órdenes registradas
                                    </div>
                                ) : null}
                            </div>

                            {loading ? (
                                <div className="px-4 py-10 text-center text-sm font-semibold text-slate-400">
                                    Cargando historial...
                                </div>
                            ) : error ? (
                                <div className="px-4 py-6 text-sm font-bold text-red-600">{error}</div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full text-sm">
                                        <thead>
                                            <tr className="bg-slate-100 text-left text-xs font-bold text-slate-500">
                                                <th className="px-4 py-2">Orden de Servicio</th>
                                                <th className="px-4 py-2">Fecha</th>
                                                <th className="px-4 py-2">Tipo</th>
                                                <th className="px-4 py-2">Subtipo</th>
                                                <th className="px-4 py-2">Situación</th>
                                                <th className="px-4 py-2">Medio contacto</th>
                                                <th className="px-4 py-2 text-right">Total servicio</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {historial.length === 0 ? (
                                                <tr>
                                                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                                                        Sin órdenes registradas para este vehículo.
                                                    </td>
                                                </tr>
                                            ) : (
                                                historial.map((os) => (
                                                    <tr key={os.numero_orden_servicio} className="border-t border-slate-100 hover:bg-slate-50">
                                                        <td className="px-4 py-3 font-bold text-[#131E5C]">{os.numero_orden_servicio}</td>
                                                        <td className="px-4 py-3 text-slate-600">{formatDate(os.fecha_os)}</td>
                                                        <td className="px-4 py-3 text-slate-600">{os.tipo_orden || "—"}</td>
                                                        <td className="px-4 py-3 text-slate-600">{os.subtipo_orden || "—"}</td>
                                                        <td className="px-4 py-3">
                                                            <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-700">
                                                                {os.situacion_os || "—"}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 text-slate-600">{os.medio_contacto || "—"}</td>
                                                        <td className="px-4 py-3 text-right font-bold text-slate-800">
                                                            {moneda(os.total_servicio)}
                                                        </td>
                                                    </tr>
                                                ))
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}

function InfoItem({ icon: Icon, label, value }) {
    return (
        <div className="flex items-start gap-2">
            <Icon className="mt-0.5 h-4 w-4 text-[#131E5C]" />
            <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-400">{label}</div>
                <div className="truncate text-sm font-bold text-slate-700">{value || "—"}</div>
            </div>
        </div>
    );
}
const formatearNumeroKPI = (valor) =>
    Number(valor || 0).toLocaleString("es-MX");

const formatearMonedaKPI = (valor) =>
    Number(valor || 0).toLocaleString("es-MX", {
        style: "currency",
        currency: "MXN",
        maximumFractionDigits: 0,
    });

const porcentajeSeguro = (parte, total) => {
    const p = total ? (Number(parte || 0) / Number(total || 0)) * 100 : 0;
    return Number.isFinite(p) ? p : 0;
};

const estilosKPI = {
    blue: {
        pill: "bg-blue-950 text-white",
        iconWrap: "bg-blue-50 text-blue-600 border border-blue-100",
        accent: "bg-blue-500",
        soft: "from-blue-50 to-white",
        ring: "bg-blue-100",
        text: "text-blue-700",
    },
    green: {
        pill: "bg-blue-950 text-white",
        iconWrap: "bg-emerald-50 text-emerald-600 border border-emerald-100",
        accent: "bg-emerald-500",
        soft: "from-emerald-50 to-white",
        ring: "bg-emerald-100",
        text: "text-emerald-700",
    },
    red: {
        pill: "bg-blue-950 text-white",
        iconWrap: "bg-red-50 text-red-500 border border-red-100",
        accent: "bg-orange-500",
        soft: "from-red-50 to-white",
        ring: "bg-red-100",
        text: "text-red-600",
    },
    amber: {
        pill: "bg-blue-950 text-white",
        iconWrap: "bg-amber-50 text-amber-500 border border-amber-100",
        accent: "bg-amber-500",
        soft: "from-amber-50 to-white",
        ring: "bg-amber-100",
        text: "text-amber-700",
    },
    cyan: {
        pill: "bg-blue-950 text-white",
        iconWrap: "bg-cyan-50 text-cyan-600 border border-cyan-100",
        accent: "bg-cyan-500",
        soft: "from-cyan-50 to-white",
        ring: "bg-cyan-100",
        text: "text-cyan-700",
    },
};

// KPI compactos: se mantiene intacta la información y lógica de los indicadores.
function TarjetaKPI({
    titulo, valor, subtitulo, detalle1Label, detalle1Valor,
    detalle2Label, detalle2Valor, progreso = 0, icono,
    color = "blue", moneda = false,
}) {
    const tema = estilosKPI[color] || estilosKPI.blue;
    const porcentaje = Math.max(0, Math.min(100, Number(progreso) || 0));

    return (
        <div className={`relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br ${tema.soft} p-3 shadow-[0_4px_16px_rgba(15,23,42,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}>
            <div className="pointer-events-none absolute -right-7 -top-8 h-20 w-20 rounded-full bg-slate-100/70" />
            <div className="relative z-10 flex items-center justify-between gap-2">
                <span className={`inline-flex min-w-0 items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${tema.pill}`}>
                    {titulo}
                </span>
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tema.iconWrap}`}>
                    {icono}
                </div>
            </div>

            <div className="relative z-10 mt-2 min-w-0">
                <div className="break-words text-[clamp(1.25rem,1.55vw,1.8rem)] font-bold leading-tight tracking-tight text-slate-800">
                    {moneda ? formatearMonedaKPI(valor) : formatearNumeroKPI(valor)}
                </div>
                <p className="mt-1 text-[10px] font-medium uppercase leading-tight tracking-wide text-slate-400">
                    {subtitulo}
                </p>
            </div>

            <div className="relative z-10 mt-auto pt-3">
                <div className="grid min-w-0 grid-cols-2 gap-1.5">
                    <div className="min-w-0 rounded-xl border border-slate-100 bg-white/80 px-2 py-1.5">
                        <p className="truncate text-[9px] uppercase text-slate-400" title={detalle1Label}>{detalle1Label}</p>
                        <p className="truncate text-xs font-semibold text-slate-700" title={String(detalle1Valor)}>{detalle1Valor}</p>
                    </div>
                    <div className="min-w-0 rounded-xl border border-slate-100 bg-white/80 px-2 py-1.5">
                        <p className="truncate text-[9px] uppercase text-slate-400" title={detalle2Label}>{detalle2Label}</p>
                        <p className="truncate text-xs font-semibold text-slate-700" title={String(detalle2Valor)}>{detalle2Valor}</p>
                    </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-medium text-slate-400">
                    <span>{moneda ? "Retención" : "Participación"}</span>
                    <span>{porcentaje.toFixed(1)}%</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                        className={`h-full rounded-full ${tema.accent} transition-all duration-300`}
                        style={{ width: `${porcentaje}%` }}
                    />
                </div>
            </div>
        </div>
    );
}

function TarjetaRetorno({ porcentaje = 0, activos = 0, total = 0 }) {
    const safeValue = Math.max(0, Math.min(100, Number(porcentaje) || 0));
    const angle = Math.PI * (1 - safeValue / 100);
    const cx = 110;
    const cy = 112;
    const r = 72;
    const needleX = cx + r * Math.cos(angle);
    const needleY = cy - r * Math.sin(angle);

    return (
        <div className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-cyan-50 to-white p-3 shadow-[0_4px_16px_rgba(15,23,42,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="pointer-events-none absolute -right-7 -top-8 h-20 w-20 rounded-full bg-slate-100/70" />
            <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="inline-flex rounded-full bg-blue-950 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                    Retención
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-100 bg-cyan-50 text-cyan-600">
                    <Gauge className="h-4 w-4" />
                </div>
            </div>

            <div className="relative z-10 mt-0.5 flex items-center justify-center">
                <svg viewBox="0 0 220 145" className="h-[91px] w-full max-w-[190px]" role="img" aria-label={`Retención de servicio: ${safeValue.toFixed(1)}%`}>
                    <path d="M22 112 A88 88 0 0 1 198 112" fill="none" stroke="#E8EEF6" strokeWidth="16" strokeLinecap="round" />
                    <path d="M22 112 A88 88 0 0 1 198 112" fill="none" stroke="#36BAEE" strokeWidth="16" strokeLinecap="round" pathLength="100" strokeDasharray={`${safeValue} 100`} />
                    <line x1={cx} y1={cy} x2={needleX} y2={needleY} stroke="#0879E8" strokeWidth="4" strokeLinecap="round" />
                    <circle cx={cx} cy={cy} r="10" fill="white" stroke="#0879E8" strokeWidth="4" />
                    <text x="16" y="126" fill="#8091AD" fontSize="10">0</text>
                    <text x="110" y="18" textAnchor="middle" fill="#8091AD" fontSize="10">50</text>
                    <text x="198" y="126" textAnchor="middle" fill="#8091AD" fontSize="10">100</text>
                </svg>
            </div>
            <div className="relative z-10 -mt-1 text-center">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Retención de servicio</p>
                <div className="mt-0.5 text-[26px] font-bold leading-none text-slate-800">{safeValue.toFixed(1)}%</div>
            </div>
            <div className="relative z-10 mt-auto grid grid-cols-2 gap-1.5 pt-2">
                <div className="min-w-0 rounded-xl border border-slate-100 bg-white/80 px-2 py-1.5 text-center">
                    <p className="text-[9px] uppercase text-slate-400">Activos</p>
                    <p className="text-xs font-semibold text-slate-700">{formatearNumeroKPI(activos)}</p>
                </div>
                <div className="min-w-0 rounded-xl border border-slate-100 bg-white/80 px-2 py-1.5 text-center">
                    <p className="text-[9px] uppercase text-slate-400">Total</p>
                    <p className="text-xs font-semibold text-slate-700">{formatearNumeroKPI(total)}</p>
                </div>
            </div>
        </div>
    );
}

export default function RetencionNoVentas() {
    const { user, ready } = useAuth();
    const [vista, setVista] = useState("tabla");

    const [clienteChat, setClienteChat] = useState(null);
    const [drawerTel, setDrawerTel] = useState("");
    const [errorWhatsApp, setErrorWhatsApp] = useState("");
    const [numeroAsesorActivo, setNumeroAsesorActivo] = useState("");

    const [anio, setAnio] = useState("2026");
    const [mes, setMes] = useState("Todos");
    const [semana, setSemana] = useState("Todas");
    const [segmento, setSegmento] = useState("Todos");
    const [agencia, setAgencia] = useState("Todos");
    const [estado, setEstado] = useState("Todos");
    const [marca, setMarca] = useState("Todas");
    const [contacto, setContacto] = useState("Todos"); // NUEVO: filtro visual de contacto
    const [busqueda, setBusqueda] = useState("");

    const [datosRaw, setDatosRaw] = useState([]);
    const [resumenBackend, setResumenBackend] = useState({
        total_vehiculos: 0,
        activos: 0,
        inactivos: 0,
        retenidos: 0,
        en_riesgo: 0,
        desertores: 0,
        total_servicio: 0,
        retorno: 0,
    });
    const [opciones, setOpciones] = useState({
        anios: [],
        anio_mes: [],
        meses_por_anio: {},
        estados: [],
        segmentos: [],
        marcas: [],
        modelos: [],
        agencias: [],
        condiciones: [],
    });

    const agenciasDisponibles = useMemo(() => {
        const unicas = new Map();
        [...AGENCIAS_VW_GRUPO, ...(opciones.agencias || [])].forEach((agencia) => {
            const nombre = String(agencia || "").trim();
            const clave = normalizarTexto(nombre);
            if (clave && !unicas.has(clave)) unicas.set(clave, nombre);
        });
        return [...unicas.values()].sort((a, b) => a.localeCompare(b, "es"));
    }, [opciones.agencias]);

    const [loading, setLoading] = useState(true);
    // Evita desmontar el buscador durante las consultas posteriores a la carga inicial.
    const [cargaInicialCompleta, setCargaInicialCompleta] = useState(false);
    const [loadingOpciones, setLoadingOpciones] = useState(true);
    const [error, setError] = useState(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const [generandoExcel, setGenerandoExcel] = useState(false);

    const [modalOpen, setModalOpen] = useState(false);
    const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
    const [historial, setHistorial] = useState([]);
    const [loadingHistorial, setLoadingHistorial] = useState(false);
    const [errorHistorial, setErrorHistorial] = useState(null);

    // NUEVO: estado de tareas del cliente abierto en el modal
    const [tareas, setTareas] = useState([]);
    const [loadingTareas, setLoadingTareas] = useState(false);
    const [errorTareas, setErrorTareas] = useState(null);

    const cacheRef = useRef(new Map());

    const rolUsuario = useMemo(
        () => obtenerRolUsuario(user),
        [user]
    );

    const permisosUsuario = useMemo(
        () => obtenerPermisosUsuario(user),
        [user]
    );

    const isAdmin = useMemo(() => {
        if (!user) return false;

        return (
            rolUsuario === "administrador" ||
            rolUsuario === "admin" ||
            permisosUsuario.includes("all") ||
            permisosUsuario.includes("usuarios_admin") ||
            user?.is_superuser === true
        );
    }, [user, rolUsuario, permisosUsuario]);

    const numerosServicioAsignados = useMemo(() => {
        const asignados = obtenerNumerosWhatsAppUsuario(user)
            .map(normalizaTelefonoMx)
            .filter((numero) => NUMEROS_WHATSAPP_SERVICIO.includes(numero));

        return [...new Set(asignados)];
    }, [user]);

    const numerosServicioDisponibles = useMemo(
        () => isAdmin ? NUMEROS_WHATSAPP_SERVICIO : numerosServicioAsignados,
        [isAdmin, numerosServicioAsignados]
    );

    const lineaServicioActiva = useMemo(
        () => LINEAS_WHATSAPP_SERVICIO.find((linea) => linea.numero === numeroAsesorActivo) || null,
        [numeroAsesorActivo]
    );

    useEffect(() => {
        if (!ready) return;

        if (!numerosServicioDisponibles.length) {
            setNumeroAsesorActivo("");
            return;
        }

        if (!isAdmin) {
            setNumeroAsesorActivo(numerosServicioDisponibles[0]);
            return;
        }

        const guardado = normalizaTelefonoMx(localStorage.getItem(STORAGE_LINEA_RETENCION) || "");
        const inicial = numerosServicioDisponibles.includes(guardado) ? guardado : numerosServicioDisponibles[0];

        setNumeroAsesorActivo((actual) =>
            actual && numerosServicioDisponibles.includes(actual) ? actual : inicial
        );
    }, [ready, isAdmin, numerosServicioDisponibles]);

    useEffect(() => {
        if (numeroAsesorActivo) setErrorWhatsApp("");
    }, [numeroAsesorActivo]);

    useEffect(() => {
        const controller = new AbortController();

        async function cargarOpciones() {
            try {
                setLoadingOpciones(true);
                const data = await obtenerOpcionesRetencionNoVentas({ signal: controller.signal });

                setOpciones({
                    anios: Array.isArray(data.anios) ? data.anios : [],
                    anio_mes: Array.isArray(data.anio_mes) ? data.anio_mes : [],
                    meses_por_anio: data.meses_por_anio && typeof data.meses_por_anio === "object" ? data.meses_por_anio : {},
                    estados: Array.isArray(data.estados) ? data.estados : [],
                    segmentos: Array.isArray(data.segmentos) ? data.segmentos : [],
                    marcas: Array.isArray(data.marcas) ? data.marcas : [],
                    modelos: Array.isArray(data.modelos) ? data.modelos : [],
                    agencias: Array.isArray(data.agencias) ? data.agencias : [],
                    condiciones: Array.isArray(data.condiciones) ? data.condiciones : [],
                });
            } catch (err) {
                if (err.name !== "AbortError") setError(err.message);
            } finally {
                setLoadingOpciones(false);
            }
        }

        cargarOpciones();
        return () => controller.abort();
    }, []);

    const PAGE_SIZE = 100;
    function construirFiltrosRetencion(filtros = {}) {
        // En No Ventas, el backend interpreta agencias_venta como agencia
        // de servicio. Si el filtro está en "Todos", no se envía restricción.
        const filtrosBackend = {
            ...filtros,
            sin_venta: true,
        };
        if (filtros.agencia && filtros.agencia !== "Todos") {
            filtrosBackend.agencias_venta = filtros.agencia;
        } else {
            delete filtrosBackend.agencias_venta;
        }
        delete filtrosBackend.agencia;
        return filtrosBackend;
    }

    const cargarOrdenes = useCallback(async (filtros, signal) => {
        if (!cacheRef.current.has("paginado")) {
            cacheRef.current.set("paginado", new Map());
        }

        const pageCache = cacheRef.current.get("paginado");

        const filtrosBackend = {
            ...construirFiltrosRetencion(filtros),
            page_size: PAGE_SIZE,
        };

        const cacheKey = JSON.stringify(filtrosBackend);

        if (pageCache.has(cacheKey)) {
            return pageCache.get(cacheKey);
        }

        const data = await apiRetencion.list(filtrosBackend, { signal });

        const lista = Array.isArray(data)
            ? data
            : Array.isArray(data?.results)
                ? data.results
                : [];

        const resultado = {
            datos: lista.map(mapearOrden),
            total: Array.isArray(data)
                ? lista.length
                : Number(data?.count || 0),
        };

        pageCache.set(cacheKey, resultado);

        return resultado;
    }, []);

    const [pagina, setPagina] = useState(1);
    const [totalRegistros, setTotalRegistros] = useState(0);
    const [cargandoPagina, setCargandoPagina] = useState(false);

    useEffect(() => {
        const controller = new AbortController();

        async function cargarDatos() {
            try {
                setLoading(true);
                setError(null);

                const filtros = {
                    anio,
                    mes,
                    semana,
                    segmento,
                    agencia,
                    estado,
                    marca,
                    search: busqueda.trim(),
                    ordering: "-fecha_ultima_os",
                    page: 1,
                };

                const filtrosResumen = construirFiltrosRetencion(filtros);

                const [paginaData, resumenData] = await Promise.all([
                    cargarOrdenes(filtros, controller.signal),
                    apiRetencion.resumen(filtrosResumen, {
                        signal: controller.signal,
                    }),
                ]);

                if (controller.signal.aborted) return;

                setDatosRaw(paginaData.datos);
                setTotalRegistros(paginaData.total);

                setResumenBackend({
                    total_vehiculos: Number(resumenData?.total_vehiculos || 0),
                    activos: Number(resumenData?.activos || 0),
                    inactivos: Number(resumenData?.inactivos || 0),
                    retenidos: Number(resumenData?.retenidos || 0),
                    en_riesgo: Number(resumenData?.en_riesgo || 0),
                    desertores: Number(resumenData?.desertores || 0),
                    total_servicio: Number(resumenData?.total_servicio || 0),
                    retorno: Number(resumenData?.retorno || 0),
                });

                setPagina(1);
                setCargaInicialCompleta(true);
            } catch (err) {
                if (err.name !== "AbortError") {
                    setError(err.message);
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        const timer = setTimeout(
            cargarDatos,
            busqueda.trim() ? 300 : 0
        );

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [
        anio,
        mes,
        semana,
        segmento,
        agencia,
        estado,
        marca,
        busqueda,
        cargarOrdenes,
        refreshKey,
    ]);

    const irPagina = useCallback(async (nuevaPagina) => {
        if (!nuevaPagina || nuevaPagina < 1 || nuevaPagina === pagina) {
            return;
        }

        setCargandoPagina(true);
        setError(null);

        try {
            const { datos } = await cargarOrdenes({
                anio,
                mes,
                semana,
                segmento,
                agencia,
                estado,
                marca,
                search: busqueda.trim(),
                ordering: "-fecha_ultima_os",
                page: nuevaPagina,
            }, new AbortController().signal);

            setDatosRaw(datos);
            setPagina(nuevaPagina);
        } catch (err) {
            setError(err.message);
        } finally {
            setCargandoPagina(false);
        }
    }, [pagina, anio, mes, semana, segmento, agencia, estado, marca, busqueda, cargarOrdenes,]);

    // Gráficas No Ventas: una solicitud específica por conjunto filtrado.
    // El backend no pagina ni calcula Primera OS en este modo. La tabla
    // mantiene intacta su paginación de 100 vehículos por página.
    const [datosGraficas, setDatosGraficas] = useState([]);
    const [cargandoGraficas, setCargandoGraficas] = useState(false);
    const [errorGraficas, setErrorGraficas] = useState("");
    const [totalEsperadoGraficas, setTotalEsperadoGraficas] = useState(0);

    useEffect(() => {
        if (vista !== "graficas") return;
        const controller = new AbortController();
        let vigente = true;

        async function cargarGraficas() {
            setCargandoGraficas(true);
            setErrorGraficas("");
            setDatosGraficas([]);
            setTotalEsperadoGraficas(0);
            const filtros = construirFiltrosRetencion({
                anio, mes, semana, segmento, agencia, estado, marca,
                search: busqueda.trim(),
                ordering: "-fecha_ultima_os",
                solo_graficas: 1,
                omitir_primera_os: 1,
            });
            try {
                const respuesta = await apiRetencion.list(filtros, { signal: controller.signal });
                if (!vigente || controller.signal.aborted) return;
                const lista = Array.isArray(respuesta)
                    ? respuesta
                    : Array.isArray(respuesta?.results) ? respuesta.results : [];
                const datos = lista.map(mapearOrden);
                setDatosGraficas(datos);
                setTotalEsperadoGraficas(datos.length);
            } catch (err) {
                if (vigente && !controller.signal.aborted) {
                    setErrorGraficas(err.message || "No se pudieron cargar las gráficas.");
                }
            } finally {
                if (vigente && !controller.signal.aborted) setCargandoGraficas(false);
            }
        }
        cargarGraficas();
        return () => { vigente = false; controller.abort(); };
    }, [vista, anio, mes, semana, segmento, agencia, estado, marca, busqueda, refreshKey]);

    const aniosDisponibles = useMemo(() => {
        if (opciones.anios.length > 0) return opciones.anios;
        return [...new Set(datosRaw.map((item) => item.anio))].filter(Boolean).sort((a, b) => b - a);
    }, [opciones.anios, datosRaw]);

    const mesesDisponibles = useMemo(() => {
        if (anio === "Todos") {
            const meses = opciones.anio_mes.map((item) => item.mes).filter(Boolean);
            return [...new Set(meses)].sort((a, b) => a - b);
        }
        const desdeOpciones = opciones.anio_mes
            .filter((item) => String(item.anio) === String(anio))
            .map((item) => item.mes)
            .filter(Boolean);
        if (desdeOpciones.length > 0) return [...new Set(desdeOpciones)].sort((a, b) => a - b);
        return [...new Set(datosRaw.map((item) => item.mes))].filter(Boolean).sort((a, b) => a - b);
    }, [anio, opciones.anio_mes, datosRaw]);

    // El backend ya filtra por fecha de venta y por la agencia seleccionada.
    // Conservar todos los registros de la página, sin restringirlos a dos agencias.
    const datosFiltrados = datosRaw;
    const resumen = useMemo(() => ({
        totalVehiculos: resumenBackend.total_vehiculos,
        totalServicio: resumenBackend.total_servicio,
        activos: resumenBackend.retenidos,
        enRiesgo: resumenBackend.en_riesgo,
        desertores: resumenBackend.desertores,
        inactivos: resumenBackend.inactivos,
        retorno: resumenBackend.retorno,
    }), [resumenBackend]);

    // KPI: calcular solo después de inicializar "resumen".
    const totalVehiculosKpi = Number(resumen.totalVehiculos || 0);
    const activosKpi = Number(resumen.activos || 0);
    const inactivosKpi = Number(resumen.inactivos || 0);
    const riesgoKpi = Number(resumen.enRiesgo || 0);
    const desertoresKpi = Number(resumen.desertores || 0);
    const porcentajeRiesgoKpi = porcentajeSeguro(riesgoKpi, totalVehiculosKpi);
    const porcentajeDesertoresKpi = porcentajeSeguro(desertoresKpi, totalVehiculosKpi);
    const totalServicioKpi = Number(resumen.totalServicio || 0);
    const porcentajeActivosKpi = porcentajeSeguro(activosKpi, totalVehiculosKpi);
    const porcentajeInactivosKpi = porcentajeSeguro(inactivosKpi, totalVehiculosKpi);
    const retornoKpi = Number(resumen.retorno ?? porcentajeActivosKpi);
    const promedioServicioPorVehiculo = activosKpi > 0 ? totalServicioKpi / activosKpi : 0;

    const filtrosActivos = useMemo(() => {
        const filtros = [];

        if (anio !== "Todos") {
            filtros.push({
                key: "anio",
                label: `Año: ${anio}`,
                limpiar: () => {
                    setAnio("Todos");
                    setMes("Todos");
                },
            });
        }

        if (mes !== "Todos") {
            filtros.push({
                key: "mes",
                label: `Mes: ${MESES[Number(mes) - 1] || mes}`,
                limpiar: () => setMes("Todos"),
            });
        }

        if (segmento !== "Todos") {
            filtros.push({
                key: "segmento",
                label: `Segmento de retención: ${segmento}`,
                limpiar: () => setSegmento("Todos"),
            });
        }

        if (agencia !== "Todos") {
            filtros.push({
                key: "agencia",
                label: agencia,
                limpiar: () => setAgencia("Todos"),
            });
        }

        if (semana !== "Todas") {
            filtros.push({
                key: "semana",
                label: `Semana ${semana}`,
                limpiar: () => setSemana("Todas"),
            });
        }

        if (estado !== "Todos") {
            filtros.push({
                key: "estado",
                label: estado,
                limpiar: () => setEstado("Todos"),
            });
        }

        if (marca !== "Todas") {
            filtros.push({
                key: "marca",
                label: marca,
                limpiar: () => setMarca("Todas"),
            });
        }

        if (contacto !== "Todos") {
            filtros.push({
                key: "contacto",
                label: contacto,
                limpiar: () => setContacto("Todos"),
            });
        }

        if (busqueda.trim()) {
            filtros.push({
                key: "busqueda",
                label: `Búsqueda: ${busqueda}`,
                limpiar: () => setBusqueda(""),
            });
        }

        return filtros;

    }, [anio, mes, segmento, agencia, semana, estado, marca, contacto, busqueda]);

    const loadingGeneral = loading || loadingOpciones;

    function limpiarFiltros() {
        setAnio("Todos");
        setMes("Todos");
        setSemana("Todas");
        setSegmento("Todos");
        setAgencia("Todos");
        setEstado("Todos");
        setMarca("Todas");
        setContacto("Todos");
        setBusqueda("");
    }

    function refrescarDatos() {
        cacheRef.current.clear();
        setRefreshKey((prev) => prev + 1);
    }

    async function generarReporteExcel() {
        if (generandoExcel) return;

        try {
            setGenerandoExcel(true);
            setError(null);

            const filtrosBackend = construirFiltrosRetencion({
                anio,
                mes,
                semana,
                segmento,
                agencia,
                estado,
                marca,
                search: busqueda.trim(),
                ordering: "-fecha_ultima_os",
            });

            const registros = [];
            let paginaActual = 1;

            while (true) {
                const respuesta = await apiRetencion.list({
                    ...filtrosBackend,
                    page: paginaActual,
                    page_size: 500,
                });

                const resultados = Array.isArray(respuesta)
                    ? respuesta
                    : Array.isArray(respuesta?.results)
                        ? respuesta.results
                        : [];

                registros.push(...resultados);

                if (Array.isArray(respuesta)) break;

                const total = Number(respuesta?.count || 0);

                if (!respuesta?.next || registros.length >= total) {
                    break;
                }

                paginaActual += 1;
            }

            if (registros.length === 0) {
                setError("No existen registros para exportar con los filtros seleccionados.");
                return;
            }

            const datosExcel = registros.map((item) => ({
                Dealer: item.agencia || "",
                Cliente: item.nombre_cliente || "",
                "Teléfono 1": item.telefono_cliente || "",
                "Teléfono 2": item.telefono_cliente2 || "",
                "Teléfono 3": item.telefono_cliente3 || "",
                Correo: item.correo_cliente || "",
                VIN: item.vin || "",
                Marca: item.marca || "",
                Modelo: item.modelo_nombre || "",
                "Código modelo": item.modelo_codigo || "",
                "Segmento de retención": calcularRetencionNoVentas(item.fecha_ultima_os).categoria,
                "Meses de inactividad": calcularRetencionNoVentas(item.fecha_ultima_os).meses ?? "",
                "Fecha de análisis": new Date().toLocaleDateString("en-CA"),
                "Fecha salida": item.fecha_salida || "",
                "Número nota": item.numero_nota || "",
                "Total nota": numeroSeguro(
                    item.total_nota_numero ?? item.total_nota
                ),
                "Última orden de servicio": item.ultima_orden_servicio || "",
                "Fecha primera OS (alta al parque)": item.fecha_primera_os || "",
                "Fecha última OS": item.fecha_ultima_os || "",
                "Meses desde el último servicio": mesesDesdeUltimaOS30(item.fecha_ultima_os) ?? "",
                "Tipo orden": item.tipo_orden || "",
                "Subtipo orden": item.subtipo_orden || "",
                "Situación OS": item.situacion_os || "",
                Placa: item.placa_vehiculo || "",
                Kilometraje: item.kilometraje || "",
                "Medio contacto": item.medio_contacto || "",
                "Total último servicio": numeroSeguro(
                    item.total_ultimo_servicio_numero ??
                    item.total_ultimo_servicio
                ),
            }));

            const hojaDatos = XLSX.utils.json_to_sheet(datosExcel);

            hojaDatos["!cols"] = [
                { wch: 18 },
                { wch: 35 },
                { wch: 18 },
                { wch: 18 },
                { wch: 18 },
                { wch: 32 },
                { wch: 22 },
                { wch: 15 },
                { wch: 22 },
                { wch: 16 },
                { wch: 20 },
                { wch: 18 },
                { wch: 18 },
                { wch: 15 },
                { wch: 15 },
                { wch: 15 },
                { wch: 15 },
                { wch: 18 },
                { wch: 24 },
                { wch: 18 },
                { wch: 20 },
                { wch: 18 },
                { wch: 18 },
                { wch: 18 },
                { wch: 18 },
                { wch: 14 },
                { wch: 15 },
                { wch: 20 },
                { wch: 22 },
            ];

            hojaDatos["!autofilter"] = {
                ref: hojaDatos["!ref"],
            };

            const filtrosReporte = [
                {
                    Filtro: "Año",
                    Valor: anio === "Todos" ? "Todos" : anio,
                },
                {
                    Filtro: "Mes",
                    Valor:
                        mes === "Todos"
                            ? "Todos"
                            : MESES[Number(mes) - 1] || mes,
                },
                {
                    Filtro: "Semana",
                    Valor: semana === "Todas" ? "Todas" : semana,
                },
                {
                    Filtro: "Segmento de retención",
                    Valor: segmento,
                },
                {
                    Filtro: "Dealer",
                    Valor: agencia,
                },
                {
                    Filtro: "Marca",
                    Valor: marca,
                },
                {
                    Filtro: "Búsqueda",
                    Valor: busqueda.trim() || "Sin búsqueda",
                },
                {
                    Filtro: "Total registros",
                    Valor: registros.length,
                },
            ];

            const hojaFiltros = XLSX.utils.json_to_sheet(filtrosReporte);

            hojaFiltros["!cols"] = [
                { wch: 22 },
                { wch: 35 },
            ];

            const libro = XLSX.utils.book_new();

            XLSX.utils.book_append_sheet(
                libro,
                hojaDatos,
                "Retención"
            );

            XLSX.utils.book_append_sheet(
                libro,
                hojaFiltros,
                "Filtros"
            );

            const fecha = new Date()
                .toISOString()
                .slice(0, 10);

            XLSX.writeFile(
                libro,
                `Reporte_Retencion_${fecha}.xlsx`
            );
        } catch (err) {
            console.error("Error generando Excel:", err);

            setError(
                err?.message ||
                "No se pudo generar el reporte de Excel."
            );
        } finally {
            setGenerandoExcel(false);
        }
    }

    async function abrirDetalle(cliente) {
        setClienteSeleccionado(cliente);
        setModalOpen(true);
        setHistorial([]);
        setErrorHistorial(null);
        setLoadingHistorial(true);
        setTareas([]);
        setErrorTareas(null);

        try {
            const data = await apiRetencion.historial(cliente.vin);
            // Mostrar todas las órdenes del historial que no tengan fecha de venta;
            // no excluir tipos C/G/I por su código (no son ventas demostradas).
            setHistorial((Array.isArray(data) ? data : []).filter((os) => !os.fecha_venta));
        } catch (err) {
            setErrorHistorial(err.message || "No se pudo cargar el historial.");
        } finally {
            setLoadingHistorial(false);
        }

        if (cliente.telefono_cliente) {
            setLoadingTareas(true);
            try {
                const data = await apiRetencion.tareas(cliente.telefono_cliente);
                const lista = Array.isArray(data) ? data : data.results ?? [];
                setTareas(lista);
            } catch (err) {
                setErrorTareas(err.message || "No se pudieron cargar las tareas.");
            } finally {
                setLoadingTareas(false);
            }
        }
    }

    function cerrarDetalle() {
        // Forzamos el blur del campo activo para que se dispare
        // cualquier guardado pendiente (onBlur) antes de desmontar el modal.
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }

        setModalOpen(false);
        setClienteSeleccionado(null);
        setHistorial([]);
        setErrorHistorial(null);
        setTareas([]);
        setErrorTareas(null);
    }

    // NUEVO: crear una tarea nueva ligada al cliente abierto en el modal
    async function crearTarea() {
        if (!clienteSeleccionado?.telefono_cliente) return;
        try {
            const nueva = await apiRetencion.crearTarea({
                telefono_cliente: clienteSeleccionado.telefono_cliente,
                nombre_cliente: clienteSeleccionado.nombre_cliente,
                titulo: "Nueva tarea",
                forma_contacto: "",
                motivo_contacto: "",
                resultado: "",
                estado: "pendiente",
            });
            setTareas((prev) => [nueva, ...prev]);
        } catch (err) {
            setErrorTareas(err.message || "No se pudo crear la tarea.");
        }
    }

    // NUEVO: actualizar título, descripción o estado de una tarea (optimista)
    async function actualizarTarea(id, cambios) {
        setTareas((prev) => prev.map((t) => (t.id === id ? { ...t, ...cambios } : t)));
        try {
            await apiRetencion.actualizarTarea(id, cambios);
        } catch (err) {
            setErrorTareas(err.message || "No se pudo actualizar la tarea.");
        }
    }

    // NUEVO: eliminar una tarea (optimista, con rollback si falla)
    async function eliminarTarea(id) {
        const anterior = tareas;
        setTareas((prev) => prev.filter((t) => t.id !== id));
        try {
            await apiRetencion.eliminarTarea(id);
        } catch (err) {
            setTareas(anterior);
            setErrorTareas(err.message || "No se pudo eliminar la tarea.");
        }
    }

    function cambiarNumeroServicio(nuevoNumero) {
        if (!isAdmin) return;

        const numero = normalizaTelefonoMx(nuevoNumero);
        if (!NUMEROS_WHATSAPP_SERVICIO.includes(numero)) return;

        setNumeroAsesorActivo(numero);
        localStorage.setItem(STORAGE_LINEA_RETENCION, numero);
        setErrorWhatsApp("");

        // Cerramos el drawer para que un chat abierto no cambie de remitente a mitad de conversación.
        setDrawerTel("");
        setClienteChat(null);
    }

    function abrirChatCliente(cliente) {
        const telefonos = obtenerTelefonosCliente(cliente);

        if (!numeroAsesorActivo) {
            setErrorWhatsApp(
                isAdmin
                    ? "Selecciona una línea de servicio antes de abrir el chat."
                    : "Tu usuario no tiene asignada una línea de WhatsApp de servicio configurada."
            );
            return;
        }

        if (telefonos.length === 0) {
            setErrorWhatsApp("Este cliente no tiene números de teléfono registrados.");
            return;
        }

        setErrorWhatsApp("");
        setClienteChat(cliente);
        setDrawerTel(telefonos[0]);
    }


    if (loadingGeneral && !cargaInicialCompleta) {
        return (
            <div className="flex items-center justify-center py-24 text-sm text-slate-400">
                <div className="flex flex-col items-center gap-3">
                    <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-blue-500" />
                    Cargando retención…
                </div>
            </div>
        );
    }

    if (error && !cargaInicialCompleta) {
        return (
            <div className="flex items-center justify-center py-24">
                <div className="max-w-md rounded-2xl border border-red-100 bg-red-50 px-5 py-4 text-center">
                    <p className="text-sm font-bold text-red-500">Error al cargar retención</p>
                    <p className="mt-1 text-xs text-red-400">{error}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {error && cargaInicialCompleta ? (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                    No se pudieron actualizar los resultados: {error}
                </div>
            ) : null}
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-black text-slate-800">Retención No Ventas</h2>
                    <p className="text-sm text-slate-400">
                        Vehículos sin fecha de venta registrada y con historial de servicio en todas las agencias del grupo.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {isAdmin ? (
                        <div className="relative min-w-[245px]">
                            <PhoneCall className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#131E5C]" />
                            <select
                                value={numeroAsesorActivo}
                                onChange={(e) => cambiarNumeroServicio(e.target.value)}
                                disabled={!ready || numerosServicioDisponibles.length === 0}
                                className="h-10 w-full appearance-none rounded-lg border border-[#131E5C]/20 bg-white py-2 pl-9 pr-9 text-xs font-extrabold text-[#131E5C] outline-none transition hover:border-[#131E5C]/40 focus:ring-2 focus:ring-[#131E5C]/15 disabled:cursor-not-allowed disabled:opacity-50"
                                title="Línea de WhatsApp utilizada para enviar mensajes desde Retención"
                            >
                                {LINEAS_WHATSAPP_SERVICIO.map((linea) => (
                                    <option key={linea.numero} value={linea.numero}>
                                        {linea.etiqueta} · {formateaTelUi(linea.numero)}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#131E5C]/50" />
                        </div>
                    ) : null}

                    <button
                        type="button"
                        onClick={generarReporteExcel}
                        disabled={generandoExcel || loading}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-xs font-extrabold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Exportar los registros filtrados a Excel"
                    >
                        {generandoExcel ? (
                            <>
                                <RefreshCw className="h-4 w-4 animate-spin" />
                                Generando...
                            </>
                        ) : (
                            <>
                                <FileSpreadsheet className="h-4 w-4" />
                                Exportar Excel
                            </>
                        )}
                    </button>

                    <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white p-1">
                        <button
                            onClick={() => setVista("tabla")}
                            className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${vista === "tabla" ? "text-white" : "text-slate-500 hover:bg-slate-50"
                                }`}
                            style={vista === "tabla" ? { backgroundColor: NAVY } : {}}
                        >
                            <Table2 className="h-3.5 w-3.5" />
                            Tabla
                        </button>
                        <button
                            onClick={() => setVista("graficas")}
                            className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${vista === "graficas" ? "text-white" : "text-slate-500 hover:bg-slate-50"
                                }`}
                            style={vista === "graficas" ? { backgroundColor: NAVY } : {}}
                        >
                            <BarChart3 className="h-3.5 w-3.5" />
                            Gráficas
                        </button>
                        <button
                            onClick={refrescarDatos}
                            className="ml-1 flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-50"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                    </div>


                </div>

            </div>

            {!isAdmin && ready && lineaServicioActiva ? (
                <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-[#131E5C]">
                    <PhoneCall className="h-4 w-4 shrink-0" />
                    Envío de WhatsApp con {obtenerEtiquetaLineaServicio(numeroAsesorActivo)} · {formateaTelUi(numeroAsesorActivo)}
                </div>
            ) : null}

            {!isAdmin && ready && !numeroAsesorActivo ? (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">
                    <PhoneCall className="h-4 w-4 shrink-0" />
                    Tu usuario no tiene asignado ninguno de los dos números de WhatsApp de servicio.
                </div>
            ) : null}

            {errorWhatsApp ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                    <span>{errorWhatsApp}</span>
                    <button type="button" onClick={() => setErrorWhatsApp("")} className="rounded-full p-1 transition hover:bg-red-100" aria-label="Cerrar aviso">
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            ) : null}

            {/* Indicadores de Retención No Ventas según la última OS (sin fecha de venta). */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
                <TarjetaKPI
                    titulo="Vehículos"
                    valor={totalVehiculosKpi}
                    subtitulo="sin fecha de venta"
                    detalle1Label="Retenidos"
                    detalle1Valor={formatearNumeroKPI(activosKpi)}
                    detalle2Label="En riesgo + perdidos"
                    detalle2Valor={formatearNumeroKPI(inactivosKpi)}
                    progreso={100}
                    color="blue"
                    icono={<CarFront className="h-5 w-5" />}
                />

                <TarjetaKPI
                    titulo="Retenidos / Activos"
                    valor={activosKpi}
                    subtitulo={`${porcentajeActivosKpi.toFixed(1)}% del total`}
                    detalle1Label="Participación"
                    detalle1Valor={`${porcentajeActivosKpi.toFixed(1)}%`}
                    detalle2Label="Base total"
                    detalle2Valor={formatearNumeroKPI(totalVehiculosKpi)}
                    progreso={porcentajeActivosKpi}
                    color="green"
                    icono={<Activity className="h-5 w-5" />}
                />

                <TarjetaKPI
                    titulo="En riesgo / Semiactivo"
                    valor={riesgoKpi}
                    subtitulo={`${porcentajeRiesgoKpi.toFixed(1)}% del total · 13 a 18 meses`}
                    detalle1Label="Participación"
                    detalle1Valor={`${porcentajeRiesgoKpi.toFixed(1)}%`}
                    detalle2Label="Base total"
                    detalle2Valor={formatearNumeroKPI(totalVehiculosKpi)}
                    progreso={porcentajeRiesgoKpi}
                    color="amber"
                    icono={<Activity className="h-5 w-5" />}
                />

                <TarjetaKPI
                    titulo="Desertores / Perdidos"
                    valor={desertoresKpi}
                    subtitulo={`${porcentajeDesertoresKpi.toFixed(1)}% del total · más de 18 meses`}
                    detalle1Label="Participación"
                    detalle1Valor={`${porcentajeDesertoresKpi.toFixed(1)}%`}
                    detalle2Label="Base total"
                    detalle2Valor={formatearNumeroKPI(totalVehiculosKpi)}
                    progreso={porcentajeDesertoresKpi}
                    color="red"
                    icono={<CircleX className="h-5 w-5" />}
                />

                <TarjetaKPI
                    titulo="Total servicio"
                    valor={totalServicioKpi}
                    subtitulo="último servicio acumulado"
                    detalle1Label="Promedio activo"
                    detalle1Valor={formatearMonedaKPI(promedioServicioPorVehiculo)}
                    detalle2Label="Vehículos activos"
                    detalle2Valor={formatearNumeroKPI(activosKpi)}
                    progreso={retornoKpi}
                    color="amber"
                    moneda
                    icono={<WalletCards className="h-5 w-5" />}
                />

                <TarjetaRetorno
                    porcentaje={retornoKpi}
                    activos={activosKpi}
                    total={totalVehiculosKpi}
                />
            </div>
            {/* BARRA PRINCIPAL DE FILTROS - ESTILO CITAS */}
            <div className="flex w-full flex-wrap items-center gap-4 rounded-2xl bg-[#071D49] px-4 py-3 shadow-md">

                {/* Concesionarios */}
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-blue-200">
                        Concesionarios:
                    </span>

                    {[
                        { label: "Todas las agencias", value: "Todos" },
                        ...agenciasDisponibles.map((item) => ({
                            label: item,
                            value: item,
                        })),
                    ].map((opcion) => (
                        <button
                            key={opcion.value}
                            type="button"
                            onClick={() => setAgencia(opcion.value)}
                            className={`whitespace-nowrap rounded-full px-3 py-2 text-[11px] font-bold transition ${agencia === opcion.value
                                    ? "bg-white text-[#071D49] shadow-sm"
                                    : "bg-white/10 text-white hover:bg-white/20"
                                }`}
                        >
                            {opcion.label}
                        </button>
                    ))}
                </div>

                <div className="hidden h-10 w-px bg-white/20 xl:block" />

                {/* Segmentos: ocupa el espacio sobrante en la barra */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-blue-200">
                        Segmento de retención:
                    </span>

                    {[
                        { label: "Todos", value: "Todos" },
                        ...CATEGORIAS_RETENCION.map((item) => ({ label: item, value: item })),
                    ].map((opcion) => (
                        <button
                            key={opcion.value}
                            type="button"
                            onClick={() => setSegmento(opcion.value)}
                            className={`min-w-[85px] flex-1 whitespace-nowrap rounded-full px-4 py-2 text-center text-[11px] font-bold transition ${segmento === opcion.value
                                    ? "bg-white text-[#071D49] shadow-sm"
                                    : "bg-white/10 text-white hover:bg-white/20"
                                }`}
                        >
                            {opcion.label}
                        </button>
                    ))}
                </div>

                <div className="hidden h-10 w-px bg-white/20 xl:block" />

            </div>
            {/* FILTROS */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">

                {/* FILTROS SECUNDARIOS - ESTILO CITAS (sin duplicados) */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                    {/* Buscar VIN, teléfono o cliente */}
                    <div className="relative min-w-0">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            placeholder="Buscar VIN, cliente..."
                            className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs font-medium text-slate-600 outline-none transition focus:bg-white focus:ring-2 focus:ring-blue-100"
                        />
                    </div>

                    {/* Año */}
                    <PillSelect
                        value={anio}
                        onChange={(v) => {
                            setAnio(v);
                            setMes("Todos");
                        }}
                    >
                        <option value="Todos">Todos los años</option>
                        {aniosDisponibles.map((item) => (
                            <option key={item} value={String(item)}>{item}</option>
                        ))}
                    </PillSelect>

                    {/* Mes */}
                    <PillSelect value={mes} onChange={setMes}>
                        <option value="Todos">Todos los meses</option>
                        {mesesDisponibles.map((m) => (
                            <option key={m} value={String(m)}>{MESES[Number(m) - 1]}</option>
                        ))}
                    </PillSelect>

                    {/* Semana */}
                    <PillSelect value={semana} onChange={setSemana}>
                        <option value="Todas">Todas las semanas</option>
                        {SEMANAS.map((item) => (
                            <option key={item} value={String(item)}>Semana {item}</option>
                        ))}
                    </PillSelect>

                    {/* Marca */}
                    <PillSelect value={marca} onChange={setMarca}>
                        <option value="Todas">Todas las marcas</option>
                        {opciones.marcas.map((item) => (
                            <option key={item} value={item}>{item}</option>
                        ))}
                    </PillSelect>

                    {/* Contacto */}
                    <PillSelect value={contacto} onChange={setContacto} icon={PhoneCall}>
                        <option value="Todos">Todos los contactos</option>
                        {CONTACTO_OPCIONES.map((item) => (
                            <option key={item} value={item}>{item}</option>
                        ))}
                    </PillSelect>

                    {/* Reiniciar todos los filtros, incluidos los de la barra azul */}
                    <button
                        type="button"
                        onClick={limpiarFiltros}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-500 transition hover:bg-slate-50"
                    >
                        <X className="h-3 w-3" />
                        Limpiar
                    </button>
                </div>

                {/* FILTROS ACTIVOS */}
                {filtrosActivos.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        <span className="mr-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                            Filtros activos
                        </span>

                        {filtrosActivos.map((filtro) => (
                            <button
                                key={filtro.key}
                                type="button"
                                onClick={filtro.limpiar}
                                className="group inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-blue-100 transition hover:bg-blue-100"
                                title="Quitar filtro"
                            >
                                {filtro.label}
                                <X className="h-3 w-3 text-blue-400 transition group-hover:text-blue-700" />
                            </button>
                        ))}
                    </div>
                )}
            </div>


            {vista === "tabla" ? (
                <TablaClientes
                    datos={datosFiltrados}
                    totalRegistros={totalRegistros}
                    pagina={pagina}
                    totalPaginas={Math.max(1, Math.ceil(totalRegistros / PAGE_SIZE))}
                    cargando={cargandoPagina}
                    onCambiarPagina={irPagina}
                    onAbrirDetalle={abrirDetalle}
                    onAbrirChat={abrirChatCliente}
                />
            ) : (
                <div className="relative">
                    {errorGraficas ? (
                        <div role="alert" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800">
                            No se pudo completar la carga de gráficas: {errorGraficas}. Se muestran los registros recibidos.
                        </div>
                    ) : null}
                    {cargandoGraficas ? (
                        <div className="mb-3 flex items-center gap-3 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-2" aria-live="polite">
                            <div className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-sky-500" />
                            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-sky-100">
                                <div
                                    className="h-full rounded-full bg-sky-500 transition-all duration-500"
                                    style={{ width: `${totalEsperadoGraficas ? Math.min(100, 100 * datosGraficas.length / totalEsperadoGraficas) : 2}%` }}
                                />
                            </div>
                            <span className="text-[11px] font-semibold tabular-nums text-sky-800">
                                {numero(datosGraficas.length)} / {totalEsperadoGraficas ? numero(totalEsperadoGraficas) : "…"}
                            </span>
                        </div>
                    ) : null}
                    <div className={cargandoGraficas ? "rounded-2xl ring-1 ring-sky-100" : ""}>
                        <VistaGraficas
                            datos={datosGraficas}
                            segmento={segmento}
                            onAbrirDetalle={abrirDetalle}
                        />
                    </div>
                    {cargandoGraficas && datosGraficas.length === 0 ? (
                        <div className="pointer-events-none absolute inset-0 z-10 space-y-4 rounded-2xl bg-white/75 p-4" aria-hidden="true">
                            <div className="h-52 animate-pulse rounded-xl bg-slate-100" />
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
                                <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
                            </div>
                        </div>
                    ) : null}
                </div>
            )}

            <DetalleModal
                open={modalOpen}
                cliente={clienteSeleccionado}
                historial={historial}
                loading={loadingHistorial}
                error={errorHistorial}
                tareas={tareas}
                loadingTareas={loadingTareas}
                errorTareas={errorTareas}
                onCrearTarea={crearTarea}
                onActualizarTarea={actualizarTarea}
                onEliminarTarea={eliminarTarea}
                onClose={cerrarDetalle}
            />

            <ChatDrawer
                open={Boolean(drawerTel && numeroAsesorActivo)}
                telefono={drawerTel}
                numeroAsesor={numeroAsesorActivo}
                clienteRetencion={clienteChat}
                onTelefonoChange={setDrawerTel}
                onClose={() => {
                    setDrawerTel("");
                    setClienteChat(null);
                }}
            />


        </div>
    );
}
function obtenerTelefonosCliente(cliente) {
    const telefonos = [
        cliente?.telefono_cliente,
        cliente?.telefono_cliente2,
        cliente?.telefono_cliente3,
    ]
        .map((telefono) => String(telefono || "").trim())
        .filter(Boolean);

    return [...new Set(telefonos)];
}
