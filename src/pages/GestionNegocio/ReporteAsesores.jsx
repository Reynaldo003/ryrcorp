import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Users, CalendarDays, CarFront, KeyRound, FileDown, RefreshCw, Search, ChevronDown, ChevronRight } from 'lucide-react';
import { apiReporteAsesores } from '../../lib/apiReporteAsesores';
import { useAuth } from '../../auth/AuthContext';
import { puedeVerReporteAsesores } from '../../config/interfaces';

const MESES = ['Todo el año','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const METRICAS = [ ['prospectos','Prospectos digitales',Users], ['citas','Citas concertadas',CalendarDays], ['pruebas','Pruebas registradas',CarFront], ['entregas','Entregas realizadas',KeyRound], ['piso','Registros de piso',Users], ['creditos','Solicitudes de crédito',FileDown], ['avaluos','Avalúos',CarFront], ['facturadas_digitales','Ventas digitales',KeyRound] ];
const formato = n => n == null ? '—' : Number(n).toLocaleString('es-MX');
const valorMetrica = (f,k,estado) => k === 'facturadas' && !estado?.disponible ? null : f?.[k] ?? null;
const normaliza = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const csv = v => `"${(typeof v==='number'&&Number.isFinite(v)?String(v):String(v ?? '').replace(/^([=+\-@\t\r])/,"'$1")).replace(/"/g,'""')}"`;
const dinero = n => n == null ? '—' : Number(n).toLocaleString('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2});
const pct = (n,d) => n==null || !(Number(d)>0) ? null : 100*Number(n)/Number(d);
const resta = (a,b) => a==null || b==null ? null : Number(a)-Number(b);
const CAMPOS_VN = [
  ['vn_ingresos','Ingresos de ventas','m'],['vn_costo','Costo de ventas','m'],
  ['vn_utilidad','Utilidad estimada de ventas','m'],['vn_margen','Margen de ventas','p'],
  ['vn_unidades','Ventas nuevos','n'],
  ['vu_unidades','Ventas usados','n'],
  ['vu_ingresos','Ingresos usados','m'],['vu_costo','Costo usados','m'],['vu_utilidad','Utilidad usados','m'],['vu_margen','Margen usados','p'],
  ['vn_vwfs','Unidades vendidas VWFS','n'],['vn_penetracion','Penetración VWFS en ventas','p'],
];
const CAMPOS_SF = [["sf_prospectos", "Prospectos SF", "n"], ["sf_calificados", "Calificados SF", "n"], ["sf_cotizaciones", "Cotizaciones SF", "n"], ["sf_procesos", "Procesos SF", "n"], ["sf_cerrados", "Cerrados SF", "n"], ["sf_vinculados", "Vinculados SF", "n"], ["sf_detalles", "Detalles Py SF", "n"], ["sf_ganados", "Ganados SF", "n"], ["sf_financiados", "Financiados SF", "n"], ["sf_pruebas", "Pruebas SF", "n"], ["sf_pruebas_realizadas", "Pruebas realizadas SF", "n"], ["sf_act_prospectos", "Activ. prospectos SF", "n"], ["sf_act_procesos", "Activ. procesos SF", "n"], ["sf_act_prospectos_cerradas", "Activ. prospectos cerradas SF", "n"], ["sf_act_procesos_cerradas", "Activ. procesos cerradas SF", "n"], ["sf_facturas", "Facturas SF", "n"], ["sf_entregas", "Entregas SF", "n"], ["sf_facturado", "Facturado SF", "m"], ["sf_previsto", "Ingresos previstos SF", "m"], ["sf_oportunidades", "Oportunidades SF", "m"], ["sf_monto_financiar", "Monto a financiar SF", "m"], ["sf_valor_entregas", "Valor entregas SF", "m"], ["sf_horas_contacto", "Horas primer contacto SF", "d"]];
const valorSF = (f,k,estado) => !estado?.disponible || !f ? null : k==='sf_horas_contacto' ? (Number(f.sf_horas_n)>0?Number(f.sf_horas_suma)/Number(f.sf_horas_n):null) : f[k] ?? null;
const CAMPOS_FINANZAS = new Set(['vn_ingresos','vn_costo','vn_utilidad','vn_margen','vu_ingresos','vu_costo','vu_utilidad','vu_margen']);
function valorVN(f,k,estado) {
  if(k.startsWith('vu_')) {
    if(!estado?.usadosDisponible || !f || (CAMPOS_FINANZAS.has(k)&&!estado.finanzas_permitidas)) return null;
    if(k==='vu_utilidad') return resta(f.vu_ingresos,f.vu_costo);
    if(k==='vu_margen') return pct(resta(f.vu_ingresos,f.vu_costo),f.vu_ingresos);
    return f[k] ?? null;
  }
  if (!estado?.disponible || !f || (CAMPOS_FINANZAS.has(k)&&!estado.finanzas_permitidas)) return null;
  if(k==='vn_utilidad') return resta(f.vn_ingresos,f.vn_costo);
  if(k==='vn_margen') return pct(resta(f.vn_ingresos,f.vn_costo),f.vn_ingresos);
  if(k==='vn_penetracion') return pct(f.vn_vwfs,f.vn_unidades);
  return f[k] ?? null;
}
const formatoVN = (n,t) => n==null?'—':t==='m'?dinero(n):t==='p'?`${Number(n).toFixed(1)}%`:t==='d'?Number(n).toLocaleString('es-MX',{maximumFractionDigits:1}):formato(n);
function sumaCampos(filas,campo) {
  return filas.reduce((a,f)=>{for(const [k,v] of Object.entries(f[campo] || {})) a[k]=(a[k] || 0)+Number(v || 0);return a;},Object.create(null));
}
const COLORES = ['#2563eb','#0891b2','#d97706','#059669'];
const CLASE_INPUT = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-base text-[#001E50] outline-none focus:border-blue-500';

function parametrosPeriodo(anio,mes,agencia,compararIgual) {
    const ahora = new Date();
    const previoAnio = mes <= 1 ? anio-1 : anio;
    const previoMes = mes === 0 ? 0 : mes === 1 ? 12 : mes-1;
    const corriente = anio === ahora.getFullYear() && (mes === 0 || mes === ahora.getMonth()+1);
    const fechaISO = (y,m,d) => `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const paramsPrev = {anio:previoAnio,mes:previoMes,agencia};
    const paramsAct = {anio,mes,agencia};
    if (compararIgual && corriente) {
      const m = ahora.getMonth()+1;
      const pm = mes === 0 ? m : previoMes;
      const dia = Math.min(ahora.getDate(),new Date(previoAnio,pm,0).getDate());
      paramsPrev.hasta = fechaISO(previoAnio,pm,dia);
      paramsAct.hasta = fechaISO(anio,m,dia);
    }
    return {paramsPrev,paramsAct};
}

export default function ReporteAsesores() {
  const { user, ready } = useAuth();
  if (ready === false || !user) return null;
  if (!puedeVerReporteAsesores(user)) return <div role="alert" className="m-6 rounded-lg border border-slate-200 p-6 text-[#131E5C]">No tienes permiso para consultar el reporte por asesores.</div>;
  return <ReporteContenido key={user.id_usuario || user.id || user.usuario} />;
}

function ReporteContenido() {
  const hoy = new Date();
  const [anio,setAnio] = useState(hoy.getFullYear());
  const [mes,setMes] = useState(hoy.getMonth()+1);
  const [agencia,setAgencia] = useState('');
  const [buscar,setBuscar] = useState('');
  const [tipo,setTipo] = useState('');
  const [business,setBusiness] = useState('');
  const [orden,setOrden] = useState('entregas');
  const [recarga,setRecarga] = useState(0);
  const [expandido,setExpandido] = useState('');
  const [detalleVenta,setDetalleVenta] = useState(null);
  const [estadoComparativo,setEstadoComparativo] = useState('cargando');
  const [anterior,setAnterior] = useState(null);
  const [compararIgual,setCompararIgual] = useState(true);
  const [data,setData] = useState(null);
  const [agenciasPermitidas,setAgenciasPermitidas] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const tablaScroll = useRef(null);
  const barraScroll = useRef(null);
  useEffect(() => {
    const tabla = tablaScroll.current;
    const barra = barraScroll.current;
    const contenido = tabla?.querySelector('table');
    if (!tabla || !barra || !contenido) return;
    const ajustar = () => {
      barra.style.width = `${tabla.clientWidth}px`;
      barra.firstElementChild.style.width = `${tabla.scrollWidth}px`;
      barra.scrollLeft = tabla.scrollLeft;
    };
    const desdeTabla = () => { if (barra.scrollLeft !== tabla.scrollLeft) barra.scrollLeft = tabla.scrollLeft; };
    const desdeBarra = () => { if (tabla.scrollLeft !== barra.scrollLeft) tabla.scrollLeft = barra.scrollLeft; };
    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(tabla); observador.observe(contenido);
    tabla.addEventListener('scroll', desdeTabla);
    barra.addEventListener('scroll', desdeBarra);
    return () => { observador.disconnect(); tabla.removeEventListener('scroll', desdeTabla); barra.removeEventListener('scroll', desdeBarra); };
  }, []);

  const parametros = useMemo(()=>parametrosPeriodo(anio,mes,agencia,compararIgual),[anio,mes,agencia,compararIgual,recarga]);
  useEffect(() => {
    let activo = true;
    setLoading(true); setError(''); setData(null); setExpandido(''); setDetalleVenta(null);
    apiReporteAsesores.list(parametros.paramsAct).then(res => { if(activo) { setData(res); setAgenciasPermitidas(Array.isArray(res?.agencias_permitidas) ? res.agencias_permitidas : []); } })
      .catch(err => { if(activo) setError(err?.message || 'No se pudo consultar el reporte'); })
      .finally(() => { if(activo) setLoading(false); });
    return () => { activo = false; };
  },[parametros]);

  useEffect(() => {
    let activo = true; setAnterior(null); setEstadoComparativo('cargando');
    const {paramsPrev} = parametros;
    apiReporteAsesores.list(paramsPrev)
      .then(p=>{if(activo){setAnterior(p);setEstadoComparativo('listo');}}).catch(()=>{if(activo)setEstadoComparativo('error');});
    return ()=>{activo=false;};
  },[parametros]);

  const estadoVN = useMemo(()=>({...data?.ventas_vn_estado,usadosDisponible:data?.ventas_vu_estado?.disponible}),[data]);
  const camposVN = useMemo(()=>CAMPOS_VN.filter(([k])=>!CAMPOS_FINANZAS.has(k)||estadoVN?.finanzas_permitidas),[estadoVN]);
  const camposTotales = camposVN.filter(([k])=>['vn_unidades','vu_unidades'].includes(k));
  const camposResto = camposVN.filter(([k])=>!['vn_unidades','vu_unidades'].includes(k));
  const estadoSF=data?.salesforce_estado;
  const camposSF=estadoSF?.permitido?CAMPOS_SF.filter(([k])=>k!=='sf_prospectos'):[];
  const ordenValor = f => orden.startsWith('sf_') ? valorSF(f,orden,estadoSF) : (orden.startsWith('vn_') || orden.startsWith('vu_')) ? valorVN(f,orden,estadoVN) : f[orden];
  const filas = useMemo(() => (data?.asesores || []).filter(f => {
    if (business && !(f.business || 'Sin clasificar').split(' / ').includes(business)) return false;
    if (tipo === 'sin_asignar') return f.sin_asignar && normaliza(`${f.nombre} ${f.agencia}`).includes(normaliza(buscar));
    if (tipo && f.sin_asignar) return false;
    if (tipo === 'digital' && !f.es_digital) return false;
    if (tipo === 'otros' && f.es_digital) return false;
    return normaliza(`${f.nombre} ${f.agencia}`).includes(normaliza(buscar));
  }).sort((a,b) => (Number(ordenValor(b)) || 0) - (Number(ordenValor(a)) || 0) || a.nombre.localeCompare(b.nombre,'es')), [data,tipo,buscar,orden,business,estadoVN]);
  const filasRanking = useMemo(() => [...filas, ...(data?.asesores_historicos || []).filter(f => {
    if (business && !(f.business || 'Sin clasificar').split(' / ').includes(business)) return false;
    if (tipo === 'sin_asignar') return false;
    if (tipo === 'digital' && !f.es_digital) return false;
    if (tipo === 'otros' && f.es_digital) return false;
    return normaliza(`${f.nombre} ${f.agencia}`).includes(normaliza(buscar));
  })], [filas,data,business,tipo,buscar]);
  useEffect(()=>{if(data&&(orden.startsWith('vn_')||orden.startsWith('vu_'))&&!camposVN.some(([k])=>k===orden))setOrden('entregas');},[data,orden,camposVN]);
  useEffect(() => { if (expandido && !filas.some(f=>f.id===expandido)) setExpandido(''); }, [filas,expandido]);
  const resumen = data?.resumen;
  const tarjetas = [
    ['Prospectos digitales', resumen?.prospectos, `${formato(resumen?.prospectos_asignados)} asignados · ${formato(resumen?.prospectos_sin_asignar)} sin asignar`, Users],
    ['Citas concertadas (únicas)', resumen?.citas_unicas, `${formato(resumen?.citas_asistidas_unicas)} asistidas`, CalendarDays],
    ['Pruebas registradas', resumen?.pruebas, `${formato(resumen?.pruebas_realizadas)} realizadas según asistencia`, CarFront],
    ['Entregas realizadas', resumen?.entregas, `${formato(resumen?.entregas_programadas)} registradas · ${formato(resumen?.entregas_pendientes)} pendientes`, KeyRound],
    ...METRICAS.slice(4).map(([k,label,Icon])=>[label,valorMetrica(resumen,k,data?.ventas_estado),'Registros del periodo',Icon]),
  ];
  const citasVisibles = useMemo(()=>{
    if (!Array.isArray(data?.grupos_citas)) return null;
    const ids = new Set(filas.map(f=>f.id));
    return data.grupos_citas.reduce((a,g)=>{
      if (g.asesores.some(id=>ids.has(id))) {
        a.total += Number(g.total || 0);
        a.asistidas += Number(g.asistidas || 0);
      }
      return a;
    },{total:0,asistidas:0});
  },[data,filas]);
  const totalesVisibles = useMemo(()=>({...Object.fromEntries(METRICAS.map(([k])=>[k,filas.reduce((s,f)=>s+Number(f[k]||0),0)])),citas:citasVisibles?.total ?? null}),[filas,citasVisibles]);
  const totalesVNVisibles = useMemo(()=>Object.fromEntries(CAMPOS_VN.filter(([k])=>!['vn_utilidad','vn_margen','vn_penetracion','vu_utilidad','vu_margen'].includes(k)).map(([k])=>[k,(k.startsWith('vu_')?estadoVN?.usadosDisponible:estadoVN?.disponible) && (!CAMPOS_FINANZAS.has(k)||estadoVN.finanzas_permitidas)?filas.reduce((a,f)=>a+Number(f[k] || 0),0):null])),[filas,estadoVN]);
  const totalesSFVisibles = useMemo(()=>Object.fromEntries([...CAMPOS_SF.map(([k])=>k),'sf_horas_suma','sf_horas_n'].map(k=>[k,filas.reduce((a,f)=>a+Number(f[k]||0),0)])),[filas]);
  const calidadVisible = useMemo(()=>({...filas.reduce((a,f)=>({entregas:a.entregas+Number(f.entregas||0), registradas:a.registradas+Number(f.entregas_programadas||0)}),{entregas:0,registradas:0}),citas:citasVisibles?.total ?? null,asistidas:citasVisibles?.asistidas ?? null}),[filas,citasVisibles]);
  const prospectosPorAgencia = useMemo(() => {
    const totales = new Map();
    for (const f of data?.asesores || []) {
      if (!f.sin_asignar) totales.set(f.agencia, (totales.get(f.agencia) || 0) + Number(f.prospectos || 0));
    }
    return totales;
  }, [data]);
  const toggleAsesor = id => setExpandido(prev => prev === id ? '' : id);
  const exportar = () => {
    const distribucion = obj => Object.entries(obj || {}).map(([k,v])=>`${k}: ${v}`).join('; ');
    const contenido = [['Asesor','Agencia','Tipo','Business','Prospectos digitales',...(estadoSF?.permitido?['Prospectos SF']:[]),'Citas concertadas (por asesor)','Citas asistidas (por asesor)','Pruebas registradas','Pruebas realizadas','Entregas realizadas','Entregas registradas','Catálogo',...METRICAS.slice(4).map(([,l])=>l),...camposTotales.map(([,l])=>l),'Estados de prospectos','Forma de pago','Buró','% asistencia a citas','% entregas realizadas',...camposResto.map(([,l])=>l),...camposSF.map(([,l])=>l)], ...filas.map(f=>[f.nombre,f.agencia,f.tipo_asesor || '',f.business || 'Sin clasificar',f.es_digital || f.prospectos ? f.prospectos : '',...(estadoSF?.permitido?[valorSF(f,'sf_prospectos',estadoSF)]:[]),f.citas,f.citas_asistidas,f.pruebas,f.pruebas_realizadas,f.entregas,f.entregas_programadas,f.catalogo,...METRICAS.slice(4).map(([k])=>valorMetrica(f,k,data?.ventas_estado)),...camposTotales.map(([k])=>valorVN(f,k,estadoVN)),distribucion(f.estados_prospectos),distribucion(f.formas_pago),distribucion(f.estados_buro),f.citas ? (100*f.citas_asistidas/f.citas).toFixed(1) : '',f.entregas_programadas ? (100*f.entregas/f.entregas_programadas).toFixed(1) : '',...camposResto.map(([k])=>valorVN(f,k,estadoVN)),...camposSF.map(([k])=>valorSF(f,k,estadoSF))])].map(r=>r.map(csv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF',contenido],{type:'text/csv;charset=utf-8;'}));
    const a = document.createElement('a'); a.href=url; a.download=`Reporte_Asesores_${anio}_${mes}_${agencia || 'Todas'}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  return <main className="min-h-screen bg-slate-50 p-4 md:p-6 space-y-4 text-[#001E50] font-vw-text">
    <section className="rounded-2xl bg-[#001E50] p-5 md:p-7 text-white flex flex-wrap justify-between items-center gap-4 shadow-sm">
      <div><div className="text-base text-sky-300 uppercase tracking-widest font-bold"></div><h1 className="text-2xl md:text-3xl font-vw-head font-extrabold mt-1">Reporte por asesores</h1><p className="text-base text-blue-100 mt-1"></p></div>
      <button type="button" onClick={exportar} disabled={loading || !filas.length} className="flex items-center gap-2 bg-white text-[#001E50] px-4 py-2 rounded-lg font-bold text-base disabled:opacity-50"><FileDown size={17}/> Exportar CSV (Excel)</button>
    </section>
    <section className="bg-white rounded-xl border border-slate-200 p-3 space-y-3">
      <div className="flex flex-wrap gap-2">{['',...agenciasPermitidas].map(a=><button type="button" key={a} onClick={()=>setAgencia(a)} className={`rounded-full border px-3 py-1.5 text-base font-bold ${agencia===a?'bg-[#001E50] text-white border-[#001E50]':'bg-white border-slate-200'}`}>{a || 'Todas las autorizadas'}</button>)}</div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Tipo de asesor" className={CLASE_INPUT} value={tipo} onChange={e=>setTipo(e.target.value)}><option value="">Todos los tipos</option><option value="digital">Digitales</option><option value="otros">Otros / sin clasificar</option><option value="sin_asignar">Sin asignar</option></select>
        <select aria-label="Business" className={CLASE_INPUT} value={business} onChange={e=>setBusiness(e.target.value)}><option value="">Todos los business</option>{[...new Set((data?.asesores || []).filter(f=>!f.sin_asignar).flatMap(f=>(f.business || "Sin clasificar").split(" / ")))].sort().map(b=><option key={b}>{b}</option>)}</select><div className="relative flex-1 min-w-[180px]"><Search size={16} className="absolute left-3 top-2.5 text-slate-400"/><input aria-label="Buscar asesor" className={`${CLASE_INPUT} pl-9 w-full`} placeholder="Buscar asesor..." value={buscar} onChange={e=>setBuscar(e.target.value)}/></div>
        <button type="button" className={CLASE_INPUT} onClick={()=>setRecarga(v=>v+1)} aria-label="Actualizar"><RefreshCw size={16} className={loading?'animate-spin':''}/></button>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
        <select aria-label="Año" className={CLASE_INPUT} value={anio} onChange={e=>setAnio(Number(e.target.value))}>{Array.from({length:5},(_,i)=>hoy.getFullYear()-i).map(a=><option key={a}>{a}</option>)}</select>
        <div role="group" aria-label="Mes del reporte" className="flex flex-1 flex-wrap items-center gap-1 sm:gap-2 min-w-0">
          {MESES.map((nombre,i)=><button key={i} type="button" aria-pressed={mes===i} onClick={()=>setMes(i)} className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${mes===i?'bg-[#001E50] text-white shadow-sm':'text-[#001E50] hover:bg-blue-50'}`}>{i===0?nombre:nombre.toUpperCase()}</button>)}
        </div>
      </div>
    </section>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 text-red-700 p-4 text-base">{error}</div>}
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-vw-head font-bold text-xl">Resumen del periodo</h2><span className="text-sm text-slate-600">{agencia || 'Todas las agencias autorizadas'} · {MESES[mes]} {anio} · independiente del filtro por asesor</span></div>
    {data && !citasVisibles && <p role="alert" className="text-sm text-amber-700">Instala el backend actualizado para calcular citas únicas en el total visible.</p>}
    {data && !resumen && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-base text-amber-800">El backend todavía no devuelve el resumen actualizado. Verifica que instalaste ambos archivos.</p>}
    <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">{tarjetas.map(([label,valor,detalle],i)=><div key={label} className="bg-white rounded-xl border border-slate-200 p-3 min-w-0" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}><div className="text-sm font-semibold text-slate-600">{label}</div><strong className="text-xl block break-words mt-2" style={{color:COLORES[i%4]}}>{loading?'…':error || valor == null?'—':formato(valor)}</strong><div className="mt-1 text-xs text-slate-600">{resumen && !loading && !error ? detalle : '—'}</div></div>)}</section>
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2"><h2 className="font-vw-head font-bold text-xl">Rendimiento de ventas · Autos Nuevos</h2><span className="text-sm text-slate-600">Fecha de emisión · mismo periodo</span></div>
      {!loading && !estadoVN?.disponible && <p role="status" className="text-sm text-amber-800">Fuente de Autos Nuevos no disponible. Los indicadores anteriores del CRM se mantienen.</p>}
      {!loading && !estadoVN?.usadosDisponible && <p role="status" className="text-sm text-amber-800">Fuente de Autos Usados no disponible.</p>}
      {!loading && estadoVN?.disponible && !estadoVN.finanzas_permitidas && <p className="text-sm text-slate-600">Los importes financieros se reservan al perfil administrador.</p>}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">{camposVN.filter(([k])=>k.startsWith('vn_')).map(([k,l,t],i)=><div key={k} className="rounded-xl border border-slate-200 p-3" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}><div className="text-sm font-semibold text-slate-600">{l}</div><strong className="text-xl block break-words mt-2" style={{color:COLORES[i%4]}}>{loading?'…':formatoVN(valorVN(resumen,k,estadoVN),t)}</strong></div>)}</div>
      <p className="text-sm text-slate-600">Unidades emitidas. Importes según criterio del dashboard (todas las situaciones). R&amp;R VC se incluye como grupo independiente en el total administrativo.</p>
    </section>
    <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"><h2 className="font-vw-head font-bold text-xl">Rendimiento de ventas · Autos Usados</h2><div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">{camposVN.filter(([k])=>k.startsWith('vu_')).map(([k,l,t],i)=><div key={k} className="rounded-xl border border-slate-200 p-3" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}><div className="text-sm font-semibold text-slate-600">{l}</div><strong className="text-xl block break-words mt-2" style={{color:COLORES[i%4]}}>{loading?'…':formatoVN(valorVN(resumen,k,estadoVN),t)}</strong></div>)}</div><p className="text-sm text-slate-600">Unidades emitidas; ingresos y costos usan el mismo criterio de consulta de Autos Nuevos, aplicado a usados.</p></section>
    {estadoSF?.permitido&&<section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"><h2 className="font-vw-head font-bold text-xl">Salesforce · Resumen del periodo</h2><p className="text-sm text-slate-600">Datos importados, independientes de CRM y DMS. Cada indicador usa su fecha de evento.</p>{!estadoSF.disponible?<p className="text-sm text-amber-700">Fuente Salesforce no disponible.</p>:<TarjetasSF fila={resumen} estado={estadoSF} campos={CAMPOS_SF.filter(([k])=>['sf_prospectos','sf_calificados','sf_procesos','sf_facturas','sf_entregas','sf_facturado'].includes(k))}/>}</section>}
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><h2 className="font-vw-head font-bold text-lg">Productividad comercial por asesor</h2><p className="text-sm text-slate-600 mt-1">{loading?'Consultando registros…':`${filas.length} filas con actividad · ${formato(totalesVisibles.citas)} citas únicas visibles`}</p><p className="text-base text-blue-700 mt-1"></p></div>
        <div className="flex items-center flex-wrap gap-2"><select aria-label="Ordenar por" className={CLASE_INPUT} value={orden} onChange={e=>setOrden(e.target.value)}>{METRICAS.map(([k,l])=><option key={k} value={k}>Ordenar: {l}</option>)}{camposVN.map(([k,l])=><option key={k} value={k}>Ordenar: {l}</option>)}{(estadoSF?.permitido?CAMPOS_SF:[]).map(([k,l])=><option key={k} value={k}>Ordenar: {l}</option>)}</select>{expandido && <button type="button" className={CLASE_INPUT} onClick={()=>setExpandido('')}>Cerrar detalle</button>}</div>
      </div>
      <div className="px-4 pb-2 text-xs text-slate-500">Desliza horizontalmente para consultar todos los indicadores y verticalmente para recorrer los asesores.</div>
      <div ref={barraScroll} tabIndex={0} role="region" aria-label="Desplazamiento horizontal de la tabla" className="overflow-x-scroll overflow-y-hidden max-w-full border-y border-slate-100 bg-slate-50" style={{scrollbarGutter:'stable'}}><div className="h-3" /></div>
      <div ref={tablaScroll} tabIndex={0} role="region" aria-label="Tabla completa de productividad por asesor" className="overflow-auto max-w-full max-h-[65vh] overscroll-contain" style={{containerType:'inline-size',scrollbarGutter:'stable'}}>
        <table className="w-full min-w-max text-sm text-left whitespace-nowrap border-separate border-spacing-0">
          <thead className="sticky top-0 z-20 bg-[#001E50] text-white"><tr>{['Asesor','Agencia','Tipo','Business','Prospectos digitales','Citas concertadas','Pruebas','Entregas',...METRICAS.slice(4).map(([,l])=>l),...camposTotales.map(([,l])=>l),'Estados de prospectos','% asistencia a citas','% entregas realizadas'].map((t,i)=><th key={t} scope="col" className={`px-2 py-2 ${i>=4?'text-right':''} ${i===0?'sticky left-0 z-30 bg-[#001E50] min-w-[145px] max-w-[190px]':''}`}><EncabezadoCompacto texto={t}/></th>)}{camposResto.map(([k,l])=><th key={k} scope="col" className="px-2 py-2 text-right bg-[#123968]"><EncabezadoCompacto texto={l}/></th>)}{camposSF.map(([k,l])=><th key={k} scope="col" className="px-2 py-2 text-right bg-[#123968]"><EncabezadoCompacto texto={l}/></th>)}</tr></thead>
          <tbody>{filas.map((f,i)=>{
            const abierto=expandido===f.id;
            const panelId=`detalle-asesor-${i}`;
            return <Fragment key={f.id}>
              <tr onClick={()=>toggleAsesor(f.id)} className={`cursor-pointer group ${abierto?'bg-blue-50':'bg-white hover:bg-slate-50'}`}>
                <td className={`sticky left-0 z-[1] px-2 py-2 border-b border-slate-100 ${abierto?'bg-blue-50':'bg-white group-hover:bg-slate-50'}`}>
                  <button type="button" aria-expanded={abierto} aria-controls={abierto?panelId:undefined} onClick={e=>{e.stopPropagation();toggleAsesor(f.id);}} className="flex items-center gap-2 text-left font-bold min-w-[145px] max-w-[190px] whitespace-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 rounded-md">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#001E50] text-white">{abierto?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</span>
                    <span>{f.nombre}{!f.sin_asignar && f.catalogo!=='identificado' && <span className="block text-xs font-semibold text-blue-700">{f.catalogo==='ambiguo'?'Coincidencia ambigua':'Sin coincidencia en catálogo'}</span>}</span>
                  </button>
                </td>
                <td className="px-2 py-2 border-b border-slate-100">{f.agencia}</td><td className="px-2 py-2 text-sm text-slate-600 border-b border-slate-100">{f.sin_asignar?'Sin asignar':f.tipo_asesor || (f.es_digital?'Digital (por actividad)':'Sin clasificar')}</td><td className="px-2 py-2 border-b border-slate-100"><span className={`inline-block rounded-md px-2 py-1 text-sm font-semibold ${f.business==='Nuevos'?'bg-blue-50 text-blue-800':f.business==='Usados'?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-600'}`}>{f.sin_asignar?'—':f.business || 'Sin clasificar'}</span></td>
                <td className="px-2 py-2 text-right border-b border-slate-100"><ProspectosCelda crm={f.prospectos} sf={valorSF(f,'sf_prospectos',estadoSF)} verSF={estadoSF?.permitido}/></td>
                <td className="px-2 py-2 text-right border-b border-slate-100">{formato(f.citas)}<div className="text-xs font-semibold text-teal-700">{formato(f.citas_asistidas)} asistidas</div></td>
                <td className="px-2 py-2 text-right border-b border-slate-100">{formato(f.pruebas)}<div className="text-xs font-semibold text-emerald-700">{formato(f.pruebas_realizadas)} realizadas</div></td>
                <td className="px-2 py-2 text-right font-bold text-emerald-700 border-b border-slate-100">{formato(f.entregas)}<div className="text-xs font-semibold text-blue-700">{formato(f.entregas_programadas)} registradas</div></td>
                {METRICAS.slice(4).map(([k])=><td key={k} className="px-2 py-2 text-right border-b border-slate-100">{formato(valorMetrica(f,k,data?.ventas_estado))}</td>)}
                {camposTotales.map(([k,l,t])=>{const cantidad=valorVN(f,k,estadoVN);return <td key={k} className="px-2 py-2 border-b border-slate-100 text-right tabular-nums">{Number(cantidad)>0?<button type="button" title={`Consultar ${l.toLowerCase()}`} aria-label={`${l}: ${cantidad}, ${f.nombre}. Ver detalle`} onClick={e=>{e.stopPropagation();setDetalleVenta({id:f.id,nombre:f.nombre,agencia:f.agencia,indicador:k,titulo:l,cantidad,params:{...parametros.paramsAct}});}} className="inline-flex min-w-[48px] items-center justify-center gap-1 rounded-md border border-[#b8cce6] bg-[#edf4ff] px-2 py-1.5 font-semibold text-[#001E50] transition hover:border-[#001E50] hover:bg-[#dceaff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001E50]">{formatoVN(cantidad,t)}<ChevronDown size={13} aria-hidden="true" className="shrink-0"/></button>:formatoVN(cantidad,t)}</td>;})}
                <td className="px-2 py-2 border-b border-slate-100 text-left"><div className="w-[140px] whitespace-normal flex flex-col items-start gap-1">{Object.entries(f.estados_prospectos || {}).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([nombre,total])=><span key={nombre} className="rounded-md bg-blue-50 text-blue-800 px-1.5 py-0.5 text-xs font-semibold">{nombre}: {formato(total)}</span>)}{Object.keys(f.estados_prospectos || {}).length>3&&<span className="text-sm text-slate-600">+{Object.keys(f.estados_prospectos).length-3} estados</span>}{!Object.keys(f.estados_prospectos || {}).length&&'—'}</div></td>
                <td className="px-2 py-2 border-b border-slate-100 text-right tabular-nums"><Tasa num={f.citas_asistidas} den={f.citas}/></td>
                <td className="px-2 py-2 border-b border-slate-100 text-right tabular-nums"><Tasa num={f.entregas} den={f.entregas_programadas}/></td>
                {camposResto.map(([k,l,t])=><td key={k} className="px-2 py-2 border-b border-slate-100 text-right tabular-nums">{formatoVN(valorVN(f,k,estadoVN),t)}</td>)}
                {camposSF.map(([k,l,t])=><td key={k} className="px-2 py-2 border-b border-slate-100 text-right tabular-nums">{formatoVN(valorSF(f,k,estadoSF),t)}</td>)}
              </tr>
              {abierto && <tr><td colSpan={METRICAS.length+7+camposVN.length+camposSF.length} className="p-0 border-b border-blue-200 bg-slate-50 align-top whitespace-normal">
                <div id={panelId} className="sticky left-0 box-border p-3 md:p-4" style={{width:'100cqw',maxWidth:'100%'}}>
                  <DetalleAsesor key={f.id} asesor={f} data={data} anio={anio} mes={mes} prospectosAgencia={prospectosPorAgencia.get(f.agencia) || 0} cerrar={()=>setExpandido('')}/>
                </div>
              </td></tr>}
            </Fragment>;
          })}</tbody>
          {!!filas.length && <tfoot className="bg-slate-100 font-bold text-[#001E50]"><tr><th scope="row" className="sticky left-0 z-10 bg-slate-100 px-2 py-3 text-left">Total visible</th><td colSpan={3} className="px-2 py-3 text-sm">{filas.length} filas</td>{METRICAS.map(([k])=><td key={k} className="px-2 py-3 text-right tabular-nums">{k==='prospectos'?<ProspectosCelda crm={totalesVisibles[k]} sf={valorSF(totalesSFVisibles,'sf_prospectos',estadoSF)} verSF={estadoSF?.permitido}/>:formato(totalesVisibles[k])}{k==='citas'&&<div className="text-xs font-medium text-slate-600">Únicas</div>}</td>)}{camposTotales.map(([k,l,t])=><td key={k} className="px-2 py-3 text-right">{formatoVN(valorVN(totalesVNVisibles,k,estadoVN),t)}</td>)}<td className="px-2 py-3">—</td><td className="px-2 py-3 text-right"><Tasa num={calidadVisible.asistidas} den={calidadVisible.citas}/></td><td className="px-2 py-3 text-right"><Tasa num={calidadVisible.entregas} den={calidadVisible.registradas}/></td>{camposResto.map(([k,l,t])=><td key={k} className="px-2 py-3 text-right">{formatoVN(valorVN(totalesVNVisibles,k,estadoVN),t)}</td>)}{camposSF.map(([k,l,t])=><td key={k} className="px-2 py-3 text-right">{formatoVN(valorSF(totalesSFVisibles,k,estadoSF),t)}</td>)}</tr></tfoot>}
        </table>
      </div>
      {!filas.length && <div className="p-10 text-center text-sm text-slate-600">{loading?'Cargando reporte…':error?'Consulta no disponible':'Sin registros para los filtros seleccionados.'}</div>}
      <p className="p-4 text-sm text-slate-600"></p>
    </section>
    {data && Object.values(data.registros_agencia_no_reconocida || {}).some(n=>n>0) && <p className="text-base text-amber-700">Hay registros con agencia no reconocida; no se incluyen en el consolidado Volkswagen.</p>}
    {!loading && !error && data && <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
      <div><h2 className="font-vw-head font-bold text-xl">Análisis de ventas</h2><p className="text-sm text-slate-600">Rankings por línea de negocio: ventas del periodo y vendedores históricos de la categoría. Se excluyen asesores de la otra línea sin ventas en el periodo. Los importes y unidades de estas gráficas corresponden al periodo seleccionado; la gráfica de ingresos y los modelos corresponden a autos nuevos.</p></div>
      {!data.historial_ventas_estado?.disponible&&<p className="text-sm text-amber-700">Historial no disponible: los rankings muestran únicamente actividad de ventas del periodo.</p>}
      {estadoVN?.disponible&&<div className="grid grid-cols-1 lg:grid-cols-2 gap-3"><Barras titulo="Ventas de autos nuevos" scroll datos={rankingVN(filasRanking,'vn_unidades',estadoVN)} color="#001E50"/>{estadoVN.finanzas_permitidas&&<Barras titulo="Ingresos de autos nuevos" scroll datos={rankingVN(filasRanking,'vn_ingresos',estadoVN)} color="#0891b2" formatear={dinero}/>}<Barras titulo="Modelos / familias vendidos" scroll datos={sumaCampos(filas,'vn_modelos')}/><Barras titulo="Condiciones de pago de ventas" scroll datos={sumaCampos(filas,'vn_formas_pago')} color="#059669"/></div>}
      {estadoVN?.usadosDisponible&&<Barras titulo="Ventas de autos usados" scroll datos={rankingVN(filasRanking,'vu_unidades',estadoVN)} color="#001E50"/>}
    </section>}
    {estadoSF?.disponible&&<section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"><h2 className="font-vw-head font-bold text-xl">Análisis Salesforce</h2><CompararProspectos filas={filas}/><div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{CAMPOS_SF.filter(([k])=>['sf_procesos','sf_facturas','sf_entregas','sf_facturado','sf_act_prospectos','sf_act_procesos'].includes(k)).map(([k,l,t])=><Barras key={k} titulo={l} scroll datos={Object.fromEntries(filas.filter(f=>Number(f[k])!==0).map(f=>[`${f.nombre} · ${f.agencia}`,f[k]]))} formatear={v=>formatoVN(v,t)}/>)}<Barras titulo="Estados de prospectos SF" scroll datos={sumaCampos(filas,'sf_estados')}/><Barras titulo="Etapas comerciales SF" scroll datos={sumaCampos(filas,'sf_etapas')}/></div></section>}
    {detalleVenta&&<DetalleVentasDialog key={`${detalleVenta.id}:${detalleVenta.indicador}`} detalle={detalleVenta} cerrar={()=>setDetalleVenta(null)}/>}
    <ComparativoGeneral data={data} anterior={anterior} estadoComparativo={estadoComparativo} compararIgual={compararIgual} setCompararIgual={setCompararIgual} mes={mes} anio={anio} agencia={agencia} recarga={recarga} loading={loading} error={error}/>
  </main>;
}


function DetalleVentasDialog({detalle,cerrar}) {
  const dialogo=useRef(null);
  const [resultado,setResultado]=useState(null);
  const [error,setError]=useState('');
  const [intento,setIntento]=useState(0);
  useEffect(()=>{
    const nodo=dialogo.current;
    if(!nodo) return;
    const cerrarScrollExterior = e => {
      const interior = nodo.querySelector('[data-detalle-scroll]');
      if (!interior || !interior.contains(e.target)) e.preventDefault();
    };
    // El dialogo se monta fuera del layout: no altera los contenedores del CRM.
    if(!nodo.open) nodo.showModal();
    document.addEventListener('wheel', cerrarScrollExterior, {capture:true,passive:false});
    document.addEventListener('touchmove', cerrarScrollExterior, {capture:true,passive:false});
    return ()=>{
      document.removeEventListener('wheel', cerrarScrollExterior, true);
      document.removeEventListener('touchmove', cerrarScrollExterior, true);
      if(nodo.open) nodo.close();
    };
  },[]);
  useEffect(()=>{
    let activo=true;
    setResultado(null);setError('');
    apiReporteAsesores.list({...detalle.params,detalle_venta:detalle.indicador,asesor_id:detalle.id})
      .then(res=>{if(activo){if(!Array.isArray(res?.registros)) throw new Error('El backend no devuelve el detalle actualizado.');setResultado(res);}})
      .catch(err=>{if(activo)setError(err?.message||'No se pudo consultar el detalle.');});
    return ()=>{activo=false;};
  },[detalle,intento]);
  const columnas=[['fecha','Fecha de facturación'],['cliente','Cliente'],['modelo','Modelo'],['vin','VIN'],['serie','Serie'],['factura','Factura'],['condicion_pago','Condición de pago'],...(resultado?.finanzas_permitidas?[['importe','Importe de factura']]:[])];
  const anchos={fecha:11,cliente:23,modelo:18,vin:20,serie:6,factura:7,condicion_pago:12,importe:13};
  return createPortal(<dialog ref={dialogo} aria-labelledby="titulo-detalle-ventas" onCancel={e=>{e.preventDefault();cerrar();}} className="fixed inset-0 m-auto w-[96vw] max-w-[1500px] max-h-[92dvh] rounded-xl border border-slate-200 bg-white p-0 text-[#001E50] shadow-xl backdrop:bg-slate-900/40 overflow-hidden overscroll-contain">
    <div className="flex max-h-[92dvh] flex-col overflow-hidden">
    <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white p-4">
      <div><h2 id="titulo-detalle-ventas" className="text-lg font-bold">Detalle de {detalle.titulo.toLowerCase()}</h2><p className="text-sm text-slate-600">{detalle.nombre} · {detalle.agencia} · Cantidad del reporte: {formato(detalle.cantidad)}</p></div>
      <button type="button" autoFocus onClick={cerrar} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-100">Cerrar</button>
    </div>
    <div data-detalle-scroll className="min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-3 sm:p-4 space-y-3">
      {error?<div role="alert" className="text-sm text-red-700">{error} <button type="button" onClick={()=>setIntento(n=>n+1)} className="underline">Reintentar</button></div>:!resultado?<p role="status" className="text-sm text-slate-600">Consultando ventas…</p>:<>
        <p className="text-sm font-semibold">{formato(resultado.total)} operaciones emitidas encontradas</p>
        {Number(resultado.total)!==Number(detalle.cantidad)&&<p role="status" className="rounded bg-amber-50 p-2 text-sm text-amber-800">La cantidad actual difiere del reporte. Actualiza el reporte para verificar los datos más recientes.</p>}
        <div className="rounded-lg border border-slate-200"><table className="w-full table-fixed text-left text-xs sm:text-sm"><colgroup>{columnas.map(([k])=><col key={k} style={{width:`${100*anchos[k]/columnas.reduce((n,[c])=>n+anchos[c],0)}%`}}/>)}</colgroup><thead className="bg-[#001E50] text-white"><tr>{columnas.map(([k,l])=><th key={k} scope="col" className="px-2 py-2 whitespace-normal break-words">{l}</th>)}</tr></thead><tbody>{resultado.registros.map((r,i)=><tr key={i} className="border-b border-slate-100 even:bg-slate-50">{columnas.map(([k])=><td key={k} className="px-2 py-2 whitespace-normal [overflow-wrap:anywhere]">{k==='importe'?dinero(r[k]):k==='fecha'&&r[k]?String(r[k]).slice(0,10).split('-').reverse().join('/'):r[k]??'—'}</td>)}</tr>)}</tbody></table>{!resultado.registros.length&&<p className="p-4 text-sm text-slate-500">No hay operaciones para los filtros seleccionados.</p>}</div>
        {resultado.finanzas_permitidas&&<p className="text-xs text-slate-500">Importe de factura según el registro original; no equivale necesariamente al indicador de ingresos de ventas.</p>}
      </>}
    </div>
    </div>
  </dialog>, document.body);
}

function EncabezadoCompacto({texto}) {
  const partes = {
    'Prospectos digitales':['Prospectos','digitales'], 'Citas concertadas':['Citas','concertadas'],
    'Registros de piso':['Registros','de piso'], 'Solicitudes de crédito':['Solicitudes','de crédito'],
    'Ventas digitales':['Ventas','digitales'], 'Ventas nuevos':['Ventas','nuevos'], 'Ventas usados':['Ventas','usados'],
    'Estados de prospectos':['Estados de','prospectos'], '% asistencia a citas':['% asistencia','a citas'],
    '% entregas realizadas':['% entregas','realizadas'], 'Ingresos de ventas':['Ingresos','de ventas'],
    'Costo de ventas':['Costo','de ventas'], 'Utilidad estimada de ventas':['Utilidad','estimada'],
    'Margen de ventas':['Margen','de ventas'], 'Unidades vendidas VWFS':['Unidades','VWFS'],
    'Penetración VWFS en ventas':['Penetración','VWFS'],
  }[texto] || (texto.endsWith(' SF')?[texto.slice(0,-3),'SF']:[texto]);
  return <span title={texto} className="block leading-tight whitespace-normal">{partes.map((parte,i)=><span key={i} className="block whitespace-nowrap">{parte}</span>)}</span>;
}

function rankingVN(filas,k,estado) {
  const campo = k==='vu_unidades'?'historial_usados':'historial_nuevos';
  const usados = k==='vu_unidades';
  const ranking=filas.filter(f=>{
    if (Number(f[usados?'vu_unidades':'vn_unidades'])>0) return true;
    const negocios = String(f.business || '').split(' / ').map(normaliza);
    const propio = usados ? 'usados' : 'nuevos';
    const opuesto = usados ? 'nuevos' : 'usados';
    if (negocios.includes(opuesto) && !negocios.includes(propio)) return false;
    return f[campo] === true && !f.sin_asignar;
  }).map(f=>[`${f.nombre} · ${f.agencia}`,valorVN(f,k,estado)]).filter(([,v])=>v!=null).sort((a,b)=>Number(b[1])-Number(a[1]));
  return Object.fromEntries(ranking.map(([nombre,v],i)=>[ranking.filter(([n])=>n===nombre).length>1?`${nombre} (${i+1})`:nombre,v]));
}
function Tasa({num,den}) {
  if (!(den>0) || num==null) return <span className="text-slate-500">—</span>;
  const pct=100*Number(num)/Number(den);
  return <span className="inline-block rounded-md bg-blue-50 px-2 py-1 font-semibold text-[#001E50]">{pct.toFixed(1)}%</span>;
}

function ProspectosCelda({crm,sf,verSF}) {
  return <div className="flex flex-col items-end gap-0.5 tabular-nums whitespace-nowrap"><span className="font-semibold" style={{color:'#001E50'}} title="Prospectos digitales">Digitales: {formato(crm)}</span>{verSF&&<span className="font-semibold" style={{color:'#1677FF'}} title="Prospectos Salesforce">SF: {formato(sf)}</span>}</div>;
}
function CompararProspectos({filas,compacto=false}) {
  const datos=filas.map(f=>({ ...f, digitales:Math.max(0,Number(f.prospectos)||0), sf:Math.max(0,Number(f.sf_prospectos)||0) }))
    .filter(f=>f.digitales>0||f.sf>0).sort((a,b)=>(b.digitales+b.sf)-(a.digitales+a.sf));
  const max=Math.max(1,...datos.map(f=>f.digitales+f.sf));
  return <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
    <h3 className="font-bold">Prospectos digitales vs Salesforce</h3>
    <div className="flex flex-wrap gap-4 text-sm"><span className="font-semibold text-[#001E50]">● Digitales (izquierda)</span><span className="font-semibold text-[#1677FF]">● Salesforce (derecha)</span></div>
    <div className={`${compacto?'max-h-[420px]':'h-[420px]'} overflow-y-auto overscroll-contain pr-2 space-y-3`}>
      {datos.map(f=><div key={f.id}>
        <div className="text-sm font-medium mb-1">{f.nombre} · {f.agencia}</div>
        <div className="flex items-center gap-2 text-xs tabular-nums" title={`Digitales: ${formato(f.digitales)} · SF: ${formato(f.sf)}`}>
          <strong className="w-12 shrink-0 text-right text-[#001E50]">{formato(f.digitales)}</strong>
          <div role="img" aria-label={`Digitales: ${formato(f.digitales)}; Salesforce: ${formato(f.sf)}`} className="flex flex-1 min-w-0 h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-[#001E50] shrink-0" style={{width:`${100*f.digitales/max}%`}} title={`Digitales: ${formato(f.digitales)}`}/>
            <div className="h-full bg-[#1677FF] shrink-0" style={{width:`${100*f.sf/max}%`}} title={`SF: ${formato(f.sf)}`}/>
          </div>
          <strong className="w-12 shrink-0 text-left text-[#1677FF]">{formato(f.sf)}</strong>
        </div>
      </div>)}
      {!datos.length&&<p className="text-sm text-slate-600">Sin prospectos en el periodo.</p>}
    </div>
    <p className="text-xs text-slate-500">Escala común para ambas fuentes. La longitud combinada muestra volumen de registros, no prospectos únicos.</p>
  </section>;
}

function Barras({titulo, datos, color='#1677FF',formatear=formato,sinDatos='Sin registros asociados.',scroll=false,compacto=false}) {
  const filas=Object.entries(datos || {}).filter(([,v])=>v!=null&&(!compacto||Number(v)!==0)).sort((a,b)=>Number(b[1])-Number(a[1]));
  const max=Math.max(1,...filas.map(([,v])=>Math.abs(Number(v))));
  return <section className="rounded-xl border border-slate-200 bg-white p-4 min-w-0 space-y-3"><h3 className="font-bold">{titulo}</h3><div className={scroll?'h-[420px] overflow-y-auto overscroll-contain pr-2 space-y-3':'max-h-[420px] overflow-y-auto overscroll-contain pr-2 space-y-3'}>{filas.map(([k,v])=><div key={k}><div className="flex justify-between gap-2 text-base"><span className="break-words min-w-0">{k}</span><strong>{formatear(v)}</strong></div><div className="h-2 rounded-full bg-slate-100 mt-1 overflow-hidden"><div className="h-full rounded-full" style={{width:`${100*Math.abs(Number(v))/max}%`,backgroundColor:Number(v)<0?'#b91c1c':color}}/></div></div>)}{!filas.length&&<p className="text-sm text-slate-600">{sinDatos}</p>}</div></section>;
}

function Progreso({label,num,den,color}) {
  const pct=den>0 && num!=null ? 100*num/den : null;
  return <div><div className="flex justify-between gap-2 text-base"><span>{label}</span><strong>{pct==null?'—':`${pct.toFixed(1)}%`}</strong></div><div className="h-2.5 bg-slate-100 rounded-full mt-2 overflow-hidden"><div className="h-full rounded-full" style={{width:`${Math.max(0,Math.min(100,pct||0))}%`,backgroundColor:color}}/></div><p className="text-sm text-slate-600 mt-1">{pct==null?'Sin base para calcular':`${formato(num)} de ${formato(den)}`}</p></div>;
}

function TarjetasSF({fila,estado,campos=CAMPOS_SF}) {
  return <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">{campos.map(([k,l,t],i)=><div key={k} className="rounded-lg border border-slate-200 p-3 min-w-0" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}><p className="text-sm text-slate-600">{l}</p><strong className="block text-lg break-words" style={{color:COLORES[i%4]}}>{formatoVN(valorSF(fila,k,estado),t)}</strong></div>)}</div>;
}
function DetalleAsesor({asesor,data,prospectosAgencia,cerrar}) {
  const estado=data?.ventas_estado;
  const estadoDetalle={...data?.ventas_vn_estado,usadosDisponible:data?.ventas_vu_estado?.disponible};
  const indicadores=[
    ['Participación en prospectos asignados de su agencia',asesor.sin_asignar?null:asesor.prospectos,(!asesor.sin_asignar&&(asesor.es_digital||asesor.prospectos>0))?prospectosAgencia:null,COLORES[0]],
    ['Citas asistidas',asesor.citas_asistidas,asesor.citas,COLORES[1]],
    ['Pruebas con asistencia',asesor.pruebas_realizadas,asesor.pruebas,COLORES[2]],
    ['Entregas realizadas',asesor.entregas,asesor.entregas_programadas,COLORES[3]],
  ];
  return <section className="rounded-xl bg-white border border-slate-200 p-3 md:p-4 space-y-4 shadow-sm min-w-0">
    <div className="flex items-center justify-end">
      <button type="button" onClick={cerrar} className="flex items-center gap-1 px-3 py-1.5 text-sm font-semibold text-[#001E50] bg-slate-100 hover:bg-blue-50 rounded-lg"><ChevronDown size={16} className="rotate-180"/> Cerrar detalle</button>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">{METRICAS.map(([k,l],i)=><div key={k} className="border border-slate-200 rounded-lg p-3 min-w-0" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}><p className="text-sm font-semibold text-slate-600 break-words">{l}</p><strong className="text-xl block mt-2" style={{color:COLORES[i%4]}}>{formato(valorMetrica(asesor,k,estado))}</strong></div>)}</div>
    <section className="rounded-xl border border-slate-200 p-4 space-y-3"><div><h3 className="font-bold">Indicadores del periodo</h3><p className="text-sm text-slate-600 mt-1">Solo los registros de este asesor. Las proporciones no representan un embudo de conversión.</p></div><div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-4">{indicadores.map(([label,num,den,color])=><Progreso key={label} label={label} num={num} den={den} color={color}/>)}</div></section>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{[
      ['Asistencia a citas',asesor.citas_asistidas,asesor.citas],['Pruebas realizadas',asesor.pruebas_realizadas,asesor.pruebas],['Entregas realizadas',asesor.entregas,asesor.entregas_programadas]
    ].map(([l,n,d],i)=><div key={l} className="rounded-xl border border-slate-200 p-3 text-center min-w-0"><h3 className="text-base font-bold">{l}</h3><div className="relative mx-auto w-24 h-24 mt-3"><div className="absolute inset-0 rounded-full" style={{background:`conic-gradient(${COLORES[i%4]} ${d?Math.min(100,100*n/d):0}%, #e2e8f0 0)`}}/><div className="absolute inset-2.5 rounded-full bg-white flex items-center justify-center text-lg font-bold">{d?`${(100*n/d).toFixed(1)}%`:'—'}</div></div><p className="text-sm text-slate-600 mt-2">{formato(n)} de {formato(d)}</p></div>)}</div>
    <p className="text-sm text-slate-600">Las proporciones muestran el estado de los registros del periodo.</p>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start"><Barras compacto titulo="Estados de prospectos digitales" datos={asesor.estados_prospectos} color="#2563eb"/><Barras compacto titulo="Forma de pago" datos={asesor.formas_pago} color="#0891b2"/><Barras compacto titulo="Buró de crédito" datos={asesor.estados_buro} color="#059669"/></div>
    <p className="text-sm text-slate-600">Estados, forma de pago y buró: valores actuales de los expedientes digitales creados en el periodo, atribuidos al asesor digital asignado. Los valores vacíos se muestran como Sin registrar.</p>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start"><Barras compacto titulo="Tipos de actividad registrada" datos={asesor.tipos_actividad} color="#0891b2"/><Barras compacto titulo="Estados de crédito" datos={asesor.estados_credito} color="#059669"/></div>
    {(estadoDetalle.disponible||estadoDetalle.usadosDisponible)&&<section className="rounded-xl border border-slate-200 p-4 space-y-3"><h3 className="font-bold">Rendimiento de ventas por asesor</h3><div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">{CAMPOS_VN.filter(([k])=>!CAMPOS_FINANZAS.has(k)||estadoDetalle.finanzas_permitidas).map(([k,l,t])=><div key={k} className="rounded-lg border border-slate-200 p-3"><p className="text-sm text-slate-600">{l}</p><strong className="block text-lg mt-1 break-words">{formatoVN(valorVN(asesor,k,estadoDetalle),t)}</strong></div>)}</div><div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start"><Barras compacto titulo="Ventas emitidas por familia / modelo" datos={asesor.vn_modelos}/><Barras compacto titulo="Condiciones de pago de ventas emitidas" datos={asesor.vn_formas_pago} color="#059669"/>{estadoDetalle.finanzas_permitidas&&<Barras compacto titulo="Ingresos, costo y utilidad de nuevos" datos={{Ingresos:asesor.vn_ingresos,Costo:asesor.vn_costo,Utilidad:valorVN(asesor,'vn_utilidad',estadoDetalle)}} color="#0891b2" formatear={dinero}/>} {estadoDetalle.finanzas_permitidas&&estadoDetalle.usadosDisponible&&<Barras compacto titulo="Ingresos, costo y utilidad de usados" datos={{Ingresos:asesor.vu_ingresos,Costo:asesor.vu_costo,Utilidad:valorVN(asesor,'vu_utilidad',estadoDetalle)}} color="#0891b2" formatear={dinero}/>}</div></section>}
    {data?.salesforce_estado?.disponible&&<section className="rounded-xl border border-slate-200 p-4 space-y-3"><h3 className="font-bold">Salesforce por asesor</h3><TarjetasSF fila={asesor} estado={data.salesforce_estado}/><CompararProspectos filas={[asesor]} compacto/><div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start"><Barras compacto titulo="Actividad comercial SF" datos={Object.fromEntries(CAMPOS_SF.filter(([k])=>['sf_prospectos','sf_calificados','sf_procesos','sf_facturas','sf_entregas'].includes(k)).map(([k,l])=>[l,asesor[k]]))}/><Barras compacto titulo="Estados de prospectos SF" datos={asesor.sf_estados}/><Barras compacto titulo="Etapas SF" datos={asesor.sf_etapas}/><Barras compacto titulo="Tipos de actividad SF" datos={asesor.sf_tipos_actividad}/><Barras compacto titulo="Facturas SF por semana" datos={Object.fromEntries(Object.entries(asesor.semanas||{}).map(([s,v])=>[s,v.sf_facturas||0]))}/></div></section>}
  </section>;
}

const fechaLocalISO = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function fechasPeriodo(params) {
  return {
    desde: fechaLocalISO(new Date(params.anio, (params.mes || 1)-1, 1)),
    hasta: params.hasta || fechaLocalISO(new Date(params.anio, params.mes || 12, 0)),
  };
}
function rangoValido(r) {
  return r && [r.desde,r.hasta].every(v=>/^\d{4}-\d{2}-\d{2}$/.test(v) && v>='1900-01-01' && v<='9998-12-31') && r.desde<=r.hasta;
}
function FilasComparativoExtra({anterior,actual}) {
  const aEstado={...anterior.ventas_vn_estado,usadosDisponible:anterior.ventas_vu_estado?.disponible},bEstado={...actual.ventas_vn_estado,usadosDisponible:actual.ventas_vu_estado?.disponible};
  const campos=CAMPOS_VN.filter(([k])=>!CAMPOS_FINANZAS.has(k)||aEstado?.finanzas_permitidas||bEstado?.finanzas_permitidas);
  const render=(clave,label,a,b,t='n')=>{
    const cambio=a==null||b==null?null:t==='p'?Number(b)-Number(a):Number(a)>0?100*(Number(b)-Number(a))/Number(a):null;
    return <tr key={clave} className="border-t border-slate-100"><td className="p-3 font-medium">{label}</td><td className="p-3 text-right tabular-nums">{formatoVN(a,t)}</td><td className="p-3 text-right font-bold tabular-nums">{formatoVN(b,t)}</td><td className="p-3 text-right tabular-nums">{cambio==null?'—':`${cambio>0?'+':''}${cambio.toFixed(1)}${t==='p'?' pp':'%'}`}</td></tr>;
  };
  return <><tr className="bg-blue-50"><th colSpan={4} className="p-3 text-left">Ventas de autos nuevos y usados</th></tr>{campos.map(([k,l,t])=>render(k,l,valorVN(anterior.resumen,k,aEstado),valorVN(actual.resumen,k,bEstado),t))}{(anterior.salesforce_estado?.permitido||actual.salesforce_estado?.permitido)&&<><tr className="bg-blue-50"><th colSpan={4} className="p-3 text-left">Salesforce</th></tr>{CAMPOS_SF.map(([k,l,t])=>render(k,l,valorSF(anterior.resumen,k,anterior.salesforce_estado),valorSF(actual.resumen,k,actual.salesforce_estado),t))}</>}</>;
}
function ComparativoGeneral({data,anterior:anteriorAuto,estadoComparativo,compararIgual,setCompararIgual,mes,anio,agencia,recarga,loading,error}) {
  const automatico = useMemo(()=>{
    const p=parametrosPeriodo(anio,mes,agencia,compararIgual);
    return {anterior:fechasPeriodo(p.paramsPrev),actual:fechasPeriodo(p.paramsAct)};
  },[anio,mes,agencia,compararIgual,recarga]);
  const [borrador,setBorrador]=useState(null);
  const [resultado,setResultado]=useState(null);
  const campos=borrador || automatico;
  const valido=rangoValido(campos.anterior)&&rangoValido(campos.actual);
  const aplicado=borrador && valido ? borrador : null;
  const errorFechas=valido ? '' : 'Selecciona fechas válidas. La fecha inicial no puede ser posterior a la final.';
  const claveConsulta=aplicado ? JSON.stringify([aplicado,agencia,recarga]) : null;
  useEffect(()=>{
    if(!aplicado) return;
    let activo=true;
    setResultado(null);
    const timer=setTimeout(()=>{
    Promise.all([
      apiReporteAsesores.list({...aplicado.anterior,agencia}),
      apiReporteAsesores.list({...aplicado.actual,agencia}),
    ]).then(([anterior,actual])=>{
      const coincide=(res,r)=>{
        const fin=new Date(`${r.hasta}T12:00:00`);
        fin.setDate(fin.getDate()+1);
        return res?.rango?.inicio===r.desde && res?.rango?.fin_exclusivo===fechaLocalISO(fin);
      };
      if(activo) setResultado(coincide(anterior,aplicado.anterior)&&coincide(actual,aplicado.actual)?{clave:claveConsulta,anterior,actual}:{clave:claveConsulta,error:true});
    }).catch(()=>{if(activo) setResultado({clave:claveConsulta,error:true});});
    },300);
    return ()=>{activo=false;clearTimeout(timer);};
  },[aplicado,agencia,recarga,claveConsulta]);
  const manual=!!borrador;
  const respuesta=resultado?.clave===claveConsulta?resultado:null;
  const anterior=manual?respuesta?.anterior:anteriorAuto;
  const actual=manual?respuesta?.actual:data;
  const cargando=manual?!respuesta:loading || estadoComparativo==='cargando';
  const fallo=manual?respuesta?.error:error || estadoComparativo==='error';
  const listo=!cargando && !fallo && anterior?.resumen && actual?.resumen;
  const editar=(periodo,campo,valor)=>{
    setBorrador(prev=>({...(prev || automatico),[periodo]:{...(prev || automatico)[periodo],[campo]:valor}}));
  };
  const seleccionarMes=(periodo,mesElegido)=>{
    const anioElegido = Number(campos[periodo].desde.slice(0,4)) || anio;
    const hoy = new Date();
    const inicio = new Date(anioElegido,mesElegido-1,1);
    const fin = new Date(anioElegido,mesElegido,0);
    if(compararIgual && anioElegido===hoy.getFullYear() && mesElegido===hoy.getMonth()+1) fin.setDate(hoy.getDate());
    setBorrador(prev=>({...(prev || automatico),[periodo]:{desde:fechaLocalISO(inicio),hasta:fechaLocalISO(fin)}}));
  };
  const restablecer=()=>{setBorrador(null);setResultado(null);};
  const fecha=(r)=>{
    if(!r?.inicio || !r?.fin_exclusivo) return '—';
    const fin=new Date(`${r.fin_exclusivo}T12:00:00`);
    fin.setDate(fin.getDate()-1);
    const fmt=d=>d.toLocaleDateString('es-MX',{day:'2-digit',month:'short',year:'numeric'});
    return `${fmt(new Date(`${r.inicio}T12:00:00`))} – ${fmt(fin)}`;
  };
  return <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-vw-head font-bold text-xl">Comparativo {manual?'personalizado':mes===0?'anual':'mensual'} general</h2><p className="mt-1 text-base text-slate-600">{agencia || ''}</p><p className="text-sm text-slate-600"></p></div>
    <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={restablecer} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-blue-50"><RefreshCw size={14}/> Restablecer fechas</button><label className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm font-semibold"><input type="checkbox" className="accent-[#001E50] w-4 h-4" checked={compararIgual} onChange={e=>setCompararIgual(e.target.checked)}/> Usar el mismo corte en todo el reporte si el periodo está en curso</label></div></div>
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[['anterior','Periodo anterior','bg-slate-50 border-slate-200 text-slate-600'],['actual','Periodo actual','bg-blue-50 border-blue-100 text-blue-700']].map(([periodo,titulo,estilo])=><fieldset key={periodo} className={`rounded-lg border p-3 min-w-0 ${estilo}`}>
          <legend className="sr-only">{titulo}</legend><p className="text-sm font-bold mb-2">{titulo}</p>
          <div role="group" aria-label={`Mes de ${titulo.toLowerCase()}`} className="grid grid-cols-3 xl:grid-cols-6 gap-1.5 mb-3">
            {MESES.slice(1).map((nombre,i)=>{
              const seleccionado=campos[periodo].desde.slice(0,7)===campos[periodo].hasta.slice(0,7) && Number(campos[periodo].desde.slice(5,7))===i+1;
              return <button key={nombre} type="button" title={nombre} aria-pressed={seleccionado} onClick={()=>seleccionarMes(periodo,i+1)} className={`rounded-md border px-2 py-2 text-sm font-bold transition ${seleccionado?'bg-[#001E50] text-white border-[#001E50]':'bg-white text-[#001E50] border-slate-200 hover:bg-blue-100'}`}>{nombre.slice(0,3).toUpperCase()}</button>;
            })}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">{[['desde','Desde'],['hasta','Hasta']].map(([campo,label])=><label key={campo} className="flex flex-col gap-1 text-sm font-semibold">{label}<input aria-label={`${titulo}: ${label}`} type="date" required min="1900-01-01" max="9998-12-31" value={campos[periodo][campo]} onChange={e=>editar(periodo,campo,e.target.value)} className={`${CLASE_INPUT} w-full min-w-0`}/></label>)}</div>
        </fieldset>)}
      </div>

      {errorFechas && <p role="alert" className="text-sm text-red-700">{errorFechas}</p>}
    </div>
    {!valido?null:cargando?<p className="text-base text-slate-600 py-4">Cargando comparativo…</p>:fallo || !listo?<p role="alert" className="text-base text-amber-700">No se pudo cargar el comparativo. Usa Actualizar para reintentar.</p>:<>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div className="rounded-lg bg-slate-50 border border-slate-200 p-3"><p className="text-sm font-bold text-slate-600">Periodo anterior</p><p className="text-base font-bold mt-1">{fecha(anterior.rango)}</p></div><div className="rounded-lg bg-blue-50 border border-blue-100 p-3"><p className="text-sm font-bold text-blue-700">Periodo actual</p><p className="text-base font-bold mt-1">{fecha(actual.rango)}</p></div></div>
      <div className="overflow-x-auto rounded-lg border border-slate-200"><table className="w-full min-w-[480px] text-base text-left"><thead className="bg-[#001E50] text-white"><tr><th scope="col" className="p-3">Indicador</th><th scope="col" className="p-3 text-right">Anterior</th><th scope="col" className="p-3 text-right">Actual</th><th scope="col" className="p-3 text-right">Variación</th></tr></thead><tbody>{METRICAS.map(([k,l],i)=>{
        const clave=k==='citas'?'citas_unicas':k;
        const a=anterior.resumen[clave]??null, b=actual.resumen[clave]??null;
        const pct=a>0&&b!=null?100*(b-a)/a:null;
        const color=pct>0?'text-emerald-700':pct<0?'text-red-600':'text-slate-600';
        return <tr key={k} className={`border-t border-slate-100 ${i%2?'bg-slate-50':'bg-white'}`}><td className="p-3 font-medium">{l}{k==='citas'?' (únicas)':''}</td><td className="p-3 text-right tabular-nums">{formato(a)}</td><td className="p-3 text-right font-bold tabular-nums">{formato(b)}</td><td className={`p-3 text-right font-bold tabular-nums ${color}`}>{pct==null?'—':`${pct>0?'+':''}${pct.toFixed(1)}%`}</td></tr>;
      })}<FilasComparativoExtra anterior={anterior} actual={actual}/></tbody></table></div><p className="text-sm text-slate-600">pp: puntos porcentuales. Comparativo de las agencias seleccionadas, sin los filtros individuales de asesor.</p>
    </>}
  </section>;
}
