import { useEffect, useMemo, useRef, useState } from "react";
import {
    Activity, AlertTriangle, ArrowLeft, ArrowRight, CalendarDays,
    CheckCircle2, Clock3, Database, RefreshCw, Send, Server,
    ShieldCheck, Wallet, ChevronDown, Search, X, Users, ChevronRight,
} from "lucide-react";
import {
    ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis,
    Tooltip, Legend,
} from "recharts";
import { http } from "../../lib/apiClient";

// Ajustar solamente si Digitales/urls.py tiene otro prefijo en las URLs raiz.
const API = "/digitales/analitica/capi/";
const EVENTOS = {
    LeadSubmitted: "Prospecto registrado",
    QualifiedLead: "Prospecto calificado",
    AppointmentAttended: "Asistencia presencial",
    TestDriveCompleted: "Prueba de manejo",
    Purchase: "Compra facturada",
};
const ESTADOS = {
    enviado: "Enviado", pendiente: "Pendiente", revision: "En revisión",
    procesando: "Procesando / incierto", error: "Error",
    correcto: "Correcto", ejecutando: "Ejecutando", active: "Activo",
    inactive: "Inactivo", failed: "Fallido", desconocido: "No disponible",
};
const ESTILOS = {
    enviado: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    correcto: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    pendiente: "bg-blue-50 text-blue-700 ring-blue-200",
    revision: "bg-amber-50 text-amber-800 ring-amber-200",
    procesando: "bg-amber-50 text-amber-800 ring-amber-200",
    ejecutando: "bg-blue-50 text-blue-700 ring-blue-200",
    error: "bg-rose-50 text-rose-700 ring-rose-200",
    failed: "bg-rose-50 text-rose-700 ring-rose-200",
};
const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const NOMBRES_MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
function filtrosIniciales() {
    const partes = new Intl.DateTimeFormat("es-MX", {
        timeZone: "America/Mexico_City", year: "numeric", month: "numeric",
    }).formatToParts(new Date());
    return {
        dealer: "todos", business: "todos", canal: "todos",
        anio: Number(partes.find(p => p.type === "year").value),
        mes: Number(partes.find(p => p.type === "month").value),
        criterio_fecha: "evento", evento: "todos", estado: "todos", pagina: 1,
    };
}
const PANEL = "rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const CAMPO = "min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-[#0074BD] focus:ring-2 focus:ring-sky-100";
const BOTON = "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#001E50] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

function numero(valor) {
    return Number(valor || 0).toLocaleString("es-MX");
}
function moneda(valor) {
    return Number(valor || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN" });
}
function fecha(valor) {
    if (!valor) return "—";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(valor))) return String(valor).split("-").reverse().join("/");
    const dato = new Date(valor);
    return Number.isNaN(dato.getTime()) ? String(valor) : dato.toLocaleString("es-MX", {
        timeZone: "America/Mexico_City", dateStyle: "short", timeStyle: "short",
    });
}
function nombreCanal(canal) {
    return { mensajeria: "Mensajería", offline: "Offline", todo: "Integral" }[canal] || canal;
}
function Estado({ valor, texto }) {
    return <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-inset ${ESTILOS[valor] || "bg-slate-100 text-slate-600 ring-slate-200"}`}>
        {texto || ESTADOS[valor] || valor || "—"}
    </span>;
}
function Indicador({ titulo, valor, nota, icono: Icono, alerta = false }) {
    return <article className={PANEL}>
        <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">{titulo}</span>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${alerta ? "bg-rose-50 text-rose-600" : "bg-[#EAF2FC] text-[#001E50]"}`}><Icono size={18} /></span>
        </div>
        <p className={`mt-3 break-words text-2xl font-bold tracking-tight tabular-nums ${alerta ? "text-rose-700" : "text-[#001E50]"}`}>{valor}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{nota}</p>
    </article>;
}
function Campo({ titulo, children }) {
    return <label className="block min-w-0 space-y-1.5"><span className="text-xs font-semibold text-slate-600">{titulo}</span>{children}</label>;
}
function Seccion({ titulo, subtitulo, children }) {
    return <section className={PANEL}>
        <h2 className="text-base font-bold text-[#001E50]">{titulo}</h2>
        {subtitulo && <p className="mt-1 text-xs text-slate-500">{subtitulo}</p>}
        <div className="mt-4">{children}</div>
    </section>;
}
function Vacio({ texto = "No hay registros para los filtros seleccionados." }) {
    return <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">{texto}</div>;
}
function Tabla({ columnas, children }) {
    return <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600"><tr>{columnas.map(c => <th key={c} scope="col" className="px-3 py-3">{c}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">{children}</tbody>
        </table>
    </div>;
}
const TD = "px-3 py-3 align-top";

function FiltroBotones({ titulo, opciones, valor, onChange }) {
    return <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <span className="w-20 shrink-0 text-[10px] font-bold uppercase tracking-widest text-slate-500">{titulo}</span>
        <div className="flex flex-1 flex-wrap gap-1.5" role="group" aria-label={titulo}>
            {opciones.map(o => <button key={o.valor} type="button" aria-pressed={valor === o.valor}
                onClick={() => onChange(o.valor)}
                className={`min-w-[86px] flex-1 rounded-full px-3 py-2.5 text-xs font-semibold transition-colors sm:flex-initial ${valor === o.valor ? "bg-[#001E50] text-white shadow-sm" : "bg-slate-100 text-[#001E50] hover:bg-sky-100"}`}>
                {o.nombre}
            </button>)}
        </div>
    </div>;
}

function FiltroPeriodo({ filtros, calendario, cambiarFiltro, cargando }) {
    const tira = useRef(null);
    useEffect(() => {
        const seleccionado = tira.current?.querySelector('[aria-pressed="true"]');
        if (seleccionado && tira.current) {
            tira.current.scrollLeft = seleccionado.offsetLeft - 8;
        }
    }, [filtros.mes, filtros.anio]);
    const anios = [...new Set([...(calendario?.anios || []), filtros.anio])].sort((a, b) => b - a);
    const conteos = Object.fromEntries((calendario?.meses || []).map(m => [m.mes, m.total]));
    const meses = [{ mes: 0, nombre: "Todo el año", total: calendario?.total },
    ...MESES.map((nombre, i) => ({ mes: i + 1, nombre, total: conteos[i + 1] }))];
    const valido = !cargando && calendario?.anio === filtros.anio && calendario?.criterio_fecha === filtros.criterio_fecha;
    return <div className="space-y-3 border-t border-slate-100 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#001E50]"><CalendarDays size={16} /> Periodo de análisis</span>
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-slate-500">Agrupar por</span>
                <select aria-label="Criterio de fecha" className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-[#001E50]" value={filtros.criterio_fecha} onChange={e => cambiarFiltro("criterio_fecha", e.target.value)}>
                    <option value="evento">Fecha comercial</option><option value="envio">Fecha de envío a Meta</option>
                </select>
            </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select aria-label="Año" className={`${CAMPO} sm:w-28 sm:shrink-0`} value={filtros.anio} onChange={e => cambiarFiltro("anio", Number(e.target.value))}>
                {anios.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            <div ref={tira} className="relative flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-2" role="group" aria-label="Mes de análisis">
                {meses.map(m => <button key={m.mes} type="button" title={m.mes ? `${NOMBRES_MESES[m.mes - 1]} ${filtros.anio}` : `Todo ${filtros.anio}`}
                    aria-pressed={m.mes === filtros.mes} onClick={() => cambiarFiltro("mes", m.mes)}
                    className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${m.mes === filtros.mes ? "border-[#0074BD] bg-[#0074BD] text-white shadow-sm" : "border-slate-200 bg-white text-[#001E50] hover:border-sky-300 hover:bg-sky-50"}`}>
                    <CalendarDays size={14} /><span>{m.nombre}</span><span className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${m.mes === filtros.mes ? "bg-white/20" : "bg-slate-100 text-slate-600"}`}>{valido ? numero(m.total) : "—"}</span>
                </button>)}
            </div>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">{filtros.criterio_fecha === "evento"
            ? "Los conteos muestran eventos enviados agrupados por su fecha comercial (aunque se hayan enviado a Meta posteriormente)."
            : "Los conteos muestran envíos aceptados agrupados por la fecha efectiva de transmisión. Los eventos sin fecha de envío quedan fuera de este periodo."} Los conteos respetan dealer, business y canal.</p>
    </div>;
}

function datoVisible(valor) {
    if (valor === true) return "Sí";
    if (valor === false) return "No";
    if (valor == null || valor === "") return "—";
    return String(valor);
}
function DatosProspecto({ titulo, campos }) {
    return <div className="rounded-lg border border-slate-200 bg-white p-3">
        <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-[#001E50]">{titulo}</h4>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {campos.map(([nombre, valor]) => <div key={nombre} className="min-w-0"><dt className="text-[11px] text-slate-500">{nombre}</dt><dd className="mt-0.5 break-words text-xs font-medium text-slate-800">{datoVisible(valor)}</dd></div>)}
        </dl>
    </div>;
}
function DetalleProspecto({ fila }) {
    const p = fila.prospecto || {}, e = fila.evidencia || {}, m = fila.meta || {};
    const evidencia = [["Mensaje de origen", e.mensaje_origen_id], ["Fecha de origen", fecha(e.fecha_origen)],
    ["Anuncio Meta", e.id_anuncio], ["Método de atribución", e.metodo], ["Precisión de fecha", e.precision_fecha]];
    if (fila.evento === "LeadSubmitted") evidencia.push(["Mensaje comercial localizado", e.mensaje_comercial_id], ["Cumple regla comercial actual", e.solicitud_comercial_actual]);
    if (["QualifiedLead", "AppointmentAttended"].includes(fila.evento)) evidencia.push(["Cita vinculada", e.cita_id], ["Fecha programada", fecha(e.fecha_programada)], ["Asistencia real", fecha(e.fecha_asistencia_real)], ["Estado de asistencia", e.estado_asistencia], ["Agencia de la cita", e.agencia_cita], ["Auto de la cita", e.auto_cita]);
    if (fila.evento === "TestDriveCompleted") evidencia.push(["Prueba vinculada", e.prueba_id], ["Fecha programada", fecha(e.fecha_programada)], ["Asistencia", e.asistencia], ["Folio de salida registrado", e.folio_salida_registrado], ["Agencia de la prueba", e.agencia_prueba], ["Auto de la prueba", e.auto_prueba]);
    if (fila.evento === "Purchase") evidencia.push(["Importe enviado a Meta", fila.importe_mxn == null ? null : moneda(fila.importe_mxn)], ["VIN actual · últimos 6", e.vin_actual_ultimos_6], ["Facturación actual CRM", fecha(p.facturado_at)], ["Estado entrega actual", p.vin_estatus_entrega]);
    return <div className="space-y-3 rounded-lg bg-slate-50 p-3 sm:p-4">
        <div className="grid gap-3 xl:grid-cols-3">
            <DatosProspecto titulo="Expediente actual del CRM" campos={[["Expediente", p.id], ["Nombre", p.nombre], ["Teléfono (parcial)", p.telefono], ["Agencia actual", p.agencia], ["Business actual", p.business], ["Estado comercial", p.estado], ["Auto de interés", p.auto_interes], ["Asesor digital", p.asesor_digital], ["Asesor de ventas", p.asesor_ventas], ["Canal", p.canal_contacto], ["Pauta", p.pauta], ["Motivo de descarte", p.motivo_descalificacion], ["Alta CRM", fecha(p.creado)], ["Actualización CRM", fecha(p.actualizado)]]} />
            <DatosProspecto titulo="Evidencia comercial disponible" campos={evidencia} />
            <DatosProspecto titulo="Registro técnico CAPI" campos={[["ID evento", fila.id], ["Evento", fila.evento], ["Fecha comercial", fecha(fila.fecha_evento)], ["Fecha de envío", fecha(fila.fecha_envio)], ["Intentos", fila.intentos], ["HTTP", m.status_code], ["Eventos recibidos", m.events_received], ["Dataset", m.dataset_id], ["FBTrace ID", m.fbtrace_id], ["Modo prueba", m.modo_prueba]]} />
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">El expediente y la evidencia consultable pueden haber cambiado después del envío. Un HTTP 200 confirma recepción, no que el prospecto sea viable ni que Meta atribuya el evento a una campaña. Un dato faltante no demuestra que la conversión sea inválida.</p>
    </div>;
}
function PanelProspectos({ evento, filtros, agencia, cerrar }) {
    const panel = useRef(null);
    const [pagina, setPagina] = useState(1);
    const [texto, setTexto] = useState("");
    const [recargar, setRecargar] = useState(0);
    const [buscar, setBuscar] = useState("");
    const [datos, setDatos] = useState(null);
    const [error, setError] = useState("");
    const [cargando, setCargando] = useState(true);
    const [abierto, setAbierto] = useState(null);
    useEffect(() => { panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, []);
    useEffect(() => {
        let vigente = true;
        setCargando(true); setDatos(null); setError(""); setAbierto(null);
        const query = new URLSearchParams({ ...filtros, vista: "prospectos", evento, estado: "enviado", pagina, buscar });
        http(`${API}?${query}`).then(respuesta => {
            if (!respuesta || !Array.isArray(respuesta.filas)) throw new Error("Respuesta inesperada del detalle de prospectos.");
            if (vigente) setDatos(respuesta);
        }).catch(e => { if (vigente) setError(e?.message || "No se pudieron cargar los prospectos."); })
            .finally(() => { if (vigente) setCargando(false); });
        return () => { vigente = false; };
    }, [evento, filtros, pagina, buscar, recargar]);
    const paginas = Math.max(1, Math.min(1000, Math.ceil((datos?.total || 0) / (datos?.tamano || 25))));
    return <section ref={panel} className={`${PANEL} scroll-mt-5 border-t-4 border-t-[#0074BD]`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0074BD]"><Users size={16} /> Auditoría comercial</div><h2 className="mt-1 text-xl font-bold text-[#001E50]">{EVENTOS[evento]}</h2><p className="mt-1 text-xs text-slate-500">{datos ? `${numero(datos.total)} conversiones enviadas${buscar ? " · búsqueda aplicada" : ""}` : "Detalle de conversiones enviadas"} · una fila por evento, no por cliente único.</p></div>
            <div className="flex flex-wrap gap-2"><button type="button" className={BOTON} disabled={cargando} onClick={() => setRecargar(v => v + 1)}><RefreshCw size={15} /> Actualizar</button><button type="button" className={BOTON} onClick={cerrar}><X size={16} /> Cerrar detalle</button></div>
        </div>
        <form className="my-4 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setPagina(1); setBuscar(texto.trim()); }}>
            <div className="relative min-w-0 flex-1 sm:max-w-lg"><Search size={16} className="pointer-events-none absolute left-3 top-3 text-slate-400" /><input aria-label="Buscar prospecto" maxLength={120} value={texto} onChange={e => setTexto(e.target.value)} className={`${CAMPO} pl-9`} placeholder="Nombre, expediente, auto, asesor o pauta" /></div>
            <button type="submit" className={BOTON}>Buscar</button>{buscar && <button type="button" className={BOTON} onClick={() => { setTexto(""); setBuscar(""); setPagina(1); }}>Limpiar</button>}
        </form>
        {cargando ? <Vacio texto="Consultando prospectos…" /> : error ? <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div> : <>
            {!datos?.filas.length ? <Vacio texto="No hay conversiones enviadas para esta selección." /> : <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {datos.filas.map(f => {
                    const p = f.prospecto || {}, clave = `${f.canal}-${f.id}`;
                    return <article key={clave} className="p-3 sm:p-4">
                        <button type="button" aria-expanded={abierto === clave} onClick={() => setAbierto(abierto === clave ? null : clave)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-left lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto]">
                            <span className="min-w-0"><span className="block break-words text-sm font-bold text-[#001E50]">{p.nombre || "Prospecto sin nombre"}</span><span className="mt-1 block text-xs text-slate-500">Expediente #{p.id} · {p.telefono || "Sin teléfono"}</span><span className="mt-1 block text-xs text-slate-600 lg:hidden">{p.auto_interes || "Sin auto de interés"} · {agencia(f.linea)}</span></span>
                            <span className="hidden min-w-0 lg:block"><span className="block break-words text-sm text-slate-700">{p.auto_interes || "Sin auto de interés"}</span><span className="mt-1 block break-words text-xs text-slate-500">{p.asesor_digital || "Sin asesor"}</span></span>
                            <span className="hidden min-w-0 lg:block"><span className="block text-sm font-medium text-[#001E50]">{agencia(f.linea)}</span><span className="mt-1 block text-xs text-slate-500">{p.estado || "Sin estado comercial"}</span></span>
                            <span className="hidden text-xs text-slate-600 lg:block">{fecha(f.fecha_evento)}<span className="mt-1 block">{f.importe_mxn == null ? `Evento #${f.id}` : moneda(f.importe_mxn)}</span></span>
                            <span className="flex items-center gap-2"><Estado valor="enviado" /><ChevronDown size={17} className={`text-slate-400 ${abierto === clave ? "rotate-180" : ""}`} /></span>
                        </button>
                        {abierto === clave && <div className="mt-3"><DetalleProspecto fila={f} /></div>}
                    </article>;
                })}
            </div>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>Página {pagina} de {paginas}{datos?.total > 25000 ? " · acota el periodo o búsqueda" : ""}</span><div className="flex gap-2"><button type="button" className={BOTON} disabled={pagina <= 1} onClick={() => setPagina(v => v - 1)}><ArrowLeft size={15} /> Anterior</button><button type="button" className={BOTON} disabled={pagina >= paginas} onClick={() => setPagina(v => v + 1)}>Siguiente <ArrowRight size={15} /></button></div></div>
        </>}
    </section>;
}

export default function ConversionesMeta() {
    const [filtros, setFiltros] = useState(filtrosIniciales);
    const [pestana, setPestana] = useState("resultados");
    const [datos, setDatos] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState("");
    const [actualizar, setActualizar] = useState(0);
    const [abierto, setAbierto] = useState(null);
    const [ejecucionAbierta, setEjecucionAbierta] = useState(null);
    const [eventoAbierto, setEventoAbierto] = useState(null);
    const [consultaAplicada, setConsultaAplicada] = useState("");
    const claveConsulta = JSON.stringify(filtros);
    const consultaVigente = consultaAplicada === claveConsulta;

    function cambiarFiltro(campo, valor) {
        setFiltros(anterior => ({ ...anterior, [campo]: valor, pagina: campo === "pagina" ? valor : 1 }));
        setAbierto(null);
        setEventoAbierto(null);
    }

    useEffect(() => {
        let vigente = true;
        setCargando(true);
        setError("");
        const query = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== ""));
        async function consultar() {
            try {
                const respuesta = await http(`${API}?${query.toString()}`);
                if (!respuesta?.resumen || !respuesta?.detalle || !respuesta?.calendario || !Array.isArray(respuesta?.distribucion_general)) throw new Error("Actualiza dashboard.py a la versión 2 del monitor CAPI.");
                if (vigente) { setDatos(respuesta); setConsultaAplicada(claveConsulta); }
            } catch (e) {
                if (vigente) setError(e?.message || "No se pudo consultar el monitor CAPI.");
            } finally {
                if (vigente) setCargando(false);
            }
        }
        consultar();
        return () => { vigente = false; };
    }, [filtros, actualizar, claveConsulta]);

    useEffect(() => {
        const intervalo = setInterval(() => setActualizar(v => v + 1), 60000);
        return () => clearInterval(intervalo);
    }, []);

    const agencias = useMemo(() => Object.fromEntries((datos?.datasets || []).map(d => [d.linea, d.agencia])), [datos]);
    const dealers = useMemo(() => [...new Set((datos?.datasets || []).map(d => d.dealer).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [datos]);
    const negocios = useMemo(() => [...new Set((datos?.datasets || []).map(d => d.business).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es")), [datos]);
    const distribucion = datos?.distribucion_general || [];
    const agencia = clave => agencias[clave] || (clave === "sin_linea" ? "Sin línea identificada" : clave);
    const resumen = datos?.resumen || {};
    const estados = resumen.estados || {};
    const cola = datos?.cola_global || {};
    const alertas = Object.values(cola).reduce((total, c) => total + (c.estados?.error || 0) + (c.estados?.procesando || 0), 0);
    const detalle = datos?.detalle || { filas: [], total: 0, tamano: 25, pagina: 1 };
    const paginas = Math.max(1, Math.min(1000, Math.ceil(detalle.total / detalle.tamano)));
    const maximo = Math.max(1, ...(resumen.eventos || []).map(e => e.enviado || 0));
    const procesos = datos?.procesos || [];
    const historial = datos?.ejecuciones || [];
    const ultimaOffline = historial.find(e => e.modo === "enviar" && e.resumen?.offline);
    const ultimaMensajeria = historial.find(e => e.modo === "enviar" && e.resumen?.mensajeria);
    const exclusiones = [
        ["Asistencias con agencia ambigua", (ultimaOffline ? (ultimaOffline.resumen.offline.AppointmentAttended_agencia_offline_ambigua ?? 0) : null)],
        ["Ventas con identidad o factura por revisar", (ultimaOffline ? (ultimaOffline.resumen.offline.ventas_identidad_o_factura_por_revisar ?? 0) : null)],
        ["Asistencias fuera de ventana", (ultimaOffline ? (ultimaOffline.resumen.offline.AppointmentAttended_fuera_de_ventana ?? 0) : null)],
        ["VIN sin factura emitida", (ultimaOffline ? (ultimaOffline.resumen.offline.vins_sin_factura_emitida ?? 0) : null)],
        ["Mensajes sin origen publicitario", (ultimaMensajeria ? (ultimaMensajeria.resumen.mensajeria.sin_origen_publicitario ?? 0) : null)],
        ["Citas sin origen publicitario", (ultimaMensajeria ? (ultimaMensajeria.resumen.mensajeria.citas_sin_origen_publicitario ?? 0) : null)],
    ];

    return <main className="min-h-screen bg-[#F4F7FB] p-3 text-slate-800 sm:p-6">
        <div className="mx-auto max-w-[1600px] space-y-5">
            <header className="overflow-hidden rounded-2xl bg-[#001E50] px-5 py-6 text-white sm:px-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-sky-200"><Activity size={16} /> Marketing y BDC / Integraciones</div>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Conversiones Meta</h1>
                        <p className="mt-2 max-w-xl text-sm text-slate-200">Monitor operativo de CAPI · Mensajería y eventos presenciales</p>
                    </div>
                    <button type="button" onClick={() => setActualizar(v => v + 1)} disabled={cargando} className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#001E50] disabled:opacity-60"><RefreshCw size={16} className={cargando ? "animate-spin" : ""} /> Actualizar</button>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-4 text-xs text-slate-200">
                    <span className="inline-flex items-center gap-2"><ShieldCheck size={15} /> Solo lectura · Administración</span>
                    <span>Actualizado: {fecha(datos?.actualizado)}</span><span>Refresco cada 60 s</span>
                </div>
            </header>

            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertTriangle size={19} className="shrink-0" /><div>{error}{datos && <p className="mt-1 text-xs">Se conserva la última consulta correcta; no representa necesariamente los filtros actuales.</p>}</div></div>}
            {cargando && <div role="status" className="flex items-center gap-2 text-xs text-slate-500"><RefreshCw size={14} className="animate-spin" /> Consultando conversiones…</div>}

            <nav aria-label="Secciones CAPI" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5">
                {[["resultados", "Resultados", Activity], ["eventos", "Historial de eventos", Send], ["procesos", "Procesos automáticos", Server], ["datasets", "Datasets", Database]].map(([id, titulo, Icono]) =>
                    <button type="button" key={id} aria-current={pestana === id ? "page" : undefined} onClick={() => { setPestana(id); setEventoAbierto(null); }} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold sm:px-4 ${pestana === id ? "bg-[#001E50] text-white" : "text-slate-600 hover:bg-slate-50"}`}><Icono size={16} />{titulo}</button>)}
            </nav>

            {(pestana === "resultados" || pestana === "eventos") && <section className={PANEL}>
                <div className="mb-4 flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-sm font-bold text-[#001E50]"><CalendarDays size={16} /> Filtros de conversiones</h2><button type="button" className="text-xs font-semibold text-[#0074BD] hover:underline" onClick={() => { setFiltros(filtrosIniciales()); setAbierto(null); setEventoAbierto(null); }}>Mes actual</button></div>
                <div className="space-y-3">
                    <FiltroBotones titulo="Dealer" valor={filtros.dealer} onChange={v => cambiarFiltro("dealer", v)} opciones={[{ valor: "todos", nombre: "Todos" }, ...dealers.map(d => ({ valor: d, nombre: d }))]} />
                    <FiltroBotones titulo="Business" valor={filtros.business} onChange={v => cambiarFiltro("business", v)} opciones={[{ valor: "todos", nombre: "Todos" }, ...negocios.map(n => ({ valor: n, nombre: n.charAt(0).toUpperCase() + n.slice(1) }))]} />
                    <FiltroBotones titulo="Canal" valor={filtros.canal} onChange={v => cambiarFiltro("canal", v)} opciones={[{ valor: "todos", nombre: "Todos" }, { valor: "mensajeria", nombre: "Mensajería" }, { valor: "offline", nombre: "Offline" }]} />
                    <FiltroPeriodo filtros={filtros} calendario={datos?.calendario} cambiarFiltro={cambiarFiltro} cargando={cargando || !consultaVigente} />
                </div>
            </section>}

            {datos && consultaVigente && pestana === "resultados" && <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    <Indicador titulo="Conversiones enviadas" valor={numero(estados.enviado)} nota="Registradas como enviadas en el CRM" icono={Send} />
                    <Indicador titulo="Tasa de aceptación resuelta" valor={resumen.tasa_resueltos == null ? "—" : `${resumen.tasa_resueltos}%`} nota="Enviadas / (enviadas + rechazadas); no mide atribución" icono={CheckCircle2} />
                    <Indicador titulo="Compras transmitidas (MXN)" valor={moneda(resumen.importe_compras_mxn)} nota="Importe de facturas, no ingresos atribuidos por Meta" icono={Wallet} />
                    <Indicador titulo="Errores e inciertos globales" valor={numero(alertas)} nota="Todas las agencias, independientemente del filtro" icono={AlertTriangle} alerta={alertas > 0} />
                </div>
                <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                    <Seccion titulo="Evolución de conversiones" subtitulo={`Enviadas agrupadas por ${filtros.criterio_fecha === "evento" ? "fecha comercial" : "fecha de envío a Meta"}; se muestran días con eventos`}>
                        {resumen.dias?.length ? <div className="h-72 w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={resumen.dias} margin={{ top: 8, left: -15, right: 10, bottom: 4 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" /><XAxis dataKey="fecha" tickFormatter={v => v.slice(5)} tick={{ fontSize: 11 }} minTickGap={25} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip /><Legend /><Bar dataKey="mensajeria" name="Mensajería" fill="#0074BD" stackId="1" /><Bar dataKey="offline" name="Offline" fill="#001E50" stackId="1" /></BarChart></ResponsiveContainer></div> : <Vacio />}
                    </Seccion>
                    <Seccion titulo="Eventos comerciales" subtitulo="Selecciona una barra para consultar los prospectos enviados y su evidencia comercial.">
                        <div className="space-y-2">{(resumen.eventos || []).map(e => <button type="button" key={e.evento} aria-expanded={eventoAbierto === e.evento} onClick={() => setEventoAbierto(v => v === e.evento ? null : e.evento)} className={`block w-full rounded-lg border p-2.5 text-left transition-colors ${eventoAbierto === e.evento ? "border-sky-300 bg-sky-50" : "border-transparent hover:border-slate-200 hover:bg-slate-50"}`}><div className="flex items-center justify-between gap-2 text-sm"><span className="font-medium text-slate-700">{e.nombre}</span><span className="flex items-center gap-2"><strong className="tabular-nums text-[#001E50]">{numero(e.enviado)}</strong><ChevronRight size={15} className={`text-[#0074BD] ${eventoAbierto === e.evento ? "rotate-90" : ""}`} /></span></div><div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0074BD]" style={{ width: `${100 * (e.enviado || 0) / maximo}%` }} /></div><div className="mt-1 flex justify-between gap-2 text-[11px] text-slate-500"><span>{e.evento}</span><span className="font-medium text-[#0074BD]">Ver prospectos</span></div></button>)}</div>
                        <p className="mt-3 text-[11px] text-slate-500">Volumen por tipo de evento; no es una tasa de embudo.</p>
                    </Seccion>
                </div>
                {eventoAbierto && <PanelProspectos key={eventoAbierto} evento={eventoAbierto} filtros={filtros} agencia={agencia} cerrar={() => setEventoAbierto(null)} />}
                <Seccion titulo="Distribución por agencia" subtitulo={`Todas las agencias y negocios · ${filtros.mes ? NOMBRES_MESES[filtros.mes - 1] : "Todo el año"} ${filtros.anio} · Solo responde al filtro de fecha. Atribución por línea/dataset, no necesariamente sucursal física.`}>
                    <Tabla columnas={["Agencia", "LeadSubmitted", "QualifiedLead", "Asistencias", "Pruebas", "Compras", "Enviados", "Pendientes", "Revisión", "Errores", "Inciertos"]}>
                        {distribucion.map(a => <tr key={a.linea} className="hover:bg-slate-50"><td className={`${TD} font-semibold text-[#001E50]`}>{agencia(a.linea)}</td>{["LeadSubmitted", "QualifiedLead", "AppointmentAttended", "TestDriveCompleted", "Purchase", "enviado", "pendiente", "revision", "error", "procesando"].map(k => <td key={k} className={`${TD} tabular-nums ${["error", "procesando"].includes(k) && a[k] ? "font-semibold text-rose-700" : ""}`}>{numero(a[k])}</td>)}</tr>)}
                        {!distribucion.length && <tr><td colSpan={11} className={TD}><Vacio /></td></tr>}
                    </Tabla>
                </Seccion>
            </>}

            {datos && consultaVigente && pestana === "eventos" && <Seccion titulo="Registro de conversiones" subtitulo="Detalle paginado. Solo identificadores técnicos y respuestas resumidas; no incluye datos personales.">
                <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-xl"><Campo titulo="Tipo de evento"><select className={CAMPO} value={filtros.evento} onChange={e => cambiarFiltro("evento", e.target.value)}><option value="todos">Todos</option>{Object.keys(EVENTOS).map(k => <option key={k} value={k}>{EVENTOS[k]}</option>)}</select></Campo><Campo titulo="Estado"><select className={CAMPO} value={filtros.estado} onChange={e => cambiarFiltro("estado", e.target.value)}><option value="todos">Todos</option>{["enviado", "pendiente", "revision", "procesando", "error"].map(k => <option key={k} value={k}>{ESTADOS[k]}</option>)}</select></Campo></div>
                <Tabla columnas={["ID / canal", "Evento", "Agencia", "Fecha evento", "Fecha envío", "Estado", "Intentos", "Importe", "Meta"]}>
                    {detalle.filas.map(f => {
                        const clave = `${f.canal}-${f.id}`;
                        return <tr key={clave} className="hover:bg-slate-50"><td className={TD}><span className="font-mono text-xs">#{f.id}</span><div className="mt-1 text-xs text-slate-500">{nombreCanal(f.canal)}</div></td><td className={TD}><span className="font-medium">{f.evento}</span><div className="max-w-56 text-xs text-slate-500">{f.precision_fecha || ""}{f.motivos?.length ? ` · ${f.motivos.join(", ")}` : ""}</div></td><td className={TD}>{agencia(f.linea)}</td><td className={TD}>{fecha(f.fecha_evento)}</td><td className={TD}>{fecha(f.fecha_envio)}</td><td className={TD}><Estado valor={f.estado} /></td><td className={TD}>{f.intentos}</td><td className={TD}>{f.importe_mxn == null ? "—" : moneda(f.importe_mxn)}</td><td className={TD}><button type="button" aria-expanded={abierto === clave} onClick={() => setAbierto(abierto === clave ? null : clave)} className="flex items-center gap-1 text-xs font-semibold text-[#0074BD]">{f.meta?.status_code || "Detalle"}<ChevronDown size={13} className={abierto === clave ? "rotate-180" : ""} /></button>{abierto === clave && <dl className="mt-2 max-w-64 space-y-1 rounded-lg bg-slate-50 p-2 text-xs">{Object.entries(f.meta || {}).map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="break-all font-mono">{v == null ? "—" : String(v)}</dd></div>)}</dl>}</td></tr>;
                    })}
                    {!detalle.filas.length && <tr><td colSpan={9} className={TD}><Vacio /></td></tr>}
                </Tabla>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500"><span>{numero(detalle.total)} registros · página {detalle.pagina} de {paginas}{detalle.total > 25000 ? " (máximo 1000 páginas; acota el rango)" : ""}</span><div className="flex gap-2"><button type="button" className={BOTON} disabled={cargando || filtros.pagina <= 1} onClick={() => cambiarFiltro("pagina", filtros.pagina - 1)}><ArrowLeft size={15} /> Anterior</button><button type="button" className={BOTON} disabled={cargando || filtros.pagina >= paginas} onClick={() => cambiarFiltro("pagina", filtros.pagina + 1)}>Siguiente <ArrowRight size={15} /></button></div></div>
            </Seccion>}

            {datos && pestana === "procesos" && <>
                <div className="grid gap-4 lg:grid-cols-2">
                    {Object.entries(cola).map(([canal, c]) => <Seccion key={canal} titulo={`Cola global · ${nombreCanal(canal)}`} subtitulo="No afectada por los filtros de resultados"><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{[["Pendientes vigentes", c.pendientes_vigentes], ["Pendientes vencidos", c.pendientes_vencidos], ["En revisión", c.estados?.revision], ["Revisión vencida", c.revision_vencida], ["Errores", c.estados?.error], ["Procesando / inciertos", c.estados?.procesando]].map(([k, v]) => <div key={k} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{k}</p><p className="mt-2 text-xl font-bold text-[#001E50]">{numero(v)}</p></div>)}</div><p className="mt-3 text-xs text-slate-500">Pendiente vigente solo indica fecha dentro de ventana, no revalidación de la fuente comercial.</p></Seccion>)}
                </div>
                <Seccion titulo="Servicios y temporizadores" subtitulo="Consulta de systemd de solo lectura; los servicios oneshot normalmente quedan inactivos al terminar.">
                    <div className="grid gap-3 md:grid-cols-2">{procesos.map(p => { const timer = p.unidad.endsWith(".timer"); return <article key={p.unidad} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="break-all font-mono text-xs font-semibold text-[#001E50]">{p.unidad}</span><Estado valor={p.disponible ? p.ActiveState : "desconocido"} /></div><dl className="mt-3 space-y-1.5 text-xs text-slate-600">{!p.disponible ? <div>No se pudo consultar la unidad desde el backend.</div> : <><div>Subestado: {p.SubState || "—"}</div>{timer ? <><div>Habilitación: {p.UnitFileState || "—"}</div><div>Próxima ejecución: {p.NextElapseUSecRealtime || "—"}</div><div>Último disparo: {p.LastTriggerUSec || "—"}</div></> : <><div>Último resultado: {p.Result || "—"}</div><div>Último inicio: {p.ExecMainStartTimestamp || "—"}</div><div>Último fin: {p.ExecMainExitTimestamp || "—"}</div><div>Código de salida: {p.ExecMainStatus || "—"}</div></>}</>}</dl></article>; })}</div>
                </Seccion>
                <Seccion titulo="Historial de sincronizaciones" subtitulo="Últimas 30 ejecuciones del nuevo comando monitorizado, incluidas las simulaciones y las que no enviaron eventos.">
                    {!historial.length ? <Vacio texto="Todavía no hay ejecuciones registradas por el comando monitorizado." /> : <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">{historial.map(e => <article key={e.id} className="p-3"><button type="button" className="flex w-full flex-wrap items-center justify-between gap-3 text-left" aria-expanded={ejecucionAbierta === e.id} onClick={() => setEjecucionAbierta(ejecucionAbierta === e.id ? null : e.id)}><span><span className="block text-sm font-bold text-[#001E50]">#{e.id} · {nombreCanal(e.alcance)} · {e.modo}</span><span className="mt-1 block text-xs text-slate-500">{fecha(e.inicio)} → {fecha(e.fin)}</span></span><span className="flex items-center gap-3"><Estado valor={e.estado} /><ChevronDown size={16} className={ejecucionAbierta === e.id ? "rotate-180" : ""} /></span></button>{ejecucionAbierta === e.id && <div className="mt-3 space-y-3">{e.error_tipo && <p className="text-xs text-rose-700">Error: {e.error_tipo}</p>}{Object.entries(e.resumen || {}).map(([canal, valores]) => <div key={canal} className="rounded-lg bg-slate-50 p-3"><h3 className="mb-2 text-xs font-bold text-[#001E50]">{nombreCanal(canal)}</h3><dl className="grid gap-x-5 gap-y-2 sm:grid-cols-2">{Object.entries(valores).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => <div key={k} className="flex items-start justify-between gap-2 border-b border-slate-200/60 pb-1 text-xs"><dt className="min-w-0 break-all text-slate-600">{k}</dt><dd className="font-semibold tabular-nums">{numero(v)}</dd></div>)}</dl></div>)}</div>}</article>)}</div>}
                    <p className="mt-3 text-xs text-slate-500">Una ejecución interrumpida abruptamente puede quedar como «Ejecutando»; confirma su estado en systemd antes de intervenir.</p>
                </Seccion>
                <Seccion titulo="Exclusiones y calidad de datos" subtitulo="Contadores de la última ejecución real registrada con resumen, no un inventario histórico de registros únicos."><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{exclusiones.map(([k, v]) => <div key={k} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">{k}</p><p className="mt-2 text-xl font-bold text-[#001E50]">{v == null ? "—" : numero(v)}</p></div>)}</div></Seccion>
            </>}

            {datos && pestana === "datasets" && <>
                <Seccion titulo="Integraciones por agencia" subtitulo="Configuración registrada y evidencia de envíos; no realiza pruebas de tokens ni expone credenciales.">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{datos.datasets.map(d => <article key={d.linea} className="rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EAF2FC] text-[#001E50]"><Database size={20} /></span><div><h3 className="text-sm font-bold text-[#001E50]">{d.agencia}</h3><p className="text-xs text-slate-500">Línea {d.linea}</p></div></div>{[["Mensajería", d.dataset_mensajeria, d.mensajeria_habilitada, d.mensajeria_enviados, d.ultima_mensajeria], ["Offline", d.dataset_offline, d.offline_habilitado, d.offline_enviados, d.ultima_offline]].map(([nombre, id, activo, enviados, ultima]) => <div key={nombre} className="mt-4 border-t border-slate-100 pt-3"><div className="flex flex-wrap items-center justify-between gap-1 text-xs"><strong>{nombre}</strong><Estado valor={activo ? "correcto" : "revision"} texto={activo ? "Habilitado" : "Sin habilitar"} /></div><p className="mt-2 break-all font-mono text-xs text-slate-600">{id || "Sin dataset"}</p><p className="mt-2 text-xs text-slate-500">Envíos históricos: <strong>{numero(enviados)}</strong></p><p className="mt-1 text-xs text-slate-500">Último envío: {fecha(ultima)}</p></div>)}</article>)}</div>
                </Seccion>
                <Seccion titulo="Política de sincronización" subtitulo="Valores de configuración del proceso Django que sirve el dashboard."><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Ventana mensajería", `${datos.configuracion.mensajeria_dias} días`], ["Ventana offline", `${datos.configuracion.offline_dias} días`], ["Lote mensajería", datos.configuracion.mensajeria_lote], ["Lote offline", datos.configuracion.offline_lote]].map(([k, v]) => <div key={k} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{k}</p><p className="mt-1 font-bold text-[#001E50]">{v}</p></div>)}</div><p className="mt-4 text-sm text-slate-700">Eventos offline: {datos.configuracion.eventos_offline.join(", ")}</p><p className="mt-2 text-xs text-slate-500">Fecha programada autorizada: {datos.configuracion.aceptar_fecha_programada ? "Sí" : "No"}</p></Seccion>
            </>}

            {!datos && !cargando && !error && <Vacio texto="Sin datos disponibles." />}
            <footer className="flex items-center gap-2 text-xs text-slate-500"><Clock3 size={14} /> Los envíos aceptados por CAPI no equivalen a conversiones atribuidas ni ROAS de Ads Manager.</footer>
        </div>
    </main>;
}
