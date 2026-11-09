// src/pages/Retencion/Retencion.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { ChatDrawer } from "../Digitales/DigitalesBandeja";
import { obtenerNumerosWhatsAppUsuario } from "../../config/lineasWhatsApp";
import { createPortal } from "react-dom";
import ReactECharts from "echarts-for-react";
import * as echarts from "echarts";
import {
    Activity,
    BarChart3,
    Car,
    Cake,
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
    Wallet,
    Wrench,
    X,
    FileSpreadsheet,
    XCircle,
} from "lucide-react";
import * as XLSX from "xlsx";


import {
    apiRetencion,
    obtenerOpcionesRetencion,
    obtenerOrdenesRetencion,
} from "../../lib/apiRetencion";

const NAVY = "#131E5C";
const ACCENT = "#378ADD";

const DEALERS_RETENCION = ["VW Cordoba", "VW Orizaba"];

const WHATSAPP_NUMERO_SERVICIO_CBA = "522711076834";
const WHATSAPP_NUMERO_SERVICIO_OBA = "522721831635";
const STORAGE_LINEA_RETENCION = "retencion_numero_servicio_activo";

const LINEAS_WHATSAPP_SERVICIO = [
    { numero: WHATSAPP_NUMERO_SERVICIO_CBA, etiqueta: "Servicio Córdoba" },
    { numero: WHATSAPP_NUMERO_SERVICIO_OBA, etiqueta: "Servicio Orizaba" },
];

const NUMEROS_WHATSAPP_SERVICIO = LINEAS_WHATSAPP_SERVICIO.map((linea) => linea.numero);

const SEGMENTO_COLORS = ["#378ADD", "#1D9E75", "#D85A30", "#7F77DD", "#D4537E", "#F0A500"];
const ESTADO_COLORS = { activo: "#1D9E75", inactivo: "#D85A30" };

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
        fecha_ultima_os: item.fecha_ultima_os || "",
        situacion_os: item.situacion_os || "Sin situación",
        cliente_vehiculo: item.cliente_vehiculo || "",
        placa_vehiculo: item.placa_vehiculo || "",
        kilometraje: item.kilometraje || "",
        medio_contacto: item.medio_contacto || "Sin dato",
        total_ultimo_servicio: numeroSeguro(item.total_ultimo_servicio_numero ?? item.total_ultimo_servicio),
        estado_actividad: item.estado_actividad || "Sin estado",
        meses_desde_venta: numeroSeguro(item.meses_desde_venta),
        segmento: item.segmento || "Sin segmento",
        anio: fechaParseada ? fechaParseada.getFullYear() : 0,
        mes: fechaParseada ? fechaParseada.getMonth() + 1 : 0,
        semana: obtenerSemana(fechaBase),
    };
}

function estadoBadgeClass(estado) {
    const valor = normalizarTexto(estado);
    if (valor === "activo") return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
    if (valor === "inactivo") return "bg-rose-50 text-rose-700 ring-1 ring-rose-200";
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


// ---- KPI ----
function KpiCard({ icon: Icon, label, value, sub, color }) {
    return (
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 transition hover:shadow-lg hover:shadow-slate-200/60">
            <div
                className="absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-[0.07] transition group-hover:scale-110"
                style={{ backgroundColor: color }}
            />
            <div className="flex items-center gap-3">
                <div
                    className="flex h-12 w-12 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${color}18`, color }}
                >
                    <Icon className="h-6 w-6" />
                </div>
                <div className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    {label}
                </div>
            </div>
            <div className="mt-3 text-3xl font-black text-slate-800">{value}</div>
            {sub ? <div className="mt-1.5 text-sm font-medium text-slate-400">{sub}</div> : null}
        </div>
    );
}

// ---- KPI con gauge (reemplaza a Meses promedio + Contactables) ----
function KpiRetorno({ porcentaje, activos, total }) {
    const pct = Number.isFinite(porcentaje)
        ? Math.max(0, Math.min(100, porcentaje))
        : 0;

    return (
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 transition hover:shadow-lg hover:shadow-slate-200/60">
            <div
                className="absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-[0.07]"
                style={{ backgroundColor: "#378ADD" }}
            />

            <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Gauge className="h-6 w-6" />
                </div>

                <div className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Retorno
                </div>
            </div>

            <div className="mt-3">
                <div className="text-3xl font-black text-slate-800">
                    {pct.toFixed(1)}%
                </div>

                <div className="mt-1 text-sm font-medium text-slate-400">
                    activos en servicio
                </div>
            </div>

            <div className="mt-4">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                            width: `${pct}%`,
                            backgroundColor: ACCENT,
                        }}
                    />
                </div>

                <div className="mt-2 text-xs font-semibold text-slate-400">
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

            <div className="overflow-x-auto">
                <table className="min-w-full table-fixed text-sm">                    
                    <colgroup>
                        <col className="w-[8%]" />
                        <col className="w-[19%]" />
                        <col className="w-[13%]" />
                        <col className="w-[10%]" />
                        <col className="w-[9%]" />
                        <col className="w-[8%]" />
                        <col className="w-[6%]" />
                        <col className="w-[9%]" />
                        <col className="w-[12%]" />
                        <col className="w-[6%]" />
                    </colgroup>
                    <thead>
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
                                    Fecha de venta
                                </div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Segmento</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Estado</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5 text-right" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center justify-end gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Meses</div>
                            </th>
                            <th className="whitespace-nowrap px-4 py-2.5" style={{ backgroundColor: NAVY }}>
                                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white">Última OS</div>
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
                                    {formatDate(item.fecha_venta)}
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5">
                                    <span className="inline-block whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 ring-1 ring-blue-100">
                                        {item.segmento}
                                    </span>
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5">
                                    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${estadoBadgeClass(item.estado_actividad)}`}>
                                        {item.estado_actividad}
                                    </span>
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-right font-semibold text-slate-600">
                                    {numero(item.meses_desde_venta)}
                                </td>
                                <td className="border-b border-r border-slate-100 px-3 py-2.5 text-slate-600">
                                    <div className="truncate">{item.ultima_orden_servicio || "—"}</div>
                                    <div className="text-xs text-slate-400">{formatDate(item.fecha_ultima_os)}</div>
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
                                <td colSpan={10} className="px-4 py-14 text-center text-slate-400">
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

function RankList({ items, from, to, valueFormatter = numero, startRank = 0, max: maxOverride }) {
    const max = maxOverride ?? (items.reduce((acc, i) => Math.max(acc, i.value), 1) || 1);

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
            if (!map.has(clave)) map.set(clave, { name: clave, Activo: 0, Inactivo: 0 });
            const actual = map.get(clave);
            if (normalizarTexto(item.estado_actividad) === "activo") actual.Activo += 1;
            else actual.Inactivo += 1;
        });
        return Array.from(map.values())
            .sort((a, b) => (b.Activo + b.Inactivo) - (a.Activo + a.Inactivo))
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
                data: ["Activo", "Inactivo"],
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
                    name: "Activo",
                    type: "bar",
                    stack: "estado",
                    barWidth: 16,
                    data: porModeloEstado.map((d) => d.Activo),
                    itemStyle: {
                        color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                            { offset: 0, color: "#6BB3F0" },
                            { offset: 1, color: ACCENT },
                        ]),
                    },
                },
                {
                    name: "Inactivo",
                    type: "bar",
                    stack: "estado",
                    barWidth: 16,
                    data: porModeloEstado.map((d) => d.Inactivo),
                    itemStyle: {
                        color: "#F0A500",
                        borderRadius: [0, 8, 8, 0],
                    },
                },
            ],
        };
    }, [porModeloEstado]);

    return (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
                <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                    Estado por modelo
                </p>
                <p className="mb-4 text-sm text-slate-400">
                    Activos vs. inactivos por modelo · {segmento}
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


function VistaGraficas({ datos, segmento }) {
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
        const map = new Map();
        datos.forEach((item) => {
            const clave = item.estado_actividad || "Sin estado";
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
                    itemStyle: { color: ESTADO_COLORS[normalizarTexto(d.name)] || "#94a3b8" },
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

    return (
        <div className="space-y-5">
            {segmento !== "Todos" ? <DesgloseSegmento datos={datos} segmento={segmento} /> : null}

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
                {/* Vehículos por mes */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-3">
                    <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                        Vehículos por mes
                    </p>
                    <p className="mb-4 text-sm text-slate-400">Actividad de servicio por período</p>

                    <ReactECharts option={opcionPorMes} style={{ height: 320 }} notMerge />
                </div>

                {/* Distribución por segmento */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
                    <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                        Distribución por segmento
                    </p>
                    <p className="mb-4 text-sm text-slate-400">Relación de vehículos por segmento</p>

                    <ReactECharts option={opcionPorSegmento} style={{ height: 220 }} notMerge />

                    <div className="mt-2 space-y-2">
                        {porSegmento.map((item, index) => {
                            const pct = totalSegmentos > 0 ? ((item.value / totalSegmentos) * 100).toFixed(1) : "0.0";
                            return (
                                <div key={item.name} className="flex items-center gap-2 text-sm">
                                    <div
                                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                                        style={{ backgroundColor: SEGMENTO_COLORS[index % SEGMENTO_COLORS.length] }}
                                    />
                                    <span className="font-semibold text-slate-600">{item.name}</span>
                                    <span className="ml-auto font-black text-slate-800">
                                        {pct}% <span className="font-medium text-slate-400">({numero(item.value)})</span>
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Top dealers */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-3">
                    <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                        Vehículos por dealer
                    </p>
                    <p className="mb-4 text-sm text-slate-400">Top 10 dealers con más vehículos activos en retención</p>

                    <RankList items={porDealer.map((d) => ({ name: d.name, value: d.vehiculos }))} from="#6BB3F0" to={ACCENT} />
                </div>

                {/* Estado de actividad */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
                    <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                        Estado de actividad
                    </p>
                    <p className="mb-4 text-sm text-slate-400">Vehículos activos vs. inactivos</p>

                    <ReactECharts option={opcionPorEstado} style={{ height: 180 }} notMerge />

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {porEstado.map((item) => {
                            const pct = totalEstados > 0 ? ((item.value / totalEstados) * 100).toFixed(1) : "0.0";
                            const esActivo = normalizarTexto(item.name) === "activo";
                            const color = ESTADO_COLORS[normalizarTexto(item.name)] || "#94a3b8";
                            const Icon = esActivo ? CheckCircle2 : XCircle;
                            return (
                                <div
                                    key={item.name}
                                    className="rounded-xl p-4"
                                    style={{ backgroundColor: `${color}12` }}
                                >
                                    <div className="flex items-center gap-2">
                                        <Icon className="h-4 w-4" style={{ color }} />
                                        <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                            {item.name}
                                        </span>
                                    </div>
                                    <div className="mt-2 text-2xl font-black" style={{ color }}>
                                        {pct}%
                                    </div>
                                    <div className="text-xs font-medium text-slate-400">
                                        {numero(item.value)} vehículos
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Distribución por modelo */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-3">
                    <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                        Distribución por modelo
                    </p>
                    <p className="mb-4 text-sm text-slate-400">Top 10 modelos con más vehículos en retención</p>

                    <RankList
                        items={porModelo}
                        from="#6BD6C2"
                        to="#1D9E75"
                    />
                </div>

                {/* Marca */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-2">
                    <p className="text-lg font-extrabold" style={{ color: NAVY }}>
                        Vehículos por marca
                    </p>
                    <p className="mb-4 text-sm text-slate-400">Top 8 marcas</p>

                    <RankList
                        items={porMarca}
                        from="#A79CF0"
                        to="#7F77DD"
                    />
                </div>
            </div>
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

export default function Retencion() {
    const { user, ready } = useAuth();
    const [vista, setVista] = useState("tabla");

    const [clienteChat, setClienteChat] = useState(null);
    const [drawerTel, setDrawerTel] = useState("");
    const [errorWhatsApp, setErrorWhatsApp] = useState("");
    const [numeroAsesorActivo, setNumeroAsesorActivo] = useState("");

    const [anio, setAnio] = useState("Todos");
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
                const data = await obtenerOpcionesRetencion({ signal: controller.signal });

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
        const dealersDisponibles = opciones.agencias.filter((item) =>
            DEALERS_RETENCION.some(
                (dealer) => normalizarTexto(item) === normalizarTexto(dealer)
            )
        );

        const filtrosBackend = { ...filtros };

        if (filtros.agencia && filtros.agencia !== "Todos") {
            filtrosBackend.agencias_venta = filtros.agencia;
        } else if (dealersDisponibles.length > 0) {
            filtrosBackend.agencias_venta = dealersDisponibles.join("|");
        }

        delete filtrosBackend.agencia;

        return filtrosBackend;
    }

    const cargarOrdenes = useCallback(async (filtros, signal) => {
        if (!cacheRef.current.has("paginado")) {
            cacheRef.current.set("paginado", new Map());
        }

        const pageCache = cacheRef.current.get("paginado");

        const dealersDisponibles = opciones.agencias.filter((item) =>
            DEALERS_RETENCION.some(
                (dealer) => normalizarTexto(item) === normalizarTexto(dealer)
            )
        );

        const filtrosBackend = {
            ...filtros,
            page_size: PAGE_SIZE,
        };

        if (filtros.agencia && filtros.agencia !== "Todos") {
            filtrosBackend.agencias_venta = filtros.agencia;
        } else if (dealersDisponibles.length > 0) {
            filtrosBackend.agencias_venta = dealersDisponibles.join("|");
        }

        delete filtrosBackend.agencia;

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
    }, [opciones.agencias]);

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
        opciones.agencias,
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

    const datosFiltrados = useMemo(() => {
        return datosRaw.filter((item) =>
            DEALERS_RETENCION.some(
                (dealer) => normalizarTexto(item.agencia) === normalizarTexto(dealer)
            )
        );
    }, [datosRaw]);
    const resumen = useMemo(() => ({
        totalVehiculos: resumenBackend.total_vehiculos,
        totalServicio: resumenBackend.total_servicio,
        activos: resumenBackend.activos,
        inactivos: resumenBackend.inactivos,
        retorno: resumenBackend.retorno,
    }), [resumenBackend]);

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

    }, [anio, mes, agencia, semana, estado, marca, contacto, busqueda]);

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
                Segmento: item.segmento || "",
                "Estado actividad": item.estado_actividad || "",
                "Meses desde venta": numeroSeguro(item.meses_desde_venta),
                "Fecha venta": item.fecha_venta || "",
                "Fecha salida": item.fecha_salida || "",
                "Número nota": item.numero_nota || "",
                "Total nota": numeroSeguro(
                    item.total_nota_numero ?? item.total_nota
                ),
                "Última orden de servicio": item.ultima_orden_servicio || "",
                "Fecha última OS": item.fecha_ultima_os || "",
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
                    Filtro: "Segmento",
                    Valor: segmento,
                },
                {
                    Filtro: "Dealer",
                    Valor: agencia,
                },
                {
                    Filtro: "Estado",
                    Valor: estado,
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
            setHistorial(Array.isArray(data) ? data : []);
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
                    : "Tu usuario no tiene asignada una línea de WhatsApp de Servicio Córdoba u Orizaba."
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
                    <h2 className="text-2xl font-black text-slate-800">Retención</h2>
                    <p className="text-sm text-slate-400">
                        Vehículos vendidos, su actividad de servicio y su historial completo.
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

            {/* KPIs */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <KpiCard
                    icon={Car}
                    label="Vehículos"
                    value={numero(resumen.totalVehiculos)}
                    sub="del segmento"
                    color={ACCENT}
                />

                <KpiCard
                    icon={Activity}
                    label="Activos"
                    value={numero(resumen.activos)}
                    sub={`${resumen.totalVehiculos
                        ? ((resumen.activos / resumen.totalVehiculos) * 100).toFixed(1)
                        : "0.0"}% del total`}
                    color="#1D9E75"
                />

                <KpiCard
                    icon={XCircle}
                    label="Inactivos"
                    value={numero(resumen.inactivos)}
                    sub={`${resumen.totalVehiculos
                        ? ((resumen.inactivos / resumen.totalVehiculos) * 100).toFixed(1)
                        : "0.0"}% del total`}
                    color="#D85A30"
                />

                <KpiCard
                    icon={Wallet}
                    label="Total servicio"
                    value={moneda(resumen.totalServicio)}
                    sub="último servicio acumulado"
                    color="#F0A500"
                />

                <KpiRetorno
                    porcentaje={resumen.retorno}
                    activos={resumen.activos}
                    total={resumen.totalVehiculos}
                />

            </div>

            {/* FILTROS */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">

                {/* PRIMERA FILA */}
                <div className="grid grid-cols-5 gap-2">

                    {/* Buscador */}
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                        <input
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                            placeholder="Buscar VIN, cliente..."
                            className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs font-medium text-slate-600 outline-none transition focus:bg-white focus:ring-2 focus:ring-blue-100"
                        />
                    </div>

                    {/* Segmentos */}
                    <div className="flex h-9 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 p-1">
                        <button
                            type="button"
                            onClick={() => setSegmento("Todos")}
                            className={`h-full flex-1 rounded-full text-[11px] font-bold transition ${segmento === "Todos"
                                ? "text-white"
                                : "text-slate-500 hover:bg-white"
                                }`}
                            style={segmento === "Todos" ? { backgroundColor: NAVY } : {}}
                        >
                            Todos
                        </button>

                        {opciones.segmentos.map((item) => (
                            <button
                                key={item}
                                type="button"
                                onClick={() => setSegmento(item)}
                                className={`h-full flex-1 rounded-full text-[11px] font-bold transition ${segmento === item
                                    ? "text-white"
                                    : "text-slate-500 hover:bg-white"
                                    }`}
                                style={segmento === item ? { backgroundColor: NAVY } : {}}
                            >
                                {item}
                            </button>
                        ))}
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
                            <option key={item} value={String(item)}>
                                {item}
                            </option>
                        ))}
                    </PillSelect>

                    {/* Mes */}
                    <PillSelect value={mes} onChange={setMes}>
                        <option value="Todos">Todos los meses</option>
                        {mesesDisponibles.map((m) => (
                            <option key={m} value={String(m)}>
                                {MESES[m - 1]}
                            </option>
                        ))}
                    </PillSelect>

                    {/* Dealer */}
                    <PillSelect value={agencia} onChange={setAgencia}>
                        <option value="Todos">Todos los Dealers</option>
                        {opciones.agencias
                            .filter((item) =>
                                DEALERS_RETENCION.some(
                                    (dealer) =>
                                        normalizarTexto(item) === normalizarTexto(dealer)
                                )
                            )
                            .map((item) => (
                                <option key={item} value={item}>
                                    {item}
                                </option>
                            ))}
                    </PillSelect>
                </div>

                {/* SEGUNDA FILA */}
                <div className="mt-2 grid grid-cols-5 gap-2">

                    {/* Semana */}
                    <PillSelect value={semana} onChange={setSemana}>
                        <option value="Todas">Todas las semanas</option>
                        {SEMANAS.map((item) => (
                            <option key={item} value={String(item)}>
                                Semana {item}
                            </option>
                        ))}
                    </PillSelect>

                    {/* Estado */}
                    <PillSelect value={estado} onChange={setEstado}>
                        <option value="Todos">Todos los estados</option>
                        {opciones.estados.map((item) => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </PillSelect>

                    {/* Marca */}
                    <PillSelect value={marca} onChange={setMarca}>
                        <option value="Todas">Todas las marcas</option>
                        {opciones.marcas.map((item) => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </PillSelect>

                    {/* Contacto */}
                    <PillSelect
                        value={contacto}
                        onChange={setContacto}
                        icon={PhoneCall}
                    >
                        <option value="Todos">Todos los contactos</option>
                        {CONTACTO_OPCIONES.map((item) => (
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </PillSelect>

                    {/* Limpiar */}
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
                <VistaGraficas datos={datosFiltrados} segmento={segmento} />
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
