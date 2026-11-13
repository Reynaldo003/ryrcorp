// src/pages/JDPower/JDPowerInvitaciones.jsx
// Panel propio de Invitaciones: conserva el estilo de JD Power Ventas/Servicio.
import { useEffect, useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  BarChart2, ChevronDown, RefreshCw, Search,
  SlidersHorizontal, TableProperties,
} from "lucide-react";
import { http, buildQuery } from "../../lib/apiClient";

// Misma API del CRM; endpoint independiente de Servicio.
const RUTA_API = "/jdpower/api/invitaciones-servicio/";
const obtenerInvitacionesJDPower = (params) => http(`${RUTA_API}${buildQuery(params)}`);
const obtenerOpcionesInvitacionesJDPower = () => http(`${RUTA_API}opciones/`);
const obtenerResumenInvitacionesJDPower = (params) => http(`${RUTA_API}resumen/${buildQuery(params)}`);

const NAVY = "#0B1F5E";
const NAVY_2 = "#123C69";
const TEAL = "#0E718A";
// Nombres de las agencias habilitadas: la API sigue recibiendo solo el codigo.
const NOMBRES_AGENCIA = Object.freeze({
  "1905": "Tuxtepec",
  "2923": "Córdoba",
  "2924": "Orizaba",
  "2929": "Tuxpan",
  "2927": "Poza Rica",
});
const etiquetaAgencia = (codigo) => {
  const clave = String(codigo ?? "").trim();
  return NOMBRES_AGENCIA[clave] ? `${clave} — ${NOMBRES_AGENCIA[clave]}` : clave || "Sin código";
};
const BOTONES_AGENCIA = [
  ["Todas", "Todas"], ["2923", "Córdoba"], ["2924", "Orizaba"],
  ["2929", "Tuxpan"], ["1905", "Tuxtepec"], ["2927", "Poza Rica"],
];
const PALETA = ["#0B1F5E", "#0E718A", "#86B8C8", "#00A651", "#F0A500", "#D85A30", "#7F77DD", "#D4537E"];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MESES_CORTOS = MESES.map((mes) => mes.toLowerCase());
const FECHA_MX = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Mexico_City", year: "numeric", month: "numeric",
}).formatToParts(new Date()).map(({ type, value }) => [type, value]));
const ANIO_ACTUAL = FECHA_MX.year;
const MES_ACTUAL = String(Number(FECHA_MX.month));
const PAGINA_TAMANO = 50;
const FILTROS_INICIALES = {
  anio: "Todos", mes: "Todos", estatus: "Todos", canal_envio: "Todos",
  codigo_concesionaria: "Todas", modelo: "Todos", tipo_servicio: "Todos",
};
const OPCIONES_VACIAS = { anios: [], anio_mes: [], estatuses: [], canales_envio: [], concesionarias: [], modelos: [], tipos_servicio: [] };
const RESUMEN_VACIO = { total: 0, finalizadas: 0, no_finalizadas: 0, pendientes_mas_15: 0, rebotadas: 0,
  whatsapp: 0, email: 0, por_estatus: [], por_canal: [], por_mes: [], por_agencia: [], por_modelo: [],
  por_antiguedad: [], por_motivo_rebote: [], por_recordatorios: [], por_tipo_servicio: [] };
const TOOLTIP_STYLE = { fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb", boxShadow: "0 4px 12px rgba(0,0,0,.08)" };
const num = (v) => Number(v || 0).toLocaleString("es-MX");
const texto = (v) => v === null || v === undefined || v === "" ? "—" : String(v);
const acortar = (v, max = 20) => {
  const s = String(v || "");
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};
const fecha = (v) => {
  if (!v) return "—";
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d\d)-(\d\d)/);
  if (!m) return s;
  return `${m[3]}/${m[2]}/${m[1]}${s.length >= 16 ? ` ${s.slice(11, 16)}` : ""}`;
};
const statusClase = (s) => {
  const v = String(s || "").toLowerCase();
  if (v === "finalizada") return "bg-emerald-50 text-emerald-700";
  if (v.includes("rebot")) return "bg-red-50 text-red-700";
  if (v.includes("pendiente") || v.includes("enviada")) return "bg-amber-50 text-amber-700";
  return "bg-blue-50 text-blue-700";
};

function StatCard({ label, value, sub, color = NAVY }) {
  return <div className="relative min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white px-3 py-3 shadow-sm">
    <div className="absolute left-0 top-0 h-full w-1 rounded-l-xl" style={{ backgroundColor: color }}/>
    <p title={label} className="mb-1 truncate pl-1 text-[9px] font-semibold uppercase tracking-wide text-gray-400 sm:text-[10px]">{label}</p>
    <p className="truncate pl-1 text-[clamp(1.375rem,2vw,2rem)] font-black leading-none text-gray-800">{num(value)}</p>
    {sub && <p title={sub} className="mt-1 truncate pl-1 text-[10px] text-gray-400">{sub}</p>}
  </div>;
}

function SelectField({ label, value, onChange, children }) {
  return <div>
    <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400">{label}</label>
    <div className="relative">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        className="h-[38px] min-w-[145px] appearance-none rounded-lg border border-gray-200 bg-white py-2 pl-3 pr-8 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-200">
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-400"/>
    </div>
  </div>;
}

function ChartCard({ title, subtitle, children, className = "" }) {
  return <div className={`min-w-0 rounded-xl border border-gray-200 bg-white p-5 shadow-sm ${className}`}>
    <p className="text-lg font-bold" style={{ color: NAVY }}>{title}</p>
    {subtitle && <p className="mb-4 text-sm text-gray-400">{subtitle}</p>}
    {children}
  </div>;
}

function EmptyChart() { return <p className="flex h-[270px] items-center justify-center text-sm text-gray-400">Sin información para los filtros seleccionados.</p>; }

function normalizarEstatus(estatus) {
  const ordenados = [...(estatus || [])]
    .map((i) => ({ name: i.estatus || "Sin estatus", value: Number(i.total || 0) }))
    .sort((a, b) => b.value - a.value);

  const principales = ordenados.slice(0, 8);
  const resto = ordenados.slice(8).reduce((acc, item) => acc + item.value, 0);
  if (resto > 0) principales.push({ name: "Otros", value: resto });
  return principales;
}

function VistaGraficas({ resumen, soloRecientes = true }) {
  const estatus = normalizarEstatus(resumen.por_estatus);
  const canales = (resumen.por_canal || []).map((i) => ({ name: i.canal_envio || "Sin canal", value: i.total }));
  const meses = (resumen.por_mes || []).map((i) => ({ ...i, name: i.mes, total: Number(i.total || 0) }));
  const agencias = (resumen.por_agencia || []).map((i) => ({ name: etiquetaAgencia(i.codigo_concesionaria), total: i.total }));
  const servicios = (resumen.por_tipo_servicio || []).map((i) => ({ name: i.tipo_servicio || "Sin tipo", total: i.total }));
  const antiguedad = resumen.por_antiguedad || [];
  const rebotes = resumen.por_motivo_rebote || [];
  const recordatorios = resumen.por_recordatorios || [];
  const tasaRebote = resumen.total ? (100 * resumen.rebotadas / resumen.total).toFixed(1) : "0.0";

  return <div className="space-y-5">
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <ChartCard title={soloRecientes ? "Invitaciones para seguimiento" : "Pendientes del mes"}
        subtitle={soloRecientes ? "No finalizadas, enviadas hace 15 días o menos" : "No finalizadas, enviadas en el mes seleccionado"}>
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-4">
          <p className="text-6xl font-black text-gray-700">{num(resumen.total)}</p>
          <p className="text-center text-sm text-gray-500">Invitaciones pendientes de respuesta</p>
        </div>
      </ChartCard>
      <ChartCard title="Estatus de invitaciones" subtitle="Top de estatus">
        {estatus.length ? <ResponsiveContainer width="100%" height={320}>
          <BarChart data={estatus} layout="vertical" margin={{ top: 8, right: 18, left: 25, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0"/>
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }}/>
            <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} tickFormatter={(v) => acortar(v, 18)}/>
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v, _k, item) => [num(v), item?.payload?.name || "Estatus"]} labelFormatter={() => ""}/>
            <Bar dataKey="value" radius={[0, 5, 5, 0]}>
              {estatus.map((i, idx) => <Cell key={`${i.name}-${idx}`} fill={PALETA[idx % PALETA.length]}/>) }
            </Bar>
          </BarChart>
        </ResponsiveContainer> : <EmptyChart/>}
      </ChartCard>
      <ChartCard title="Seguimiento y rebotes" subtitle="Casos que requieren atención y problemas de entrega">
        <div className="flex min-h-[290px] flex-col items-center justify-center gap-5">
          <div><p className="text-center text-5xl font-black text-gray-700">{tasaRebote}%</p><p className="mt-1 text-center text-sm text-gray-500">Tasa de rebote</p></div>
          <div className="w-full max-w-sm space-y-3">
            <div className="flex justify-between text-sm"><span className="font-semibold text-amber-700">{soloRecientes ? "Pendientes 0–15 días" : "Pendientes +15 días"}</span><span className="font-bold text-amber-700">{num(soloRecientes ? resumen.total : resumen.pendientes_mas_15)}</span></div>
            <div className="flex justify-between text-sm"><span className="font-semibold text-gray-600">Rebotadas</span><span className="font-bold text-red-600">{num(resumen.rebotadas)}</span></div>
            <div className="flex justify-between text-sm"><span className="font-semibold text-gray-600">No finalizadas</span><span className="font-bold text-gray-700">{num(resumen.no_finalizadas)}</span></div>
          </div>
        </div>
      </ChartCard>
    </div>
    {/* Analítica operativa: usa exactamente los filtros del listado y KPIs. */}
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <ChartCard title="Antigüedad de no finalizadas" subtitle="Días desde el envío de la invitación">
        {antiguedad.some((i) => i.total > 0) ? <ResponsiveContainer width="100%" height={310}>
          <BarChart data={antiguedad} layout="vertical" margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0"/>
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }}/>
            <YAxis type="category" dataKey="rango" width={99} tick={{ fontSize: 11 }}/>
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [num(v), "No finalizadas"]}/>
            <Bar dataKey="total" name="No finalizadas" radius={[0, 5, 5, 0]}>
              {antiguedad.map((i, idx) => <Cell key={i.rango} fill={
                ["#86B8C8", "#E3B74A", "#D97706", "#D85A30", "#A83232", "#93A3B8"][idx % 6]
              }/>)}
            </Bar>
          </BarChart>
        </ResponsiveContainer> : <EmptyChart/>}
      </ChartCard>
      <ChartCard title="Motivos de rebote" subtitle="Fallas de entrega por motivo y canal">
        {rebotes.length ? <ResponsiveContainer width="100%" height={310}>
          <BarChart data={rebotes} layout="vertical" margin={{ top: 8, right: 12, left: 6, bottom: 6 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0"/>
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }}/>
            <YAxis type="category" dataKey="motivo" width={119} tick={{ fontSize: 10 }} tickFormatter={(v) => acortar(v, 18)}/>
            <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(v) => v} formatter={(v, k) => [num(v), k]}/>
            <Legend wrapperStyle={{ fontSize: 10 }}/>
            <Bar dataKey="whatsapp" name="WhatsApp" stackId="rebotes" fill={NAVY}/>
            <Bar dataKey="email" name="E-mail" stackId="rebotes" fill={TEAL}/>
            <Bar dataKey="otros" name="Otros" stackId="rebotes" fill="#93A3B8" radius={[0, 5, 5, 0]}/>
          </BarChart>
        </ResponsiveContainer> : <EmptyChart/>}
      </ChartCard>
      <ChartCard title="Estado según recordatorios" subtitle="0, 1 o 2 recordatorios registrados">
        {recordatorios.some((i) => i.total > 0) ? <>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={recordatorios} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0"/>
              <XAxis dataKey="grupo" tick={{ fontSize: 11 }}/>
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false}/>
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v, k) => [num(v), k]}/>
              <Legend wrapperStyle={{ fontSize: 10 }}/>
              <Bar dataKey="rebotadas" name="Rebotadas" stackId="estado" fill="#D85A30"/>
              <Bar dataKey="otras" name="Otras no finalizadas" stackId="estado" fill="#93A3B8" radius={[5, 5, 0, 0]}/>
            </BarChart>
          </ResponsiveContainer>
          <p className="mt-1 text-[11px] text-gray-400">Comparación descriptiva; no mide el efecto causal del recordatorio.</p>
        </> : <EmptyChart/>}
      </ChartCard>
    </div>
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <ChartCard title="Tendencia mensual de invitaciones" subtitle="Volumen por mes de campaña">
        {meses.length ? <ResponsiveContainer width="100%" height={310}>
          <ComposedChart data={meses} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0"/>
            <XAxis dataKey="name" tick={{ fontSize: 11 }}/><YAxis tick={{ fontSize: 11 }}/>
            <Tooltip content={({ active, payload, label }) => active && payload?.length ? (
              <div className="bg-white px-3 py-2" style={TOOLTIP_STYLE}>
                <p className="text-xs text-gray-500">{label}</p>
                <p className="text-xs font-semibold" style={{ color: NAVY }}>{num(payload[0].value)} invitaciones</p>
              </div>
            ) : null}/>
            <Bar dataKey="total" name="Invitaciones" fill="#B9DFEA" maxBarSize={38} radius={[4, 4, 0, 0]}/>
            <Line type="monotone" dataKey="total" name="Invitaciones" stroke={NAVY} strokeWidth={3} dot={{ r: 4 }}/>
          </ComposedChart>
        </ResponsiveContainer> : <EmptyChart/>}
      </ChartCard>
      <ChartCard title="Invitaciones por concesionaria" subtitle="Comparativo de las agencias con más invitaciones">
        {agencias.length ? <ResponsiveContainer width="100%" height={310}>
          <BarChart data={agencias} margin={{ top: 10, right: 10, left: -10, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0"/>
            <XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} tickMargin={8} height={40}/><YAxis allowDecimals={false} tick={{ fontSize: 11 }}/>
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [num(v), "Invitaciones"]}/>
            <Bar dataKey="total" name="Invitaciones" fill={TEAL} radius={[5, 5, 0, 0]}/>
          </BarChart>
        </ResponsiveContainer> : <EmptyChart/>}
      </ChartCard>
    </div>
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <ChartCard title="Tipos de servicio" subtitle="Servicios con más invitaciones">
        {servicios.length ? <ResponsiveContainer width="100%" height={310}>
          <BarChart data={servicios} layout="vertical" margin={{ top: 5, right: 22, left: 28, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0"/>
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }}/>
            <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} tickFormatter={(v) => acortar(v, 16)}/>
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v, _k, item) => [num(v), item?.payload?.name || "Modelo"]} labelFormatter={() => ""}/>
            <Bar dataKey="total" fill={NAVY_2} radius={[0, 5, 5, 0]}/>
          </BarChart>
        </ResponsiveContainer> : <EmptyChart/>}
      </ChartCard>
      <ChartCard title="Canales de envío" subtitle="WhatsApp, correo electrónico y otros">
        {canales.length ? <ResponsiveContainer width="100%" height={280}>
          <PieChart><Pie data={canales} nameKey="name" dataKey="value" innerRadius={55} outerRadius={95}>
            {canales.map((i, idx) => <Cell key={`${i.name}-${idx}`} fill={PALETA[idx % PALETA.length]}/>)}</Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [num(v), "Invitaciones"]}/><Legend wrapperStyle={{ fontSize: 11 }}/>
          </PieChart>
        </ResponsiveContainer> : <EmptyChart/>}
      </ChartCard>
    </div>
  </div>;
}

function VistaTabla({ filas, loading, soloRecientes = true }) {
  const headers = ["ID servicio", "ID muestra", "Periodo", "Fecha servicio", "Tipo servicio", "Estatus", "Seguimiento", "Canal", "Concesionaria", "Cliente", "Asesor", "Modelo", "Chasis", "Fecha envío", "Primer recordatorio", "Segundo recordatorio", "Razón rebote"];
  return <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
    <div className="overflow-x-auto"><table className="min-w-full text-xs leading-snug">
      <thead><tr style={{ backgroundColor: NAVY }} className="text-left text-white">
        {headers.map((h) => <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">{h}</th>)}
      </tr></thead>
      <tbody>{filas.map((i, idx) => <tr key={i.id ?? `${i.codigo_concesionaria}-${i.id_muestra}-${idx}`}
        className={`border-t border-gray-100 hover:bg-blue-50/40 ${i.requiere_seguimiento ? "bg-amber-50/60" : idx % 2 === 0 ? "bg-white" : "bg-gray-50/40"}`}>
        <td className="whitespace-nowrap px-3 py-2 font-bold text-gray-800">{texto(i.id_servicio)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{texto(i.id_muestra)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{texto(i.periodo)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{fecha(i.fecha_servicio)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{texto(i.tipo_servicio)}</td>
        <td className="whitespace-nowrap px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClase(i.estatus)}`}>{texto(i.estatus)}</span></td>
        <td className="whitespace-nowrap px-3 py-2">{i.requiere_seguimiento ?
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Pendiente +15 días</span> : soloRecientes ?
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">Pendiente 0–15 días</span> :
          <span className="text-gray-400">—</span>}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{texto(i.canal_envio)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600" title={i.concesionaria || ""}>{texto(i.codigo_concesionaria)}</td>
        <td className="w-[180px] min-w-[180px] px-3 py-2 text-gray-700">
          <span className="block font-semibold" title={i.cliente_nombre || i.cliente_candidato || ""}>{texto(i.cliente_nombre || i.cliente_candidato)}</span>
        </td>
        <td className="w-[200px] min-w-[200px] px-3 py-2 text-gray-700">
          <span className="block font-semibold" title={i.asesor_nombre || i.asesor_candidato || ""}>{texto(i.asesor_nombre || i.asesor_candidato)}</span>
        </td>
        <td className="max-w-[170px] truncate px-3 py-2 text-gray-600">{texto(i.modelo)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{texto(i.chasis)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{fecha(i.fecha_envio_encuesta)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{fecha(i.primer_recordatorio)}</td>
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">{fecha(i.segundo_recordatorio)}</td>
        <td className="max-w-[280px] truncate px-3 py-2 text-gray-600" title={i.razon_rebote || ""}>{texto(i.razon_rebote)}</td>
      </tr>)}
        {!filas.length && <tr><td colSpan={headers.length} className="px-4 py-10 text-center text-gray-400">{loading ? "Cargando invitaciones…" : "Sin invitaciones para los filtros seleccionados."}</td></tr>}
      </tbody>
    </table></div>
  </div>;
}

export default function JDPowerInvitacionesServicio() {
  const [vista, setVista] = useState("graficas");
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [verMesCompleto, setVerMesCompleto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [busquedaAplicada, setBusquedaAplicada] = useState("");
  const [pagina, setPagina] = useState(1);
  const [recarga, setRecarga] = useState(0);
  const [opciones, setOpciones] = useState(OPCIONES_VACIAS);
  const [resumen, setResumen] = useState(RESUMEN_VACIO);
  const [resultado, setResultado] = useState({ count: 0, results: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => { setBusquedaAplicada(busqueda.trim()); setPagina(1); }, 350);
    return () => clearTimeout(timer);
  }, [busqueda]);

  useEffect(() => {
    const controller = new AbortController();
    obtenerOpcionesInvitacionesJDPower({ signal: controller.signal })
      .then((v) => { if (!controller.signal.aborted) setOpciones({ ...OPCIONES_VACIAS, ...v }); })
      .catch((e) => { if (!controller.signal.aborted) setError(e.message || String(e)); });
    return () => controller.abort();
  }, [recarga]);

  // Solo el listado depende de la pagina actual.
  useEffect(() => {
    const controller = new AbortController();
    const params = { ...filtros, ...(verMesCompleto ? { vista_pendientes: "mes" } : {}), search: busquedaAplicada, page: pagina, page_size: PAGINA_TAMANO, ordering: "-fecha_envio_encuesta" };
    setCargando(true); setError("");
    obtenerInvitacionesJDPower(params, { signal: controller.signal })
      .then((listado) => {
        if (controller.signal.aborted) return;
        setResultado(listado && Array.isArray(listado.results) ? listado : { count: 0, results: [] });
      })
      .catch((e) => { if (!controller.signal.aborted) setError(e.message || String(e)); })
      .finally(() => { if (!controller.signal.aborted) setCargando(false); });
    return () => controller.abort();
  }, [filtros, verMesCompleto, busquedaAplicada, pagina, recarga]);

  // Los contadores y graficas solo dependen de filtros, NO de page.
  useEffect(() => {
    const controller = new AbortController();
    const params = { ...filtros, ...(verMesCompleto ? { vista_pendientes: "mes" } : {}), search: busquedaAplicada };
    obtenerResumenInvitacionesJDPower(params, { signal: controller.signal })
      .then((resumenNuevo) => {
        if (!controller.signal.aborted) setResumen({ ...RESUMEN_VACIO, ...resumenNuevo });
      })
      .catch((e) => { if (!controller.signal.aborted) setError(e.message || String(e)); });
    return () => controller.abort();
  }, [filtros, verMesCompleto, busquedaAplicada, recarga]);

  const disponiblesAnio = (opciones.anios || []).map(String);
  const disponiblesMes = useMemo(() => {
    const pares = (opciones.anio_mes || []).filter((i) => filtros.anio === "Todos" || String(i.anio) === String(filtros.anio));
    return [...new Set(pares.map((i) => Number(i.mes)))];
  }, [opciones.anio_mes, filtros.anio]);
  const cambio = (campo, valor) => {
    setPagina(1);
    setFiltros((prev) => campo === "anio" ? { ...prev, anio: valor, mes: MES_ACTUAL } : { ...prev, [campo]: valor });
  };
  const alternarVistaMes = () => {
    setPagina(1);
    setVerMesCompleto((prev) => !prev);
    setFiltros((prev) => ({ ...prev,
      anio: verMesCompleto ? "Todos" : ANIO_ACTUAL,
      mes: verMesCompleto ? "Todos" : MES_ACTUAL,
    }));
  };
  const limpiar = () => { setFiltros(FILTROS_INICIALES); setVerMesCompleto(false); setBusqueda(""); setPagina(1); };
  const recargar = () => setRecarga((v) => v + 1);
  const paginas = Math.max(1, Math.ceil(Number(resultado.count || 0) / PAGINA_TAMANO));
  const filas = resultado.results || [];

  return <div className="space-y-5 p-1">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-black text-gray-800">JD Power — Invitaciones Servicio</h2>
        <p className="text-xs text-gray-500">{verMesCompleto
          ? `Consulta de ${MESES[Number(filtros.mes) - 1] || "mes"} ${filtros.anio}: solo invitaciones no finalizadas enviadas en ese mes.`
          : "Seguimiento automático: solo invitaciones no finalizadas enviadas en los últimos 15 días."}</p></div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={alternarVistaMes} aria-pressed={verMesCompleto}
          className={`rounded-lg border px-4 py-2 text-sm font-semibold ${verMesCompleto ? "border-blue-300 bg-blue-50 text-blue-800" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>
          {verMesCompleto ? "Volver a recientes (0–15 días)" : "Ver pendientes del mes"}
        </button>
        <button onClick={recargar} className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50">
          <RefreshCw size={15}/> Actualizar
        </button>
        {["tabla", "graficas"].map((v) => <button key={v} onClick={() => setVista(v)}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold ${vista === v ? "border-transparent text-white" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}`}
          style={vista === v ? { backgroundColor: NAVY } : {}}>
          {v === "tabla" ? <><TableProperties size={15}/> Tabla</> : <><BarChart2 size={15}/> Gráficas</>}
        </button>)}
      </div>
    </div>
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-gray-50/70 px-4 py-3">
        <SlidersHorizontal size={15} className="text-gray-400"/>
        {verMesCompleto && <>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Año de envío</span>
        {disponiblesAnio.map((a) => <button key={a} onClick={() => cambio("anio", a)}
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${filtros.anio === a ? "border-transparent text-white" : "border-gray-300 bg-white text-gray-600 hover:border-blue-300"}`}
          style={filtros.anio === a ? { backgroundColor: NAVY } : {}}>{a}</button>)}
        <span aria-hidden="true" className="mx-2 hidden h-7 w-px bg-gray-300 sm:block"/>
        </>}
        <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Agencias</span>
        {BOTONES_AGENCIA.map(([codigo, nombre]) => (
          <button key={codigo} type="button" aria-pressed={filtros.codigo_concesionaria === codigo}
            onClick={() => cambio("codigo_concesionaria", codigo !== "Todas" && filtros.codigo_concesionaria === codigo ? "Todas" : codigo)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${filtros.codigo_concesionaria === codigo ? "border-transparent text-white" : "border-gray-300 bg-white text-gray-600 hover:border-blue-300"}`}
            style={filtros.codigo_concesionaria === codigo ? { backgroundColor: NAVY } : {}}>{nombre}</button>
        ))}
      </div>
      {verMesCompleto && <div className="flex flex-wrap items-center gap-1 border-b border-gray-200 px-4 py-3">
        <span className="mr-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">Mes de envío</span>
        {MESES_CORTOS.map((m, idx) => {
          const valor = String(idx + 1);
          const disponible = filtros.anio === "Todos" || disponiblesMes.includes(idx + 1);
          return <button key={m} disabled={!disponible} onClick={() => cambio("mes", valor)}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${filtros.mes === valor ? "border-transparent text-white" : disponible ? "border-gray-200 bg-white text-gray-600 hover:border-blue-300 hover:bg-blue-50" : "cursor-not-allowed border-gray-100 bg-gray-50 text-gray-300"}`}
            style={filtros.mes === valor ? { backgroundColor: NAVY } : {}}>{m}</button>;
        })}
      </div>}
      <div className="flex flex-wrap items-end gap-4 px-4 py-3">
        <SelectField label="Estatus" value={filtros.estatus} onChange={(v) => cambio("estatus", v)}>
          <option value="Todos">Todos</option>{(opciones.estatuses || []).filter((v) => String(v).trim().toLowerCase() !== "finalizada").map((v) => <option key={v}>{v}</option>)}
        </SelectField>
        <SelectField label="Canal de envío" value={filtros.canal_envio} onChange={(v) => cambio("canal_envio", v)}>
          <option value="Todos">Todos</option>{(opciones.canales_envio || []).map((v) => <option key={v}>{v}</option>)}
        </SelectField>
        <SelectField label="Código concesionaria" value={filtros.codigo_concesionaria} onChange={(v) => cambio("codigo_concesionaria", v)}>
          <option value="Todas">Todas</option>{(opciones.concesionarias || []).map((i) => <option key={i.codigo_concesionaria} value={i.codigo_concesionaria}>{etiquetaAgencia(i.codigo_concesionaria)}</option>)}
        </SelectField>
        <SelectField label="Tipo de servicio" value={filtros.tipo_servicio} onChange={(v) => cambio("tipo_servicio", v)}>
          <option value="Todos">Todos</option>{(opciones.tipos_servicio || []).map((v) => <option key={v}>{v}</option>)}
        </SelectField>
        <SelectField label="Modelo" value={filtros.modelo} onChange={(v) => cambio("modelo", v)}>
          <option value="Todos">Todos</option>{(opciones.modelos || []).map((v) => <option key={v}>{v}</option>)}
        </SelectField>
        <div className="min-w-[260px] flex-1"><label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-gray-400">Buscar</label>
          <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
            <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="ID, muestra, chasis, modelo, rebote..."
              className="h-[38px] w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-200"/>
          </div></div>
        <button onClick={limpiar} className="h-[38px] rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-600 hover:bg-gray-50">Limpiar</button>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
      <StatCard label={verMesCompleto ? "Pendientes del mes" : "Pendientes 0–15 días"} value={resumen.total} sub="Invitaciones de servicio" color={NAVY}/>
      <StatCard label="No finalizadas" value={resumen.no_finalizadas} sub="Todos los demás estatus" color="#F0A500"/>
      {verMesCompleto && <StatCard label="Pendientes +15 días" value={resumen.pendientes_mas_15} sub="Requieren revisión" color="#D97706"/>}
      <StatCard label="Rebotadas" value={resumen.rebotadas} sub="No entregadas" color="#D85A30"/>
      <StatCard label="WhatsApp" value={resumen.whatsapp} sub="Canal de envío" color={TEAL}/>
      <StatCard label="E-mail" value={resumen.email} sub="Canal de envío" color="#86B8C8"/>
    </div>
    {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">Error al cargar Invitaciones: {error}</div>}
    {cargando && <p className="text-sm text-gray-500">Actualizando información…</p>}
    {vista === "graficas" ? <VistaGraficas resumen={resumen} soloRecientes={!verMesCompleto}/> : <>
      <VistaTabla filas={filas} loading={cargando} soloRecientes={!verMesCompleto}/>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">
        <span>{num(resultado.count)} resultados · página {pagina} de {paginas}</span>
        <div className="flex items-center gap-2">
          <button disabled={pagina <= 1 || cargando} onClick={() => setPagina((n) => Math.max(1, n - 1))} className="rounded-lg border border-gray-200 px-4 py-2 disabled:opacity-40">Anterior</button>
          <button disabled={pagina >= paginas || cargando} onClick={() => setPagina((n) => Math.min(paginas, n + 1))} className="rounded-lg border border-gray-200 px-4 py-2 disabled:opacity-40">Siguiente</button>
        </div>
      </div>
    </>}
  </div>;
}
