// src/pages/HojaIngresos/HojaIngresos.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
    ArrowUpDown,
    Calendar,
    CarFront,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    ChevronLeft,
    ChevronRight,
    ClipboardList,
    Loader2,
    Plus,
    Save,
    Search,
    Trash2,
    User,
    Star,
    X,
    XCircle,
    Table2,
    LayoutGrid,
    Clock3,
    BrainCircuit,
    Eye,
    Download,
    Camera,
    FolderOpen,
    CloudUpload,
} from "lucide-react";

import { apiHojaIngresos } from "../../lib/apiHojaIngresos";
import { http } from "../../lib/apiClient";
import { useAuth } from "../../auth/AuthContext";
import AgendaView from "./AgendaView";
import { descargarArchivoCRM } from "../../lib/apiClient";

const COLOR = {
    brand: "#131E5C",
    white: "#FFFFFF",

    ink: "#131E5C",
    inkSoft: "rgba(19, 30, 92, 0.78)",
    inkFaint: "rgba(19, 30, 92, 0.58)",
    inkInverse: "#FFFFFF",

    surface: "#FFFFFF",
    surfaceAlt: "#FFFFFF",
    paper: "#FFFFFF",

    line: "rgba(19, 30, 92, 0.16)",
    lineStrong: "#131E5C",

    brandDeep: "#131E5C",
    brandMid: "#131E5C",
    brandSoft: "rgba(19, 30, 92, 0.06)",
    brandLine: "rgba(19, 30, 92, 0.18)",

    accent: "#131E5C",
    accentSoft: "rgba(19, 30, 92, 0.06)",
    accentLine: "rgba(19, 30, 92, 0.18)",

    ok: "#131E5C",
    okSoft: "rgba(19, 30, 92, 0.06)",
    okLine: "rgba(19, 30, 92, 0.18)",

    warn: "#131E5C",
    warnSoft: "rgba(19, 30, 92, 0.06)",
    warnLine: "rgba(19, 30, 92, 0.18)",

    danger: "#131E5C",
    dangerSoft: "rgba(19, 30, 92, 0.06)",
    dangerLine: "rgba(19, 30, 92, 0.18)",

    violet: "#131E5C",
    violetSoft: "rgba(19, 30, 92, 0.06)",
    teal: "#131E5C",
    tealSoft: "rgba(19, 30, 92, 0.06)",
};

const FONT_DISPLAY = "inherit";

const ASESOR_PALETTE = [
    { bg: "#FFFFFF", line: "rgba(19, 30, 92, 0.16)", dot: "#131E5C", text: "#131E5C" },
];

function colorForAsesor(nombre) {
    if (!nombre) return { bg: COLOR.surface, line: COLOR.line, dot: COLOR.brand, text: COLOR.brand };
    let hash = 0;
    for (let i = 0; i < nombre.length; i += 1) hash = (hash * 31 + nombre.charCodeAt(i)) >>> 0;
    return ASESOR_PALETTE[hash % ASESOR_PALETTE.length];
}

function tipoServicioMeta(tipo) {
    return {
        bg: COLOR.surface,
        line: COLOR.line,
        text: COLOR.brand,
        label: tipo || "Otro",
    };
}

const DEALERS = [
    "VW Cordoba",
    "VW Orizaba",
    "VW Poza Rica",
    "VW Tuxtepec",
    "VW Tuxpan",
];

const ASESORES_POR_DEALER = {
    "VW Cordoba": ["Yamil Tepole", "Iván Ramírez", "Verónica González"],
    "VW Orizaba": ["Carlos Oliveros", "Norma Angélica Reyes"],
    "VW Tuxpan": ["Michelle Cardona Zaleta", "Berenice Jimenez Gonzalez", "Brandon Alan Tovar Candia"],
};

const MEDIOS_CONCERTACION = [
    "Prospección de Bases de Datos",
    "Prospección de Campaña",
    "Publicidad de META",
    "Mensaje del Cliente",
    "Llamada Entrante",
    "Recepción de Servicio",
];

const MODELOS = [
    "AMAROK GP", "BEETLE", "BORA A5", "CADDY", "CLASICO", "CRAFTER", "GOL",
    "GOL SEDAN", "GOLF", "JETTA", "JETTA A6", "JETTA A7", "PASSAT", "POLO",
    "SAVEIRO GP", "T CROSS", "TAOS", "TERAMONT", "TIGUAN", "TIGUAN LWB",
    "TRANSPORTER", "VENTO", "VIRTUS", "NIVUS", "TERA",
];

const TIPOS_SERVICIO = [
    "Mtto. 15 km", "Mtto. 30 km", "Mtto. 45 km", "Mtto. 60 km", "Mtto. 75 km", "Mtto. 90 km",
    "Diagnóstico", "Reparacion", "Reparacion Mayor", "Reparacion Menor",
    "Diagnostico por Testigos Encendidos", "Diagnostico por Ruidos y Vibraciones",
    "Diagnostico por Fallo Electrico-Electronico", "Diagnostico por Fallo Mecanico",
    "Garantía", "Hojalatería y pintura", "Campaña", "Reclamación", "Otro",
];

const AGENDADO = [
    "Contact Center",
    "Recepción de Servicio",
    "Asesor de Servicio",
    "Gerente de Servicio",
    "Fuerza de Ventas",
];

function normalizeStr(value) {
    return String(value ?? "").trim();
}

function normalizeKey(value) {
    return normalizeStr(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function getDealerCanonical(agencia) {
    const key = normalizeKey(agencia);

    if (key.includes("cordoba")) return "VW Cordoba";
    if (key.includes("orizaba")) return "VW Orizaba";
    if (key.includes("tuxtepec")) return "VW Tuxtepec";

    return normalizeStr(agencia);
}

function getAsesoresPorAgencia(
    agencia,
    incluirTodos = false,
    asesoresPorDealer = ASESORES_POR_DEALER,
) {
    const dealer = getDealerCanonical(agencia);

    if (incluirTodos && !dealer) {
        return Object.values(asesoresPorDealer).flat();
    }

    return asesoresPorDealer[dealer] || [];
}

function AsesorBadge({ asesor }) {
    const text = normalizeStr(asesor);
    if (!text) return <span style={{ color: COLOR.inkFaint }}>—</span>;

    const color = colorForAsesor(text);
    return (
        <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold"
            style={{ background: color.bg, color: color.text }}
            title={text}
        >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: color.dot }} />
            {text}
        </span>
    );
}

function boolFromAny(value) {
    if (typeof value === "boolean") return value;
    const text = String(value ?? "").trim().toLowerCase();
    return ["true", "1", "si", "sí", "yes"].includes(text);
}

function toDTLocal(value) {
    if (!value) return "";
    const text = String(value);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) return text.slice(0, 16);
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDTLocalToISO(value) {
    return String(value || "").trim() || null;
}

function toYMD(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function ymdToInt(value) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    return Number(value.replaceAll("-", ""));
}

function formatDate(value) {
    const local = toDTLocal(value);
    return local ? local.replace("T", "  ·  ") : "—";
}

// ✅ FIX: regresa "—" en lugar de "Sin nombre" para que la condición en abrirEditar funcione
function getClienteNombre(row) {
    return (
        row?.cliente_nombre ||
        row?.nombre_cliente ||
        row?.cliente?.nombre ||
        "—"
    );
}

function getTelefono(row) {
    return row?.telefono || row?.cliente?.telefono || "—";
}

function getCorreo(row) {
    return (
        row?.correo || row?.correo_electronico || row?.cliente?.correo || row?.cliente?.correo_electronico || "—"
    );
}

function crearDraftBase(userAgencia = "", isAdmin = true) {
    return {
        id: null,
        cliente_id: null,
        agencia: isAdmin ? "" : userAgencia,
        fecha_ingreso: "",
        asistencia: false,
        citado: false,
        diss: "",
        pauta: "",
        indicador_resultados: "",
        alcance: "",
        torre: "",
        asesor: "",
        agendado_por: "",
        cliente_nombre: "",
        cliente_telefono: "",
        cliente_correo_electronico: "",
        tipo_cita: [],
        declaracion_textual_cliente: "",
        comentarios: "",
        vin: "",
        anio_vehiculo: "",
        modelo: "",
        medio_concertacion: "",
        pauta_origen: "",
        long_drive: null,
        hora_promesa: "",
        pre_picking_hecho: false,
        pre_picking_notas: "",
        evidencias: [],
        evidenciasNuevas: [],
    };
}
function SkeletonRow({ columns = 10 }) {
    return (
        <tr>
            {Array.from({ length: columns }).map((_, i) => (
                <td key={i} className="px-4 py-3">
                    <div className="h-3.5 w-24 animate-pulse rounded" style={{ background: COLOR.line }} />
                </td>
            ))}
        </tr>
    );
}

function EmptyState() {
    return (
        <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
            <ClipboardList className="mb-3 h-7 w-7" style={{ color: COLOR.inkFaint }} />
            <p className="text-[13px] font-semibold" style={{ color: COLOR.inkSoft }}>
                No hay registros con los filtros seleccionados
            </p>
            <p className="mt-1 text-[12px]" style={{ color: COLOR.inkFaint }}>
                Ajusta la búsqueda o el rango de fechas para ver más resultados.
            </p>
        </div>
    );
}

function SectionHeading({ icon: Icon, children }) {
    return (
        <div className="col-span-full mt-2 flex items-center gap-2 border-b pb-2 first:mt-0" style={{ borderColor: COLOR.line }}>
            <Icon className="h-4 w-4" style={{ color: COLOR.brand }} />
            <span
                className="text-[11.5px] font-semibold uppercase tracking-wide"
                style={{ color: COLOR.brand, fontFamily: FONT_DISPLAY }}
            >
                {children}
            </span>
        </div>
    );
}

function Field({ label, required, children }) {
    return (
        <div>
            <label className="mb-1.5 block text-[12px] font-semibold" style={{ color: COLOR.ink }}>
                {label}
                {required ? <span style={{ color: COLOR.danger }}> *</span> : null}
            </label>
            {children}
        </div>
    );
}

function FilterBlock({ label, children }) {
    return (
        <div>
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: COLOR.inkFaint }}>
                {label}
            </div>
            {children}
        </div>
    );
}

function Modal({ open, title, onClose, children, footer }) {
    if (!open) return null;
    return createPortal(
        <div className="fixed inset-0 z-[70]">
            {/* Backdrop cubre todo */}
            <div
                className="absolute inset-0 bg-[#131E5C]/55 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Área de contenido — empieza DESPUÉS del sidebar */}
            <div
                className="absolute inset-y-0 right-0 overflow-y-auto"
                style={{ left: "var(--sidebar-w, 0px)" }}
            >
                <div className="flex min-h-full items-end justify-center p-3 sm:items-center sm:p-6">
                    <div
                        className="relative w-full overflow-hidden rounded-[28px] border shadow-2xl"
                        style={{
                            maxWidth: "min(100%, 1100px)",
                            background: COLOR.surface,
                            borderColor: "rgba(255,255,255,0.24)",
                        }}
                    >
                        {/* Header */}
                        <div
                            className="flex items-center justify-between gap-3 px-5 py-4"
                            style={{ background: COLOR.brand }}
                        >
                            <div className="min-w-0">
                                <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/50">
                                    Registro de servicio
                                </div>
                                <span
                                    className="mt-1 block truncate text-[17px] font-semibold text-white"
                                    style={{ fontFamily: FONT_DISPLAY }}
                                >
                                    {title}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Cerrar"
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white/80 hover:bg-white/15 hover:text-white"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Body */}
                        <div
                            className="overflow-y-auto p-5"
                            style={{
                                background: COLOR.surface,
                                maxHeight: "min(72vh, calc(100dvh - 180px))",
                            }}
                        >
                            {children}
                        </div>

                        {/* Footer */}
                        {footer ? (
                            <div
                                className="flex flex-col gap-2 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-end"
                                style={{ borderColor: COLOR.line, background: COLOR.surface }}
                            >
                                {footer}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}

function ContextMenu({ ctxMenu, onDelete, onClose }) {
    if (!ctxMenu.open || !ctxMenu.row) return null;
    return createPortal(
        <div className="fixed z-[9999]" style={{ left: ctxMenu.x, top: ctxMenu.y }} onClick={(e) => e.stopPropagation()}>
            <div className="w-44 overflow-hidden rounded-2xl border shadow-xl" style={{ background: COLOR.surface, borderColor: COLOR.line }}>
                <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13px] font-semibold hover:bg-[#131E5C]/5"
                    style={{ color: COLOR.danger }}
                    onClick={() => onDelete(ctxMenu.row)}
                >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar registro
                </button>
                <button
                    type="button"
                    className="w-full border-t px-3.5 py-2 text-left text-[11px]"
                    style={{ borderColor: COLOR.line, color: COLOR.inkFaint }}
                    onClick={onClose}
                >
                    Cerrar menú
                </button>
            </div>
        </div>,
        document.body
    );
}

function BooleanButton({ row, field, updatingInline, onToggle }) {
    const isUpdating = !!updatingInline[`${row.id}-${field}`];
    const value = boolFromAny(row[field]);

    return (
        <button
            type="button"
            disabled={isUpdating}
            onClick={(event) => {
                event.stopPropagation();
                onToggle(row, field);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-opacity"
            style={{
                background: value ? COLOR.brand : COLOR.surface,
                borderColor: COLOR.brand,
                color: value ? COLOR.surface : COLOR.brand,
                opacity: isUpdating ? 0.6 : 1,
                cursor: isUpdating ? "not-allowed" : "pointer",
            }}
        >
            {isUpdating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
            ) : value ? (
                <CheckCircle2 className="h-3 w-3" />
            ) : (
                <XCircle className="h-3 w-3" />
            )}
            {value ? "Sí" : "No"}
        </button>
    );
}

function MetricCard({ icon: Icon, label, value, hint }) {
    return (
        <div
            className="rounded-[18px] border bg-white px-5 py-4 shadow-sm"
            style={{
                borderColor: COLOR.line,
                boxShadow: "0 14px 34px rgba(19, 30, 92, 0.08)",
            }}
        >
            <div className="flex items-center gap-4">
                <div
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border"
                    style={{ background: COLOR.surface, borderColor: COLOR.line }}
                >
                    <Icon className="h-6 w-6" style={{ color: COLOR.brand }} />
                </div>
                <div className="min-w-0">
                    <div className="text-[26px] font-semibold leading-none tabular-nums" style={{ color: COLOR.brand }}>
                        {value}
                    </div>
                    <div className="mt-1 text-[12px] font-semibold" style={{ color: COLOR.brand }}>
                        {label}
                    </div>
                    <div className="mt-1 text-[11px] font-semibold" style={{ color: COLOR.inkFaint }}>
                        {hint}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function HojaRegistros() {
    const { user } = useAuth();

    const isAdmin = useMemo(() => {
        const permisos = user?.permisos || [];
        const rol = String(user?.rol || "").trim().toLowerCase();
        return (
            rol === "administrador" ||
            permisos.includes("ALL") ||
            permisos.includes("USUARIOS_ADMIN") ||
            permisos.includes("CRM_DIGITALES")
        );
    }, [user]);

    const userAgencias = useMemo(() => {
        return String(user?.agencia || "").split("|").map((a) => a.trim()).filter(Boolean);
    }, [user?.agencia]);

    const userAgencia = userAgencias[0] || "";

    const [rows, setRows] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [saving, setSaving] = useState(false);

    const [openModal, setOpenModal] = useState(false);
    const [mode, setMode] = useState("create");
    const [draft, setDraft] = useState(null);
    const [imagenVisualizada, setImagenVisualizada] = useState(null);
    const inputEvidenciasRef = useRef(null);
    const inputCamaraRef = useRef(null);
    const [arrastrandoEvidencias, setArrastrandoEvidencias] = useState(false);

    function agregarArchivosEvidencia(archivos) {
        const seleccionados = Array.from(archivos || []);

        if (!seleccionados.length) return;

        const permitidos = seleccionados.filter((archivo) => {
            const nombreValido = /\.(jpe?g|png|webp|pdf)$/i.test(archivo.name);
            const tipoValido = [
                "image/jpeg",
                "image/png",
                "image/webp",
                "application/pdf",
                "",
            ].includes(archivo.type);

            const tamanoValido = archivo.size <= 10 * 1024 * 1024;

            return nombreValido && tipoValido && tamanoValido;
        });

        if (permitidos.length !== seleccionados.length) {
            alert("Solo se permiten archivos JPG, PNG, WEBP o PDF de hasta 10 MB.");
        }

        if (permitidos.length) {
            setDraft((prev) => ({
                ...prev,
                evidenciasNuevas: [
                    ...(prev.evidenciasNuevas || []),
                    ...permitidos,
                ],
            }));
        }
    }
    const [ctxMenu, setCtxMenu] = useState({ open: false, x: 0, y: 0, row: null });
    const [updatingInline, setUpdatingInline] = useState({});

    const [sort, setSort] = useState({ key: "fecha_ingreso", dir: "desc" });
    const [filters, setFilters] = useState({ q: "", agencia: "Todos", desde: "", hasta: "" });
    const [touchedSave, setTouchedSave] = useState(false);

    const [viewMode, setViewMode] = useState("agenda");
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
    const [agenciaSeleccionada, setAgenciaSeleccionada] = useState("VW Cordoba");
    const [asesoresTuxtepec, setAsesoresTuxtepec] = useState([]);
    const [analizandoIA, setAnalizandoIA] = useState(false);
    const [progresoIA, setProgresoIA] = useState("");

    async function analizarConIA() {
        if (analizandoIA || saving) return;

        if (!draft?.id) {
            alert("Primero guarda la cita y sus evidencias.");
            return;
        }

        if (draft.evidenciasNuevas?.length) {
            alert("Primero guarda las evidencias nuevas y vuelve a abrir la cita.");
            return;
        }

        const procesadas = new Set(
            (draft.analisisIA || []).map((item) => item.evidencia_id)
        );

        const pendientes = (draft.evidencias || []).filter((evidencia) => {
            const nombre = evidencia.nombre_original || "";
            const esImagen =
                evidencia.tipo_mime?.startsWith("image/") ||
                /\.(jpe?g|png|webp)$/i.test(nombre);

            return esImagen && !procesadas.has(evidencia.id);
        });

        if (!pendientes.length) {
            alert("No hay fotografías nuevas por analizar.");
            return;
        }

        setAnalizandoIA(true);

        try {
            for (let i = 0; i < pendientes.length; i += 1) {
                const evidencia = pendientes[i];

                setProgresoIA(
                    `Analizando ${i + 1} de ${pendientes.length}: ${evidencia.nombre_original}`
                );

                const resultado = await apiHojaIngresos.analizarConIA(
                    draft.id,
                    evidencia.id
                );

                setDraft((prev) => {
                    if (!prev || prev.id !== draft.id) return prev;

                    const anteriores = (prev.analisisIA || []).filter(
                        (item) => item.evidencia_id !== resultado.evidencia_id
                    );

                    return {
                        ...prev,
                        analisisIA: [resultado, ...anteriores],
                    };
                });
            }
        } catch (error) {
            console.error("Error en Inspector IA:", error);
            alert(`No se completaron todos los análisis: ${error?.message || "Error desconocido"}`);
        } finally {
            setAnalizandoIA(false);
            setProgresoIA("");
        }
    }


    const changeDate = (days) => {
        const fecha = new Date(selectedDate);
        fecha.setDate(fecha.getDate() + days);
        setSelectedDate(fecha.toISOString().split("T")[0]);
    };

    const inputBase = "w-full rounded-2xl border px-3 py-2 text-[13px] font-medium outline-none transition focus:ring-2";
    const inputStyle = (invalid) => ({
        borderColor: invalid ? COLOR.danger : COLOR.line,
        background: invalid ? COLOR.dangerSoft : COLOR.surface,
        color: COLOR.ink,
    });

    const columns = [
        { key: "fecha_ingreso", label: "Fecha de ingreso", sortable: true },
        { key: "cliente", label: "Cliente", sortable: true },
        { key: "asistencia", label: "Asistencia" },
        { key: "asesor", label: "Asesor", sortable: true },
        { key: "pauta", label: "Campaña" },
        { key: "citado", label: "Citado" },
        { key: "torre", label: "Torre" },
        { key: "tipo_cita", label: "Tipo de servicio" },
        { key: "vin", label: "VIN" },
        { key: "medio_concertacion", label: "Medio" },
    ];

    const required = useMemo(() => ({
        cliente_nombre: "Cliente",
        cliente_telefono: "Teléfono",
        fecha_ingreso: "Fecha ingreso",
    }), []);

    const missing = useMemo(() => {
        if (!draft) return [];
        return Object.keys(required).filter((key) => {
            const value = draft[key];
            return value === null || value === undefined || String(value).trim() === "";
        });
    }, [draft, required]);

    const isInvalid = (key) => touchedSave && missing.includes(key);

    const telDigits = useMemo(() => String(draft?.cliente_telefono || "").replace(/\D/g, ""), [draft?.cliente_telefono]);
    const telIsOk = useMemo(
        () => /^(?:\d{10}|52\d{10})$/.test(telDigits),
        [telDigits]
    );

    const telefonoBloqueado = useMemo(() => {
        if (!draft?.cliente_telefono) return false;
        if (mode === "edit") return true;
        return telIsOk;
    }, [draft?.cliente_telefono, mode, telIsOk]);

    const telError = useMemo(() => {
        if (!openModal || !draft || !telDigits) return "";
        if (/^\d{10}$/.test(telDigits)) return "";        // 10 dígitos libres ✅
        if (/^52\d{10}$/.test(telDigits)) return "";      // 52 + 10 dígitos ✅

        if (telDigits.startsWith("52")) {
            if (telDigits.length < 12) return "Con prefijo 52 debes ingresar 12 dígitos en total.";
            if (telDigits.length > 12) return "Número demasiado largo. Máximo 12 dígitos con prefijo 52.";
        } else {
            if (telDigits.length < 10) return "Número incompleto. Debe tener 10 dígitos.";
            if (telDigits.length > 10) return "Número inválido. Sin prefijo 52 solo se permiten 10 dígitos.";
        }

        return "Número inválido.";
    }, [openModal, draft, telDigits]);

    useEffect(() => {
        let activo = true;

        async function cargarAsesoresTuxtepec() {
            try {
                const data = await http(
                    "/digitales/asesores/?agencia=VW%20Tuxtepec&tipo_asesor=Servicio"
                );

                if (!activo) return;

                const nombres = Array.isArray(data)
                    ? data
                        .map((item) => normalizeStr(item?.nombre))
                        .filter(Boolean)
                    : [];

                setAsesoresTuxtepec(nombres);
            } catch (error) {
                console.error(
                    "No se pudieron cargar los asesores de VW Tuxtepec:",
                    error
                );

                if (activo) {
                    setAsesoresTuxtepec([]);
                }
            }
        }

        cargarAsesoresTuxtepec();

        return () => {
            activo = false;
        };
    }, []);

    const asesoresPorDealer = useMemo(
        () => ({
            ...ASESORES_POR_DEALER,
            "VW Tuxtepec": asesoresTuxtepec,
        }),
        [asesoresTuxtepec],
    );

    useEffect(() => {
        const close = () => setCtxMenu((prev) => ({ ...prev, open: false, row: null }));
        window.addEventListener("click", close);
        window.addEventListener("scroll", close, true);
        window.addEventListener("resize", close);
        return () => {
            window.removeEventListener("click", close);
            window.removeEventListener("scroll", close, true);
            window.removeEventListener("resize", close);
        };
    }, []);

    async function refreshList() {
        setLoadingList(true);
        try {
            const data = await apiHojaIngresos.list();
            setRows(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error(error);
            setRows([]);
            alert("No se pudo cargar la hoja de ingresos.");
        } finally {
            setLoadingList(false);
        }
    }

    useEffect(() => {
        refreshList();
    }, []);

    const dealers = useMemo(() => {
        if (!isAdmin && userAgencias.length > 0) return ["Todos", ...userAgencias];
        const set = new Set((rows || []).map((row) => normalizeStr(row.agencia)).filter(Boolean));
        return ["Todos", ...DEALERS, ...Array.from(set)].filter((value, index, array) => array.indexOf(value) === index);
    }, [rows, isAdmin, userAgencia]);

    const availableAsesores = useMemo(() => {
        if (!draft) return [];

        const agenciaActual = isAdmin
            ? normalizeStr(draft.agencia)
            : normalizeStr(userAgencia);

        return getAsesoresPorAgencia(
            agenciaActual,
            isAdmin,
            asesoresPorDealer,
        );
    }, [
        draft,
        isAdmin,
        userAgencia,
        asesoresPorDealer,
    ]);

    const filtered = useMemo(() => {
        const q = filters.q.trim().toLowerCase();
        const desdeInt = ymdToInt(filters.desde);
        const hastaInt = ymdToInt(filters.hasta);

        return (rows || []).filter((row) => {
            if (!isAdmin && userAgencias.length > 0) {
                if (!userAgencias.some((ua) => normalizeStr(ua) === normalizeStr(row.agencia))) return false;
            }

            const matchAgencia = filters.agencia === "Todos" || normalizeStr(row.agencia) === normalizeStr(filters.agencia);

            let matchFecha = true;
            if (desdeInt !== null || hastaInt !== null) {
                const actualInt = ymdToInt(row.fecha_ingreso ? toYMD(row.fecha_ingreso) : "");
                if (!actualInt) return false;
                if (desdeInt !== null && actualInt < desdeInt) matchFecha = false;
                if (hastaInt !== null && actualInt > hastaInt) matchFecha = false;
            }

            const values = [
                row.agencia, row.no_orden, getClienteNombre(row), getTelefono(row), getCorreo(row),
                row.diss, row.pauta, row.torre, row.asesor, row.tipo_cita, row.vin, row.medio_concertacion,
            ];

            const matchQ = !q || values.some((value) => normalizeStr(value).toLowerCase().includes(q));
            return matchAgencia && matchFecha && matchQ;
        });
    }, [rows, filters, isAdmin, userAgencia]);

    const sorted = useMemo(() => {
        const data = [...filtered];
        const { key, dir } = sort;
        const mult = dir === "asc" ? 1 : -1;

        return data.sort((a, b) => {
            if (key === "fecha_ingreso") {
                const ta = a.fecha_ingreso ? new Date(a.fecha_ingreso).getTime() : 0;
                const tb = b.fecha_ingreso ? new Date(b.fecha_ingreso).getTime() : 0;
                return (ta - tb) * mult;
            }
            if (key === "cliente") {
                const va = getClienteNombre(a).toLowerCase();
                const vb = getClienteNombre(b).toLowerCase();
                if (va < vb) return -1 * mult;
                if (va > vb) return 1 * mult;
                return 0;
            }
            const va = normalizeStr(a?.[key]).toLowerCase();
            const vb = normalizeStr(b?.[key]).toLowerCase();
            if (va < vb) return -1 * mult;
            if (va > vb) return 1 * mult;
            return 0;
        });
    }, [filtered, sort]);

    function toggleSort(key) {
        setSort((prev) => {
            if (prev.key !== key) return { key, dir: "asc" };
            return { key, dir: prev.dir === "asc" ? "desc" : "asc" };
        });
    }

    function resetFilters() {
        setFilters({ q: "", agencia: "Todos", desde: "", hasta: "" });
    }

    function setHoy() {
        const hoy = toYMD(new Date());
        setFilters((prev) => ({ ...prev, desde: hoy, hasta: hoy }));
    }

    function onRowContextMenu(event, row) {
        event.preventDefault();
        event.stopPropagation();
        setCtxMenu({ open: true, x: event.clientX, y: event.clientY, row });
    }

    function abrirNuevo(preset = null) {
        setTouchedSave(false);
        setMode("create");
        const d = crearDraftBase(userAgencia, isAdmin);

        if (preset) {
            d.agencia = preset.agencia || d.agencia;
            d.asesor = preset.asesor || "";
            d.fecha_ingreso = preset.fecha_ingreso || "";
        } else if (viewMode === "agenda") {
            d.fecha_ingreso = new Date().toISOString().slice(0, 16);
        }

        setDraft(d);
        setOpenModal(true);
    }

    function onAgendaSlotClick(asesorNombre, horaSlot) {
        const [hh, mm] = horaSlot.split(":").map(Number);
        const fechaIso = `${selectedDate}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
        abrirNuevo({ asesor: asesorNombre, agencia: agenciaSeleccionada, fecha_ingreso: fechaIso });
    }


    async function abrirEditar(row) {
        if (!row?.id || analizandoIA) return;

        setTouchedSave(false);
        setMode("edit");
        setDraft(null);
        setProgresoIA("");
        setOpenModal(true);
        setLoadingDetail(true);

        try {
            const data = await apiHojaIngresos.get(row.id);

            if (!isAdmin && userAgencias.length > 0) {
                const tienePermiso = userAgencias.some(
                    (agencia) => normalizeStr(agencia) === normalizeStr(data.agencia)
                );

                if (!tienePermiso) {
                    alert("No tienes permisos para editar registros de otra agencia.");
                    setOpenModal(false);
                    return;
                }
            }

            const nombreCliente = getClienteNombre(data);

            setDraft({
                id: data.id,
                cliente_id: data?.cliente_id ?? data?.cliente?.id_cliente ?? data?.cliente?.id ?? null,
                agencia: data.agencia || (isAdmin ? "" : userAgencia),
                fecha_ingreso: toDTLocal(data.fecha_ingreso),
                asistencia: !!data.asistencia,
                citado: boolFromAny(data.citado),
                no_orden: data.no_orden || "",
                diss: data.diss || "",
                pauta: data.pauta || "",
                indicador_resultados: data.indicador_resultados || "",
                alcance: data.alcance || "",
                torre: data.torre || "",
                asesor: data.asesor || "",
                agendado_por: data.agendado_por || "",
                cliente_nombre: nombreCliente === "—" ? "" : nombreCliente,
                cliente_telefono: data.cliente_telefono || data.telefono || data?.cliente?.telefono || "",
                cliente_correo_electronico: data.cliente_correo_electronico || data.correo || data.correo_electronico || data?.cliente?.correo || data?.cliente?.correo_electronico || "",
                tipo_cita: data.tipo_cita
                    ? String(data.tipo_cita).split(",").map((tipo) => tipo.trim()).filter(Boolean)
                    : [],
                declaracion_textual_cliente: data.declaracion_textual_cliente || "",
                comentarios: data.comentarios || "",
                vin: data.vin || "",
                anio_vehiculo: data.anio_vehiculo || "",
                modelo: data.modelo || "",
                medio_concertacion: data.medio_concertacion || "",
                pauta_origen: data.pauta_origen || "",
                long_drive: data.long_drive == null ? null : boolFromAny(data.long_drive),
                hora_promesa: toDTLocal(data.hora_promesa),
                pre_picking_hecho: !!data.pre_picking_hecho,
                pre_picking_notas: data.pre_picking_notas || "",
                evidencias: Array.isArray(data.evidencias) ? data.evidencias : [],
                evidenciasNuevas: [],
                analisisIA: Array.isArray(data.analisis_ia) ? data.analisis_ia : [],
            });
        } catch (error) {
            console.error("Error cargando la cita:", error);
            alert("No se pudo abrir el registro.");
            setOpenModal(false);
        } finally {
            setLoadingDetail(false);
        }
    }

    async function descargarEvidencia(evidencia) {
        try {
            await descargarArchivoCRM(
                `/hojaingresos/api/hoja-ingresos/${draft.id}/descargar-evidencia/${evidencia.id}/`,
                evidencia.nombre_original || "evidencia"
            );
        } catch (error) {
            console.error("Error descargando evidencia:", error);
            alert(error.message || "No fue posible descargar la evidencia.");
        }
    }

    function cerrarModal() {
        if (saving || analizandoIA) return;

        setOpenModal(false);
        setDraft(null);
        setProgresoIA("");
    }

    function buildPayload() {
        const nombreCliente = normalizeStr(draft.cliente_nombre);
        return {
            cliente_id: draft.cliente_id || null,
            cliente_nombre: nombreCliente,
            nombre_cliente: nombreCliente,
            cliente_telefono: normalizeStr(draft.cliente_telefono),
            cliente_correo_electronico: draft.cliente_correo_electronico || "",
            agencia: isAdmin ? normalizeStr(draft.agencia) : userAgencia,
            fecha_ingreso: fromDTLocalToISO(draft.fecha_ingreso),
            asistencia: !!draft.asistencia,
            citado: !!draft.citado,
            diss: draft.diss || "",
            pauta: draft.pauta || "",
            indicador_resultados: draft.indicador_resultados || "",
            alcance: draft.alcance || "",
            torre: draft.torre || "",
            asesor: draft.asesor || "",
            agendado_por: draft.agendado_por || "",
            tipo_cita: Array.isArray(draft.tipo_cita)
                ? draft.tipo_cita.join(", ")
                : draft.tipo_cita || "",
            declaracion_textual_cliente: draft.declaracion_textual_cliente || "",
            comentarios: draft.comentarios || "",
            vin: draft.vin || "",
            anio_vehiculo: draft.anio_vehiculo || "",
            modelo: draft.modelo || "",
            medio_concertacion: draft.medio_concertacion || "",
            pauta_origen: draft.pauta_origen || "",
            long_drive: draft.long_drive,
            hora_promesa: fromDTLocalToISO(draft.hora_promesa),
            pre_picking_hecho: !!draft.pre_picking_hecho,
            pre_picking_notas: draft.pre_picking_notas || "",
        };
    }

    async function guardar() {
        if (!draft || saving) return;

        setTouchedSave(true);

        if (missing.length) return;

        if (!telIsOk) {
            alert(
                `Revisa el teléfono del cliente.\n` +
                `Dígitos capturados: "${telDigits}" ` +
                `(${telDigits.length} dígitos)`,
            );
            return;
        }

        setSaving(true);

        try {
            const payload = buildPayload();

            let registro;

            if (mode === "create") {
                registro = await apiHojaIngresos.create(payload);
            } else {
                registro = await apiHojaIngresos.patch(
                    draft.id,
                    payload,
                );
            }

            const idIngreso = registro?.id || draft.id;

            if (!idIngreso) {
                throw new Error(
                    "El servidor no devolvió el ID de la hoja de ingresos."
                );
            }

            if (draft.evidenciasNuevas?.length > 0) {
                await apiHojaIngresos.subirEvidencias(
                    idIngreso,
                    draft.evidenciasNuevas,
                );
            }

            setOpenModal(false);
            setDraft(null);

            await refreshList();
        } catch (error) {
            console.error(
                "Error guardando hoja de ingresos:",
                error,
            );

            alert(
                `No se pudo guardar el registro: ${error?.message || "Error desconocido"
                }`,
            );
        } finally {
            setSaving(false);
        }
    }
    async function eliminar(row) {
        if (!row?.id) return;
        if (!isAdmin && userAgencias.length > 0) {
            if (!userAgencias.some((ua) => normalizeStr(ua) === normalizeStr(row.agencia))) {
                alert("No tienes permisos para eliminar registros de otra agencia.");
                return;
            }
        }

        const ok = confirm(`¿Eliminar el registro de ${getClienteNombre(row)}?`);
        if (!ok) return;

        try {
            await apiHojaIngresos.remove(row.id);
            setRows((prev) => prev.filter((item) => item.id !== row.id));
            setCtxMenu({ open: false, x: 0, y: 0, row: null });
        } catch (error) {
            console.error(error);
            alert("No se pudo eliminar el registro.");
        }
    }

    async function patchBoolean(row, field) {
        if (!row?.id) return;
        const previous = boolFromAny(row[field]);
        const next = !previous;

        setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, [field]: next } : item)));
        setUpdatingInline((prev) => ({ ...prev, [`${row.id}-${field}`]: true }));

        try {
            await apiHojaIngresos.patch(row.id, { [field]: next });
        } catch (error) {
            console.error(error);
            setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, [field]: previous } : item)));
            alert(`No se pudo actualizar ${field}.`);
        } finally {
            setUpdatingInline((prev) => {
                const copy = { ...prev };
                delete copy[`${row.id}-${field}`];
                return copy;
            });
        }
    }

    async function setAsistenciaDesdeAgenda(row, value) {
        if (!row?.id) return;
        const previous = boolFromAny(row.asistencia);
        const next = !!value;

        setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, asistencia: next } : item)));
        setUpdatingInline((prev) => ({ ...prev, [`${row.id}-asistencia`]: true }));

        try {
            await apiHojaIngresos.patch(row.id, { asistencia: next });
        } catch (error) {
            console.error(error);
            setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, asistencia: previous } : item)));
            alert("No se pudo actualizar la asistencia.");
        } finally {
            setUpdatingInline((prev) => {
                const copy = { ...prev };
                delete copy[`${row.id}-asistencia`];
                return copy;
            });
        }
    }

    const tipoCitaList = (value) => (Array.isArray(value) ? value : value ? [value] : []);

    const fechaLegible = useMemo(() => {
        const [y, m, d] = selectedDate.split("-").map(Number);
        if (!y) return "";
        const date = new Date(y, m - 1, d);
        const texto = date.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        return texto.charAt(0).toUpperCase() + texto.slice(1);
    }, [selectedDate]);

    const metricasDia = useMemo(() => {
        const base = (rows || []).filter((row) => {
            const fecha = row.fecha_ingreso ? toYMD(row.fecha_ingreso) : "";
            const mismaFecha = fecha === selectedDate;
            const mismaAgencia = !agenciaSeleccionada || getDealerCanonical(row.agencia) === getDealerCanonical(agenciaSeleccionada);
            return mismaFecha && mismaAgencia;
        });

        const total = base.length;
        const citados = base.filter((row) => boolFromAny(row.citado)).length;
        const noCitados = total - citados;
        const asistencias = base.filter((row) => boolFromAny(row.asistencia)).length;
        const clientes = new Set(base.map((row) => getTelefono(row)).filter(Boolean)).size;
        const tasaAsistencia = citados > 0 ? Math.round((asistencias / citados) * 100) : 0;

        return { total, citados, noCitados, asistencias, clientes, tasaAsistencia };
    }, [rows, selectedDate, agenciaSeleccionada]);

    return (
        <div className="w-full min-h-screen rounded-[14px]">
            {/* Cabecera del módulo y métricas */}
            <section className="mb-4 text-[#131E5C]">
                <div className="grid gap-5 py-5 lg:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                        <h1 className="text-[32px] font-semibold leading-none tracking-[-0.045em] md:text-[46px]">
                            Hoja de Ingresos
                        </h1>
                        <p className="mt-3 max-w-2xl text-[13px] font-medium leading-6">
                            Control diario de ingresos de servicio Volkswagen R&amp;R. {fechaLegible || "Fecha"} · {agenciaSeleccionada}
                        </p>
                    </div>

                    <div className="flex flex-col gap-3 lg:items-end">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => abrirNuevo()}
                                className="inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-[13px] font-bold transition hover:-translate-y-0.5"
                                style={{ background: COLOR.brand, borderColor: COLOR.brand, color: COLOR.surface }}
                            >
                                <Plus className="h-4 w-4" />
                                Nueva cita
                            </button>

                            <div className="flex items-center overflow-hidden rounded-lg border p-1" style={{ borderColor: COLOR.line }}>
                                <button
                                    type="button"
                                    onClick={() => setViewMode("agenda")}
                                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-bold transition-colors"
                                    style={viewMode === "agenda" ? { background: COLOR.brand, color: COLOR.surface } : { background: COLOR.surface, color: COLOR.brand }}
                                >
                                    <LayoutGrid className="h-3.5 w-3.5" /> Agenda
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode("tabla")}
                                    className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-bold transition-colors"
                                    style={viewMode === "tabla" ? { background: COLOR.brand, color: COLOR.surface } : { background: COLOR.surface, color: COLOR.brand }}
                                >
                                    <Table2 className="h-3.5 w-3.5" /> Tabla
                                </button>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <div className="flex items-center overflow-hidden rounded-lg border" style={{ borderColor: COLOR.line }}>
                                <button
                                    type="button"
                                    onClick={() => changeDate(-1)}
                                    className="px-2.5 py-2"
                                    style={{ color: COLOR.brand }}
                                    title="Día anterior"
                                >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSelectedDate(new Date().toISOString().split("T")[0])}
                                    className="border-x px-3 py-2 text-[12px] font-bold"
                                    style={{ borderColor: COLOR.line, color: COLOR.brand }}
                                >
                                    Hoy
                                </button>
                                <button
                                    type="button"
                                    onClick={() => changeDate(1)}
                                    className="px-2.5 py-2"
                                    style={{ color: COLOR.brand }}
                                    title="Día siguiente"
                                >
                                    <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            <div className="flex items-center gap-1.5 rounded-lg border px-3 py-2" style={{ borderColor: COLOR.line }}>
                                <Calendar className="h-3.5 w-3.5" style={{ color: COLOR.brand }} />
                                <input
                                    type="date"
                                    value={selectedDate}
                                    onChange={(e) => setSelectedDate(e.target.value)}
                                    className="text-[12px] font-bold outline-none"
                                    style={{ color: COLOR.brand, background: COLOR.surface }}
                                />
                            </div>

                            <div className="flex items-center gap-1.5">
                                {["VW Cordoba", "VW Orizaba", "VW Tuxtepec", "VW Tuxpan"].map((dealer) => (
                                    <button
                                        key={dealer}
                                        type="button"
                                        onClick={() => setAgenciaSeleccionada(dealer)}
                                        className="rounded-lg border px-3.5 py-2 text-[12px] font-bold transition-colors"
                                        style={
                                            agenciaSeleccionada === dealer
                                                ? { background: COLOR.brand, borderColor: COLOR.brand, color: COLOR.surface }
                                                : { background: COLOR.surface, borderColor: COLOR.line, color: COLOR.brand }
                                        }
                                    >
                                        {dealer}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Filtros — solo vista tabla */}
            {viewMode === "tabla" && (
                <div className="mb-3 rounded-lg border p-3" style={{ background: COLOR.surface, borderColor: COLOR.line }}>
                    <div className="grid gap-3 md:grid-cols-12">
                        <div className="md:col-span-5">
                            <FilterBlock label="Búsqueda">
                                <div className="flex items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: COLOR.line }}>
                                    <Search className="h-3.5 w-3.5" style={{ color: COLOR.inkFaint }} />
                                    <input
                                        value={filters.q}
                                        onChange={(event) => setFilters((prev) => ({ ...prev, q: event.target.value }))}
                                        placeholder="Cliente, teléfono, VIN, asesor, orden..."
                                        className="w-full text-[13px] font-medium outline-none"
                                        style={{ color: COLOR.ink }}
                                    />
                                    {filters.q && (
                                        <button type="button" onClick={() => setFilters((prev) => ({ ...prev, q: "" }))}>
                                            <X className="h-3.5 w-3.5" style={{ color: COLOR.inkFaint }} />
                                        </button>
                                    )}
                                </div>
                            </FilterBlock>
                        </div>

                        <div className="md:col-span-2">
                            <FilterBlock label="Dealer">
                                <select
                                    value={filters.agencia}
                                    onChange={(event) => setFilters((prev) => ({ ...prev, agencia: event.target.value }))}
                                    className="w-full rounded-lg border px-3 py-2 text-[13px] font-medium outline-none"
                                    style={{ borderColor: COLOR.line, color: COLOR.ink }}
                                >
                                    {dealers.map((dealer) => (
                                        <option key={dealer} value={dealer}>{dealer}</option>
                                    ))}
                                </select>
                            </FilterBlock>
                        </div>

                        <div className="md:col-span-2">
                            <FilterBlock label="Desde">
                                <input
                                    type="date"
                                    value={filters.desde}
                                    onChange={(event) => setFilters((prev) => ({ ...prev, desde: event.target.value }))}
                                    className="w-full rounded-lg border px-3 py-2 text-[13px] font-medium outline-none"
                                    style={{ borderColor: COLOR.line, color: COLOR.ink }}
                                />
                            </FilterBlock>
                        </div>

                        <div className="md:col-span-2">
                            <FilterBlock label="Hasta">
                                <input
                                    type="date"
                                    value={filters.hasta}
                                    onChange={(event) => setFilters((prev) => ({ ...prev, hasta: event.target.value }))}
                                    className="w-full rounded-lg border px-3 py-2 text-[13px] font-medium outline-none"
                                    style={{ borderColor: COLOR.line, color: COLOR.ink }}
                                />
                            </FilterBlock>
                        </div>

                        <div className="md:col-span-1">
                            <FilterBlock label=" ">
                                <div className="flex gap-1.5">
                                    <button
                                        type="button"
                                        onClick={setHoy}
                                        title="Filtrar por hoy"
                                        className="flex-1 rounded-lg py-2 text-[11px] font-semibold"
                                        style={{ background: COLOR.brandSoft, color: COLOR.brand }}
                                    >
                                        Hoy
                                    </button>
                                    <button
                                        type="button"
                                        onClick={resetFilters}
                                        title="Limpiar filtros"
                                        className="flex-1 rounded-lg border py-2 text-[11px] font-semibold"
                                        style={{ borderColor: COLOR.line, color: COLOR.inkSoft }}
                                    >
                                        Limpiar
                                    </button>
                                </div>
                            </FilterBlock>
                        </div>
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5 text-[11.5px]" style={{ color: COLOR.inkFaint }}>
                        <span className="font-semibold" style={{ color: COLOR.ink }}>{sorted.length}</span>
                        registro{sorted.length === 1 ? "" : "s"} encontrado{sorted.length === 1 ? "" : "s"}
                    </div>
                </div>
            )}

            {/* Contenido: tabla o agenda */}
            {viewMode === "tabla" ? (
                <>
                    {/* TABLA DESKTOP */}
                    <div className="hidden overflow-hidden rounded-lg border lg:block" style={{ background: COLOR.surface, borderColor: COLOR.line }}>
                        <div className="w-full overflow-x-auto">
                            <table className="min-w-[1500px] w-full text-left text-[13px]">
                                <thead className="sticky top-0 z-10" style={{ background: COLOR.brand }}>
                                    <tr>
                                        {columns.map((column) => (
                                            <th key={column.key} className="whitespace-nowrap px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-white/90">
                                                {column.sortable ? (
                                                    <button type="button" onClick={() => toggleSort(column.key)} className="inline-flex items-center gap-1">
                                                        {column.label}
                                                        {sort.key === column.key ? (
                                                            sort.dir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
                                                        ) : (
                                                            <ArrowUpDown className="h-3 w-3 opacity-50" />
                                                        )}
                                                    </button>
                                                ) : (
                                                    column.label
                                                )}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>

                                <tbody>
                                    {loadingList ? (
                                        Array.from({ length: 8 }).map((_, index) => <SkeletonRow key={index} columns={columns.length} />)
                                    ) : sorted.length === 0 ? (
                                        <tr>
                                            <td colSpan={columns.length}>
                                                <EmptyState />
                                            </td>
                                        </tr>
                                    ) : (
                                        sorted.map((row, index) => {
                                            const servicio = tipoServicioMeta(row.tipo_cita);
                                            return (
                                                <tr
                                                    key={row.id}
                                                    onDoubleClick={() => abrirEditar(row)}
                                                    onContextMenu={(event) => onRowContextMenu(event, row)}
                                                    title="Doble clic para editar"
                                                    className="cursor-pointer transition-colors"
                                                    style={{
                                                        background: index % 2 === 0 ? COLOR.surface : COLOR.paper,
                                                        borderTop: `1px solid ${COLOR.line}`,
                                                    }}
                                                >
                                                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums" style={{ color: COLOR.inkSoft }}>
                                                        {formatDate(row.fecha_ingreso)}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5">
                                                        <div className="font-semibold" style={{ color: COLOR.ink }}>{getClienteNombre(row)}</div>
                                                        <div className="text-[11px]" style={{ color: COLOR.inkFaint }}>{getTelefono(row)}</div>
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5">
                                                        <BooleanButton row={row} field="asistencia" updatingInline={updatingInline} onToggle={patchBoolean} />
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5">
                                                        <AsesorBadge asesor={row.asesor} />
                                                    </td>
                                                    <td className="max-w-[200px] px-4 py-2.5" style={{ color: COLOR.inkSoft }}>
                                                        <span className="line-clamp-1">{row.pauta || "—"}</span>
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5">
                                                        <BooleanButton row={row} field="citado" updatingInline={updatingInline} onToggle={patchBoolean} />
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5" style={{ color: COLOR.inkSoft }}>
                                                        {row.torre || "—"}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5">
                                                        {row.tipo_cita ? (
                                                            <span
                                                                className="inline-block rounded px-2 py-0.5 text-[11px] font-semibold"
                                                                style={{ background: servicio.bg, color: servicio.text }}
                                                            >
                                                                {row.tipo_cita}
                                                            </span>
                                                        ) : (
                                                            <span style={{ color: COLOR.inkFaint }}>—</span>
                                                        )}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px]" style={{ color: COLOR.inkSoft }}>
                                                        {row.vin || "—"}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5" style={{ color: COLOR.inkSoft }}>
                                                        {row.medio_concertacion || "—"}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>

                            <ContextMenu ctxMenu={ctxMenu} onDelete={eliminar} onClose={() => setCtxMenu({ open: false, x: 0, y: 0, row: null })} />
                        </div>
                    </div>

                    {/* VISTA MÓVIL */}
                    <div className="grid gap-2.5 lg:hidden">
                        {loadingList ? (
                            <div className="rounded-[24px] border p-5" style={{ background: COLOR.surface, borderColor: COLOR.line }}>
                                <div className="flex items-center gap-2 font-semibold" style={{ color: COLOR.ink }}>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Cargando...
                                </div>
                            </div>
                        ) : sorted.length === 0 ? (
                            <div className="rounded-[24px] border p-8" style={{ background: COLOR.surface, borderColor: COLOR.line }}>
                                <EmptyState />
                            </div>
                        ) : (
                            sorted.map((row) => (
                                <button
                                    key={row.id}
                                    type="button"
                                    onClick={() => abrirEditar(row)}
                                    className="rounded-[24px] border p-3.5 text-left"
                                    style={{ background: COLOR.surface, borderColor: COLOR.line }}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="truncate text-[14px] font-semibold" style={{ color: COLOR.ink }}>
                                                {getClienteNombre(row)}
                                            </div>
                                            <div className="mt-0.5 text-[12px]" style={{ color: COLOR.inkSoft }}>
                                                {row.agencia || "—"} · {getTelefono(row)}
                                            </div>
                                            <div className="mt-0.5 text-[11.5px] tabular-nums" style={{ color: COLOR.inkFaint }}>
                                                {formatDate(row.fecha_ingreso)}
                                            </div>
                                            <div className="mt-2">
                                                <AsesorBadge asesor={row.asesor} />
                                            </div>
                                        </div>

                                        <span
                                            className="inline-flex shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold"
                                            style={
                                                boolFromAny(row.citado)
                                                    ? { background: COLOR.okSoft, color: COLOR.ok }
                                                    : { background: COLOR.dangerSoft, color: COLOR.danger }
                                            }
                                        >
                                            {boolFromAny(row.citado) ? "Citado" : "No citado"}
                                        </span>
                                    </div>

                                    {(row.comentarios || row.pauta) && (
                                        <div className="mt-2.5 line-clamp-2 text-[12.5px]" style={{ color: COLOR.inkSoft }}>
                                            {row.comentarios || row.pauta}
                                        </div>
                                    )}
                                </button>
                            ))
                        )}
                    </div>
                </>
            ) : (
                <AgendaView
                    citas={rows}
                    agenciaSeleccionada={agenciaSeleccionada}
                    selectedDate={selectedDate}
                    abrirEditar={abrirEditar}
                    onSlotClick={onAgendaSlotClick}
                    onSetAsistencia={setAsistenciaDesdeAgenda}
                    updatingInline={updatingInline}
                    asesoresTuxtepec={asesoresTuxtepec}
                />
            )}

            {/* Modal crear/editar */}
            <Modal
                open={openModal}
                title={mode === "create" ? "Nueva cita" : `Editar cita #${draft?.id}`}
                onClose={cerrarModal}
                footer={
                    <>
                        <button
                            type="button"
                            onClick={cerrarModal}
                            disabled={saving || analizandoIA}
                            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-2 text-[13px] font-semibold disabled:opacity-60"
                            style={{ borderColor: COLOR.line, color: COLOR.inkSoft }}
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={guardar}
                            disabled={saving || loadingDetail || !!telError || analizandoIA}
                            className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-60"
                            style={{ background: COLOR.brand }}
                        >
                            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            {saving ? "Guardando..." : "Guardar cambios"}
                        </button>
                    </>
                }
            >
                {loadingDetail ? (
                    <div className="grid gap-3 md:grid-cols-3">
                        {Array.from({ length: 9 }).map((_, i) => (
                            <div key={i} className="rounded-2xl border p-3" style={{ borderColor: COLOR.line, background: COLOR.surface }}>
                                <div className="h-3 w-20 rounded" style={{ background: COLOR.line }} />
                                <div className="mt-3 h-8 w-full rounded" style={{ background: COLOR.line }} />
                            </div>
                        ))}
                    </div>
                ) : !draft ? null : (
                    <div className="grid gap-x-4 gap-y-3.5 md:grid-cols-3">

                        <SectionHeading icon={User}>Cliente y cita</SectionHeading>

                        <Field label="Dealer" required>
                            <select
                                value={draft.agencia || ""}
                                onChange={(e) => setDraft((p) => ({ ...p, agencia: e.target.value, asesor: "" }))}
                                disabled={!isAdmin}
                                className={inputBase}
                                style={{ ...inputStyle(false), opacity: !isAdmin ? 0.7 : 1, cursor: !isAdmin ? "not-allowed" : "pointer" }}
                            >
                                <option value="" disabled>Selecciona un dealer...</option>
                                {(isAdmin ? DEALERS : userAgencias.length > 0 ? userAgencias : DEALERS).map((d) => (
                                    <option key={d} value={d}>{d}</option>
                                ))}
                            </select>
                        </Field>

                        <Field label="Fecha de ingreso" required>
                            <input
                                type="datetime-local"
                                value={draft.fecha_ingreso}
                                onChange={(e) => setDraft((p) => ({ ...p, fecha_ingreso: e.target.value }))}
                                className={inputBase}
                                style={inputStyle(isInvalid("fecha_ingreso"))}
                            />
                            {isInvalid("fecha_ingreso") && (
                                <div className="mt-1 text-[11px] font-semibold" style={{ color: COLOR.danger }}>Fecha de ingreso es requerida.</div>
                            )}
                        </Field>

                        {/* Hora y día promesa */}
                        <Field label="Hora y día promesa">
                            <input
                                type="datetime-local"
                                value={draft.hora_promesa}
                                onChange={(e) => setDraft((p) => ({ ...p, hora_promesa: e.target.value }))}
                                className={inputBase}
                                style={inputStyle(false)}
                            />
                        </Field>

                        <Field label="Cliente" required>
                            <input
                                value={draft.cliente_nombre}
                                onChange={(e) => setDraft((p) => ({ ...p, cliente_nombre: e.target.value }))}
                                className={inputBase}
                                style={inputStyle(isInvalid("cliente_nombre"))}
                                placeholder="Nombre completo"
                            />
                            {isInvalid("cliente_nombre") && (
                                <div className="mt-1 text-[11px] font-semibold" style={{ color: COLOR.danger }}>Cliente es requerido.</div>
                            )}
                        </Field>

                        <Field label="Teléfono" required>
                            <input
                                maxLength={12}
                                value={draft.cliente_telefono}
                                onChange={(e) => {
                                    const digits = e.target.value.replace(/\D/g, "");
                                    const maxLen = digits.startsWith("52") ? 12 : 10;
                                    setDraft((p) => ({ ...p, cliente_telefono: digits.slice(0, maxLen) }));
                                }}
                                disabled={telefonoBloqueado}
                                className={inputBase}
                                style={{ ...inputStyle(isInvalid("cliente_telefono") || !!telError), opacity: telefonoBloqueado ? 0.7 : 1, cursor: telefonoBloqueado ? "not-allowed" : "text" }}
                                placeholder="10 dígitos"
                            />
                            {telefonoBloqueado && <div className="mt-1 text-[11px]" style={{ color: COLOR.inkFaint }}>Teléfono bloqueado.</div>}
                            {isInvalid("cliente_telefono") && <div className="mt-1 text-[11px] font-semibold" style={{ color: COLOR.danger }}>Teléfono es requerido.</div>}
                            {!isInvalid("cliente_telefono") && telError && <div className="mt-1 text-[11px] font-semibold" style={{ color: COLOR.danger }}>{telError}</div>}
                        </Field>

                        <Field label="Correo electrónico">
                            <input
                                type="email"
                                value={draft.cliente_correo_electronico}
                                onChange={(e) => setDraft((p) => ({ ...p, cliente_correo_electronico: e.target.value }))}
                                className={inputBase}
                                style={inputStyle(false)}
                                placeholder="correo@empresa.com"
                            />
                        </Field>

                        <Field label="DISS">
                            <input value={draft.diss} onChange={(e) => setDraft((p) => ({ ...p, diss: e.target.value }))} className={inputBase} style={inputStyle(false)} />
                        </Field>

                        <Field label="Torre">
                            <input value={draft.torre} onChange={(e) => setDraft((p) => ({ ...p, torre: e.target.value }))} className={inputBase} style={inputStyle(false)} />
                        </Field>

                        {/* Long Drive — botón Sí/No */}
                        <Field label="Long Drive">
                            <div className="flex gap-2">
                                {[true, false].map((val) => (
                                    <button
                                        key={String(val)}
                                        type="button"
                                        onClick={() => setDraft((p) => ({ ...p, long_drive: p.long_drive === val ? null : val }))}
                                        className="flex-1 rounded-2xl border py-2 text-[13px] font-semibold transition-colors"
                                        style={{
                                            background: draft.long_drive === val ? COLOR.brand : COLOR.surface,
                                            borderColor: draft.long_drive === val ? COLOR.brand : COLOR.line,
                                            color: draft.long_drive === val ? "#fff" : COLOR.ink,
                                        }}
                                    >
                                        {val ? "Sí" : "No"}
                                    </button>
                                ))}
                            </div>
                        </Field>

                        <SectionHeading icon={Star}>Asignación</SectionHeading>

                        <Field label="Asesor">
                            <select
                                value={draft.asesor || ""}
                                onChange={(e) => setDraft((p) => ({ ...p, asesor: e.target.value }))}
                                className={inputBase}
                                style={inputStyle(false)}
                            >
                                <option value="" disabled>Selecciona un asesor...</option>
                                {availableAsesores.length === 0 && (
                                    <option value="" disabled>
                                        Selecciona una agencia con asesores disponibles...
                                    </option>
                                )}
                                {availableAsesores.map((a) => <option key={a} value={a}>{a}</option>)}
                            </select>
                            {draft.asesor && <div className="mt-2"><AsesorBadge asesor={draft.asesor} /></div>}
                        </Field>

                        <Field label="Agendado por">
                            <select
                                value={draft.agendado_por || ""}
                                onChange={(e) => setDraft((p) => ({ ...p, agendado_por: e.target.value }))}
                                className={inputBase}
                                style={inputStyle(false)}
                            >
                                <option value="" disabled>Selecciona una opción...</option>
                                {AGENDADO.map((d) => <option key={d} value={d}>{d}</option>)}
                            </select>
                        </Field>

                        <Field label="Medio de concertación">
                            <select
                                value={draft.medio_concertacion || ""}
                                onChange={(e) => setDraft((p) => ({ ...p, medio_concertacion: e.target.value }))}
                                className={inputBase}
                                style={inputStyle(false)}
                            >
                                <option value="">Selecciona...</option>
                                {MEDIOS_CONCERTACION.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                        </Field>

                        <SectionHeading icon={CarFront}>Vehículo y servicio</SectionHeading>

                        <Field label="VIN">
                            <input value={draft.vin} onChange={(e) => setDraft((p) => ({ ...p, vin: e.target.value }))} className={inputBase} style={inputStyle(false)} />
                        </Field>

                        <Field label="Año del vehículo">
                            <input value={draft.anio_vehiculo} onChange={(e) => setDraft((p) => ({ ...p, anio_vehiculo: e.target.value }))} className={inputBase} style={inputStyle(false)} />
                        </Field>

                        <Field label="Modelo">
                            <select value={draft.modelo || ""} onChange={(e) => setDraft((p) => ({ ...p, modelo: e.target.value }))} className={inputBase} style={inputStyle(false)}>
                                <option value="">Selecciona...</option>
                                {MODELOS.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                        </Field>

                        <div className="md:col-span-2">
                            <Field label="Tipo de servicio">
                                <div className="grid max-h-[160px] grid-cols-2 gap-1 overflow-y-auto rounded-2xl border p-2" style={{ borderColor: COLOR.line }}>
                                    {TIPOS_SERVICIO.map((tipo) => (
                                        <label key={tipo} className="flex items-center gap-2 rounded px-2 py-1.5 text-[12px] font-medium hover:bg-[#131E5C]/5" style={{ color: COLOR.ink }}>
                                            <input
                                                type="checkbox"
                                                checked={(draft.tipo_cita || []).includes(tipo)}
                                                onChange={(e) => {
                                                    let tipos = [...(draft.tipo_cita || [])];
                                                    if (e.target.checked) tipos.push(tipo); else tipos = tipos.filter((t) => t !== tipo);
                                                    setDraft((p) => ({ ...p, tipo_cita: tipos }));
                                                }}
                                                className="h-3.5 w-3.5"
                                                style={{ accentColor: COLOR.brand }}
                                            />
                                            {tipo}
                                        </label>
                                    ))}
                                </div>
                                {tipoCitaList(draft.tipo_cita).length > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {tipoCitaList(draft.tipo_cita).map((tipo) => {
                                            const meta = tipoServicioMeta(tipo);
                                            return <span key={tipo} className="rounded px-2 py-0.5 text-[11px] font-semibold" style={{ background: meta.bg, color: meta.text }}>{tipo}</span>;
                                        })}
                                    </div>
                                )}
                            </Field>
                        </div>

                        <SectionHeading icon={CheckCircle2}>Estado</SectionHeading>

                        <Field label="Citado">
                            <label className="flex h-9 items-center gap-2.5 rounded-2xl border px-3 text-[13px] font-medium" style={{ borderColor: COLOR.line, color: COLOR.ink }}>
                                <input type="checkbox" checked={!!draft.citado} onChange={(e) => setDraft((p) => ({ ...p, citado: e.target.checked }))} className="h-3.5 w-3.5" style={{ accentColor: COLOR.brand }} />
                                ¿Cliente citado?
                            </label>
                        </Field>

                        <Field label="Asistencia">
                            <label className="flex h-9 items-center gap-2.5 rounded-2xl border px-3 text-[13px] font-medium" style={{ borderColor: COLOR.line, color: COLOR.ink }}>
                                <input type="checkbox" checked={!!draft.asistencia} onChange={(e) => setDraft((p) => ({ ...p, asistencia: e.target.checked }))} className="h-3.5 w-3.5" style={{ accentColor: COLOR.brand }} />
                                ¿Asistió?
                            </label>
                        </Field>

                        <Field label="Campaña">
                            <input value={draft.pauta} onChange={(e) => setDraft((p) => ({ ...p, pauta: e.target.value }))} className={inputBase} style={inputStyle(false)} />
                        </Field>

                        {/* Pre-Picking */}
                        <SectionHeading icon={ClipboardList}>Pre-Picking</SectionHeading>

                        <Field label="Pre-Picking realizado">
                            <label className="flex h-9 items-center gap-2.5 rounded-2xl border px-3 text-[13px] font-medium" style={{ borderColor: COLOR.line, color: COLOR.ink }}>
                                <input type="checkbox" checked={!!draft.pre_picking_hecho} onChange={(e) => setDraft((p) => ({ ...p, pre_picking_hecho: e.target.checked }))} className="h-3.5 w-3.5" style={{ accentColor: COLOR.brand }} />
                                ¿Pre-Picking hecho?
                            </label>
                        </Field>

                        <div className="md:col-span-2">
                            <Field label="Notas de Pre-Picking (refacciones revisadas)">
                                <textarea
                                    value={draft.pre_picking_notas}
                                    onChange={(e) => setDraft((p) => ({ ...p, pre_picking_notas: e.target.value }))}
                                    className={inputBase}
                                    style={{ ...inputStyle(false), minHeight: 80 }}
                                    placeholder="Documenta las refacciones revisadas por Pre-Picking..."
                                />
                            </Field>
                        </div>

                        {/* Evidencias */}
                        <SectionHeading icon={Save}>Evidencias</SectionHeading>

                        <div className="md:col-span-3">
                            <Field label="">
                                {/* NUEVA CARGA DE EVIDENCIAS */}
                                <div className="overflow-hidden rounded-2xl border border-[#D9E2F2] bg-white shadow-sm">
                                    {/* Encabezado */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9E2F2] bg-white px-5 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="rounded-xl bg-[#EFF4FB] p-2 text-[#131E5C]">
                                                <FolderOpen className="h-5 w-5" />
                                            </div>

                                            <div>
                                                <h3 className="text-sm font-bold text-[#131E5C]">
                                                    Carga de evidencias
                                                </h3>
                                                <p className="text-[11px] text-slate-500">
                                                    Arrastra o selecciona fotografías y documentos del vehículo.
                                                </p>
                                            </div>
                                        </div>

                                        <span className="rounded-full bg-[#EFF4FB] px-3 py-1 text-xs font-semibold text-[#131E5C]">
                                            {(draft.evidencias?.length || 0) +
                                                (draft.evidenciasNuevas?.length || 0)} archivos
                                        </span>
                                    </div>
                                    {/* Área para arrastrar archivos */}
                                    <div className="bg-[#F7FAFD] p-4">
                                        <div
                                            onDragEnter={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setArrastrandoEvidencias(true);
                                            }}
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                e.dataTransfer.dropEffect = "copy";
                                                setArrastrandoEvidencias(true);
                                            }}
                                            onDragLeave={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                if (!e.currentTarget.contains(e.relatedTarget)) {
                                                    setArrastrandoEvidencias(false);
                                                }
                                            }}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setArrastrandoEvidencias(false);
                                                agregarArchivosEvidencia(e.dataTransfer.files);
                                            }}
                                            className={[
                                                "flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-5 py-8 text-center transition",
                                                arrastrandoEvidencias
                                                    ? "border-[#0956AB] bg-[#EAF2FF]"
                                                    : "border-[#D0DFF3] bg-white",
                                            ].join(" ")}
                                        >
                                            <div className="rounded-xl bg-[#131E5C] p-3 text-white shadow-md">
                                                <CloudUpload className="h-7 w-7" />
                                            </div>

                                            <div>
                                                <p className="text-sm font-bold text-[#131E5C]">
                                                    Arrastra tus evidencias aquí
                                                </p>
                                                <p className="mt-1 text-xs text-slate-500">
                                                    O selecciónalas desde tu dispositivo
                                                </p>
                                            </div>
                                            {/* Botones */}
                                            <div className="flex flex-wrap items-center justify-center gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => inputEvidenciasRef.current?.click()}
                                                    className="inline-flex items-center gap-2 rounded-xl bg-[#131E5C] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#202F7E]"
                                                >
                                                    <FolderOpen className="h-4 w-4" />
                                                    Seleccionar archivos
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => inputCamaraRef.current?.click()}
                                                    className="inline-flex items-center gap-2 rounded-xl border border-[#D9E2F2] bg-white px-5 py-2.5 text-xs font-semibold text-[#131E5C] transition hover:bg-[#F1F5FA]"
                                                >
                                                    <Camera className="h-4 w-4" />
                                                    Tomar foto
                                                </button>
                                            </div>

                                            <p className="text-[11px] text-slate-400">
                                                JPG · PNG · WEBP · PDF — Máximo 10 MB por archivo
                                            </p>
                                        </div>
                                    </div>

                                    {/* Selector de archivos */}
                                    <input
                                        ref={inputEvidenciasRef}
                                        type="file"
                                        multiple
                                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                                        className="hidden"
                                        onChange={(e) => {
                                            agregarArchivosEvidencia(e.target.files);
                                            e.target.value = "";
                                        }}
                                    />

                                    {/* Captura de fotografía */}
                                    <input
                                        ref={inputCamaraRef}
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        className="hidden"
                                        onChange={(e) => {
                                            agregarArchivosEvidencia(e.target.files);
                                            e.target.value = "";
                                        }}
                                    />
                                </div>
                                {(draft.evidencias || []).length > 0 && (
                                    <div className="mt-4">
                                        <div
                                            className="mb-2 text-[11px] font-semibold uppercase tracking-wide"
                                            style={{ color: COLOR.inkFaint }}
                                        >
                                            Evidencias guardadas
                                        </div>

                                        <div className="grid gap-2 sm:grid-cols-2">
                                            {draft.evidencias.map((evidencia) => (
                                                <div
                                                    key={evidencia.id}
                                                    className="flex items-center gap-2 rounded-xl border px-3 py-2"
                                                    style={{ borderColor: COLOR.line }}
                                                >
                                                    {(
                                                        evidencia.tipo_mime?.toLowerCase().startsWith("image/") ||
                                                        /\.(jpg|jpeg|png|webp)$/i.test(evidencia.nombre_original || "")
                                                    ) && evidencia.url ? (
                                                        <button
                                                            type="button"
                                                            title="Visualizar fotografía"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setImagenVisualizada(evidencia);
                                                            }}
                                                            className="h-24 w-28 shrink-0 overflow-hidden rounded-xl border border-[#131E5C]/15 bg-slate-100"
                                                        >
                                                            <img
                                                                src={evidencia.url}
                                                                alt={evidencia.nombre_original || "Evidencia fotográfica"}
                                                                loading="lazy"
                                                                className="h-full w-full object-cover"
                                                            />
                                                        </button>
                                                    ) : (
                                                        <div
                                                            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold"
                                                            style={{
                                                                background: COLOR.brandSoft,
                                                                color: COLOR.brand,
                                                            }}
                                                        >
                                                            PDF
                                                        </div>
                                                    )}
                                                    <div className="min-w-0 flex-1">
                                                        <a
                                                            href={evidencia.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="block truncate text-[12px] font-semibold hover:underline"
                                                            style={{ color: COLOR.ink }}
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            {evidencia.nombre_original || "Archivo"}
                                                        </a>

                                                        <div
                                                            className="text-[11px]"
                                                            style={{ color: COLOR.inkFaint }}
                                                        >
                                                            {Math.round((evidencia.tamanio || 0) / 1024)} KB
                                                        </div>

                                                        {/* Botones de acciones de la evidencia */}
                                                        <div className="mt-2 flex flex-wrap gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setImagenVisualizada(evidencia);
                                                                }}
                                                                disabled={!evidencia.url}
                                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#131E5C]/20 px-3 py-1.5 text-[11px] font-semibold text-[#131E5C] transition hover:bg-slate-50 disabled:opacity-50"
                                                            >
                                                                <Eye className="h-3.5 w-3.5" />
                                                                Visualizar
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    descargarEvidencia(evidencia);
                                                                }}
                                                                disabled={!draft?.id || !evidencia?.id}
                                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#131E5C] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#202F7E] disabled:opacity-50"
                                                            >
                                                                <Download className="h-3.5 w-3.5" />
                                                                Descargar
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        title="Eliminar evidencia"
                                                        className="shrink-0 rounded-lg p-1.5 transition hover:bg-[#131E5C]/5"
                                                        style={{ color: COLOR.danger }}
                                                        onClick={async () => {
                                                            const confirmar = confirm(
                                                                `¿Eliminar "${evidencia.nombre_original || "este archivo"}"?`
                                                            );

                                                            if (!confirmar) return;

                                                            try {
                                                                await apiHojaIngresos.eliminarEvidencia(
                                                                    draft.id,
                                                                    evidencia.id,
                                                                );

                                                                setDraft((prev) => ({
                                                                    ...prev,
                                                                    evidencias: prev.evidencias.filter(
                                                                        (item) => item.id !== evidencia.id
                                                                    ),
                                                                }));
                                                            } catch (error) {
                                                                console.error(
                                                                    "Error eliminando evidencia:",
                                                                    error,
                                                                );

                                                                alert("No se pudo eliminar la evidencia.");
                                                            }
                                                        }}
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {(draft.evidenciasNuevas || []).length > 0 && (
                                    <div className="mt-4">
                                        <div
                                            className="mb-2 text-[11px] font-semibold uppercase tracking-wide"
                                            style={{ color: COLOR.inkFaint }}
                                        >
                                            Archivos por subir
                                        </div>

                                        <div className="grid gap-2 sm:grid-cols-2">
                                            {draft.evidenciasNuevas.map((file, index) => (
                                                <div
                                                    key={`${file.name}-${file.size}-${index}`}
                                                    className="flex items-center gap-2 rounded-xl border px-3 py-2"
                                                    style={{ borderColor: COLOR.line }}
                                                >
                                                    <div
                                                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
                                                        style={{
                                                            background: COLOR.brandSoft,
                                                            color: COLOR.brand,
                                                        }}
                                                    >
                                                        {file.type?.includes("pdf") ? "PDF" : "IMG"}
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <div
                                                            className="truncate text-[12px] font-semibold"
                                                            style={{ color: COLOR.ink }}
                                                        >
                                                            {file.name}
                                                        </div>

                                                        <div
                                                            className="text-[11px]"
                                                            style={{ color: COLOR.inkFaint }}
                                                        >
                                                            {(file.size / 1024).toFixed(0)} KB · Pendiente de guardar
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        title="Quitar archivo"
                                                        className="shrink-0 rounded-lg p-1.5 transition hover:bg-[#131E5C]/5"
                                                        style={{ color: COLOR.danger }}
                                                        onClick={() => {
                                                            setDraft((prev) => ({
                                                                ...prev,
                                                                evidenciasNuevas:
                                                                    prev.evidenciasNuevas.filter(
                                                                        (_, i) => i !== index
                                                                    ),
                                                            }));
                                                        }}
                                                    >
                                                        <X className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {(draft.evidencias || []).length === 0 &&
                                    (draft.evidenciasNuevas || []).length === 0 && (
                                        <div
                                            className="mt-2 text-[11px]"
                                            style={{ color: COLOR.inkFaint }}
                                        >
                                            Todavía no hay evidencias anexadas.
                                        </div>
                                    )}
                            </Field>
                        </div>
                        <PanelInspectorIA
                            draft={draft}
                            analizandoIA={analizandoIA}
                            progresoIA={progresoIA}
                            saving={saving}
                            onAnalizar={analizarConIA}
                            onVisualizar={setImagenVisualizada}
                        />
                        <div className="md:col-span-3">
                            <Field label="Declaración textual del cliente">
                                <textarea
                                    value={draft.declaracion_textual_cliente}
                                    onChange={(e) => setDraft((p) => ({ ...p, declaracion_textual_cliente: e.target.value }))}
                                    className={inputBase}
                                    style={{ ...inputStyle(false), minHeight: 88 }}
                                />
                            </Field>
                        </div>

                        <div className="md:col-span-3">
                            <Field label="Comentarios">
                                <textarea
                                    value={draft.comentarios}
                                    onChange={(e) => setDraft((p) => ({ ...p, comentarios: e.target.value }))}
                                    className={inputBase}
                                    style={{ ...inputStyle(false), minHeight: 88 }}
                                />
                            </Field>
                        </div>
                    </div>
                )
                }
            </Modal >
            {/* Visor de evidencias dentro del CRM */}
            {imagenVisualizada && createPortal(
                <div
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4"
                    onClick={() => setImagenVisualizada(null)}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Visualizar evidencia"
                        className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between gap-3 border-b border-[#131E5C] bg-[#131E5C] px-5 py-4">
                            <span className="truncate text-sm font-semibold text-white">
                                {imagenVisualizada.nombre_original || "Evidencia"}
                            </span>

                            <button
                                type="button"
                                onClick={() => setImagenVisualizada(null)}
                                aria-label="Cerrar visor"
                                className="rounded-lg p-2 text-white transition hover:bg-white/15"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-white p-4">
                            {(
                                imagenVisualizada.tipo_mime?.toLowerCase().startsWith("image/") ||
                                /\.(jpg|jpeg|png|webp)$/i.test(imagenVisualizada.nombre_original || "")
                            ) ? (
                                <img
                                    src={imagenVisualizada.url}
                                    alt={imagenVisualizada.nombre_original || "Fotografía"}
                                    className="max-h-[78vh] max-w-full object-contain"
                                />
                            ) : (
                                <iframe
                                    src={imagenVisualizada.url}
                                    title={imagenVisualizada.nombre_original || "Documento PDF"}
                                    className="h-[75vh] w-full bg-white"
                                />
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div >
    );
}
function PanelInspectorIA({ draft, analizandoIA, progresoIA, saving, onAnalizar, onVisualizar }) {
    const evidencias = draft?.evidencias || [];
    const resultados = draft?.analisisIA || [];
    const archivosSinGuardar = (draft?.evidenciasNuevas || []).length;

    async function descargarImagenIA(item) {
        if (!draft?.id || !item?.id) {
            alert("No se encontró el análisis para descargar.");
            return;
        }

        try {
            await descargarArchivoCRM(
                `/hojaingresos/api/hoja-ingresos/${draft.id}/descargar-analisis/${item.id}/`,
                `inspeccion_${item.evidencia_id}.png`
            );
        } catch (error) {
            console.error("Error descargando imagen IA:", error);
            alert(
                error.message ||
                "No fue posible descargar la imagen analizada."
            );
        }
    }
    const procesadas = new Set(
        resultados.map((item) => String(item.evidencia_id))
    );

    const fotografias = evidencias.filter((evidencia) => {
        const nombre = evidencia.nombre_original || "";
        return evidencia.tipo_mime?.startsWith("image/") ||
            /\.(jpe?g|png|webp)$/i.test(nombre);
    });

    const pendientes = fotografias.filter(
        (evidencia) => !procesadas.has(String(evidencia.id))
    );

    const puedeAnalizar = !!draft?.id &&
        !analizandoIA &&
        !saving &&
        archivosSinGuardar === 0 &&
        pendientes.length > 0;

    return (
        <div className="md:col-span-3 space-y-4">
            <div className="overflow-hidden rounded-2xl border border-[#131E5C]/15 bg-[#F8F9FD]">
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#131E5C] text-white">
                            <BrainCircuit className="h-5 w-5" />
                        </div>
                        <div>
                            <h3 className="text-[14px] font-bold text-[#131E5C]">
                                Inspector IA
                            </h3>
                            <p className="mt-1 text-[12px] leading-5 text-slate-500">
                                Detecta daños exteriores y objetos ajenos al vehículo.
                            </p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                <span className="rounded-md bg-white px-2 py-1 text-[11px] font-medium text-[#131E5C]">
                                    {fotografias.length} fotografías
                                </span>
                                <span className="rounded-md bg-white px-2 py-1 text-[11px] font-medium text-[#131E5C]">
                                    {resultados.length} analizadas
                                </span>
                                {pendientes.length > 0 && (
                                    <span className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700">
                                        {pendientes.length} pendientes
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onAnalizar}
                        disabled={!puedeAnalizar}
                        className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#131E5C] px-5 py-3 text-[12px] font-bold text-white transition hover:bg-[#202F7E] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                    >
                        {analizandoIA ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <BrainCircuit className="h-4 w-4" />
                        )}
                        {analizandoIA
                            ? "Analizando..."
                            : pendientes.length
                                ? `Analizar ${pendientes.length} fotografía${pendientes.length !== 1 ? "s" : ""}`
                                : "Sin fotografías pendientes"
                        }
                    </button>
                </div>

                {analizandoIA && (
                    <div className="border-t border-[#131E5C]/10 px-4 py-3" role="status">
                        <div className="mb-2 flex items-center gap-2 text-[12px] font-medium text-[#131E5C]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            {progresoIA || "Procesando fotografías..."}
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#131E5C]/10">
                            <div className="h-full w-1/3 animate-pulse rounded-full bg-[#131E5C]" />
                        </div>
                    </div>
                )}

                {archivosSinGuardar > 0 && !analizandoIA && (
                    <div className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-800">
                        Tienes {archivosSinGuardar} archivo(s) pendiente(s) de guardar. Guarda los cambios antes de analizar.
                    </div>
                )}

                {!draft?.id && (
                    <div className="border-t border-[#131E5C]/10 px-4 py-3 text-[12px] text-slate-500">
                        Primero guarda la cita y sus fotografías.
                    </div>
                )}
            </div>

            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-[14px] font-bold text-[#131E5C]">
                            Resultados del análisis
                        </h3>
                        <p className="mt-0.5 text-[12px] text-slate-500">
                            Inspecciones guardadas y vinculadas a esta cita.
                        </p>
                    </div>
                    <span className="rounded-full border border-[#131E5C]/15 px-3 py-1 text-[11px] font-semibold text-[#131E5C]">
                        {resultados.length} resultados
                    </span>
                </div>

                {resultados.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#131E5C]/20 bg-slate-50 px-5 py-10 text-center">
                        <BrainCircuit className="mb-3 h-8 w-8 text-[#131E5C]/40" />
                        <p className="text-[13px] font-semibold text-[#131E5C]">
                            Todavía no hay inspecciones
                        </p>
                        <p className="mt-1 max-w-sm text-[12px] leading-5 text-slate-500">
                            Cuando analices las fotografías, aparecerán aquí las imágenes procesadas y los hallazgos identificados.
                        </p>
                    </div>
                ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                        {resultados.map((item) => {
                            const reporte = item.reporte || {};
                            const danos = Array.isArray(reporte.danos) ? reporte.danos : [];
                            const objetos = Array.isArray(reporte.objetos_ajenos) ? reporte.objetos_ajenos : [];

                            const evidencia = evidencias.find(
                                (foto) => String(foto.id) === String(item.evidencia_id)
                            );

                            const nombreFoto = evidencia?.nombre_original ||
                                `Evidencia #${item.evidencia_id}`;

                            return (
                                <article
                                    key={item.id}
                                    className="overflow-hidden rounded-2xl border border-[#131E5C]/15 bg-white shadow-sm"
                                >
                                    <div className="relative flex h-52 items-center justify-center bg-slate-100">
                                        {item.imagen_url ? (
                                            <button
                                                type="button"
                                                onClick={() => onVisualizar({
                                                    url: item.imagen_url,
                                                    nombre_original: `Inspección IA - ${nombreFoto}`,
                                                    tipo_mime: "image/png",
                                                })}
                                                className="block h-full w-full cursor-zoom-in"
                                                title="Visualizar imagen completa"
                                            >
                                                <img
                                                    src={item.imagen_url}
                                                    alt={`Inspección IA de ${nombreFoto}`}
                                                    className="h-full w-full object-contain"
                                                    loading="lazy"
                                                />
                                            </button>
                                        ) : (
                                            <span className="text-[12px] text-slate-400">
                                                Imagen no disponible
                                            </span>
                                        )}
                                        <span className="absolute bottom-3 left-3 rounded-lg bg-[#131E5C] px-3 py-1.5 text-[10px] font-bold text-white shadow">
                                            INSPECCIÓN IA
                                        </span>
                                    </div>

                                    <div className="space-y-4 p-4">
                                        <div>
                                            <p className="truncate text-[13px] font-bold text-[#131E5C]">
                                                {nombreFoto}
                                            </p>
                                            <p className="mt-1 text-[11px] text-slate-400">
                                                {item.creado_en
                                                    ? new Date(item.creado_en).toLocaleString("es-MX")
                                                    : "Fecha no disponible"}
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="rounded-xl border border-red-100 bg-red-50 p-3">
                                                <p className="text-[22px] font-bold text-red-600">
                                                    {danos.length}
                                                </p>
                                                <p className="text-[11px] font-medium text-red-700">
                                                    Daños exteriores
                                                </p>
                                            </div>
                                            <div className="rounded-xl border border-orange-100 bg-orange-50 p-3">
                                                <p className="text-[22px] font-bold text-orange-600">
                                                    {objetos.length}
                                                </p>
                                                <p className="text-[11px] font-medium text-orange-700">
                                                    Objetos ajenos
                                                </p>
                                            </div>
                                        </div>

                                        {(reporte.resumen || reporte.resumen_general) && (
                                            <p className="text-[12px] leading-5 text-slate-600">
                                                {reporte.resumen || reporte.resumen_general}
                                            </p>
                                        )}

                                        {danos.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-[12px] font-bold text-red-700">
                                                    Daños identificados
                                                </h4>
                                                {danos.map((dano, index) => (
                                                    <div
                                                        key={index}
                                                        className="rounded-lg border-l-2 border-red-500 bg-red-50/60 px-3 py-2"
                                                    >
                                                        <p className="text-[12px] font-semibold text-slate-800">
                                                            {dano.pieza || dano.tipo || "Daño visible"}
                                                        </p>
                                                        {dano.ubicacion && (
                                                            <p className="mt-0.5 text-[11px] text-red-700">
                                                                {dano.ubicacion}
                                                            </p>
                                                        )}
                                                        <p className="mt-1 text-[11px] leading-5 text-slate-600">
                                                            {dano.descripcion}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {objetos.length > 0 && (
                                            <div className="space-y-2">
                                                <h4 className="text-[12px] font-bold text-orange-700">
                                                    Objetos ajenos
                                                </h4>
                                                {objetos.map((objeto, index) => (
                                                    <div
                                                        key={index}
                                                        className="rounded-lg border-l-2 border-orange-500 bg-orange-50/60 px-3 py-2"
                                                    >
                                                        <p className="text-[12px] font-semibold text-slate-800">
                                                            {objeto.objeto || "Objeto detectado"}
                                                        </p>
                                                        {objeto.ubicacion && (
                                                            <p className="mt-0.5 text-[11px] text-orange-700">
                                                                {objeto.ubicacion}
                                                            </p>
                                                        )}
                                                        <p className="mt-1 text-[11px] leading-5 text-slate-600">
                                                            {objeto.descripcion}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {danos.length === 0 && objetos.length === 0 && (
                                            <div className="rounded-xl bg-slate-50 px-3 py-3 text-[12px] text-slate-600">
                                                No se identificaron incidencias visibles en esta fotografía.
                                            </div>
                                        )}

                                        {item.imagen_url && (
                                            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                                                <button
                                                    type="button"
                                                    onClick={() => onVisualizar({
                                                        url: item.imagen_url,
                                                        nombre_original: `Inspección IA - ${nombreFoto}`,
                                                        tipo_mime: "image/png",
                                                    })}
                                                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#131E5C]/15 px-3 py-2.5 text-[12px] font-semibold text-[#131E5C] hover:bg-slate-50"
                                                >
                                                    <Eye className="h-4 w-4" />
                                                    Visualizar
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => descargarImagenIA(item)}
                                                    disabled={!draft?.id || !item?.id}
                                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#131E5C] px-3 py-2.5 text-[12px] font-semibold text-white hover:bg-[#202F7E] disabled:opacity-50"
                                                >
                                                    <Download className="h-4 w-4" />
                                                    Descargar
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}