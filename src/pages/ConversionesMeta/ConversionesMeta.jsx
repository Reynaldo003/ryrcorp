import { useEffect, useMemo, useState } from "react";
import {
    Activity, AlertTriangle, ArrowLeft, ArrowRight, CalendarDays,
    CheckCircle2, Clock3, Database, RefreshCw, Send, Server,
    ShieldCheck, Wallet, ChevronDown,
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
const FILTROS = {
    linea: "todas", canal: "todos", desde: "", hasta: "",
    evento: "todos", estado: "todos", pagina: 1,
};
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

export default function ConversionesMeta() {
    const [filtros, setFiltros] = useState(FILTROS);
    const [pestana, setPestana] = useState("resultados");
    const [datos, setDatos] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState("");
    const [actualizar, setActualizar] = useState(0);
    const [abierto, setAbierto] = useState(null);
    const [ejecucionAbierta, setEjecucionAbierta] = useState(null);
    const rangoInvalido = Boolean(filtros.desde && filtros.hasta && filtros.desde > filtros.hasta);

    function cambiarFiltro(campo, valor) {
        setFiltros(anterior => ({ ...anterior, [campo]: valor, pagina: campo === "pagina" ? valor : 1 }));
        setAbierto(null);
    }

    useEffect(() => {
        if (rangoInvalido) {
            setCargando(false);
            setError("La fecha inicial no puede ser posterior a la final.");
            return;
        }
        let vigente = true;
        setCargando(true);
        setError("");
        const query = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== ""));
        async function consultar() {
            try {
                const respuesta = await http(`${API}?${query.toString()}`);
                if (!respuesta?.resumen || !respuesta?.detalle) throw new Error("Respuesta inesperada del monitor CAPI.");
                if (vigente) setDatos(respuesta);
            } catch (e) {
                if (vigente) setError(e?.message || "No se pudo consultar el monitor CAPI.");
            } finally {
                if (vigente) setCargando(false);
            }
        }
        consultar();
        return () => { vigente = false; };
    }, [filtros, actualizar, rangoInvalido]);

    useEffect(() => {
        const intervalo = setInterval(() => setActualizar(v => v + 1), 60000);
        return () => clearInterval(intervalo);
    }, []);

    const agencias = useMemo(() => Object.fromEntries((datos?.datasets || []).map(d => [d.linea, d.agencia])), [datos]);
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
                    <button type="button" key={id} aria-current={pestana === id ? "page" : undefined} onClick={() => setPestana(id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold sm:px-4 ${pestana === id ? "bg-[#001E50] text-white" : "text-slate-600 hover:bg-slate-50"}`}><Icono size={16} />{titulo}</button>)}
            </nav>

            {(pestana === "resultados" || pestana === "eventos") && <section className={PANEL}>
                <div className="mb-3 flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-sm font-bold text-[#001E50]"><CalendarDays size={16} /> Filtros de conversiones</h2><button type="button" className="text-xs font-semibold text-[#0074BD] hover:underline" onClick={() => { setFiltros({ ...FILTROS }); setAbierto(null); }}>Restablecer</button></div>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Campo titulo="Agencia / línea"><select className={CAMPO} value={filtros.linea} onChange={e => cambiarFiltro("linea", e.target.value)}><option value="todas">Todas las agencias</option>{Object.entries(agencias).map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}<option value="sin_linea">Sin línea identificada</option></select></Campo>
                    <Campo titulo="Canal"><select className={CAMPO} value={filtros.canal} onChange={e => cambiarFiltro("canal", e.target.value)}><option value="todos">Todos</option><option value="mensajeria">Mensajería</option><option value="offline">Offline</option></select></Campo>
                    <Campo titulo="Fecha del evento · desde"><input type="date" className={CAMPO} value={filtros.desde} onChange={e => cambiarFiltro("desde", e.target.value)} /></Campo>
                    <Campo titulo="Fecha del evento · hasta"><input type="date" className={CAMPO} value={filtros.hasta} onChange={e => cambiarFiltro("hasta", e.target.value)} /></Campo>
                </div>
                <p className="mt-3 text-xs text-slate-500">Las fechas corresponden a la conversión, no al día en que fue enviada a Meta. Sin fechas se consulta el historial registrado.</p>
            </section>}

            {datos && pestana === "resultados" && <>
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    <Indicador titulo="Conversiones enviadas" valor={numero(estados.enviado)} nota="Registradas como enviadas en el CRM" icono={Send} />
                    <Indicador titulo="Tasa de aceptación resuelta" valor={resumen.tasa_resueltos == null ? "—" : `${resumen.tasa_resueltos}%`} nota="Enviadas / (enviadas + rechazadas); no mide atribución" icono={CheckCircle2} />
                    <Indicador titulo="Compras transmitidas (MXN)" valor={moneda(resumen.importe_compras_mxn)} nota="Importe de facturas, no ingresos atribuidos por Meta" icono={Wallet} />
                    <Indicador titulo="Errores e inciertos globales" valor={numero(alertas)} nota="Todas las agencias, independientemente del filtro" icono={AlertTriangle} alerta={alertas > 0} />
                </div>
                <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                    <Seccion titulo="Evolución de conversiones" subtitulo="Enviadas agrupadas por fecha comercial; se muestran días con eventos">
                        {resumen.dias?.length ? <div className="h-72 w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={resumen.dias} margin={{ top: 8, left: -15, right: 10, bottom: 4 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" /><XAxis dataKey="fecha" tickFormatter={v => v.slice(5)} tick={{ fontSize: 11 }} minTickGap={25} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip /><Legend /><Bar dataKey="mensajeria" name="Mensajería" fill="#0074BD" stackId="1" /><Bar dataKey="offline" name="Offline" fill="#001E50" stackId="1" /></BarChart></ResponsiveContainer></div> : <Vacio />}
                    </Seccion>
                    <Seccion titulo="Eventos comerciales" subtitulo="Volumen enviado por tipo de evento; no es una tasa de embudo">
                        <div className="space-y-4">{(resumen.eventos || []).map(e => <div key={e.evento}><div className="flex items-center justify-between gap-2 text-sm"><span className="font-medium text-slate-700">{e.nombre}</span><strong className="tabular-nums text-[#001E50]">{numero(e.enviado)}</strong></div><div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#0074BD]" style={{ width: `${100 * (e.enviado || 0) / maximo}%` }} /></div><div className="mt-1 text-[11px] text-slate-500">{e.evento}{!e.enviado && " · sin envíos registrados"}</div></div>)}</div>
                    </Seccion>
                </div>
                <Seccion titulo="Distribución por agencia" subtitulo="Resultados según la línea/dataset de atribución, no necesariamente la sucursal física de la operación">
                    <Tabla columnas={["Agencia", "LeadSubmitted", "QualifiedLead", "Asistencias", "Pruebas", "Compras", "Enviados", "Pendientes", "Revisión", "Errores", "Inciertos"]}>
                        {(resumen.agencias || []).map(a => <tr key={a.linea} className="hover:bg-slate-50"><td className={`${TD} font-semibold text-[#001E50]`}>{agencia(a.linea)}</td>{["LeadSubmitted", "QualifiedLead", "AppointmentAttended", "TestDriveCompleted", "Purchase", "enviado", "pendiente", "revision", "error", "procesando"].map(k => <td key={k} className={`${TD} tabular-nums ${["error", "procesando"].includes(k) && a[k] ? "font-semibold text-rose-700" : ""}`}>{numero(a[k])}</td>)}</tr>)}
                        {!resumen.agencias?.length && <tr><td colSpan={11} className={TD}><Vacio /></td></tr>}
                    </Tabla>
                </Seccion>
            </>}

            {datos && pestana === "eventos" && <Seccion titulo="Registro de conversiones" subtitulo="Detalle paginado. Solo identificadores técnicos y respuestas resumidas; no incluye datos personales.">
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
