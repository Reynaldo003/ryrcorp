// src/pages/GestionNegocio/Valuaciones.jsx
import { useState, useMemo, useEffect, useRef } from "react";
import {
    CheckCircle2,
    Plus,
    Check,
    ChevronDown,
    FileDown,
    UserCheck,
    ChevronRight,
    CalendarDays,
    CalendarCheck,
    Clock,
    Footprints,
    RefreshCw,
    BarChart3,
    Car,
    MessageSquare,
    DollarSign,
    Award,
    BadgeCheck,
    Layers,
    FileText,
    PieChart as PieChartIcon
} from "lucide-react";

import { Pie } from "@ant-design/plots";
import { apiAvaluos } from "../../lib/apiAvaluos";

// RECURSOS VISUALES E IMÁGENES DEDICADAS A VALUACIONES / AVALÚOS
const IMAGEN_VALUACIONES = "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=800&q=80";
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=800&q=80";

const MESES = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const AGENCIAS = ["VW Cordoba", "VW Orizaba", "VW Poza Rica", "VW Tuxpan", "VW Tuxtepec"];

// PALETA DE COLORES VOLKSWAGEN
const PALETA_VW = [
    "#001E50", // VW Navy
    "#1677FF", // VW Electric Blue
    "#0EA5E9", // Sky Blue
    "#38BDF8", // Light Blue
    "#6366F1", // Indigo
    "#14B8A6", // Teal
    "#F59E0B", // Amber
    "#10B981"  // Emerald
];

function formatearNombreCorto(str) {
    if (!str || str === "—") return "—";
    const partes = String(str).trim().split(/\s+/);
    if (partes.length === 0) return "—";
    if (partes.length === 1) return partes[0];
    const primerNombre = partes[0];
    const inicialApellido = partes[1].charAt(0).toUpperCase();
    return `${primerNombre} ${inicialApellido}.`;
}

// Unifica variantes de escritura del mismo asesor para evitar duplicados.
// No elimina ni reordena nombres: solo normaliza acentos, mayúsculas,
// espacios y signos de puntuación para comparar registros.
function claveNombreAsesor(nombre) {
    return String(nombre ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, " ")
        .trim()
        .replace(/\s+/g, " ");
}

function extraerValor(item, ...keys) {
    if (!item) return null;
    for (const key of keys) {
        const val = item[key];
        if (val !== undefined && val !== null && String(val).trim() !== "") {
            if (typeof val === "object") {
                return val.nombre || val.descripcion || val.titulo || val.name || JSON.stringify(val);
            }
            return String(val).trim();
        }
    }
    return null;
}

function numeroMonetario(valor) {
    const numero = Number(String(valor ?? 0).replace(/[$,\s]/g, ""));
    return Number.isFinite(numero) ? numero : 0;
}

function dineroMonetario(valor) {
    return `$${numeroMonetario(valor).toLocaleString("es-MX", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

// NORMALIZACIÓN DE ATRIBUTOS DESDE apiAvaluos
function normalizarAvaluos(lista) {
    if (!Array.isArray(lista)) return [];
    return lista.map((item) => {
        const agenciaOriginal = String(item?.agencia || item?.dealer || "").trim();
        const lowerAgencia = agenciaOriginal.toLowerCase();

        let agenciaFinal = agenciaOriginal;
        if (lowerAgencia.includes("cordoba") || lowerAgencia.includes("córdoba")) {
            agenciaFinal = "VW Cordoba";
        } else if (lowerAgencia.includes("orizaba")) {
            agenciaFinal = "VW Orizaba";
        }

        const fechaRaw = extraerValor(item, "fecha_hora_cita", "fecha", "creado_en", "fecha_creacion", "fecha_avaluo");
        const asesorNombre = extraerValor(item, "asesor_ventas", "asesor", "valuador", "valuador_nombre") || "Sin asignar";
        const etapaProceso = extraerValor(item, "etapa_proceso", "etapa", "estatus", "status") || "En Proceso";
        const tipoToma = extraerValor(item, "tipo_toma", "origen_toma", "motivo_ingreso") || "Toma a Cuenta";
        // El serializer de AvaluoUsado expone la marca como marca_auto.
        // Se conservan alias anteriores por compatibilidad con respuestas antiguas.
        const marcaAuto = (extraerValor(item, "marca_auto", "marca", "marca_vehiculo", "auto_marca") || "SIN MARCA").trim().toLocaleUpperCase("es-MX");
        const modeloAuto = extraerValor(item, "modelo", "modelo_vehiculo", "auto_modelo") || "No especificado";
        const modeloInteres = [
            marcaAuto !== "SIN MARCA" ? marcaAuto : "",
            modeloAuto !== "No especificado" ? modeloAuto : "",
        ].filter(Boolean).join(" ") || "No especificado";

        const ofertaEcon = extraerValor(item, "oferta_economica", "monto_oferta", "oferta") || 0;
        const valuacionMonto = extraerValor(item, "monto_avaluo", "valuacion", "valor_avaluo", "precio_avaluo") || 0;

        return {
            ...item,
            agencia: agenciaFinal,
            fecha_hora_cita: fechaRaw,
            nombre: extraerValor(item, "nombre_prospecto", "nombre", "cliente_nombre", "cliente") || "—",
            asesor_ventas: asesorNombre,
            tipo_venta: item?.tipo_venta || "Usados",
            etapa_proceso: etapaProceso,
            tipo_toma: tipoToma,
            marca: marcaAuto,
            modelo_interes: modeloInteres,
            oferta_economica: ofertaEcon,
            valuacion_monto: valuacionMonto,
            comentarios: extraerValor(item, "comentarios", "observaciones", "notas") || "—"
        };
    });
}

export default function Valuaciones() {
    const hoy = new Date();
    const añoActual = hoy.getFullYear();
    const mesActual = hoy.getMonth();
    const años = useMemo(() => Array.from({ length: 5 }, (_, i) => añoActual - i), [añoActual]);

    // FILTROS
    const [añoSel, setAñoSel] = useState(añoActual);
    const [mesSel, setMesSel] = useState(mesActual);
    const [agenciaSel, setAgenciaSel] = useState(null);
    const [marcaSel, setMarcaSel] = useState("");

    // El tablero recibe métricas agregadas; los detalles se consultan al desplegar un asesor.
    const [resumenAPI, setResumenAPI] = useState(null);
    const [loading, setLoading] = useState(true);
    const [exportando, setExportando] = useState(false);
    const [error, setError] = useState("");
    const [refreshToken, setRefreshToken] = useState(0);
    const [asesorExpandido, setAsesorExpandido] = useState(null);
    const [detallesAsesor, setDetallesAsesor] = useState({});
    const [cargandoDetalle, setCargandoDetalle] = useState({});
    const filtrosActualesRef = useRef(null);

    const filtrosAPI = useMemo(() => {
        const mesInicio = mesSel === null ? 0 : mesSel;
        const mesFin = mesSel === null ? 11 : mesSel;
        const fechaDesde = new Date(añoSel, mesInicio, 1);
        const fechaHasta = new Date(añoSel, mesFin + 1, 0);
        const isoLocal = (fecha) => {
            const yyyy = fecha.getFullYear();
            const mm = String(fecha.getMonth() + 1).padStart(2, "0");
            const dd = String(fecha.getDate()).padStart(2, "0");
            return `${yyyy}-${mm}-${dd}`;
        };

        return {
            desde: isoLocal(fechaDesde),
            hasta: isoLocal(fechaHasta),
            ...(agenciaSel ? { agencia: agenciaSel } : {}),
            ...(marcaSel ? { marca: marcaSel } : {}),
        };
    }, [añoSel, mesSel, agenciaSel, marcaSel]);

    useEffect(() => {
        filtrosActualesRef.current = `${JSON.stringify(filtrosAPI)}|${refreshToken}`;
    }, [filtrosAPI, refreshToken]);

    useEffect(() => {
        let vigente = true;
        setLoading(true);
        setError("");

        apiAvaluos.dashboard(filtrosAPI)
            .then((data) => {
                if (vigente) setResumenAPI(data || null);
            })
            .catch((err) => {
                console.error("Error al obtener resumen de avalúos:", err);
                if (vigente) {
                    setResumenAPI(null);
                    setError("No fue posible consultar la información de Valuaciones del servidor.");
                }
            })
            .finally(() => {
                if (vigente) setLoading(false);
            });

        return () => { vigente = false; };
    }, [filtrosAPI, refreshToken]);

    useEffect(() => {
        setAsesorExpandido(null);
        setDetallesAsesor({});
        setCargandoDetalle({});
    }, [filtrosAPI, refreshToken]);

    const cargarAPI = () => setRefreshToken((actual) => actual + 1);

    const alternarAsesor = async (item) => {
        const clave = item.clave;
        if (asesorExpandido === clave) {
            setAsesorExpandido(null);
            return;
        }

        setAsesorExpandido(clave);
        if (Object.prototype.hasOwnProperty.call(detallesAsesor, clave) || cargandoDetalle[clave]) return;

        const contextoSolicitud = `${JSON.stringify(filtrosAPI)}|${refreshToken}`;
        setCargandoDetalle((actual) => ({ ...actual, [clave]: true }));
        try {
            const lista = await apiAvaluos.listAll({
                ...filtrosAPI,
                dashboard: 1,
                asesores: item.variantes.join("|"),
            });
            if (filtrosActualesRef.current === contextoSolicitud) {
                setDetallesAsesor((actual) => ({
                    ...actual,
                    [clave]: normalizarAvaluos(lista),
                }));
            }
        } catch (err) {
            console.error("Error al cargar detalle del asesor:", err);
            if (filtrosActualesRef.current === contextoSolicitud) {
                setError(`No fue posible cargar las valuaciones de ${item.nombre}.`);
                setDetallesAsesor((actual) => ({ ...actual, [clave]: [] }));
            }
        } finally {
            if (filtrosActualesRef.current === contextoSolicitud) {
                setCargandoDetalle((actual) => ({ ...actual, [clave]: false }));
            }
        }
    };

    const exportarAExcel = async () => {
        setExportando(true);
        try {
            // La exportación completa se solicita solo cuando el usuario la necesita.
            const lista = normalizarAvaluos(await apiAvaluos.listAll({ ...filtrosAPI, dashboard: 1 }));
            if (lista.length === 0) return;

            const headers = [
                "Fecha / Hora Cita", "Agencia", "Prospecto", "Teléfono",
                "Tipo Venta", "Asesor de Ventas", "Etapa de Proceso", "Tipo de Toma",
                "Marca / Auto", "Oferta Económica", "Valuación en Sí", "Comentarios"
            ];

            const filas = lista.map((row) => [
                row.fecha_hora_cita ? new Date(row.fecha_hora_cita).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }) : "—",
                row.agencia || "—",
                formatearNombreCorto(row.nombre),
                row.telefono || "—",
                row.tipo_venta || "Usados",
                row.asesor_ventas || "—",
                row.etapa_proceso || "—",
                row.tipo_toma || "—",
                row.modelo_interes || "—",
                row.oferta_economica && numeroMonetario(row.oferta_economica) !== 0 ? dineroMonetario(row.oferta_economica) : "—",
                row.valuacion_monto ? dineroMonetario(row.valuacion_monto) : "—",
                (row.comentarios || "—").replace(/"/g, '""')
            ]);

            const csvContent = "\uFEFF" + [headers.join(","), ...filas.map((fila) => fila.map((valor) => `"${valor}"`).join(","))].join("\n");
            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = `Reporte_Valuaciones_${agenciaSel || "Todas"}_${marcaSel || "Todas_las_marcas"}_${añoSel}.csv`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error("Error al exportar valuaciones:", err);
            setError("No fue posible exportar las valuaciones del periodo.");
        } finally {
            setExportando(false);
        }
    };

    // Métricas compactas calculadas por el backend para el periodo y filtros activos.
    const métricas = useMemo(() => {
        const resumen = resumenAPI || {};
        const totalAvaluos = Number(resumen.total || 0);
        // La oferta económica ya incluye IVA: separamos el subtotal sin volver a gravar el total.
        const totalConIva = numeroMonetario(resumen.oferta_total);
        const subtotalAvaluos = Math.round((totalConIva / 1.16) * 100) / 100;
        const conteoCerrados = (resumen.etapas || []).reduce((total, etapa) =>
            /cerrad|concluid|aceptad|finaliz/i.test(etapa.nombre || "")
                ? total + Number(etapa.total || 0)
                : total,
            0
        );

        const asesoresAgrupados = new Map();
        (resumen.asesores || []).forEach((registro) => {
            const nombreOriginal = String(registro.nombre || "Sin asignar").trim() || "Sin asignar";
            const clave = claveNombreAsesor(nombreOriginal) || "SIN ASIGNAR";
            if (!asesoresAgrupados.has(clave)) {
                asesoresAgrupados.set(clave, {
                    clave,
                    total: 0,
                    ofertaTotalCentavos: 0,
                    variantes: [],
                    variantesConteo: {},
                });
            }
            const grupo = asesoresAgrupados.get(clave);
            grupo.total += Number(registro.total || 0);
            grupo.ofertaTotalCentavos += Math.round(numeroMonetario(registro.oferta_total) * 100);
            grupo.variantes.push(nombreOriginal);
            grupo.variantesConteo[nombreOriginal] = (grupo.variantesConteo[nombreOriginal] || 0) + Number(registro.total || 0);
        });

        const asesoresList = [...asesoresAgrupados.values()]
            .map((grupo) => ({
                ...grupo,
                ofertaTotal: grupo.ofertaTotalCentavos / 100,
                nombre: Object.entries(grupo.variantesConteo)
                    .sort((a, b) => b[1] - a[1])[0]?.[0] || "Sin asignar",
                variantes: [...new Set(grupo.variantes)],
            }))
            .sort((a, b) => b.total - a.total);

        const convertirAgrupacion = (registros) => (registros || [])
            .map((registro) => ({ type: registro.nombre || "Sin especificar", value: Number(registro.total || 0) }))
            .sort((a, b) => b.value - a.value);
        const marcasAgrupadas = new Map();
        (resumen.marcas || []).forEach((registro) => {
            const nombre = String(registro.nombre || "SIN MARCA").trim().toLocaleUpperCase("es-MX");
            marcasAgrupadas.set(nombre, (marcasAgrupadas.get(nombre) || 0) + Number(registro.total || 0));
        });
        const dataMarcas = [...marcasAgrupadas.entries()]
            .map(([type, value]) => ({ type, value }))
            .sort((a, b) => b.value - a.value);

        const itemsComportamiento = [];
        if (mesSel !== null) {
            const diasEnMes = new Date(añoSel, mesSel + 1, 0).getDate();
            for (let dia = 1; dia <= diasEnMes; dia++) {
                itemsComportamiento.push({
                    idKey: `dia_${dia}`,
                    etiqueta: `${dia}`,
                    subetiqueta: MESES[mesSel].substring(0, 3),
                    total: 0,
                });
            }
        } else {
            for (let mes = 0; mes < 12; mes++) {
                const diasEnMes = new Date(añoSel, mes + 1, 0).getDate();
                for (let dia = 1; dia <= diasEnMes; dia++) {
                    itemsComportamiento.push({
                        idKey: `dia_${mes}_${dia}`,
                        etiqueta: `${dia}`,
                        subetiqueta: MESES[mes].substring(0, 3),
                        total: 0,
                    });
                }
            }
        }

        (resumen.diario || []).forEach((registro) => {
            const mes = Number(registro.mes) - 1;
            const dia = Number(registro.dia);
            let indice = -1;
            if (mesSel === null) {
                let diasAntes = 0;
                for (let mesAnterior = 0; mesAnterior < mes; mesAnterior++) {
                    diasAntes += new Date(añoSel, mesAnterior + 1, 0).getDate();
                }
                indice = diasAntes + dia - 1;
            } else if (mes === mesSel) {
                indice = dia - 1;
            }
            if (indice >= 0 && itemsComportamiento[indice]) {
                itemsComportamiento[indice].total = Number(registro.total || 0);
            }
        });

        const diasPeriodo = itemsComportamiento.length || 1;
        const promedioDiario = (totalAvaluos / diasPeriodo).toFixed(1);

        return {
            totalAvaluos,
            conteoCerrados,
            promedioDiario,
            subtotalAvaluos,
            totalAvaluosConIva: totalConIva,
            asesoresList,
            maxAvaluosAsesor: Math.max(...asesoresList.map((asesor) => asesor.total), 1),
            itemsComportamiento,
            maxComportamientoTotal: Math.max(...itemsComportamiento.map((dia) => dia.total), 1),
            nombreMesEvaluado: mesSel !== null ? MESES[mesSel] : "Todo el año",
            dataEtapas: convertirAgrupacion(resumen.etapas),
            dataTiposToma: convertirAgrupacion(resumen.tipos_toma),
            dataMarcas,
        };
    }, [resumenAPI, mesSel, añoSel]);

    const avaluosDelAsesorExpandido = asesorExpandido
        ? (detallesAsesor[asesorExpandido] || [])
        : [];
    const detalleExpandidoCargando = asesorExpandido
        ? Boolean(cargandoDetalle[asesorExpandido])
        : false;

    return (
        <div className="w-full bg-white text-[#1E293B] font-vw-text font-light p-3 md:p-5 space-y-5">

            {/* FILTROS DE AGENCIA */}
            <div className="w-full py-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setAgenciaSel(null)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-vw-head font-bold transition-all duration-150 cursor-pointer ${!agenciaSel
                            ? "bg-[#001E50] text-white ring-2 ring-[#001E50]"
                            : "bg-white text-[#001E50] border border-slate-200 hover:bg-slate-50"
                            }`}
                    >
                        <span>Todas las agencias</span>
                    </button>

                    {AGENCIAS.map((agencia) => {
                        const active = agenciaSel === agencia;
                        return (
                            <button
                                key={agencia}
                                type="button"
                                onClick={() => setAgenciaSel(active ? null : agencia)}
                                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-vw-head font-bold transition-all duration-150 cursor-pointer ${active
                                    ? "bg-[#001E50] text-white ring-2 ring-[#001E50]"
                                    : "bg-white text-[#001E50] border border-slate-200 hover:bg-slate-50"
                                    }`}
                            >
                                <span>{agencia}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* FILTRO DE MARCA */}
            <div className="w-full py-1 bg-slate-50 rounded-xl p-2 border border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center gap-2">
                <label htmlFor="filtro-marca-valuaciones" className="flex items-center gap-1.5 text-[#001E50] text-xs font-vw-head font-bold px-2 shrink-0">
                    <Car className="h-3.5 w-3.5 text-[#1677FF]" />
                    <span>Marca:</span>
                </label>
                <select
                    id="filtro-marca-valuaciones"
                    value={marcaSel}
                    onChange={(e) => setMarcaSel(e.target.value)}
                    className="w-full sm:w-auto min-w-[220px] appearance-none bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-vw-head font-bold text-[#001E50] focus:outline-none focus:ring-2 focus:ring-blue-200 cursor-pointer"
                >
                    <option value="">Todas las marcas</option>
                    {[...new Set((resumenAPI?.marcas_disponibles || []).map((marca) => String(marca || "").trim().toLocaleUpperCase("es-MX")).filter(Boolean))]
                        .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }))
                        .map((marca) => <option key={marca} value={marca}>{marca}</option>)}
                </select>
            </div>

            {/* FILTROS DE AÑO Y MESES */}
            <div className="bg-white rounded-xl p-2.5 border border-slate-200 flex flex-col md:flex-row items-center gap-3">
                <div className="relative inline-block shrink-0">
                    <select
                        value={añoSel}
                        onChange={(e) => setAñoSel(Number(e.target.value))}
                        className="appearance-none bg-white border border-slate-300 rounded-lg px-3 py-1.5 pr-7 text-xs font-vw-head font-bold text-[#001E50] focus:outline-none cursor-pointer"
                    >
                        {años.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="flex gap-1.5 overflow-x-auto w-full pb-1 md:pb-0 scrollbar-thin">
                    <button
                        type="button"
                        onClick={() => setMesSel(null)}
                        className={`inline-flex items-center gap-1 shrink-0 rounded-lg px-3 py-1.5 text-xs transition-all ${mesSel === null
                            ? "bg-[#001E50] text-white font-vw-head font-bold"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 font-vw-head font-bold"
                            }`}
                    >
                        {mesSel === null ? <Check className="h-3 w-3 text-white" /> : <Plus className="h-3 w-3 text-slate-400" />}
                        <span>Todo el año</span>
                    </button>

                    {MESES.map((mes, index) => {
                        const futuro = añoSel === añoActual && index > mesActual;
                        const active = mesSel === index;

                        return (
                            <button
                                key={mes}
                                type="button"
                                disabled={futuro}
                                onClick={() => setMesSel(active ? null : index)}
                                className={`inline-flex items-center gap-1 shrink-0 rounded-lg px-2.5 py-1.5 text-xs transition-all ${active
                                    ? "bg-[#001E50] text-white font-vw-head font-bold"
                                    : futuro
                                        ? "border border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed font-vw-head font-bold"
                                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 font-vw-head font-bold"
                                    }`}
                            >
                                {active ? <Check className="h-3 w-3 text-white" /> : <Plus className="h-3 w-3 text-slate-400" />}
                                <span>{mes.toLowerCase()}</span>
                            </button>
                        );
                    })}
                </div>

                <button
                    onClick={cargarAPI}
                    className="p-1.5 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 text-[#001E50] transition shrink-0 ml-auto"
                    title="Recargar"
                >
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                </button>
            </div>

            {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 font-vw-text">
                    {error}
                </div>
            )}

            {/* ========================================================================================= */}
            {/* HERO HERO: CONSOLIDADO GENERAL + GRÁFICA DE ETAPA PROCESO vs DESGLOSE POR ASESOR          */}
            {/* ========================================================================================= */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">

                {/* CONSOLIDADO GENERAL CON GRÁFICA DE PASTEL (ETAPA DE PROCESO): col-span-5 */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between shadow-sm p-3.5 space-y-3">

                    {/* ENCABEZADO CON MARCO Y BADGE "CERRADO" */}
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-vw-head font-bold text-[#1677FF] uppercase tracking-wider">
                                VALUACIONES / AVALÚOS
                            </span>
                            <span className="bg-blue-50 text-[#1677FF] text-[9px] font-vw-head font-bold px-2 py-0.5 rounded border border-blue-200">
                                Seminuevos
                            </span>
                        </div>

                        <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full px-2.5 py-0.5 text-xs font-vw-head font-bold">
                            <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Cerrado: {métricas.conteoCerrados}</span>
                        </div>
                    </div>

                    {/* REGISTRO GENERAL KPI DE VALUACIONES */}
                    <div className="grid grid-cols-2 gap-3 items-center bg-[#F8FAFC] p-3 rounded-xl border border-slate-100">
                        <div className="text-left">
                            <div className="text-[10px] font-vw-head font-bold text-slate-400 uppercase tracking-widest">
                                Total Valuaciones
                            </div>
                            <div className="text-4xl font-vw-head font-extrabold text-[#001E50] leading-none mt-1">
                                {loading ? "..." : métricas.totalAvaluos}
                            </div>
                        </div>

                        <div className="text-right border-l border-slate-200 pl-3">
                            <div className="text-[10px] font-vw-head font-bold text-slate-400 uppercase tracking-widest">
                                Promedio Diario
                            </div>
                            <div className="text-2xl font-vw-head font-bold text-[#001E50] leading-none mt-1">
                                {métricas.promedioDiario} <span className="text-[10px] font-normal text-slate-400">val/día</span>
                            </div>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] p-3 rounded-xl border border-slate-100">
                        <div>
                            <div className="text-[10px] font-vw-head font-bold text-slate-400 uppercase tracking-widest">
                                Subtotal (sin IVA)
                            </div>
                            <div className="text-xl font-vw-head font-extrabold text-[#001E50] leading-none mt-1">
                                {loading ? "..." : dineroMonetario(métricas.subtotalAvaluos)}
                            </div>
                        </div>
                        <div className="text-right border-l border-slate-200 pl-3">
                            <div className="text-[10px] font-vw-head font-bold text-slate-400 uppercase tracking-widest">
                                Total con IVA
                            </div>
                            <div className="text-xl font-vw-head font-extrabold text-[#DC2626] leading-none mt-1">
                                {loading ? "..." : dineroMonetario(métricas.totalAvaluosConIva)}
                            </div>
                            <div className="text-[9px] text-slate-400 mt-1">IVA incluido en oferta económica</div>
                        </div>
                    </div>

                    {/* GRÁFICO DE PASTEL DE ETAPA DE PROCESO (ETIQUETAS IZQ. + CÍRCULO DER. EN TODO LO ALTO) */}
                    <div className="flex-1 flex flex-col justify-between pt-1">
                        <div className="flex items-center justify-between text-[11px] font-vw-head font-bold text-[#001E50] border-b border-slate-100 pb-1 mb-2">
                            <span className="flex items-center gap-1">
                                <Layers className="h-3.5 w-3.5 text-[#1677FF]" />
                                Desglose por Etapa de Proceso
                            </span>
                            <span className="text-slate-400 text-[10px]">{métricas.dataEtapas.length} Etapas</span>
                        </div>

                        {/* CONTENEDOR SPLIT: LEYENDA IZQUIERDA Y PASTEL DERECHO */}
                        <div className="bg-[#F8FAFC] rounded-xl border border-slate-100 p-2.5 flex flex-col md:flex-row items-center gap-3 min-h-[180px] flex-1">
                            {/* LADO IZQUIERDO: ETIQUETAS Y LEYENDAS */}
                            <div className="w-full md:w-1/2 flex flex-col justify-center space-y-1.5 max-h-[180px] overflow-y-auto scrollbar-thin pr-1">
                                {métricas.dataEtapas.map((item, index) => {
                                    const color = PALETA_VW[index % PALETA_VW.length];
                                    const pct = métricas.totalAvaluos > 0 ? ((item.value / métricas.totalAvaluos) * 100).toFixed(1) : "0.0";
                                    return (
                                        <div key={item.type} className="flex items-center justify-between text-xs py-0.5 border-b border-slate-100 last:border-0">
                                            <div className="flex items-center gap-1.5 truncate pr-1">
                                                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                                <span className="font-vw-head font-bold text-[#001E50] text-[11px] truncate" title={item.type}>
                                                    {item.type}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <span className="font-vw-head font-bold text-slate-700 text-[10px]">{item.value} u.</span>
                                                <span className="bg-slate-100 text-slate-600 font-vw-head font-bold text-[8px] px-1 py-0.5 rounded text-right min-w-[36px]">
                                                    {pct}%
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* LADO DERECHO: CÍRCULO EN TODO LO ALTO */}
                            <div className="w-full md:w-1/2 h-[170px] flex items-center justify-center">
                                <HeroPieChart
                                    data={métricas.dataEtapas}
                                    total={métricas.totalAvaluos}
                                />
                            </div>
                        </div>
                    </div>

                </div>

                {/* DESGLOSE POR ASESOR COMERCIAL: col-span-7 */}
                <div className="lg:col-span-7 bg-[#F8FAFC] rounded-2xl border border-slate-200 p-3.5 md:p-4 gap-3 flex flex-col shadow-sm min-w-0 min-h-[340px] overflow-hidden">

                    <div className="flex items-center justify-between border-b border-slate-200/60 pb-2 shrink-0">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50] text-white px-3.5 py-1 text-xs font-vw-head font-bold">
                            <UserCheck className="h-3.5 w-3.5 text-white shrink-0" />
                            <span>Desglose por Asesor Comercial</span>
                        </div>

                        <button
                            type="button"
                            onClick={exportarAExcel}
                            disabled={exportando}
                            className="inline-flex items-center gap-1 rounded-full bg-white text-[#001E50] border border-slate-200 px-3 py-1 font-vw-head font-bold text-[10px] hover:bg-[#001E50] hover:text-white transition-all cursor-pointer shadow-sm"
                        >
                            <FileDown className="h-3 w-3" />
                            <span>{exportando ? "Preparando..." : "Exportar Excel"}</span>
                        </button>
                    </div>

                    {/* La lista absoluta no participa en el cálculo de altura del Grid. */}
                    <div className="relative flex-1 min-h-[260px] lg:min-h-0">
                        <div className="absolute inset-0 space-y-1.5 overflow-y-auto overscroll-contain scrollbar-thin pr-1 flex flex-col" style={{ scrollbarGutter: "stable" }}>
                        {métricas.asesoresList.length === 0 ? (
                            <div className="flex h-[150px] items-center justify-center text-xs text-slate-400 italic bg-white rounded-xl border border-slate-200">
                                Sin datos de asesores registrados en el periodo seleccionado
                            </div>
                        ) : (
                            métricas.asesoresList.map((item, idx) => {
                                const isTop = idx === 0;
                                const isExpanded = asesorExpandido === item.clave;
                                const pctWidth = (item.total / métricas.maxAvaluosAsesor) * 100;

                                return (
                                    <div
                                        key={item.nombre}
                                        className="bg-white rounded-xl border border-slate-200/80 overflow-hidden transition-all duration-150 shrink-0"
                                    >
                                        <div
                                            onClick={() => alternarAsesor(item)}
                                            className="px-3 py-2 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer text-xs"
                                        >
                                            <div className="flex items-center gap-2.5 w-48 shrink-0">
                                                <div className={`h-6 w-6 rounded-md flex items-center justify-center font-vw-head font-bold text-[10px] shrink-0 ${isTop ? "bg-[#001E50] text-white" : "bg-slate-100 text-slate-600"}`}>
                                                    VW{idx + 1}
                                                </div>

                                                <span className="font-vw-head font-bold text-[#001E50] text-xs truncate" title={item.nombre}>
                                                    {item.nombre}
                                                </span>
                                            </div>

                                            <div className="text-[11px] text-slate-700 font-vw-head font-bold shrink-0 min-w-[85px]">
                                                {item.total} valuaciones
                                            </div>

                                            <div className="flex-1 mx-2">
                                                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden relative">
                                                    <div
                                                        className="bg-[#001E50] h-full rounded-full transition-all duration-500"
                                                        style={{ width: `${Math.min(100, Math.max(4, pctWidth))}%` }}
                                                    />
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1 shrink-0">
                                                <div className={`h-5 w-5 rounded-full flex items-center justify-center transition-all ${isExpanded ? "bg-[#001E50] text-white" : "bg-slate-100 text-slate-400"}`}>
                                                    <ChevronRight className={`h-3 w-3 transition-transform duration-200 ${isExpanded ? "rotate-90" : ""}`} />
                                                </div>
                                            </div>
                                        </div>

                                        {/* TABLA DESPLEGABLE DE ASESOR: CON ETAPA, OFERTA ECONÓMICA Y VALUACIÓN EN SÍ */}
                                        {isExpanded && (
                                            <div className="bg-[#F8FAFC] border-t border-slate-200 p-2.5 space-y-2">
                                                <div className="flex items-center justify-between text-[10px] text-slate-500 font-bold px-1">
                                                    <span>Valuaciones registradas de {formatearNombreCorto(item.nombre)} ({item.total})</span>
                                                </div>

                                                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-xs">
                                                    <table className="w-full text-left text-[10px]">
                                                        <thead className="bg-[#F1F5F9] text-[#001E50] font-vw-head font-bold border-b border-slate-200">
                                                            <tr>
                                                                <th className="px-2.5 py-1.5 whitespace-nowrap">Fecha / Hora</th>
                                                                <th className="px-2.5 py-1.5 whitespace-nowrap">Prospecto</th>
                                                                <th className="px-2.5 py-1.5 whitespace-nowrap">Marca / Auto</th>
                                                                <th className="px-2.5 py-1.5 whitespace-nowrap">Etapa de Proceso</th>
                                                                <th className="px-2.5 py-1.5 whitespace-nowrap text-right">Oferta Económica</th>
                                                                <th className="px-2.5 py-1.5 whitespace-nowrap text-right">Valuación en Sí</th>
                                                                <th className="px-2.5 py-1.5 whitespace-nowrap min-w-[140px]">Comentarios</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100 font-vw-text text-slate-700">
                                                            {detalleExpandidoCargando ? (
                                                                <tr>
                                                                    <td colSpan={7} className="px-2.5 py-3 text-center text-slate-400 italic">
                                                                        Cargando valuaciones del asesor...
                                                                    </td>
                                                                </tr>
                                                            ) : avaluosDelAsesorExpandido.length === 0 ? (
                                                                <tr>
                                                                    <td colSpan={7} className="px-2.5 py-2 text-center text-slate-400 italic">
                                                                        Sin valuaciones registradas
                                                                    </td>
                                                                </tr>
                                                            ) : (
                                                                avaluosDelAsesorExpandido.map((row, cIdx) => (
                                                                    <tr key={row.id || row.id_avaluo || cIdx} className="hover:bg-[#F8FAFC] transition-colors">
                                                                        <td className="px-2.5 py-1.5 whitespace-nowrap text-slate-800">
                                                                            {row.fecha_hora_cita ? new Date(row.fecha_hora_cita).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }) : "—"}
                                                                        </td>
                                                                        <td className="px-2.5 py-1.5 whitespace-nowrap font-vw-head font-bold text-[#001E50]">
                                                                            {formatearNombreCorto(row?.nombre)}
                                                                        </td>
                                                                        <td className="px-2.5 py-1.5 whitespace-nowrap font-vw-head font-bold text-slate-700">
                                                                            {row.modelo_interes || "—"}
                                                                        </td>
                                                                        <td className="px-2.5 py-1.5 whitespace-nowrap">
                                                                            <span className={`inline-block rounded px-2 py-0.5 text-[8px] font-vw-head font-bold ${/cerrad|concluid|aceptad/i.test(row.etapa_proceso) ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-blue-50 text-[#1677FF] border border-blue-200"}`}>
                                                                                {row.etapa_proceso || "En Proceso"}
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-2.5 py-1.5 whitespace-nowrap text-right font-bold text-amber-700">
                                                                            {row.oferta_economica && numeroMonetario(row.oferta_economica) !== 0 ? dineroMonetario(row.oferta_economica) : "—"}
                                                                        </td>
                                                                        <td className="px-2.5 py-1.5 whitespace-nowrap text-right font-bold text-[#001E50]">
                                                                            {row.valuacion_monto ? `$${Number(row.valuacion_monto).toLocaleString()}` : "—"}
                                                                        </td>
                                                                        <td className="px-2.5 py-1.5 text-slate-600 max-w-[200px] truncate" title={row.comentarios}>
                                                                            <div className="flex items-center gap-1">
                                                                                <MessageSquare className="h-2.5 w-2.5 text-slate-400 shrink-0" />
                                                                                <span className="truncate">{row.comentarios}</span>
                                                                            </div>
                                                                        </td>
                                                                    </tr>
                                                                ))
                                                            )}
                                                        </tbody>
                                                        <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-vw-head font-bold text-[#001E50]">
                                                            <tr>
                                                                <td colSpan={4} className="px-2.5 py-2 text-right">Total de oferta económica del asesor</td>
                                                                <td className="px-2.5 py-2 text-right text-amber-700">{dineroMonetario(item.ofertaTotal)}</td>
                                                                <td colSpan={2} className="px-2.5 py-2"></td>
                                                            </tr>
                                                        </tfoot>
                                                    </table>
                                                </div>
                                            </div>
                                        )}

                                    </div>
                                );
                            })
                        )}
                        </div>
                    </div>

                </div>

            </div>

            {/* COMPORTAMIENTO TEMPORAL DIARIO */}
            <div className="w-full bg-[#F8FAFC] rounded-2xl border border-slate-200 p-3.5 md:p-4 space-y-3">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2.5 border-b border-slate-200/60 pb-2.5">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#001E50] text-white px-4 py-1.5 text-xs md:text-sm font-vw-head font-bold">
                        <CalendarDays className="h-4 w-4 text-white shrink-0" />
                        <span>Comportamiento Diario de Valuaciones - {métricas.nombreMesEvaluado}</span>
                    </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200/80 p-2.5 pt-8">
                    <div
                        className="grid gap-1.5 items-end min-h-[150px] overflow-x-auto pb-1 scrollbar-thin"
                        style={{ gridTemplateColumns: `repeat(${métricas.itemsComportamiento.length}, minmax(22px, 1fr))` }}
                    >
                        {métricas.itemsComportamiento.map((item) => {
                            const tieneVisitas = item.total > 0;
                            const pctAlturaTotal = tieneVisitas ? Math.max(15, (item.total / métricas.maxComportamientoTotal) * 100) : 5;

                            return (
                                <div
                                    key={item.idKey}
                                    className="flex flex-col items-center gap-1 group relative rounded p-1 transition-all hover:bg-slate-50"
                                >
                                    <span className="text-[10px] font-vw-head font-bold text-[#001E50]">
                                        {item.total > 0 ? item.total : ""}
                                    </span>

                                    <div className="w-full flex items-end justify-center h-[120px] relative">
                                        <div
                                            className="w-full max-w-[18px] bg-[#001E50] rounded-t-md transition-all duration-500 mx-auto group-hover:bg-[#1677FF]"
                                            style={{ height: `${pctAlturaTotal}%` }}
                                        />
                                    </div>

                                    <span className="text-[10px] font-vw-head font-bold text-slate-600 leading-none mt-1">
                                        {item.etiqueta}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* ========================================================================================= */}
            {/* BLOQUE DE GRÁFICAS: TIPO DE TOMA Y AVALÚOS POR MARCA                                      */}
            {/* ========================================================================================= */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                {/* 1. GRÁFICO DE PASTEL: TIPO DE TOMA */}
                <VWPieCard
                    title="Tipo de Toma de Vehículo"
                    icon={PieChartIcon}
                    data={métricas.dataTiposToma}
                    total={métricas.totalAvaluos}
                />

                {/* 2. GRÁFICO DE BARRAS: AVALÚOS POR MARCA */}
                <VWBarCard
                    title="Avalúos por Marca de Vehículo"
                    icon={Car}
                    data={métricas.dataMarcas}
                    total={métricas.totalAvaluos}
                />

            </div>

        </div>
    );
}

// =========================================================================================
// GRÁFICO DE PASTEL HERO PARA DENTRO DE LA CARD PRINCIPAL (ETAPAS DE PROCESO)
// =========================================================================================
function HeroPieChart({ data = [], total = 0 }) {
    if (!data || data.length === 0 || total === 0) {
        return (
            <div className="flex h-full items-center justify-center text-xs font-vw-text text-slate-400 italic">
                Sin etapas registradas
            </div>
        );
    }

    const formattedData = data.map((item, index) => ({
        ...item,
        color: PALETA_VW[index % PALETA_VW.length],
        percentage: total > 0 ? ((item.value / total) * 100).toFixed(1) : "0.0"
    }));

    const config = {
        data: formattedData,
        angleField: "value",
        colorField: "type",
        radius: 0.95,
        innerRadius: 0.55,
        scale: {
            color: {
                range: formattedData.map(d => d.color),
            },
        },
        legend: false, // LEYENDA DESACTIVADA DE ANTD YA QUE LA LEYENDA IZQUIERDA MANEJA LAS ETIQUETAS
        label: {
            text: (d) => {
                const pct = total > 0 ? ((d.value / total) * 100).toFixed(0) : "0";
                return `${pct}%`;
            },
            position: "inside",
            style: {
                fontSize: 9,
                fontWeight: "bold",
                fill: "#FFFFFF",
                textAlign: "center",
            },
            background: true,
            backgroundRadius: 2,
            backgroundFill: "#001E50",
            backgroundOpacity: 0.75,
        },
        tooltip: {
            formatter: (datum) => {
                const pct = total > 0 ? ((datum.value / total) * 100).toFixed(1) : "0.0";
                return { name: datum.type, value: `${datum.value} valuaciones (${pct}%)` };
            },
        },
    };

    return <Pie {...config} />;
}

// =========================================================================================
// COMPONENTE TARJETA DE PASTEL/DONA CON ETIQUETAS A LA IZQUIERDA Y CÍRCULO EN TODO LO ALTO
// =========================================================================================
function VWPieCard({ title, icon: Icon, data = [], total = 0 }) {
    if (!data || data.length === 0 || total === 0) {
        return (
            <div className="bg-[#F8FAFC] rounded-2xl border border-slate-200 p-4 flex flex-col justify-between shadow-sm min-h-[260px]">
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-2.5">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50] text-white px-3.5 py-1 text-xs font-vw-head font-bold">
                        {Icon && <Icon className="h-3.5 w-3.5 text-white shrink-0" />}
                        <span>{title}</span>
                    </div>
                </div>
                <div className="flex flex-1 items-center justify-center text-xs text-slate-400 italic">
                    Sin datos registrados en el periodo seleccionado
                </div>
            </div>
        );
    }

    const formattedData = data.map((item, index) => ({
        ...item,
        color: PALETA_VW[index % PALETA_VW.length],
        percentage: total > 0 ? ((item.value / total) * 100).toFixed(1) : "0.0"
    }));

    const config = {
        data: formattedData,
        angleField: "value",
        colorField: "type",
        radius: 0.95,
        innerRadius: 0.55,
        scale: {
            color: {
                range: formattedData.map(d => d.color),
            },
        },
        legend: false,
        label: {
            text: (d) => {
                const pct = total > 0 ? ((d.value / total) * 100).toFixed(0) : "0";
                return `${pct}%`;
            },
            position: "inside",
            style: {
                fontSize: 10,
                fontWeight: "bold",
                fontFamily: "VW Text, sans-serif",
                fill: "#FFFFFF",
                textAlign: "center",
            },
            background: true,
            backgroundRadius: 3,
            backgroundFill: "#001E50",
            backgroundOpacity: 0.75,
        },
        tooltip: {
            formatter: (datum) => {
                const pct = total > 0 ? ((datum.value / total) * 100).toFixed(1) : "0.0";
                return { name: datum.type, value: `${datum.value} valuaciones (${pct}%)` };
            },
        },
    };

    return (
        <div className="bg-[#F8FAFC] rounded-2xl border border-slate-200 p-3.5 md:p-4 flex flex-col justify-between shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-2.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50] text-white px-3 py-1 text-xs font-vw-head font-bold">
                    {Icon && <Icon className="h-3.5 w-3.5 text-white shrink-0" />}
                    <span>{title}</span>
                </div>
                <span className="text-[10px] font-vw-head font-bold text-slate-500 bg-white border border-slate-200 rounded-full px-2.5 py-0.5">
                    {total} Registros
                </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3 flex flex-col md:flex-row items-center gap-4 min-h-[220px]">
                <div className="w-full md:w-1/2 flex flex-col justify-center space-y-2 max-h-[220px] overflow-y-auto scrollbar-thin pr-1">
                    {formattedData.map((item) => (
                        <div key={item.type} className="flex items-center justify-between text-xs py-0.5 border-b border-slate-100 last:border-0">
                            <div className="flex items-center gap-2 truncate pr-2">
                                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="font-vw-head font-bold text-[#001E50] truncate" title={item.type}>
                                    {item.type}
                                </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <span className="font-vw-head font-bold text-slate-700 text-[11px]">{item.value} u.</span>
                                <span className="bg-slate-100 text-slate-600 font-vw-head font-bold text-[9px] px-1.5 py-0.5 rounded-md min-w-[42px] text-right">
                                    {item.percentage}%
                                </span>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="w-full md:w-1/2 h-[210px] flex items-center justify-center">
                    <Pie {...config} />
                </div>
            </div>
        </div>
    );
}

// =========================================================================================
// COMPONENTE TARJETA DE BARRAS HORIZONTALES PARA "AVALÚOS POR MARCA"
// =========================================================================================
function VWBarCard({ title, icon: Icon, data = [], total = 0 }) {
    const maxVal = Math.max(...data.map(d => d.value), 1);

    return (
        <div className="bg-[#F8FAFC] rounded-2xl border border-slate-200 p-3.5 md:p-4 flex flex-col justify-between shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-2.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50] text-white px-3 py-1 text-xs font-vw-head font-bold">
                    {Icon && <Icon className="h-3.5 w-3.5 text-white shrink-0" />}
                    <span>{title}</span>
                </div>
                <span className="text-[10px] font-vw-head font-bold text-slate-500 bg-white border border-slate-200 rounded-full px-2.5 py-0.5">
                    <BarChart3 className="h-3 w-3 inline mr-1 text-[#1677FF]" />
                    {data.length} Marcas Registradas
                </span>
            </div>

            <div className="bg-white rounded-xl border border-slate-200/80 p-3.5 space-y-3 max-h-[220px] overflow-y-auto scrollbar-thin flex-1">
                {data.length === 0 ? (
                    <div className="flex h-[180px] items-center justify-center text-xs text-slate-400 italic">
                        Sin datos de marcas registradas
                    </div>
                ) : (
                    data.map((item, idx) => {
                        const pctWidth = (item.value / maxVal) * 100;
                        const pctShare = total > 0 ? ((item.value / total) * 100).toFixed(1) : "0.0";
                        const barColor = PALETA_VW[idx % PALETA_VW.length];

                        return (
                            <div key={item.type} className="space-y-1">
                                <div className="flex justify-between items-center text-xs">
                                    <span className="font-vw-head font-bold text-[#001E50] truncate" title={item.type}>
                                        {item.type}
                                    </span>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-[11px] font-vw-head font-bold text-slate-700">{item.value} valuaciones</span>
                                        <span className="text-[9px] font-vw-head font-bold bg-blue-50 text-[#1677FF] px-1.5 py-0.5 rounded border border-blue-100">
                                            {pctShare}%
                                        </span>
                                    </div>
                                </div>
                                <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden relative">
                                    <div
                                        className="h-full rounded-full transition-all duration-500"
                                        style={{ width: `${Math.min(100, Math.max(4, pctWidth))}%`, backgroundColor: barColor }}
                                    />
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
