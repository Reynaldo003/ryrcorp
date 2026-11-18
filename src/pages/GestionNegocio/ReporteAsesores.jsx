import { Fragment, useEffect, useMemo, useState } from 'react';
import { Users, CalendarDays, CarFront, KeyRound, FileDown, RefreshCw, Search, ChevronDown, ChevronRight } from 'lucide-react';
import { apiReporteAsesores } from '../../lib/apiReporteAsesores';
import { useAuth } from '../../auth/AuthContext';
import { puedeVerReporteAsesores } from '../../config/interfaces';

const MESES = ['Todo el año','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const METRICAS = [ ['prospectos','Prospectos digitales',Users], ['citas','Citas concertadas',CalendarDays], ['pruebas','Pruebas registradas',CarFront], ['entregas','Entregas realizadas',KeyRound], ['piso','Registros de piso',Users], ['creditos','Solicitudes de crédito',FileDown], ['avaluos','Avalúos',CarFront], ['facturadas_digitales','Ventas digitales',KeyRound] ];
const formato = n => n == null ? '—' : Number(n).toLocaleString('es-MX');
const valorMetrica = (f,k,estado) => k === 'facturadas' && !estado?.disponible ? null : f?.[k] ?? null;
const normaliza = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const csv = v => `"${String(v ?? '').replace(/^([=+\-@\t\r])/,"'$1").replace(/"/g,'""')}"`;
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
  const [estadoComparativo,setEstadoComparativo] = useState('cargando');
  const [anterior,setAnterior] = useState(null);
  const [compararIgual,setCompararIgual] = useState(true);
  const [data,setData] = useState(null);
  const [agenciasPermitidas,setAgenciasPermitidas] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');

  const parametros = useMemo(()=>parametrosPeriodo(anio,mes,agencia,compararIgual),[anio,mes,agencia,compararIgual,recarga]);
  useEffect(() => {
    let activo = true;
    setLoading(true); setError(''); setData(null); setExpandido('');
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

  const filas = useMemo(() => (data?.asesores || []).filter(f => {
    if (business && !(f.business || 'Sin clasificar').split(' / ').includes(business)) return false;
    if (tipo === 'sin_asignar') return f.sin_asignar && normaliza(`${f.nombre} ${f.agencia}`).includes(normaliza(buscar));
    if (tipo && f.sin_asignar) return false;
    if (tipo === 'digital' && !f.es_digital) return false;
    if (tipo === 'otros' && f.es_digital) return false;
    return normaliza(`${f.nombre} ${f.agencia}`).includes(normaliza(buscar));
  }).sort((a,b) => (b[orden] || 0) - (a[orden] || 0) || a.nombre.localeCompare(b.nombre,'es')), [data,tipo,buscar,orden,business]);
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
    const contenido = [['Asesor','Agencia','Tipo','Business','Prospectos','Citas concertadas (por asesor)','Citas asistidas (por asesor)','Pruebas registradas','Pruebas realizadas','Entregas realizadas','Entregas registradas','Catálogo',...METRICAS.slice(4).map(([,l])=>l),'Estados de prospectos','Forma de pago','Buró','% asistencia a citas','% entregas realizadas'], ...filas.map(f=>[f.nombre,f.agencia,f.tipo_asesor || '',f.business || 'Sin clasificar',f.es_digital || f.prospectos ? f.prospectos : '',f.citas,f.citas_asistidas,f.pruebas,f.pruebas_realizadas,f.entregas,f.entregas_programadas,f.catalogo,...METRICAS.slice(4).map(([k])=>valorMetrica(f,k,data?.ventas_estado)),distribucion(f.estados_prospectos),distribucion(f.formas_pago),distribucion(f.estados_buro),f.citas ? (100*f.citas_asistidas/f.citas).toFixed(1) : '',f.entregas_programadas ? (100*f.entregas/f.entregas_programadas).toFixed(1) : ''])].map(r=>r.map(csv).join(',')).join('\r\n');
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
    <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">{tarjetas.map(([label,valor,detalle,Icon],i)=><div key={label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm" style={{borderLeft:`4px solid ${COLORES[i%COLORES.length]}`}}><div className="flex items-center gap-3"><span className="rounded-lg p-2" style={{backgroundColor:COLORES[i%COLORES.length]+'15',color:COLORES[i%COLORES.length]}}><Icon size={23}/></span><span className="text-base font-bold text-slate-600">{label}</span></div><div className="text-3xl font-vw-head font-extrabold mt-3" style={{color:COLORES[i%COLORES.length]}}>{loading?'…':error || valor == null?'—':formato(valor)}</div><div className="mt-1 text-sm font-semibold" style={{color:COLORES[i%COLORES.length]}}>{resumen && !loading && !error ? detalle : '—'}</div></div>)}</section>
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><h2 className="font-vw-head font-bold text-lg">Productividad comercial por asesor</h2><p className="text-sm text-slate-600 mt-1">{loading?'Consultando registros…':`${filas.length} filas con actividad · ${formato(totalesVisibles.citas)} citas únicas visibles`}</p><p className="text-base text-blue-700 mt-1"></p></div>
        <div className="flex items-center flex-wrap gap-2"><select aria-label="Ordenar por" className={CLASE_INPUT} value={orden} onChange={e=>setOrden(e.target.value)}>{METRICAS.map(([k,l])=><option key={k} value={k}>Ordenar: {l}</option>)}</select>{expandido && <button type="button" className={CLASE_INPUT} onClick={()=>setExpandido('')}>Cerrar detalle</button>}</div>
      </div>
      <div className="overflow-x-auto max-w-full" style={{containerType:'inline-size'}}>
        <table className="w-full text-base text-left whitespace-nowrap border-separate border-spacing-0">
          <thead className="bg-[#001E50] text-white"><tr>{['Asesor','Agencia','Tipo','Business','Prospectos digitales','Citas concertadas','Pruebas','Entregas',...METRICAS.slice(4).map(([,l])=>l),'Estados de prospectos','% asistencia a citas','% entregas realizadas'].map((t,i)=><th key={t} scope="col" className={`px-3 py-3 ${i>=4?'text-right':''} ${i===0?'sticky left-0 z-10 bg-[#001E50]':''}`}>{t}</th>)}</tr></thead>
          <tbody>{filas.map((f,i)=>{
            const abierto=expandido===f.id;
            const panelId=`detalle-asesor-${i}`;
            return <Fragment key={f.id}>
              <tr onClick={()=>toggleAsesor(f.id)} className={`cursor-pointer group ${abierto?'bg-blue-50':'bg-white hover:bg-slate-50'}`}>
                <td className={`sticky left-0 z-[1] px-3 py-3 border-b border-slate-100 ${abierto?'bg-blue-50':'bg-white group-hover:bg-slate-50'}`}>
                  <button type="button" aria-expanded={abierto} aria-controls={abierto?panelId:undefined} onClick={e=>{e.stopPropagation();toggleAsesor(f.id);}} className="flex items-center gap-2 text-left font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 rounded-md">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#001E50] text-white">{abierto?<ChevronDown size={15}/>:<ChevronRight size={15}/>}</span>
                    <span>{f.nombre}{!f.sin_asignar && f.catalogo!=='identificado' && <span className="block text-sm font-semibold text-blue-700">{f.catalogo==='ambiguo'?'Coincidencia ambigua':'Sin coincidencia en catálogo'}</span>}</span>
                  </button>
                </td>
                <td className="px-3 py-3 border-b border-slate-100">{f.agencia}</td><td className="px-3 py-3 text-sm text-slate-600 border-b border-slate-100">{f.sin_asignar?'Sin asignar':f.tipo_asesor || (f.es_digital?'Digital (por actividad)':'Sin clasificar')}</td><td className="px-3 py-3 border-b border-slate-100"><span className={`inline-block rounded-md px-2 py-1 text-sm font-semibold ${f.business==='Nuevos'?'bg-blue-50 text-blue-800':f.business==='Usados'?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-600'}`}>{f.sin_asignar?'—':f.business || 'Sin clasificar'}</span></td>
                <td className="px-3 py-3 text-right border-b border-slate-100">{f.es_digital || f.prospectos ? formato(f.prospectos):'—'}</td>
                <td className="px-3 py-3 text-right border-b border-slate-100">{formato(f.citas)}<div className="text-sm font-semibold text-teal-700">{formato(f.citas_asistidas)} asistidas</div></td>
                <td className="px-3 py-3 text-right border-b border-slate-100">{formato(f.pruebas)}<div className="text-sm font-semibold text-emerald-700">{formato(f.pruebas_realizadas)} realizadas</div></td>
                <td className="px-3 py-3 text-right font-bold text-emerald-700 border-b border-slate-100">{formato(f.entregas)}<div className="text-sm font-semibold text-blue-700">{formato(f.entregas_programadas)} registradas</div></td>
                {METRICAS.slice(4).map(([k])=><td key={k} className="px-3 py-3 text-right border-b border-slate-100">{formato(valorMetrica(f,k,data?.ventas_estado))}</td>)}
                <td className="px-3 py-3 border-b border-slate-100 text-left"><div className="max-w-[260px] whitespace-normal flex flex-wrap gap-1">{Object.entries(f.estados_prospectos || {}).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([nombre,total])=><span key={nombre} className="rounded-md bg-blue-50 text-blue-800 px-2 py-1 text-base font-semibold">{nombre}: {formato(total)}</span>)}{Object.keys(f.estados_prospectos || {}).length>3&&<span className="text-sm text-slate-600">+{Object.keys(f.estados_prospectos).length-3} estados</span>}{!Object.keys(f.estados_prospectos || {}).length&&'—'}</div></td>
                <td className="px-3 py-3 border-b border-slate-100 text-right tabular-nums"><Tasa num={f.citas_asistidas} den={f.citas}/></td>
                <td className="px-3 py-3 border-b border-slate-100 text-right tabular-nums"><Tasa num={f.entregas} den={f.entregas_programadas}/></td>
              </tr>
              {abierto && <tr><td colSpan={METRICAS.length+7} className="p-0 border-b border-blue-200 bg-slate-50 align-top whitespace-normal">
                <div id={panelId} className="sticky left-0 box-border p-3 md:p-4" style={{width:'100cqw',maxWidth:'100%'}}>
                  <DetalleAsesor key={f.id} asesor={f} data={data} anio={anio} mes={mes} prospectosAgencia={prospectosPorAgencia.get(f.agencia) || 0} cerrar={()=>setExpandido('')}/>
                </div>
              </td></tr>}
            </Fragment>;
          })}</tbody>
          {!!filas.length && <tfoot className="bg-slate-100 font-bold text-[#001E50]"><tr><th scope="row" className="sticky left-0 z-10 bg-slate-100 px-3 py-4 text-left">Total visible</th><td colSpan={3} className="px-3 py-4 text-sm">{filas.length} filas</td>{METRICAS.map(([k])=><td key={k} className="px-3 py-4 text-right tabular-nums">{formato(totalesVisibles[k])}{k==='citas'&&<div className="text-xs font-medium text-slate-600">Únicas</div>}</td>)}<td className="px-3 py-4">—</td><td className="px-3 py-4 text-right"><Tasa num={calidadVisible.asistidas} den={calidadVisible.citas}/></td><td className="px-3 py-4 text-right"><Tasa num={calidadVisible.entregas} den={calidadVisible.registradas}/></td></tr></tfoot>}
        </table>
      </div>
      {!filas.length && <div className="p-10 text-center text-sm text-slate-600">{loading?'Cargando reporte…':error?'Consulta no disponible':'Sin registros para los filtros seleccionados.'}</div>}
      <p className="p-4 text-sm text-slate-600"></p>
    </section>
    {data && Object.values(data.registros_agencia_no_reconocida || {}).some(n=>n>0) && <p className="text-base text-amber-700">Hay registros con agencia no reconocida; no se incluyen en el consolidado Volkswagen.</p>}
    <ComparativoGeneral data={data} anterior={anterior} estadoComparativo={estadoComparativo} compararIgual={compararIgual} setCompararIgual={setCompararIgual} mes={mes} anio={anio} agencia={agencia} recarga={recarga} loading={loading} error={error}/>
  </main>;
}


function Tasa({num,den}) {
  if (!(den>0) || num==null) return <span className="text-slate-500">—</span>;
  const pct=100*Number(num)/Number(den);
  return <span className="inline-block rounded-md bg-blue-50 px-2 py-1 font-semibold text-[#001E50]">{pct.toFixed(1)}%</span>;
}

function Barras({titulo, datos, color='#1677FF'}) {
  const filas=Object.entries(datos || {}).sort((a,b)=>Number(b[1])-Number(a[1]));
  const max=Math.max(1,...filas.map(([,v])=>Number(v)));
  return <section className="rounded-xl border border-slate-200 bg-white p-4 min-w-0 space-y-3"><h3 className="font-bold">{titulo}</h3>{filas.map(([k,v])=><div key={k}><div className="flex justify-between gap-2 text-base"><span className="break-words min-w-0">{k}</span><strong>{formato(v)}</strong></div><div className="h-2 rounded-full bg-slate-100 mt-1 overflow-hidden"><div className="h-full rounded-full" style={{width:`${100*Number(v)/max}%`,backgroundColor:color}}/></div></div>)}{!filas.length&&<p className="text-sm text-slate-600">Sin registros asociados.</p>}</section>;
}

function Progreso({label,num,den,color}) {
  const pct=den>0 && num!=null ? 100*num/den : null;
  return <div><div className="flex justify-between gap-2 text-base"><span>{label}</span><strong>{pct==null?'—':`${pct.toFixed(1)}%`}</strong></div><div className="h-2.5 bg-slate-100 rounded-full mt-2 overflow-hidden"><div className="h-full rounded-full" style={{width:`${Math.max(0,Math.min(100,pct||0))}%`,backgroundColor:color}}/></div><p className="text-sm text-slate-600 mt-1">{pct==null?'Sin base para calcular':`${formato(num)} de ${formato(den)}`}</p></div>;
}

function DetalleAsesor({asesor,data,anio,mes,prospectosAgencia,cerrar}) {
  const estado=data?.ventas_estado;
  const tipo=asesor.sin_asignar?'Sin asignar':asesor.tipo_asesor || (asesor.es_digital?'Digital (por actividad)':'Sin clasificar');
  const indicadores=[
    ['Participación en prospectos asignados de su agencia',asesor.sin_asignar?null:asesor.prospectos,(!asesor.sin_asignar&&(asesor.es_digital||asesor.prospectos>0))?prospectosAgencia:null,COLORES[0]],
    ['Citas asistidas',asesor.citas_asistidas,asesor.citas,COLORES[1]],
    ['Pruebas con asistencia',asesor.pruebas_realizadas,asesor.pruebas,COLORES[2]],
    ['Entregas realizadas',asesor.entregas,asesor.entregas_programadas,COLORES[3]],
  ];
  return <section className="rounded-xl bg-white border border-slate-200 p-3 md:p-4 space-y-4 shadow-sm min-w-0">
    <div className="rounded-xl bg-[#001E50] text-white p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0"><p className="text-base text-sky-300 uppercase tracking-widest">Rendimiento comercial individual</p><h3 className="text-xl font-bold mt-1 break-words">{asesor.nombre}</h3><p className="text-base text-blue-100">{asesor.agencia} · {tipo}{asesor.business?` · ${asesor.business}`:''} · {MESES[mes]} {anio}</p></div>
      <button type="button" onClick={cerrar} className="flex items-center gap-1 px-3 py-2 text-base bg-white/10 hover:bg-white/20 rounded-lg"><ChevronDown size={16} className="rotate-180"/> Cerrar detalle</button>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">{METRICAS.map(([k,l,Icon],i)=><div key={k} className="border border-slate-200 rounded-lg p-3 min-w-0" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}><Icon size={17} style={{color:COLORES[i%4]}}/><p className="text-sm text-slate-600 mt-1 break-words">{l}</p><strong className="text-xl">{formato(valorMetrica(asesor,k,estado))}</strong></div>)}</div>
    <section className="rounded-xl border border-slate-200 p-4 space-y-3"><div><h3 className="font-bold">Indicadores del periodo</h3><p className="text-sm text-slate-600 mt-1">Solo los registros de este asesor. Las proporciones no representan un embudo de conversión.</p></div><div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-4">{indicadores.map(([label,num,den,color])=><Progreso key={label} label={label} num={num} den={den} color={color}/>)}</div></section>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{[
      ['Asistencia a citas',asesor.citas_asistidas,asesor.citas],['Pruebas realizadas',asesor.pruebas_realizadas,asesor.pruebas],['Entregas realizadas',asesor.entregas,asesor.entregas_programadas]
    ].map(([l,n,d],i)=><div key={l} className="rounded-xl border border-slate-200 p-3 text-center min-w-0"><h3 className="text-base font-bold">{l}</h3><div className="relative mx-auto w-24 h-24 mt-3"><div className="absolute inset-0 rounded-full" style={{background:`conic-gradient(${COLORES[i%4]} ${d?Math.min(100,100*n/d):0}%, #e2e8f0 0)`}}/><div className="absolute inset-2.5 rounded-full bg-white flex items-center justify-center text-lg font-bold">{d?`${(100*n/d).toFixed(1)}%`:'—'}</div></div><p className="text-sm text-slate-600 mt-2">{formato(n)} de {formato(d)}</p></div>)}</div>
    <p className="text-sm text-slate-600">Las proporciones muestran el estado de los registros del periodo.</p>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3"><Barras titulo="Estados de prospectos digitales" datos={asesor.estados_prospectos} color="#2563eb"/><Barras titulo="Forma de pago" datos={asesor.formas_pago} color="#0891b2"/><Barras titulo="Buró de crédito" datos={asesor.estados_buro} color="#059669"/></div>
    <p className="text-sm text-slate-600">Estados, forma de pago y buró: valores actuales de los expedientes digitales creados en el periodo, atribuidos al asesor digital asignado. Los valores vacíos se muestran como Sin registrar.</p>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3"><Barras titulo="Canales de prospectos digitales" datos={asesor.canales}/><Barras titulo="Tipos de actividad registrada" datos={asesor.tipos_actividad} color="#0891b2"/><Barras titulo="Estados de crédito" datos={asesor.estados_credito} color="#059669"/></div>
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
      })}</tbody></table></div><p className="text-sm text-slate-600"></p>
    </>}
  </section>;
}
