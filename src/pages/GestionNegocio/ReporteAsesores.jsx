// REPORTE_ASESORES_FECHA_COMPRA_V5: nueva columna en detalles de ventas; sin cambiar entregas.
import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Users, CalendarDays, CarFront, KeyRound, FileDown, RefreshCw, Search, ChevronDown, ChevronRight } from 'lucide-react';
import { apiReporteAsesores } from '../../lib/apiReporteAsesores';
import { ensureFreshAccessToken } from '../../lib/apiPruebas';
import { useAuth } from '../../auth/AuthContext';
import { puedeVerReporteAsesores } from '../../config/interfaces';

// Reutiliza ECharts, ya empleado por src/pages/Home.jsx.
const EChartsEjecutivo = lazy(() => import('echarts-for-react'));

const MESES = ['Todo el año','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const METRICAS = [ ['prospectos','Prospectos digitales',Users], ['citas','Citas concertadas',CalendarDays], ['pruebas','Pruebas registradas',CarFront], ['entregas','Entregas realizadas',KeyRound], ['piso','Registros de piso',Users], ['creditos','Solicitudes de crédito',FileDown], ['avaluos','Avalúos',CarFront], ['facturadas_digitales','Ventas digitales',KeyRound] ];
// REPORTE_ASESORES_INDICADORES_V1
const jdNumero = n => n == null ? '—' : formato(n);
const jdDecimal = n => n == null ? '—' : Number(n).toLocaleString('es-MX',{maximumFractionDigits:2});
const promedioPonderado = (filas, valor, peso) => {
  let suma=0, muestra=0;
  for(const f of filas) {
    const n=Number(f[peso]||0), v=f[valor];
    if(n>0 && v!=null) { suma+=n*Number(v); muestra+=n; }
  }
  return muestra? suma/muestra : null;
};
const resumenJD = filas => {
  const completadas=filas.reduce((a,f)=>a+Number(f.jd_completadas||0),0);
  const sumaSat=filas.reduce((a,f)=>a+(f.jd_satisfaccion==null?0:Number(f.jd_satisfaccion)*Number(f.jd_completadas||0)),0);
  const promotores=filas.reduce((a,f)=>a+Number(f.jd_promotores||0),0);
  const neutrales=filas.reduce((a,f)=>a+Number(f.jd_neutrales||0),0);
  const detractores=filas.reduce((a,f)=>a+Number(f.jd_detractores||0),0);
  const n=promotores+neutrales+detractores;
  return {
    encuestas:filas.reduce((a,f)=>a+Number(f.jd_encuestas||0),0),
    completadas,
    satisfaccion:completadas?sumaSat/completadas:null,
    nps:n?100*(promotores-detractores)/n:null,
  };
};

// REPORTE_ASESORES_TABLA_V3: sin columnas de antigüedad; NPS neto expresado con símbolo %
// REPORTE_ASESORES_LEYENDAS_V4: índice renombrado y textos explicativos retirados
const porcentajeJD = f => f?.jd_encuestas == null || f.jd_completadas == null || Number(f.jd_encuestas) <= 0 ? null : 100*Number(f.jd_completadas)/Number(f.jd_encuestas);
const utilidadBrutaAsesor = (f,estado) => {
  if(!estado?.finanzas_permitidas || !estado.disponible || !estado.usadosDisponible || !f) return null;
  if([f.vn_ingresos,f.vn_costo,f.vu_ingresos,f.vu_costo].some(v=>v == null)) return null;
  return Number(f.vn_ingresos)-Number(f.vn_costo)+Number(f.vu_ingresos)-Number(f.vu_costo);
};
const edadVenta = (f,tipo) => f?.[`${tipo}_stock_dias`] == null ? '—' : `${jdDecimal(f[`${tipo}_stock_dias`])} días`;
const totalJDVisible = filas => resumenJD(filas);
const formato = n => n == null ? '—' : Number(n).toLocaleString('es-MX');
const valorMetrica = (f,k,estado) => k === 'facturadas' && !estado?.disponible ? null : f?.[k] ?? null;
const normaliza = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const csv = v => `"${(typeof v==='number'&&Number.isFinite(v)?String(v):String(v ?? '').replace(/^([=+\-@\t\r])/,"'$1")).replace(/"/g,'""')}"`;
const dinero = n => n == null ? '—' : Number(n).toLocaleString('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2});
// Dato histórico suministrado por el backend por VIN. Jamás calcular con fecha de hoy.
const formatoDiasStock = r => {
  const v = r?.dias_stock ?? r?.diasEnStock;
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? `${n} días` : '—';
};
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
function rankingMetrica(filas, campo) {
  return Object.fromEntries((filas || []).filter(f=>Number(f[campo])>0).map(f=>[`${f.nombre} · ${f.agencia}`,Number(f[campo])]));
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
  const [mes,setMes] = useState(12);
  const [agencia,setAgencia] = useState('');
  const [buscar,setBuscar] = useState('');
  const [tipo,setTipo] = useState('');
  const [business,setBusiness] = useState('');
  const [orden,setOrden] = useState('entregas');
  const [vistaProductividad,setVistaProductividad] = useState('tabla');
  const [recarga,setRecarga] = useState(0);
  const [expandido,setExpandido] = useState('');
  const [detalleVenta,setDetalleVenta] = useState(null);
  const [fichaExclusiva,setFichaExclusiva] = useState(false);
  const [estadoComparativo,setEstadoComparativo] = useState('cargando');
  const [anterior,setAnterior] = useState(null);
  const [compararIgual,setCompararIgual] = useState(true);
  const [data,setData] = useState(null);
  const [periodoCargado,setPeriodoCargado] = useState(null);
  // Snapshot por periodo para mantener seleccionables todas las agencias aun con filtros activos.
  const [datosGlobalesEjecutivos,setDatosGlobalesEjecutivos] = useState(null);
  const [ultimoDatoEjecutivo,setUltimoDatoEjecutivo] = useState(null);
  const [agenciasPermitidas,setAgenciasPermitidas] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  // V37.1: caché privada en memoria de esta sesión de usuario y solicitudes compartidas.
  // Evita repetir el mismo cálculo cuando una precarga sigue en curso.
  const consultasRef = useRef(new Map());
  const precargasRef = useRef(new Set());
  const consultarCompartido = (params, refresco) => {
    const key = `${refresco}|${JSON.stringify(params)}`;
    const ahora = Date.now();
    const guardado = consultasRef.current.get(key);
    if (guardado?.resultado && guardado.expira > ahora) return Promise.resolve(guardado.resultado);
    if (guardado?.promesa) return guardado.promesa;
    const ttl = Number(params.anio) === new Date().getFullYear() ? 60000 : 600000;
    const promesa = apiReporteAsesores.list(params).then(resultado => {
      consultasRef.current.set(key, { resultado, expira: Date.now() + ttl });
      return resultado;
    }).catch(error => {
      consultasRef.current.delete(key);
      throw error;
    });
    consultasRef.current.set(key, { promesa });
    return promesa;
  };
  const consultarEnCache = (params, refresco) => {
    const dato = consultasRef.current.get(`${refresco}|${JSON.stringify(params)}`);
    return dato?.resultado && dato.expira > Date.now() ? dato.resultado : null;
  };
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
  }, [vistaProductividad]);

  const parametros = useMemo(()=>parametrosPeriodo(anio,mes,agencia,compararIgual),[anio,mes,agencia,compararIgual,recarga]);
  const clavePeticion = JSON.stringify(parametros.paramsAct) + `|${recarga}`;
  useEffect(() => {
    let activo = true;
    setLoading(true); setError(''); setPeriodoCargado(null); setExpandido(''); setDetalleVenta(null);
    const paramsAct = parametros.paramsAct;
    const paramsRapida = {...paramsAct, vista:'rapida'};
    const aplicar = (res, completo) => {
      if (!activo) return;
      setData(res);
      const claveEjecutiva = `${anio}|${mes}|${compararIgual}|${recarga}`;
      setUltimoDatoEjecutivo({clave: claveEjecutiva, data:res});
      if(!paramsAct.agencia) setDatosGlobalesEjecutivos({clave:claveEjecutiva,data:res});
      setAgenciasPermitidas(Array.isArray(res?.agencias_permitidas) ? res.agencias_permitidas : []);
      if (completo) { setPeriodoCargado(clavePeticion); setLoading(false); }
    };

    // Al abrir diciembre, arrancar automáticamente la vista rápida anual.
    // La versión anual completa se inicia cuando diciembre ya terminó,
    // evitando dos cálculos pesados simultáneos (en particular tomas cerradas).
    let precargaAnual = null;
    const iniciarPrecargaAnual = () => {
      if (mes !== 12) return;
      const anual = parametrosPeriodo(anio, 0, agencia, compararIgual).paramsAct;
      const llave = `${recarga}|${JSON.stringify(anual)}`;
      if (precargasRef.current.has(llave)) return;
      precargasRef.current.add(llave);
      precargaAnual = anual;
      consultarCompartido({...anual, vista:'rapida'}, recarga).catch(() => {});
    };

    (async () => {
      const completoEnCache = consultarEnCache(paramsAct, recarga);
      if (completoEnCache) {
        aplicar(completoEnCache, true);
        iniciarPrecargaAnual();
        if (precargaAnual) consultarCompartido(precargaAnual, recarga).catch(() => {});
        return;
      }
      const rapidoEnCache = consultarEnCache(paramsRapida, recarga);
      if (rapidoEnCache) aplicar(rapidoEnCache, false);
      else {
        try {
          const previo = await consultarCompartido(paramsRapida, recarga);
          aplicar(previo, false);
        } catch (_) { /* El reporte completo sigue disponible. */ }
      }
      // No esperamos una interacción con «Todo el año» para preparar sus datos.
      iniciarPrecargaAnual();
      try {
        const completo = await consultarCompartido(paramsAct, recarga);
        aplicar(completo, true);
      } catch (err) {
        if (activo) { setError(err?.message || 'No se pudo completar el reporte'); setLoading(false); }
      } finally {
        // Al acabar diciembre, la consulta anual completa queda precargándose.
        // Si el usuario ya la solicitó, se reutiliza la petición en curso.
        if (precargaAnual) consultarCompartido(precargaAnual, recarga).catch(() => {});
      }
    })();
    return () => { activo = false; };
  },[parametros]);

  useEffect(() => {
    // V36: iniciar el comparativo únicamente al terminar el reporte principal;
    // evita competir con la consulta pesada anual por recursos del servidor.
    if (periodoCargado !== clavePeticion) {
      setAnterior(null);
      setEstadoComparativo('cargando');
      return;
    }
    let activo = true;
    setAnterior(null); setEstadoComparativo('cargando');
    consultarCompartido(parametros.paramsPrev, recarga)
      .then(p=>{if(activo){setAnterior(p);setEstadoComparativo('listo');}})
      .catch(()=>{if(activo)setEstadoComparativo('error');});
    return ()=>{activo=false;};
  },[parametros,periodoCargado,clavePeticion]);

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
  // Escala relativa por indicador: conserva el valor original, solo cambia el fondo.
  const maximaTabla = useMemo(() => {
    const campos = ['prospectos','sf_prospectos','citas','citas_asistidas','pruebas','pruebas_realizadas',
      'entregas','entregas_programadas','piso','creditos','avaluos','facturadas_digitales','vn_unidades','vu_unidades',...CAMPOS_SF.map(([k])=>k),...CAMPOS_VN.map(([k])=>k)];
    return Object.fromEntries(campos.map(k=>[k,Math.max(1,...filas.map(f=>Number(f[k])||0))]));
  }, [filas]);
  const calorTabla = (f,k) => {
    const valor = Number(f?.[k]) || 0;
    if (!valor) return {backgroundColor:'#f8fafc'};
    const intensidad = Math.min(0.62,0.08+0.54*valor/(maximaTabla[k]||1));
    return {backgroundColor:`rgba(22,119,255,${intensidad})`,color:'#001E50'};
  };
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
  // REPORTE_ASESORES_TABLA_V2: exportación junto a ventas usados.
  const columnasIndicadoresCSV = data?.indicadores_estado ? [
    'JD Power completadas / encuestas (porcentaje)','Satisfacción JD Power (1-5)',
    'Índice de recomendación (NPS, %)',
    ...(estadoVN?.finanzas_permitidas ? ['Utilidad bruta estimada (MXN)'] : []),
    // Sin columnas de antigüedad en el reporte por asesor (V3).
  ] : [];
  const valoresIndicadoresCSV = f => !data?.indicadores_estado ? [] : [
    f.jd_encuestas==null ? '' : `${f.jd_completadas||0} / ${f.jd_encuestas} (${porcentajeJD(f)==null?'—':porcentajeJD(f).toFixed(1)+'%'})`,
    f.jd_satisfaccion ?? '',f.jd_nps == null ? '' : `${f.jd_nps}%`,
    ...(estadoVN?.finanzas_permitidas ? [utilidadBrutaAsesor(f,estadoVN) ?? ''] : []),
    // Las fechas por VIN permanecen disponibles en el detalle de ventas.
  ];
  const exportar = () => {
    const distribucion = obj => Object.entries(obj || {}).map(([k,v])=>`${k}: ${v}`).join('; ');
    const contenido = [['Asesor','Agencia','Tipo','Business','Prospectos digitales',...(estadoSF?.permitido?['Prospectos SF']:[]),'Citas concertadas (por asesor)','Citas asistidas (por asesor)','Pruebas registradas','Pruebas realizadas','Entregas realizadas','Entregas registradas','Catálogo',...METRICAS.slice(4).map(([,l])=>l),...camposTotales.map(([,l])=>l),...columnasIndicadoresCSV,'Estados de prospectos','Forma de pago','Buró','% asistencia a citas','% entregas realizadas',...camposResto.map(([,l])=>l),...camposSF.map(([,l])=>l)], ...filas.map(f=>[f.nombre,f.agencia,f.tipo_asesor || '',f.business || 'Sin clasificar',f.es_digital || f.prospectos ? f.prospectos : '',...(estadoSF?.permitido?[valorSF(f,'sf_prospectos',estadoSF)]:[]),f.citas,f.citas_asistidas,f.pruebas,f.pruebas_realizadas,f.entregas,f.entregas_programadas,f.catalogo,...METRICAS.slice(4).map(([k])=>valorMetrica(f,k,data?.ventas_estado)),...camposTotales.map(([k])=>valorVN(f,k,estadoVN)),...valoresIndicadoresCSV(f),distribucion(f.estados_prospectos),distribucion(f.formas_pago),distribucion(f.estados_buro),f.citas ? (100*f.citas_asistidas/f.citas).toFixed(1) : '',f.entregas_programadas ? (100*f.entregas/f.entregas_programadas).toFixed(1) : '',...camposResto.map(([k])=>valorVN(f,k,estadoVN)),...camposSF.map(([k])=>valorSF(f,k,estadoSF))])].map(r=>r.map(csv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF',contenido],{type:'text/csv;charset=utf-8;'}));
    const a = document.createElement('a'); a.href=url; a.download=`Reporte_Asesores_${anio}_${mes}_${agencia || 'Todas'}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  return <main className={`bg-slate-50 ${fichaExclusiva?'p-2 lg:p-2 min-h-0 overflow-hidden':'min-h-screen p-4 md:p-6'} space-y-4 text-[#001E50] font-vw-text`}>
    {!fichaExclusiva&&<><section className="rounded-2xl bg-[#001E50] p-5 md:p-7 text-white flex flex-wrap justify-between items-center gap-4 shadow-sm">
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
    {loading && data && <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-900">{data?.vista_preliminar ? 'Vista rápida: ventas y actividad disponibles. Calculando tomas, JD Power, Salesforce y utilidad final…' : 'Actualizando reporte… Los datos visibles corresponden a la consulta anterior hasta que termine la nueva.'}</div>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 text-red-700 p-4 text-base">{error}</div>}
    </>}
    {/* Ficha exclusiva: oculta filtros y resumen global cuando se abre un asesor. */}
    <DashboardEjecutivoAsesores
      data={data || (ultimoDatoEjecutivo?.clave===`${anio}|${mes}|${compararIgual}|${recarga}` ? ultimoDatoEjecutivo.data : null)}
      datosGlobales={datosGlobalesEjecutivos?.clave===`${anio}|${mes}|${compararIgual}|${recarga}` ? datosGlobalesEjecutivos.data : null}
      agencia={agencia}
      setAgencia={setAgencia}
      agenciasPermitidas={agenciasPermitidas}
      anio={anio}
      mes={mes}
      loading={loading}
      error={error}
      estadoVN={estadoVN}
      parametros={parametros.paramsAct}
      abrirVentas={setDetalleVenta}
      onFichaChange={setFichaExclusiva}
      buscarExterno={buscar}
      setBuscarExterno={setBuscar}
      tipoExterno={tipo}
      setTipoExterno={setTipo}
      businessExterno={business}
      setBusinessExterno={setBusiness}
    />
    {!fichaExclusiva&&<>
    {/* PANEL_RESUMEN_COMPACTO_V1: únicamente presentación; datos, filtros y permisos intactos. */}
    <section className="rounded-xl border border-slate-200 bg-white p-3 md:p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="font-vw-head font-bold text-lg">Resumen del periodo</h2>
        <span className="text-xs text-slate-500">{agencia || 'Todas las agencias autorizadas'} · {MESES[mes]} {anio} · independiente del filtro por asesor</span>
      </div>
      {data && !citasVisibles && <p role="alert" className="text-sm text-amber-700">Instala el backend actualizado para calcular citas únicas en el total visible.</p>}
      {data && !resumen && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">El backend todavía no devuelve el resumen actualizado. Verifica que instalaste ambos archivos.</p>}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {tarjetas.map(([label,valor,detalle],i)=><div key={label} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2.5" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}>
          <div className="text-xs font-semibold leading-snug text-slate-600 min-h-[2rem]">{label}</div>
          <strong className="mt-0.5 block text-xl font-extrabold tabular-nums leading-tight" style={{color:COLORES[i%4]}}>{loading?'…':error || valor == null?'—':formato(valor)}</strong>
          <div className="mt-1 text-[11px] leading-snug text-slate-500">{resumen && !loading && !error ? detalle : '—'}</div>
        </div>)}
      </div>
    </section>
    <div className="grid grid-cols-1 2xl:grid-cols-2 gap-3 items-stretch">
      <section className="min-w-0 h-full rounded-xl border border-slate-200 bg-white p-3 md:p-4 shadow-sm space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-vw-head font-bold text-lg">Ventas · Autos Nuevos</h2>
          <span className="text-xs text-slate-500">Fecha de emisión · mismo periodo</span>
        </div>
        {!loading && !estadoVN?.disponible && <p role="status" className="text-sm text-amber-800">Fuente de Autos Nuevos no disponible. Los indicadores anteriores del CRM se mantienen.</p>}
        {!loading && estadoVN?.disponible && !estadoVN.finanzas_permitidas && <p className="text-xs text-slate-600">Los importes financieros se reservan al perfil administrador.</p>}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
          {camposVN.filter(([k])=>k.startsWith('vn_') && !['vn_margen','vn_penetracion'].includes(k)).map(([k,l,t],i)=><div key={k} className="min-w-0 min-h-[76px] rounded-lg border border-slate-200 px-2.5 py-2" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}>
            <div className="text-xs font-medium leading-snug text-slate-600">{k==='vn_costo'?'Costo de ventas (subtotal sin IVA)':l}</div>
            <strong className="mt-1 block break-words text-base font-bold tabular-nums leading-tight sm:text-lg" style={{color:COLORES[i%4]}}>{loading?'…':formatoVN(k==='vn_costo' && valorVN(resumen,k,estadoVN)!=null ? Number(valorVN(resumen,k,estadoVN))/1.16 : valorVN(resumen,k,estadoVN),t)}</strong>
          </div>)}
        </div>
        <p className="text-[11px] text-slate-500">Costo de nuevos mostrado sin IVA (16%), suponiendo que el costo de origen incluye IVA. La utilidad estimada conserva el cálculo original.</p>
      </section>
      <section className="min-w-0 h-full rounded-xl border border-slate-200 bg-white p-3 md:p-4 shadow-sm space-y-2.5">
        <h2 className="font-vw-head font-bold text-lg">Ventas · Autos Usados</h2>
        {!loading && !estadoVN?.usadosDisponible && <p role="status" className="text-sm text-amber-800">Fuente de Autos Usados no disponible.</p>}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
          {camposVN.filter(([k])=>k.startsWith('vu_')).map(([k,l,t],i)=><div key={k} className="min-w-0 min-h-[76px] rounded-lg border border-slate-200 px-2.5 py-2" style={{borderLeft:`3px solid ${COLORES[i%4]}`}}>
            <div className="text-xs font-medium leading-snug text-slate-600">{l}</div>
            <strong className="mt-1 block break-words text-base font-bold tabular-nums leading-tight sm:text-lg" style={{color:COLORES[i%4]}}>{loading?'…':formatoVN(valorVN(resumen,k,estadoVN),t)}</strong>
          </div>)}
        </div>
      </section>
    </div>
    {estadoSF?.permitido&&<section className="rounded-xl border border-slate-200 bg-white p-3 md:p-4 shadow-sm space-y-2.5">
      <h2 className="font-vw-head font-bold text-lg">Salesforce · Resumen del periodo</h2>
      {!estadoSF.disponible?<p className="text-sm text-amber-700">Fuente Salesforce no disponible.</p>:<TarjetasSF fila={resumen} estado={estadoSF} campos={CAMPOS_SF.filter(([k])=>['sf_prospectos','sf_calificados','sf_procesos','sf_facturas','sf_entregas','sf_facturado'].includes(k))} compacto/>}
    </section>}
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><h2 className="font-vw-head font-bold text-lg">Productividad comercial por asesor</h2><p className="text-sm text-slate-600 mt-1">{loading?'Consultando registros…':`${filas.length} filas con actividad · ${formato(totalesVisibles.citas)} citas únicas visibles`}</p><p className="text-base text-blue-700 mt-1"></p></div>
        <div className="flex items-center flex-wrap gap-2">
          <div role="tablist" aria-label="Vista de productividad" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            <button type="button" role="tab" id="pestana-tabla" aria-controls="panel-tabla" aria-selected={vistaProductividad==='tabla'} onClick={()=>setVistaProductividad('tabla')} className={`rounded-md px-4 py-2 text-sm font-bold transition ${vistaProductividad==='tabla'?'bg-[#001E50] text-white shadow-sm':'text-[#001E50] hover:bg-blue-50'}`}>Tabla</button>
            <button type="button" role="tab" id="pestana-graficos" aria-controls="panel-graficos" aria-selected={vistaProductividad==='graficos'} onClick={()=>setVistaProductividad('graficos')} className={`rounded-md px-4 py-2 text-sm font-bold transition ${vistaProductividad==='graficos'?'bg-[#001E50] text-white shadow-sm':'text-[#001E50] hover:bg-blue-50'}`}>Gráficos</button>
          </div>
          {vistaProductividad==='tabla'&&<><select aria-label="Ordenar por" className={CLASE_INPUT} value={orden} onChange={e=>setOrden(e.target.value)}>{METRICAS.map(([k,l])=><option key={k} value={k}>Ordenar: {l}</option>)}{camposVN.map(([k,l])=><option key={k} value={k}>Ordenar: {l}</option>)}{(estadoSF?.permitido?CAMPOS_SF:[]).map(([k,l])=><option key={k} value={k}>Ordenar: {l}</option>)}</select>{expandido && <button type="button" className={CLASE_INPUT} onClick={()=>setExpandido('')}>Cerrar detalle</button>}</>}</div>
      </div>
      {vistaProductividad==='tabla'&&<div id="panel-tabla" role="tabpanel" aria-labelledby="pestana-tabla">

      <div ref={barraScroll} tabIndex={0} role="region" aria-label="Desplazamiento horizontal de la tabla" className="overflow-x-scroll overflow-y-hidden max-w-full border-y border-slate-100 bg-slate-50" style={{scrollbarGutter:'stable'}}><div className="h-3" /></div>
      <div ref={tablaScroll} tabIndex={0} role="region" aria-label="Tabla completa de productividad por asesor" className="overflow-auto max-w-full max-h-[65vh] overscroll-contain" style={{containerType:'inline-size',scrollbarGutter:'stable'}}>
        <table className="w-full min-w-max text-sm text-left whitespace-nowrap border-separate border-spacing-1 bg-white">
          <thead className="sticky top-0 z-20 bg-white text-[#001E50]"><tr>{['Asesor','Agencia','Tipo','Business','Prospectos digitales','Citas concertadas','Pruebas','Entregas',...METRICAS.slice(4).map(([,l])=>l),...camposTotales.map(([,l])=>l)].map((t,i)=><th key={t} scope="col" className={`px-2 py-2 ${i>=4?'text-right':''} ${i===0?'sticky left-0 z-30 bg-white min-w-[145px] max-w-[190px]':''}`}><EncabezadoCompacto texto={t}/></th>)}{data?.indicadores_estado && <>
            <th scope="col" className="px-2 py-2 text-right bg-cyan-50" title="Completadas / encuestas atribuidas; el porcentaje indica la tasa de respuesta completa."><EncabezadoCompacto texto="JD Power encuestas"/></th>
            <th scope="col" className="px-2 py-2 text-right bg-cyan-50" title="Calificación promedio de satisfacción general (pregunta Q1), escala 1 a 5."><EncabezadoCompacto texto="Satisfacción / 5"/></th>
            <th scope="col" className="px-2 py-2 text-right bg-cyan-50" title="Índice neto de recomendación (NPS) = porcentaje de promotores menos porcentaje de detractores. Rango de -100% a +100%. NO es el porcentaje total de clientes que recomiendan al asesor."><EncabezadoCompacto texto="Índice de recomendación (NPS)"/></th>
            {estadoVN?.finanzas_permitidas && <th scope="col" className="px-2 py-2 text-right bg-emerald-50" title="Estimación: ingresos menos costo de ventas nuevas y usadas. No incluye otros ajustes contables."><EncabezadoCompacto texto="Utilidad bruta estimada"/></th>}
          </>}{['Estados de prospectos','% asistencia a citas','% entregas realizadas'].map(t=><th key={t} scope="col" className="px-2 py-2 text-right"><EncabezadoCompacto texto={t}/></th>)}{camposResto.map(([k,l])=><th key={k} scope="col" className="px-2 py-2 text-right bg-slate-50"><EncabezadoCompacto texto={l}/></th>)}{camposSF.map(([k,l])=><th key={k} scope="col" className="px-2 py-2 text-right bg-slate-50"><EncabezadoCompacto texto={l}/></th>)}</tr></thead>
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
                <td className="px-2 py-2 text-right rounded-md" style={calorTabla(f,'prospectos')}><div className="px-2 py-1"><ProspectosCelda crm={f.prospectos} sf={valorSF(f,'sf_prospectos',estadoSF)} verSF={estadoSF?.permitido}/></div></td>
                <td className="px-2 py-2 text-right rounded-md" style={calorTabla(f,'citas')}><span className="inline-block min-w-12 px-2 py-1 font-semibold">{formato(f.citas)}</span><div className="text-xs font-semibold text-teal-700">{formato(f.citas_asistidas)} asistidas</div></td>
                <td className="px-2 py-2 text-right rounded-md" style={calorTabla(f,'pruebas')}><span className="inline-block min-w-12 px-2 py-1 font-semibold">{formato(f.pruebas)}</span><div className="text-xs font-semibold text-emerald-700">{formato(f.pruebas_realizadas)} realizadas</div></td>
                <td className="px-2 py-2 text-right font-bold text-emerald-700 rounded-md" style={calorTabla(f,'entregas')}><span className="inline-block min-w-12 px-2 py-1 font-semibold">{formato(f.entregas)}</span><div className="text-xs font-semibold text-blue-700">{formato(f.entregas_programadas)} registradas</div></td>
                {METRICAS.slice(4).map(([k])=><td key={k} className="px-2 py-2 text-right rounded-md" style={calorTabla(f,k)}><span className="inline-block min-w-11 px-2 py-1">{formato(valorMetrica(f,k,data?.ventas_estado))}</span></td>)}
                {camposTotales.map(([k,l,t])=>{const cantidad=valorVN(f,k,estadoVN);return <td key={k} className="px-2 py-2 text-right tabular-nums rounded-md" style={calorTabla(f,k)}>{Number(cantidad)>0?<button type="button" title={`Consultar ${l.toLowerCase()}`} aria-label={`${l}: ${cantidad}, ${f.nombre}. Ver detalle`} onClick={e=>{e.stopPropagation();setDetalleVenta({id:f.id,nombre:f.nombre,agencia:f.agencia,indicador:k,titulo:l,cantidad,params:{...parametros.paramsAct}});}} className="inline-flex min-w-[48px] items-center justify-center gap-1 rounded-md border border-[#b8cce6] bg-[#edf4ff] px-2 py-1.5 font-semibold text-[#001E50] transition hover:border-[#001E50] hover:bg-[#dceaff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#001E50]">{formatoVN(cantidad,t)}<ChevronDown size={13} aria-hidden="true" className="shrink-0"/></button>:formatoVN(cantidad,t)}</td>;})}
                {data?.indicadores_estado && <>
                  <td className="px-2 py-2 text-right tabular-nums rounded-md bg-cyan-50" title="Encuestas completadas / total de encuestas atribuidas"><span className="font-semibold">{f.jd_encuestas==null?'—':`${formato(f.jd_completadas||0)} / ${formato(f.jd_encuestas)}`}</span><div className="text-xs text-sky-700">{porcentajeJD(f)==null?'—':`${jdDecimal(porcentajeJD(f))}% completadas`}</div></td>
                  <td className="px-2 py-2 text-right tabular-nums rounded-md bg-cyan-50">{jdDecimal(f.jd_satisfaccion)}</td>
                  <td className="px-2 py-2 text-right tabular-nums rounded-md bg-cyan-50" title="Índice neto: % promotores menos % detractores. No equivale al porcentaje de clientes que recomiendan.">{f.jd_nps==null?'—':`${jdDecimal(f.jd_nps)}%`}</td>
                  {estadoVN?.finanzas_permitidas && <td className="px-2 py-2 text-right tabular-nums rounded-md bg-emerald-50">{dinero(utilidadBrutaAsesor(f,estadoVN))}</td>}
                </>}<td className="px-2 py-2 border-b border-slate-100 text-left"><div className="w-[140px] whitespace-normal flex flex-col items-start gap-1">{Object.entries(f.estados_prospectos || {}).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([nombre,total])=><span key={nombre} className="rounded-md bg-blue-50 text-blue-800 px-1.5 py-0.5 text-xs font-semibold">{nombre}: {formato(total)}</span>)}{Object.keys(f.estados_prospectos || {}).length>3&&<span className="text-sm text-slate-600">+{Object.keys(f.estados_prospectos).length-3} estados</span>}{!Object.keys(f.estados_prospectos || {}).length&&'—'}</div></td>
                <td className="px-2 py-2 border-b border-slate-100 text-right tabular-nums"><Tasa num={f.citas_asistidas} den={f.citas}/></td>
                <td className="px-2 py-2 border-b border-slate-100 text-right tabular-nums"><Tasa num={f.entregas} den={f.entregas_programadas}/></td>
                {camposResto.map(([k,l,t])=><td key={k} className="px-2 py-2 text-right tabular-nums rounded-md" style={calorTabla(f,k)}>{formatoVN(valorVN(f,k,estadoVN),t)}</td>)}
                {camposSF.map(([k,l,t])=><td key={k} className="px-2 py-2 text-right tabular-nums rounded-md" style={calorTabla(f,k)}><span className="inline-block min-w-11 px-2 py-1">{formatoVN(valorSF(f,k,estadoSF),t)}</span></td>)}
              </tr>
              {abierto && <tr><td colSpan={METRICAS.length+7+camposVN.length+camposSF.length+(data?.indicadores_estado?(estadoVN?.finanzas_permitidas?4:3):0)} className="p-0 border-b border-blue-200 bg-slate-50 align-top whitespace-normal">
                <div id={panelId} className="sticky left-0 box-border p-3 md:p-4" style={{width:'100cqw',maxWidth:'100%'}}>
                  <DetalleAsesor key={f.id} asesor={f} data={data} anio={anio} mes={mes} prospectosAgencia={prospectosPorAgencia.get(f.agencia) || 0} cerrar={()=>setExpandido('')}/>
                </div>
              </td></tr>}
            </Fragment>;
          })}</tbody>
          {!!filas.length && <tfoot className="bg-slate-100 font-bold text-[#001E50]"><tr><th scope="row" className="sticky left-0 z-10 bg-slate-100 px-2 py-3 text-left">Total visible</th><td colSpan={3} className="px-2 py-3 text-sm">{filas.length} filas</td>{METRICAS.map(([k])=><td key={k} className="px-2 py-3 text-right tabular-nums">{k==='prospectos'?<ProspectosCelda crm={totalesVisibles[k]} sf={valorSF(totalesSFVisibles,'sf_prospectos',estadoSF)} verSF={estadoSF?.permitido}/>:formato(totalesVisibles[k])}{k==='citas'&&<div className="text-xs font-medium text-slate-600">Únicas</div>}</td>)}{camposTotales.map(([k,l,t])=><td key={k} className="px-2 py-3 text-right">{formatoVN(valorVN(totalesVNVisibles,k,estadoVN),t)}</td>)}{data?.indicadores_estado && <>
              <td className="px-2 py-3 text-right bg-cyan-50">{data.indicadores_estado?.jdpower?.disponible?`${formato(totalJDVisible(filas).completadas)} / ${formato(totalJDVisible(filas).encuestas)}`:'—'}<div className="text-xs">{totalJDVisible(filas).encuestas>0?`${jdDecimal(100*totalJDVisible(filas).completadas/totalJDVisible(filas).encuestas)}%`:'—'}</div></td>
              <td className="px-2 py-3 text-right bg-cyan-50">{jdDecimal(totalJDVisible(filas).satisfaccion)}</td>
              <td className="px-2 py-3 text-right bg-cyan-50">{totalJDVisible(filas).nps==null?'—':`${jdDecimal(totalJDVisible(filas).nps)}%`}</td>
              {estadoVN?.finanzas_permitidas && <td className="px-2 py-3 text-right bg-emerald-50">{dinero(utilidadBrutaAsesor(totalesVNVisibles,estadoVN))}</td>}
            </>}<td className="px-2 py-3">—</td><td className="px-2 py-3 text-right"><Tasa num={calidadVisible.asistidas} den={calidadVisible.citas}/></td><td className="px-2 py-3 text-right"><Tasa num={calidadVisible.entregas} den={calidadVisible.registradas}/></td>{camposResto.map(([k,l,t])=><td key={k} className="px-2 py-3 text-right">{formatoVN(valorVN(totalesVNVisibles,k,estadoVN),t)}</td>)}{camposSF.map(([k,l,t])=><td key={k} className="px-2 py-3 text-right">{formatoVN(valorSF(totalesSFVisibles,k,estadoSF),t)}</td>)}</tr></tfoot>}
        </table>
      </div>
      {!filas.length && <div className="p-10 text-center text-sm text-slate-600">{loading?'Cargando reporte…':error?'Consulta no disponible':'Sin registros para los filtros seleccionados.'}</div>}
      </div>}
      {vistaProductividad==='graficos'&&<div id="panel-graficos" role="tabpanel" aria-labelledby="pestana-graficos" className="px-4 pb-5">
        {loading?<p className="p-6 text-center text-sm text-slate-600">Cargando gráficos…</p>:error?<p role="alert" className="p-6 text-sm text-red-700">No se pudieron cargar los gráficos.</p>:<GraficosProductividad filas={filas} data={data} estadoVN={estadoVN} estadoSF={estadoSF} anio={anio} mes={mes} prospectosPorAgencia={prospectosPorAgencia} parametros={parametros.paramsAct} abrirVentas={setDetalleVenta}/>}
      </div>}
    </section>
    {!loading && !error && data && <AnalisisVentas filas={filas} filasRanking={filasRanking} estadoVN={estadoVN} historialDisponible={data.historial_ventas_estado?.disponible} parametros={parametros.paramsAct}/>}
    {estadoSF?.disponible&&<AnalisisSalesforce filas={filas}/>}
    {data && Object.values(data.registros_agencia_no_reconocida || {}).some(n=>n>0) && <p className="text-base text-amber-700">Hay registros con agencia no reconocida; no se incluyen en el consolidado Volkswagen.</p>}
    <ComparativoGeneral data={data} anterior={anterior} estadoComparativo={estadoComparativo} compararIgual={compararIgual} setCompararIgual={setCompararIgual} mes={mes} anio={anio} agencia={agencia} recarga={recarga} loading={loading} error={error}/>
    </>}
    {detalleVenta&&<DetalleVentasDialog key={`${detalleVenta.id}:${detalleVenta.indicador}`} detalle={detalleVenta} cerrar={()=>setDetalleVenta(null)}/>}
  </main>;
}



// DASHBOARD_EJECUTIVO_V1: dirección puede cambiar todas las vistas con un solo indicador.
// Cifras por asesor = atribución de cada fila del backend; no confundir con totales únicos.
const INDICADORES_EJECUTIVOS = [
  {clave:'prospectos',titulo:'Prospectos digitales',corto:'Prospectos',color:'#2563eb'},
  {clave:'citas',titulo:'Citas atribuidas',corto:'Citas',color:'#0891b2'},
  {clave:'citas_asistidas',titulo:'Asistencias a citas',corto:'Asistencias',color:'#0d9488'},
  {clave:'pruebas',titulo:'Pruebas registradas',corto:'Pruebas',color:'#d97706'},
  {clave:'entregas',titulo:'Entregas realizadas',corto:'Entregas',color:'#059669'},
  {clave:'vn_unidades',titulo:'Ventas autos nuevos',corto:'Nuevos',color:'#1d4ed8'},
  {clave:'vu_unidades',titulo:'Ventas autos usados',corto:'Usados',color:'#7c3aed'},
];

// DASHBOARD_EJECUTIVO_V8: gráfica consolidada, selección incluso en columnas vacías y carga persistente.
// Se usa exclusivamente la respuesta autorizada del endpoint de ReporteAsesores.
function GraficaEjecutiva({option,onEvents,onEmptyCategoryClick,height=280}) {
  return <Suspense fallback={<div className="animate-pulse rounded-lg bg-slate-100" style={{height}}/>}>
    <EChartsEjecutivo option={option} onEvents={onEvents} onChartReady={onEmptyCategoryClick ? chart=>{
      const zr=chart.getZr();
      if(zr.__crmCategoriaClick) zr.off('click',zr.__crmCategoriaClick);
      zr.__crmCategoriaClick=event=>{
        if(event.target || !chart.containPixel('grid',[event.offsetX,event.offsetY]))return;
        const valores=chart.convertFromPixel({xAxisIndex:0},[event.offsetX,event.offsetY]);
        const indice=Math.round(Number(valores?.[0]));
        const nombres=chart.getOption()?.xAxis?.[0]?.data||[];
        if(Number.isInteger(indice)&&indice>=0&&indice<nombres.length) onEmptyCategoryClick(nombres[indice]);
      };
      zr.on('click',zr.__crmCategoriaClick);
    } : undefined} notMerge lazyUpdate opts={{renderer:'canvas'}} style={{height,width:'100%'}}/>
  </Suspense>;
}

// DIRECTORIO_ASESORES_V14: ranking de ventas con tarjetas, perfil comercial y avatar.
// Las fotos se vinculan por nombre completo + agencia SOLO cuando la coincidencia es única.
// El endpoint de usuarios empleado es exclusivo para administradores (la vista permanece
// disponible con avatar de iniciales para el resto de usuarios autorizados).
const API_FOTOS = import.meta.env.VITE_API_URL || 'https://crm.grupoautomotrizryr.com';
const fotoCompleta = valor => !valor?'':/^https?:\/\//i.test(valor)?valor:`${API_FOTOS}${valor.startsWith('/')?'':'/'}${valor}`;

function FotoAsesorV14({nombre,foto,size='normal'}) {
  const [rota,setRota]=useState(false);
  useEffect(()=>setRota(false),[foto]);
  const iniciales=String(nombre||'?').trim().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase()||'?';
  const alto=size==='portada'?'w-full h-full':size==='ficha'?'h-20 w-20 md:h-24 md:w-24':size==='grande'?'h-32 w-32 md:h-40 md:w-40':'h-28 w-28';
  return <div className={`${alto} shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-[#e3edfc] via-[#f5f9ff] to-[#d3e4fa] ring-1 ring-blue-100 flex items-center justify-center`}>
    {foto&&!rota?<img src={foto} alt={`Fotografía de ${nombre}`} className="h-full w-full object-cover" loading="lazy" onError={()=>setRota(true)}/>:<span className={`font-vw-head ${size==='portada'?'text-3xl lg:text-6xl':'text-4xl md:text-5xl'} font-extrabold text-[#001E50]/65`} aria-label={`Sin fotografía: ${nombre}`}>{iniciales}</span>}
  </div>;
}

// CONCENTRADO_ASESORES_V27: une las cifras de las filas originales SIN modificar
// la API, ni sumar porcentajes/promedios. Cada fila queda disponible para detalles.
// Variantes ortográficas no inequívocas requieren un alias explícitamente validado.
const nombreConcentrado = valor => normaliza(valor)
  .replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
// Equivalencias verificadas en el directorio por el equipo comercial.
// No aplicar coincidencias difusas a todos los nombres: dos personas pueden
// compartir nombres o tener apellidos parecidos.
// V27.5: equivalencias de alta confianza de la auditoría global 2026.
// No modificar la fuente ni inferir equivalencias por compartir nombres comunes.
// Cada pareja aquí fue revisada; las coincidencias dudosas quedan pendientes.
const ALIAS_ASESORES_CONFIRMADOS = Object.freeze({
  // Equivalencias de las versiones anteriores.
  'idalmy jimenez': 'idalmy jimenez sanchez',
  'idalmy jimenez sanchez': 'idalmy jimenez sanchez',
  'maria de guadalupe vanvollenho': 'maria de guadalupe vanvollenhoven diaz',
  'maria de guadalupe vanvollenhoven': 'maria de guadalupe vanvollenhoven diaz',
  'maria de guadalupe vanvollenhoven diaz': 'maria de guadalupe vanvollenhoven diaz',
  // Auditoría 2026: 8 parejas revisadas para fusión.
  'luis alberto ramirez santamaria': 'luis alberto ramirez santamaria',
  'ramirez santamaria luis alberto': 'luis alberto ramirez santamaria',
  'bianca chavez alarcon': 'bianca isabel chavez alarcon',
  'bianca isabel chavez alarcon': 'bianca isabel chavez alarcon',
  'cristian fernando rivera godinez': 'cristian fernando rivera godinez',
  'cristian fernando rivera godin': 'cristian fernando rivera godinez',
  'edgar omar noguera solis': 'edgar omar noguera solis',
  'edgar omar nogera solis': 'edgar omar noguera solis',
  'elia ines arano reyes': 'elia ines arano reyes',
  'elia arano reyes': 'elia ines arano reyes',
  'jorge antonio rodriguez martinez': 'jorge antonio rodriguez martinez',
  'jorge antonio rodriguez martin': 'jorge antonio rodriguez martinez',
  'juan manuel sobrevilla vicencio': 'juan manuel sobrevilla vicencio',
  'juan manuel sobrevilla vicenci': 'juan manuel sobrevilla vicencio',
  'erendira santos coyotzi': 'erendira santos coyotzi',
  'erendira santos c': 'erendira santos coyotzi',
  // Equivalencia de persona confirmada en VW Orizaba.
  'luis alvarez': 'luis manuel alvarez martinez',
  'luis manuel alvarez martinez': 'luis manuel alvarez martinez',
});
const claveConcentrado = valor => ALIAS_ASESORES_CONFIRMADOS[nombreConcentrado(valor)] || nombreConcentrado(valor);
const CAMPOS_SUMABLES_CONCENTRADO = [
  'prospectos','prospectos_calificados','prospectos_cotizados','citas','citas_asistidas',
  'pruebas','pruebas_realizadas','entregas','entregas_programadas','piso','creditos',
  'avaluos','actividades','facturadas_digitales','facturadas','contactos_humanos',
  'entregas_digitales','vn_unidades','vn_ingresos','vn_costo','vn_vwfs',
  'vu_unidades','vu_ingresos','vu_costo','tomas_cerradas','tomas_vendidas',
  'tomas_utilidad_bruta','sf_prospectos','sf_calificados','sf_cotizaciones',
  'sf_procesos','sf_cerrados','sf_vinculados','sf_detalles','sf_ganados',
  'sf_financiados','sf_pruebas','sf_pruebas_realizadas','sf_act_prospectos',
  'sf_act_procesos','sf_act_prospectos_cerradas','sf_act_procesos_cerradas',
  'sf_facturas','sf_entregas','sf_facturado','sf_previsto','sf_oportunidades',
  'sf_monto_financiar','sf_valor_entregas','sf_horas_suma','sf_horas_n',
  'jd_encuestas','jd_completadas','jd_promotores','jd_neutrales','jd_detractores',
  'vn_stock_muestra','vu_stock_muestra'
];
const DESGLOSES_SUMABLES_CONCENTRADO = [
  'tipos_actividad','estados_credito','estados_prospectos','formas_pago',
  'estados_buro','vn_modelos','vn_formas_pago','sf_estados','sf_etapas',
  'sf_tipos_actividad','semanas'
];
function unirMapaNumerico(destino, origen) {
  for (const [clave,valor] of Object.entries(origen || {})) {
    if (valor && typeof valor==='object' && !Array.isArray(valor)) {
      destino[clave] = unirMapaNumerico({...destino[clave]}, valor);
    } else if (valor != null && Number.isFinite(Number(valor))) {
      destino[clave] = Number(destino[clave] || 0) + Number(valor);
    }
  }
  return destino;
}
// V27.6: conciliación para TODO el directorio, no una lista de nombres puntuales.
// Admite un nombre + apellido frente a dos nombres + dos apellidos, e incluso
// un segmento interior (Monserrath Zarate / Maria Monserrath Zarate Gamboa).
// Fusiona SOLO cuando el nombre corto tiene UN destino inequívoco en la misma
// agencia. Los casos ambiguos permanecen separados para la auditoría CSV.
function clavesAsesoresConcentrados(filas) {
  const nombres=[...new Set(filas.map(f=>claveConcentrado(f.nombre)).filter(Boolean))];
  const agenciasPorNombre=new Map(nombres.map(n=>[n,new Set()]));
  for (const f of filas) {
    const nombre=claveConcentrado(f.nombre);
    if (nombre) agenciasPorNombre.get(nombre)?.add(normaliza(f.agencia));
  }
  const tokens=n=>n.split(' ').filter(Boolean);
  const mismaAgencia=(a,b)=>[...(agenciasPorNombre.get(a)||[])].some(
    ag=>agenciasPorNombre.get(b)?.has(ag));
  const excluidas=new Set(['de','del','la','las','los','el','y']);
  const relevantes=n=>tokens(n).filter(t=>!excluidas.has(t));
  const subsecuencia=(corto,largo)=>{
    let i=0;
    for (const palabra of largo) if (palabra===corto[i]) i++;
    return i===corto.length;
  };
  const distanciaUno=(a,b)=>{
    if(a===b||Math.abs(a.length-b.length)>1)return false;
    if(a.length===b.length){let errores=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i]&&++errores>1)return false;return errores===1;}
    const corto=a.length<b.length?a:b,largo=a.length<b.length?b:a;
    let i=0,j=0,errores=0;
    while(i<corto.length&&j<largo.length){if(corto[i]===largo[j]){i++;j++;}else{errores++;j++;if(errores>1)return false;}}
    return true;
  };
  const varianteAbreviada=(corto,largo)=>{
    const a=relevantes(corto),b=relevantes(largo);
    // Exigir al menos nombre + apellido distintivos, nunca una palabra aislada.
    // Un "Luis Alvarez" puede ser "Luis Manuel Alvarez Martinez".
    // La unicidad del destino se comprueba más abajo contra el catálogo ENTERO.
    if(a.length<2||a.length>=b.length||a.length>4||a.some(t=>t.length<3))return false;
    if(a.join('').length<9||a.at(-1).length<5)return false;
    return subsecuencia(a,b);
  };
  const varianteNombreConError=(a,b)=>{
    const x=relevantes(a),y=relevantes(b);
    if(x.length<3||x.length!==y.length||x.slice(-2).join(' ')!==y.slice(-2).join(' '))return false;
    const dif=x.slice(0,-2).map((t,i)=>[t,y[i]]).filter(([u,v])=>u!==v);
    return dif.length===1&&dif[0][0].length>=5&&dif[0][1].length>=5&&distanciaUno(...dif[0]);
  };
  const padre=new Map(nombres.map(n=>[n,n]));
  const buscar=n=>{let x=n;while(padre.get(x)!==x)x=padre.get(x);return x;};
  // Buscar parejas globalmente, con agencia compartida y nombre abreviado único.
  // No emplear una similitud porcentual que fusione homónimos.
  for(const corto of [...nombres].sort((a,b)=>a.length-b.length)) {
    const posibles=nombres.filter(largo=>largo!==corto&&mismaAgencia(corto,largo)&&
      (varianteAbreviada(corto,largo)||varianteNombreConError(corto,largo)));
    const raices=[...new Set(posibles.map(buscar))];
    if(raices.length!==1)continue;
    const destino=raices[0];
    // Confirmar la existencia de una pareja directa en el grupo de destino.
    if(!nombres.some(n=>buscar(n)===destino&&
       (varianteAbreviada(corto,n)||varianteNombreConError(corto,n))))continue;
    padre.set(buscar(corto),destino);
  }
  return padre;
}
// Auditoría GLOBAL de identidades potencialmente repetidas: ninguna pareja
// "por revisar" se fusiona automáticamente. Considera TODO el periodo cargado.
function auditarNombresAsesores(grupos) {
  const comunes=new Set(['de','del','la','las','los','el','y']);
  const tokens=n=>nombreConcentrado(n).split(' ').filter(t=>t&&!comunes.has(t));
  const candidatos=[];
  const agenciaCompartida=(a,b)=>a.agencias_origen.some(ag=>b.agencias_origen.includes(ag));
  for(let i=0;i<grupos.length;i++)for(let j=i+1;j<grupos.length;j++){
    const a=grupos[i],b=grupos[j],x=tokens(a.nombre),y=tokens(b.nombre);
    if(x.length<2||y.length<2)continue;
    const mismaAgencia=agenciaCompartida(a,b);
    const corto=x.length<=y.length?x:y,largo=x.length<=y.length?y:x;
    const comun=corto.filter(t=>t.length>=4&&largo.includes(t));
    const compartenDos=comun.length>=2;
    const prefijo=x.slice(0,2).join(' ')===y.slice(0,2).join(' ');
    const ultimosIguales=x.at(-1)===y.at(-1);
    const contiene=corto.every((t,k)=>largo.some((u)=>u===t)) && corto.length<largo.length;
    const coincidenciaRelevante=(compartenDos && (mismaAgencia||prefijo)) ||
      (mismaAgencia && prefijo && (ultimosIguales || Math.min(x.length,y.length)>=3));
    if(!coincidenciaRelevante)continue;
    const tipo=contiene?'Nombre incompleto / distinto orden':prefijo?'Nombre o apellido diferente':'Coincidencia parcial';
    candidatos.push({a,b,tipo,mismaAgencia,comunes:comun.length});
  }
  return candidatos.sort((x,y)=>Number(y.mismaAgencia)-Number(x.mismaAgencia)||y.comunes-x.comunes||
    x.a.nombre.localeCompare(y.a.nombre,'es'));
}

function concentrarFilasAsesor(filas, ventasDeFila) {
  const grupos = new Map();
  const equivalencias=clavesAsesoresConcentrados(filas);
  const raiz=nombre=>{
    let actual=claveConcentrado(nombre);
    while(equivalencias.get(actual)&&equivalencias.get(actual)!==actual)actual=equivalencias.get(actual);
    return actual;
  };
  for (const fila of filas) {
    const clave=raiz(fila.nombre);
    if (!clave) continue;
    if (!grupos.has(clave)) grupos.set(clave,[]);
    grupos.get(clave).push(fila);
  }
  return [...grupos.values()].map(grupo=>{
    const ordenados=[...grupo].sort((a,b)=>
      (ventasDeFila(b)*8+Number(b.entregas||0)*3+Number(b.citas||0))-
      (ventasDeFila(a)*8+Number(a.entregas||0)*3+Number(a.citas||0)) ||
      String(a.id).localeCompare(String(b.id)));
    const principal=ordenados[0];
    const resultado={...principal, registros_origen:grupo, numero_registros_origen:grupo.length,
      agencias_origen:[...new Set(grupo.map(f=>f.agencia).filter(Boolean))],
      nombres_origen:[...new Set(grupo.map(f=>f.nombre).filter(Boolean))],
      es_digital:grupo.some(f=>f.es_digital),
      tiene_actividad_piso:grupo.some(f=>!f.es_digital),
      business:[...new Set(grupo.flatMap(f=>String(f.business||'').split(' / ').filter(x=>x&&x!=='Sin clasificar')))].join(' / ')||'Sin clasificar'};
    for (const campo of CAMPOS_SUMABLES_CONCENTRADO) {
      const disponibles=grupo.map(f=>f[campo]).filter(v=>v!==null&&v!==undefined);
      resultado[campo]=disponibles.length ? disponibles.reduce((total,v)=>total+Number(v||0),0) : null;
    }
    for (const campo of DESGLOSES_SUMABLES_CONCENTRADO) {
      resultado[campo]=grupo.reduce((acc,f)=>unirMapaNumerico(acc,f[campo]),{});
    }
    const completadas=Number(resultado.jd_completadas||0);
    resultado.jd_satisfaccion=completadas ? grupo.reduce((total,f)=>
      total+Number(f.jd_satisfaccion||0)*Number(f.jd_completadas||0),0)/completadas : null;
    const respuestas=Number(resultado.jd_promotores||0)+Number(resultado.jd_neutrales||0)+Number(resultado.jd_detractores||0);
    resultado.jd_nps=respuestas ? 100*(Number(resultado.jd_promotores||0)-Number(resultado.jd_detractores||0))/respuestas : null;
    for (const prefijo of ['vn','vu']) {
      const muestra=Number(resultado[`${prefijo}_stock_muestra`]||0);
      resultado[`${prefijo}_stock_dias`]=muestra ? grupo.reduce((acc,f)=>
        acc+Number(f[`${prefijo}_stock_dias`]||0)*Number(f[`${prefijo}_stock_muestra`]||0),0)/muestra : null;
    }
    return resultado;
  });
}

function DashboardEjecutivoAsesores({data,datosGlobales,agencia,setAgencia,anio,mes,loading,error,estadoVN,parametros,abrirVentas,onFichaChange,buscarExterno,setBuscarExterno,tipoExterno,setTipoExterno,businessExterno,setBusinessExterno}) {
  const {user,token}=useAuth();
  const admin=String(user?.rol||user?.nombre_rol||'').toLowerCase().trim()==='administrador';
  const [vista,setVista]=useState('comercial');
  const [asesorId,setAsesorId]=useState('');
  const [orden,setOrden]=useState('ventas');
  const [segmentoAsesores,setSegmentoAsesores]=useState('piso');
  const [cantidadTarjetas,setCantidadTarjetas]=useState(20);
  const centinelaTarjetas=useRef(null);
  const [fotosDirectorio,setFotosDirectorio]=useState({});
  const [errorFotos,setErrorFotos]=useState('');
  const [subiendo,setSubiendo]=useState(false);
  const [recargaFotos,setRecargaFotos]=useState(0);
  const inputFoto=useRef(null);
  const fuente=datosGlobales||data;
  const esVW=a=>/^VW\s+/i.test(String(a||'').trim());
  const n=v=>Number(v)||0;
  const ventasDisponibles=Boolean(estadoVN?.disponible||estadoVN?.usadosDisponible);
  const ventas=f=>(estadoVN?.disponible?n(valorVN(f,'vn_unidades',estadoVN)):0)+(estadoVN?.usadosDisponible?n(valorVN(f,'vu_unidades',estadoVN)):0);
  const registrosOriginales=(fuente?.asesores||[]).filter(f=>!f.sin_asignar&&f.id!=null&&esVW(f.agencia));
  // Los datos del backend siguen intactos. El concentrado solo afecta estas tarjetas
  // y sus fichas; no altera los totales globales ni los reportes de otras secciones.
  const asesoresGlobales=concentrarFilasAsesor(registrosOriginales,ventas);
  const duplicadosUnificados=registrosOriginales.length-asesoresGlobales.length;
  // Los candidatos no fusionados son un inventario para revisión, no "duplicados" confirmados.
  const posiblesDuplicados=auditarNombresAsesores(asesoresGlobales);
  const exportarAuditoriaNombres=()=>{
    const cabeceras=['Estado','Motivo','Nombre A','Agencias A','Ventas nuevas A','Ventas usadas A','Entregas A','Citas A','Nombre B','Agencias B','Ventas nuevas B','Ventas usadas B','Entregas B','Citas B','Agencia compartida'];
    const registros=posiblesDuplicados.map(({a,b,tipo,mismaAgencia})=>[
      'REVISAR - NO FUSIONADO',tipo,a.nombre,a.agencias_origen.join(' | '),a.vn_unidades,a.vu_unidades,a.entregas,a.citas,
      b.nombre,b.agencias_origen.join(' | '),b.vn_unidades,b.vu_unidades,b.entregas,b.citas,mismaAgencia?'Si':'No'
    ]);
    const contenido='\uFEFF'+[cabeceras,...registros].map(f=>f.map(csv).join(',')).join('\r\n');
    const blob=new Blob([contenido],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob);const link=document.createElement('a');
    link.href=url;link.download=`auditoria_asesores_${anio}_${String(mes).padStart(2,'0')}.csv`;
    document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
  };
  const gruposAutorizados=[...new Set(registrosOriginales.map(f=>f.agencia))].sort((a,b)=>a.localeCompare(b,'es'));
  const agenciaElegida=esVW(agencia)?agencia:'';
  // Reutilizar los filtros superiores existentes, sin duplicarlos dentro del directorio.
  const visibles=asesoresGlobales.filter(f=>{
    if(agenciaElegida&&!f.agencias_origen.includes(agenciaElegida))return false;
    if(businessExterno&&!(f.business||'Sin clasificar').split(' / ').includes(businessExterno))return false;
    if(tipoExterno==='sin_asignar')return false;
    if(tipoExterno==='digital'&&!f.es_digital)return false;
    if(tipoExterno==='otros'&&!f.tiene_actividad_piso)return false;
    if(segmentoAsesores==='piso'&&!f.tiene_actividad_piso)return false;
    if(segmentoAsesores==='digital'&&!f.es_digital)return false;
    if(buscarExterno&&!normaliza(`${f.nombre} ${f.nombres_origen.join(' ')} ${f.agencias_origen.join(' ')}`).includes(normaliza(buscarExterno)))return false;
    return true;
  });
  // V30: ordenar los perfiles por la métrica elegida, sin confundir la utilidad
  // de venta con la utilidad atribuida a quien capturó la toma.
  // El backend restringe los importes a usuarios autorizados; el selector
  // también se oculta cuando esos importes no están disponibles.
  const permisoUtilidadVentas=Boolean(estadoVN?.finanzas_permitidas && estadoVN?.disponible && estadoVN?.usadosDisponible);
  const permisoUtilidadTomas=Boolean(admin && fuente?.indicadores_estado?.tomas?.disponible && estadoVN?.finanzas_permitidas);
  const ordenActivo=orden==='utilidad_bruta'&&!permisoUtilidadVentas?'ventas':orden==='utilidad_tomas'&&!permisoUtilidadTomas?'ventas':orden;
  const etiquetaRanking={ventas:'ventas',utilidad_bruta:'utilidad bruta de ventas',utilidad_tomas:'utilidad de tomas',entregas:'entregas',citas:'citas asistidas',prospectos:'prospectos'}[ordenActivo]||'ventas';
  const valorRanking=f=>{
    if(ordenActivo==='utilidad_bruta')return utilidadBrutaAsesor(f,estadoVN);
    if(ordenActivo==='utilidad_tomas')return f.tomas_utilidad_bruta == null?null:Number(f.tomas_utilidad_bruta);
    if(ordenActivo==='entregas')return n(f.entregas);
    if(ordenActivo==='citas')return n(f.citas_asistidas);
    if(ordenActivo==='prospectos')return n(f.prospectos);
    return ventasDisponibles?ventas(f):null;
  };
  const ordenar=(a,b)=>{
    const va=valorRanking(a),vb=valorRanking(b);
    // Sin fuentes financieras completas: no equiparar datos ausentes a $0.
    if(va==null&&vb!=null)return 1;
    if(vb==null&&va!=null)return -1;
    return (Number(vb||0)-Number(va||0)) || ventas(b)-ventas(a) || n(b.entregas)-n(a.entregas) || String(a.nombre||'').localeCompare(String(b.nombre||''),'es');
  };
  const rankingTotal=[...asesoresGlobales].sort(ordenar);
  const clasificacion=new Map(rankingTotal.map((f,i)=>[String(f.id),i+1]));
  const tarjetas=[...visibles].sort(ordenar);
  const listaTarjetas=tarjetas.slice(0,cantidadTarjetas);
  useEffect(()=>{setCantidadTarjetas(20);},[fuente,agencia,buscarExterno,tipoExterno,businessExterno,segmentoAsesores,ordenActivo]);
  useEffect(()=>{
    if(asesorId || cantidadTarjetas>=tarjetas.length) return;
    const elemento=centinelaTarjetas.current;
    if(!elemento || typeof IntersectionObserver==='undefined') return;
    const observador=new IntersectionObserver(entradas=>{
      if(entradas.some(entrada=>entrada.isIntersecting)) setCantidadTarjetas(v=>Math.min(v+20,tarjetas.length));
    },{rootMargin:'350px'});
    observador.observe(elemento);
    return ()=>observador.disconnect();
  },[asesorId,cantidadTarjetas,tarjetas.length]);
  const asesor=asesoresGlobales.find(f=>String(f.id)===asesorId)||null;
  const estadoSF=fuente?.salesforce_estado;
  const estadoJD=fuente?.indicadores_estado?.jdpower;
  // Fotos independientes de las cuentas de CRM: clave por nombre y agencia.
  // No se utiliza f.id como identificador persistente, pues su estabilidad
  // entre meses no ha sido certificada por el endpoint del reporte.
  const claveFoto=f=>`${normaliza(f?.agencia)}|${normaliza(f?.nombre)}`;
  const fotoAsesor=f=>fotosDirectorio[claveFoto(f)]||f?.registros_origen?.map(claveFoto).map(k=>fotosDirectorio[k]).find(Boolean)||'';
  useEffect(()=>{
    if(!token)return;
    let vigente=true;
    (async()=>{
      try {
        const acceso=await ensureFreshAccessToken()||token;
        const r=await fetch(`${API_FOTOS}/conformidad/api/fotos-asesores/`,{headers:{Authorization:`Bearer ${acceso}`}});
        if(!r.ok)throw new Error(`Error al consultar fotografías (${r.status}).`);
        const json=await r.json();
        if(vigente){setFotosDirectorio(json?.fotos||{});setErrorFotos('');}
      }catch(e){if(vigente)setErrorFotos(e.message||'No se pudieron cargar las fotografías.');}
    })();
    return()=>{vigente=false;};
  },[token,recargaFotos]);
  const cambiarFoto=async archivo=>{
    if(!archivo||!asesor||!admin)return;
    const tipos=['image/jpeg','image/png','image/webp'];
    if(!tipos.includes(archivo.type)||archivo.size>5*1024*1024){setErrorFotos('Selecciona JPG, PNG o WebP de máximo 5 MB.');return;}
    setSubiendo(true);setErrorFotos('');
    try {
      const acceso=await ensureFreshAccessToken()||token;
      const fd=new FormData();
      fd.append('nombre',asesor.nombre);
      fd.append('agencia',asesor.agencia);
      fd.append('foto',archivo);
      const r=await fetch(`${API_FOTOS}/conformidad/api/fotos-asesores/`,{
        method:'POST',headers:{Authorization:`Bearer ${acceso}`},body:fd
      });
      const json=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(json?.detail||json?.foto?.[0]||`No se pudo guardar (${r.status}).`);
      if(json?.clave&&json?.foto_url){
        setFotosDirectorio(prev=>({...prev,[json.clave]:json.foto_url}));
      }
      setRecargaFotos(n=>n+1);
    }catch(e){setErrorFotos(String(e.message||e));}
    finally{setSubiendo(false);}
  };
  const abrirVentasAsesor=k=>{
    if(!asesor||!parametros||!abrirVentas||!(Number(valorVN(asesor,k,estadoVN))>0))return;
    abrirVentas({id:asesor.id,nombre:asesor.nombre,agencia:asesor.agencia,indicador:k,titulo:k==='vn_unidades'?'Ventas nuevos':'Ventas usados',cantidad:valorVN(asesor,k,estadoVN),params:{...parametros,agencia:asesor.agencia}});
  };
  const [desglose,setDesglose]=useState(null);
  const [detallesKpiAbiertos,setDetallesKpiAbiertos]=useState(false);
  const info=k=>formato(asesor?.[k]);
  const alAbrirAsesor=id=>{setDetallesKpiAbiertos(false);setAsesorId(String(id));onFichaChange?.(true);window.scrollTo?.({top:0,behavior:'instant'});};
  const regreso=()=>{setDetallesKpiAbiertos(false);setAsesorId('');setDesglose(null);onFichaChange?.(false);window.scrollTo?.({top:0,behavior:'instant'});};
  const reiniciar=()=>{setAsesorId('');setDesglose(null);setOrden('ventas');setSegmentoAsesores('piso');setAgencia('');setBuscarExterno?.('');setTipoExterno?.('');setBusinessExterno?.('');onFichaChange?.(false);};
  // V37.5: referencia estable por métrica entre TODOS los asesores Volkswagen del periodo.
  // No se calcula a partir de los primeros 20 visibles ni se reinicia al cambiar filtro.
  const valorComparacion=(fila,clave)=>{
    if(!fila)return null;
    if(clave==='ventas_totales')return ventasDisponibles?ventas(fila):null;
    if(clave==='vn_penetracion')return valorVN(fila,clave,estadoVN);
    if(clave==='vn_utilidad'||clave==='vu_utilidad')return valorVN(fila,clave,estadoVN);
    if(clave==='utilidad_bruta')return utilidadBrutaAsesor(fila,estadoVN);
    if(clave==='tomas_utilidad_bruta')return fila.tomas_utilidad_bruta==null?null:Number(fila.tomas_utilidad_bruta);
    if(clave==='jd_respuesta')return porcentajeJD(fila);
    if(clave==='asistencia')return Number(fila.citas)>0?pct(fila.citas_asistidas,fila.citas):null;
    if(['vn_unidades','vu_unidades','vn_vwfs','vn_ingresos','vn_costo','vu_ingresos','vu_costo'].includes(clave))return valorVN(fila,clave,estadoVN);
    return fila[clave]==null?null:Number(fila[clave]);
  };
  const maximosKpi={};
  const maximoKpi=clave=>{
    if(clave==='jd_satisfaccion')return 5;
    if(['jd_nps','jd_respuesta','asistencia','vn_penetracion'].includes(clave))return 100;
    if(!(clave in maximosKpi))maximosKpi[clave]=Math.max(0,...asesoresGlobales.map(f=>Number(valorComparacion(f,clave))||0));
    return maximosKpi[clave];
  };
  const mini=(etiqueta,valor,{clave,acento=false,color='#1677ff',numero=null,onClick=null}={})=>{
    const actual=numero==null?(clave?valorComparacion(asesor,clave):null):numero;
    const maximo=clave?maximoKpi(clave):0;
    const definido=valor!==null&&valor!==undefined&&valor!=='—'&&actual!=null&&Number.isFinite(Number(actual));
    const porcentaje=definido&&maximo>0?Math.min(100,Math.max(0,Number(actual)/maximo*100)):0;
    const tituloBarra=!definido?'Sin dato':maximo>0?`${porcentaje.toFixed(1)}% del referente (${Number(maximo).toLocaleString('es-MX',{maximumFractionDigits:2})})`:'Sin valores positivos en el periodo';
    const contenido=<>
      <span className="v375-kpi-label" title={etiqueta}>{etiqueta}</span>
      <span className="v375-kpi-number" title={String(valor??'—')}>{valor==null?'—':valor}</span>
      <span className="v375-kpi-track" title={tituloBarra} role="img" aria-label={tituloBarra}><span style={{width:`${porcentaje}%`,backgroundColor:color}}/></span>
    </>;
    return onClick?<button type="button" onClick={onClick} className={`v375-kpi v375-kpi-click ${acento?'v375-kpi-acento':''}`} style={{'--kpi-color':color}}>{contenido}</button>:<div className={`v375-kpi ${acento?'v375-kpi-acento':''}`} style={{'--kpi-color':color}}>{contenido}</div>;
  };
  const seccion=(nombre,subtitulo)=> <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2"><div><h3 className="font-vw-head font-extrabold text-[16px] md:text-[18px]">{nombre}</h3>{subtitulo&&<p className="text-[11px] text-slate-500">{subtitulo}</p>}</div></div>;
  const ejercidasCredito=estados=>{
    if(!estados||typeof estados!=='object'||Array.isArray(estados))return '—';
    const entradas=Object.entries(estados);
    if(!entradas.length)return '—';
    // Solo se consideran estados literalmente 'Ejercida/o'. No se presupone
    // que una autorización equivalga a un crédito ejercido o dispersado.
    const seleccion=entradas.filter(([nombre])=>/\bejercid[ao]s?\b/i.test(normaliza(nombre)));
    const cantidades=seleccion.map(([,valor])=>Number(valor));
    return cantidades.every(Number.isFinite)?formato(cantidades.reduce((a,b)=>a+b,0)):'—';
  };
  const autorizadasCredito=estados=>{
    if(!estados||typeof estados!=='object'||Array.isArray(estados))return '—';
    const entradas=Object.entries(estados);
    if(!entradas.length)return '—';
    const coinciden=entradas.filter(([nombre])=>/\b(autorizad[oa]s?|aprobad[oa]s?)\b/i.test(normaliza(nombre)));
    if(!coinciden.length)return '—';
    const cantidades=coinciden.map(([,v])=>Number(v));
    return cantidades.every(Number.isFinite)?formato(cantidades.reduce((a,b)=>a+b,0)):'—';
  };
  const resumenLista=obj=>Object.entries(obj||{}).filter(([,v])=>Number(v)>0).sort((a,b)=>Number(b[1])-Number(a[1]));
  const chips=(obj,max=3)=>{
    const items=resumenLista(obj),inicio=items.slice(0,max),resto=items.length-max;
    return <div className="flex flex-wrap items-center gap-1.5">
      {inicio.map(([k,v])=><span key={k} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700">{k}: <b>{formato(v)}</b></span>)}
      {resto>0&&<span className="text-[11px] text-blue-700 font-semibold">+{resto} conceptos</span>}
      {!items.length&&<span className="text-[10px] text-slate-400">Sin registros</span>}
    </div>;
  };
  return <section className={`rounded-[22px] border border-slate-200 bg-white shadow-sm overflow-hidden ${asesor?'mx-auto w-full':''}`} aria-label="Directorio de desempeño de asesores">
    <div className={`${asesor?'p-1.5 lg:p-2':'p-4 md:p-6'} space-y-3 bg-gradient-to-b from-[#f5f8ff] via-white to-white`}>
      {!asesor?<>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-vw-head text-xl md:text-2xl font-extrabold">Directorio de desempeño comercial</h2><p className="text-xs text-slate-500 mt-1">{MESES[mes]} {anio} · {asesoresGlobales.length} asesores Volkswagen</p></div>
          <button type="button" onClick={reiniciar} className="inline-flex gap-2 items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold shadow-sm hover:bg-blue-50"><RefreshCw size={15}/> Restablecer</button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Mostrar asesores" className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            {[['piso','Asesores de piso'],['digital','Asesores digitales'],['todos','Todos los asesores']].map(([valor,etiqueta])=><button key={valor} type="button" aria-pressed={segmentoAsesores===valor} onClick={()=>{setSegmentoAsesores(valor);setAsesorId('');}} className={`rounded-lg px-3 py-2 text-xs sm:text-sm font-bold transition ${segmentoAsesores===valor?'bg-[#001E50] text-white shadow-sm':'bg-transparent text-[#001E50] hover:bg-white'}`}>{etiqueta}</button>)}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">{tarjetas.length} asesores en esta selección · filtros del reporte aplicados{duplicadosUnificados>0?` · ${duplicadosUnificados} registros integrados en fichas únicas`:''}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500">{posiblesDuplicados.length} parejas de nombres por revisar (todo el directorio)</span>
            <button type="button" onClick={exportarAuditoriaNombres} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-semibold text-[#001E50] hover:bg-blue-50">Descargar auditoría CSV</button>
          </div>
          <select aria-label="Ordenar asesores" value={ordenActivo} onChange={e=>setOrden(e.target.value)} className={`${CLASE_INPUT} text-sm`}><option value="ventas">Más ventas</option>{permisoUtilidadVentas&&<option value="utilidad_bruta">Utilidad bruta</option>}{permisoUtilidadTomas&&<option value="utilidad_tomas">Utilidad de tomas</option>}<option value="entregas">Más entregas</option><option value="citas">Más citas asistidas</option><option value="prospectos">Más prospectos</option></select>
        </div>
        <div className="grid gap-3" style={{gridTemplateColumns:"repeat(auto-fit, minmax(min(100%, 290px), 1fr))"}}>
          {listaTarjetas.map(f=>{
            const puesto=clasificacion.get(String(f.id));
            const nuevo=valorVN(f,'vn_unidades',estadoVN),usado=valorVN(f,'vu_unidades',estadoVN);
            return <button key={f.id} type="button" onClick={()=>alAbrirAsesor(f.id)} className="group relative flex items-center gap-1.5 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 text-left shadow-[0_6px_20px_rgba(15,23,42,0.07)] hover:border-blue-300 hover:shadow-[0_9px_25px_rgba(37,99,235,0.13)] transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
              <div className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#001E50] via-[#1677FF] to-[#7c3aed]"/>
              <div className="w-12 h-12 sm:w-14 sm:h-14 xl:w-12 xl:h-12 shrink-0"><FotoAsesorV14 nombre={f.nombre} foto={fotoCompleta(fotoAsesor(f))} size="portada"/></div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap gap-1 items-center"><span className="text-[11px] font-extrabold text-blue-700">#{String(puesto).padStart(2,'0')}</span>{puesto<=3&&<span className="text-[10px] text-amber-700 font-semibold">{puesto===1?'🏆 1.er lugar':puesto===2?'🥈 2.º lugar':'🥉 3.er lugar'}</span>}</div>
                <p className="font-vw-head font-extrabold text-[12px] 2xl:text-[13px] text-[#001E50] leading-tight break-words group-hover:text-blue-700">{f.nombre}</p>
                <p className="text-[11px] text-slate-500">{f.agencia}{f.agencias_origen.length>1?` · +${f.agencias_origen.length-1} agencias`:''}{f.tipo_asesor?` · ${f.tipo_asesor}`:''}</p>
                <p className="text-[11px] font-semibold text-blue-700">Ver ficha de asesor →</p>
              </div>
              <div className="shrink-0 w-[104px] sm:w-[112px] 2xl:w-[108px] grid grid-cols-2 gap-1 text-center">
                <div className="col-span-2 rounded-lg bg-[#001E50] px-2 py-1 text-white"><span className="block text-[9px] text-blue-100">{ordenActivo==='utilidad_bruta'?'Utilidad bruta':ordenActivo==='utilidad_tomas'?'Utilidad de tomas':'Ventas totales'}</span><strong className={`${ordenActivo.startsWith('utilidad_')?'text-[12px] 2xl:text-[13px]':'text-xl'} font-extrabold leading-5 tabular-nums`}>{ordenActivo.startsWith('utilidad_')?dinero(valorRanking(f)):ventasDisponibles?formato(ventas(f)):'—'}</strong></div>
                {[["Nuevos",nuevo],["Usados",usado],["Entregas",f.entregas],["Citas",f.citas]].map(([k,v])=><div key={k} className="rounded-md border border-slate-100 bg-slate-50 px-1 py-1"><span className="block text-[9px] text-slate-500">{k}</span><b className="block text-[12px] text-[#001E50]">{k==='Nuevos'||k==='Usados'?formatoVN(v,'n'):formato(v)}</b></div>)}
              </div>
            </button>;
          })}
        </div>
        {tarjetas.length>cantidadTarjetas&&<div ref={centinelaTarjetas} className="flex flex-wrap items-center justify-center gap-3 py-4 text-xs text-slate-600" role="status"><span>Mostrando {listaTarjetas.length} de {tarjetas.length} asesores</span><button type="button" className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 font-semibold text-blue-800" onClick={()=>setCantidadTarjetas(v=>Math.min(v+20,tarjetas.length))}>Mostrar 20 más</button></div>}
        {!tarjetas.length&&<p className="p-10 text-center text-sm text-slate-500">No se encontraron asesores con los filtros actuales.</p>}
      </>:<>
        {/* V37.8: tipografia KPI y chips mas visible sin aumentar la altura de la ficha. */}
        <style>{`
          .v376-ficha{height:calc(100dvh - 214px);min-height:0;display:grid;grid-template-columns:minmax(195px,28%) minmax(0,1fr);gap:9px;overflow:hidden}
          .v376-perfil{display:flex;flex-direction:column;min-height:0;min-width:0;gap:6px;padding:8px;border-radius:13px;border:1px solid #bfdbfe;background:linear-gradient(180deg,#eaf3ff,#fff);overflow:hidden}
          .v376-foto{flex:1 1 0;min-height:0;overflow:hidden;border-radius:10px;background:#eaf3ff}
          .v376-perfil-info{flex:0 0 auto;min-height:0;padding:7px;border-radius:9px;background:#fff;display:grid;gap:5px}
          .v376-perfil-nombre{font-size:clamp(14px,1.08vw,18px);font-weight:800;line-height:1.18;overflow-wrap:anywhere}
          .v376-paneles{min-height:0;min-width:0;display:grid;grid-template-rows:minmax(0,31fr) minmax(0,32fr) minmax(0,37fr);gap:7px}
          .v376-superior{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);gap:7px;min-height:0}
          .v376-seccion{min-height:0;min-width:0;display:flex;flex-direction:column;gap:5px;padding:7px;border-radius:11px;border:1px solid #dbeafe;background:#f8fbff;overflow:hidden}
          .v376-seccion h3{font-size:clamp(14px,1vw,17px);font-weight:800;color:#001e50;line-height:1.12;flex-shrink:0}
          .v376-grid-actividad,.v376-grid-jd,.v376-grid-fin{display:grid;gap:5px;min-height:0;flex:1;grid-auto-rows:minmax(0,1fr)}
          .v376-grid-actividad{grid-template-columns:repeat(5,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
          .v376-grid-jd{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
          .v376-grid-fin{grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
          .v375-kpi{min-height:0;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:2px;text-align:left;padding:4px 6px;border:1px solid #dbe4f0;border-top:2px solid var(--kpi-color);border-radius:8px;background:#fff;overflow:hidden}
          .v375-kpi-acento{background:#f1f7ff}
          .v375-kpi-click:hover{background:#eaf3ff;border-color:#1677ff;cursor:pointer}
          .v375-kpi-label{font-size:clamp(11px,.82vw,13px);line-height:1.12;color:#52637a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .v375-kpi-number{font-size:clamp(16px,1.16vw,21px);line-height:1.1;font-weight:800;color:#001e50;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
          .v375-kpi-track{display:block;flex-shrink:0;height:4px;width:100%;background:#e2e8f0;border-radius:99px;overflow:hidden}
          .v375-kpi-track>span{display:block;height:100%;border-radius:99px;transition:width .35s ease}
          .v376-abajo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,.92fr) minmax(0,1.08fr);gap:6px;min-height:0;min-width:0}
          .v376-subpanel{min-width:0;min-height:0;display:flex;flex-direction:column;gap:3px;overflow:hidden;padding:5px 7px;border-radius:8px;background:#f7f9fd;border:1px solid #e2e8f0}
          .v376-subpanel h4{font-size:clamp(12px,.88vw,14px);font-weight:800;color:#001e50;line-height:1.1;flex-shrink:0}
          .v376-chips{min-height:0;overflow:hidden;display:flex;flex-wrap:wrap;align-content:flex-start;gap:3px}
          .v376-chip{font-size:clamp(10px,.73vw,12px);line-height:1.14;border:1px solid #dbe4f0;padding:2px 4px;border-radius:4px;background:white;color:#334155;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .v376-creditos{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;min-height:0;flex:1}
          .v376-creditos .v375-kpi{padding:3px 5px}
          .v376-detalles{min-height:0;min-width:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px}
          .v376-tomas .rounded-xl{min-height:0;height:100%;padding:5px 7px;box-shadow:none}
          .v376-tomas .rounded-xl strong{margin-top:2px;font-size:clamp(13px,.95vw,17px)}
          .v376-vin{font-size:12px;min-height:0;overflow:hidden}
          .v376-vin>div{max-height:100%;overflow:hidden}
          /* El texto crece en pantallas normales; en pantallas bajas se compacta de forma segura. */
          @media(max-height:760px){.v375-kpi-label{font-size:10px}.v375-kpi-number{font-size:14px}.v376-chip{font-size:9px;padding:1px 3px}.v376-subpanel h4{font-size:11px}}
          @media(max-height:700px){.v376-ficha{height:calc(100dvh - 178px)}.v376-paneles{grid-template-rows:minmax(0,30fr) minmax(0,31fr) minmax(0,39fr)}.v376-seccion{padding:4px;gap:2px}.v375-kpi{padding:2px 4px}.v376-chip{padding:1px 3px}}
          @media(max-height:800px){.v376-ficha{height:calc(100dvh - 200px)}.v376-paneles{gap:5px}.v376-seccion{padding:5px;gap:3px}.v376-abajo{gap:4px}.v376-subpanel{padding:4px 5px}.v375-kpi{padding:3px 5px}.v375-kpi-track{height:3px}.v376-perfil{padding:5px}.v376-foto{min-height:0}}
          @media(max-width:1400px){.v376-ficha{grid-template-columns:minmax(180px,26%) minmax(0,1fr)}.v376-superior{grid-template-columns:minmax(0,1.65fr) minmax(0,1fr)}.v376-grid-actividad{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr))}.v376-grid-fin{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr))}}
          @media(max-width:980px){.v376-ficha{grid-template-columns:minmax(140px,23%) minmax(0,1fr);gap:5px}.v376-paneles,.v376-superior{gap:4px}.v376-superior{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)}.v376-grid-actividad{gap:3px}.v376-grid-jd,.v376-grid-fin{gap:3px}.v376-grid-jd{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr))}.v376-seccion h3{font-size:12px}.v375-kpi-label{font-size:11px}}
        `}</style>
        <div className="v376-ficha">
          <aside className="v376-perfil">
            <div className="flex items-center justify-between gap-1">
              <button type="button" onClick={regreso} className="rounded-md bg-white border border-blue-200 px-2 py-1 text-[12px] font-bold text-[#001E50]">← Directorio</button>
              <span className="text-[11px] text-slate-500 truncate">{MESES[mes]} {anio}</span>
            </div>
            <div className="v376-foto"><FotoAsesorV14 nombre={asesor.nombre} foto={fotoCompleta(fotoAsesor(asesor))} size="portada"/></div>
            <div className="v376-perfil-info">
              <div>
                <p className="text-[11px] font-extrabold text-blue-700">{valorRanking(asesor)!=null?`#${clasificacion.get(String(asesor.id))} · RANKING POR ${etiquetaRanking.toUpperCase()}`:'DESEMPEÑO COMERCIAL'}</p>
                <h2 className="v376-perfil-nombre">{asesor.nombre}</h2>
                <p className="text-[12px] text-slate-500">{asesor.agencia} · {asesor.tipo_asesor||'Comercial'}</p>
              </div>
              {mini('Ventas totales',ventasDisponibles?formato(ventas(asesor)):'—',{clave:'ventas_totales',color:'#001e50',acento:true})}
              {admin&&<div><input ref={inputFoto} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e=>{const archivo=e.target.files?.[0];e.target.value='';if(archivo)cambiarFoto(archivo);}}/><button disabled={subiendo} type="button" onClick={()=>inputFoto.current?.click()} className="w-full rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[12px] font-bold">{subiendo?'Guardando…':'Cambiar fotografía'}</button></div>}
            </div>
          </aside>
          <div className="v376-paneles">
            <div className="v376-superior">
              <section className="v376-seccion"><h3>Actividad comercial</h3><div className="v376-grid-actividad">
                {/* V37.9: oculto visualmente por solicitud comercial. Se conserva sf_prospectos en datos, cálculo y otros reportes para reactivarlo cuando se autorice. */}
                {mini('Citas concertadas',info('citas'),{clave:'citas',color:'#1677ff'})}
                {mini('Citas asistidas',info('citas_asistidas'),{clave:'citas_asistidas',color:'#1677ff'})}
                {mini('Pruebas',info('pruebas'),{clave:'pruebas',color:'#1677ff'})}
                {mini('Créditos',info('creditos'),{clave:'creditos',color:'#1677ff'})}
                {mini('Avalúos',info('avaluos'),{clave:'avaluos',color:'#1677ff'})}
                {mini('Tomas cerradas',fuente?.indicadores_estado?.tomas?.disponible?info('tomas_cerradas'):'—',{clave:'tomas_cerradas',color:'#1677ff'})}
                {mini('Tomas vendidas',fuente?.indicadores_estado?.tomas?.disponible?info('tomas_vendidas'):'—',{clave:'tomas_vendidas',color:'#1677ff'})}
                {mini('Ventas digitales',valorMetrica(asesor,'facturadas_digitales',fuente?.ventas_estado)==null?'—':info('facturadas_digitales'),{clave:'facturadas_digitales',color:'#1677ff'})}
              </div></section>
              <section className="v376-seccion" style={{background:'#fffbf2',borderColor:'#fde7bf'}}><h3>Encuestas JD Power</h3><div className="v376-grid-jd">
                {mini('Encuestas',estadoJD?.disponible?info('jd_encuestas'):'—',{clave:'jd_encuestas',color:'#e08b25'})}
                {mini('Completadas',estadoJD?.disponible?info('jd_completadas'):'—',{clave:'jd_completadas',color:'#e08b25'})}
                {mini('Satisfacción / 5',estadoJD?.disponible?jdDecimal(asesor.jd_satisfaccion):'—',{clave:'jd_satisfaccion',color:'#e08b25'})}
                {mini('NPS',estadoJD?.disponible&&asesor.jd_nps!=null?`${jdDecimal(asesor.jd_nps)}%`:'—',{clave:'jd_nps',color:'#e08b25'})}
                {mini('Tasa de respuesta',estadoJD?.disponible&&porcentajeJD(asesor)!=null?`${jdDecimal(porcentajeJD(asesor))}%`:'—',{clave:'jd_respuesta',color:'#e08b25'})}
                {mini('Asistencia a citas',Number(asesor.citas)>0?`${jdDecimal(pct(asesor.citas_asistidas,asesor.citas))}%`:'—',{clave:'asistencia',color:'#e08b25'})}
              </div></section>
            </div>
            <section className="v376-seccion" style={{background:'#fff',borderColor:'#dbe4ef'}}><h3>Ventas nuevas y usadas · Resultado financiero</h3><div className="v376-grid-fin">
              {mini('Nuevos',formatoVN(valorVN(asesor,'vn_unidades',estadoVN),'n'),{clave:'vn_unidades',color:'#0c8f80'})}
              {mini('Usados',formatoVN(valorVN(asesor,'vu_unidades',estadoVN),'n'),{clave:'vu_unidades',color:'#0c8f80'})}
              {mini('VWFS',formatoVN(valorVN(asesor,'vn_vwfs',estadoVN),'n'),{clave:'vn_vwfs',color:'#0c8f80'})}
              {mini('Penetración VWFS',formatoVN(valorVN(asesor,'vn_penetracion',estadoVN),'p'),{clave:'vn_penetracion',color:'#0c8f80'})}
              {estadoVN?.finanzas_permitidas&&<>
                {mini('Ingresos nuevos',dinero(valorVN(asesor,'vn_ingresos',estadoVN)),{clave:'vn_ingresos',color:'#2776db'})}
                {mini('Costo nuevos',dinero(valorVN(asesor,'vn_costo',estadoVN)),{clave:'vn_costo',color:'#64748b'})}
                {mini('Utilidad nuevos',dinero(valorVN(asesor,'vn_utilidad',estadoVN)),{clave:'vn_utilidad',color:'#10a683',acento:true})}
                {mini('Ingresos usados',dinero(valorVN(asesor,'vu_ingresos',estadoVN)),{clave:'vu_ingresos',color:'#2776db'})}
                {mini('Costo usados',dinero(valorVN(asesor,'vu_costo',estadoVN)),{clave:'vu_costo',color:'#64748b'})}
                {mini('Utilidad usados',dinero(valorVN(asesor,'vu_utilidad',estadoVN)),{clave:'vu_utilidad',color:'#10a683',acento:true})}
                {mini('Utilidad bruta estimada',dinero(utilidadBrutaAsesor(asesor,estadoVN)),{clave:'utilidad_bruta',color:'#10a683',acento:true})}
                {mini('Utilidad de tomas',fuente?.indicadores_estado?.tomas?.disponible&&asesor.tomas_utilidad_bruta!=null?dinero(Number(asesor.tomas_utilidad_bruta)):'—',{clave:'tomas_utilidad_bruta',color:'#10a683',acento:true})}
              </>}
            </div></section>
            <div className="v376-abajo">
              <div className="v376-subpanel"><h4>Modelos vendidos</h4><div className="v376-chips">{resumenLista(asesor.vn_modelos).slice(0,12).map(([k,v])=><span key={k} className="v376-chip" title={`${k}: ${v}`}>{k}: <b>{formato(v)}</b></span>)}{!resumenLista(asesor.vn_modelos).length&&<span className="text-[10px] text-slate-500">Sin registros</span>}{resumenLista(asesor.vn_modelos).length>12&&<span className="v376-chip">+{resumenLista(asesor.vn_modelos).length-12} modelos</span>}</div></div>
              <div className="v376-subpanel"><h4>Formas de pago</h4><div className="v376-chips">{resumenLista(asesor.vn_formas_pago).slice(0,12).map(([k,v])=><span key={k} className="v376-chip" title={`${k}: ${v}`}>{k}: <b>{formato(v)}</b></span>)}{!resumenLista(asesor.vn_formas_pago).length&&<span className="text-[10px] text-slate-500">Sin registros</span>}</div></div>
              <div className="v376-subpanel"><h4>Desglose comercial</h4><div className="v376-creditos">
                {mini('Créditos ingresados',asesor.creditos==null?'—':formato(asesor.creditos),{clave:'creditos',color:'#2563eb'})}
                {mini('Autorizados',autorizadasCredito(asesor.estados_credito),{color:'#2563eb'})}
                {mini('Ejercidos',ejercidasCredito(asesor.estados_credito),{color:'#2563eb'})}
              </div><div className="truncate text-[9px] text-slate-600" title={resumenLista(asesor.estados_prospectos).map(([k,v])=>`${k}: ${v}`).join(' · ')}><b>Estados:</b> {resumenLista(asesor.estados_prospectos).slice(0,3).map(([k,v])=>`${k} (${v})`).join(' · ')||'Sin registros'}</div><div className="truncate text-[9px] text-slate-600" title={resumenLista(asesor.tipos_actividad).map(([k,v])=>`${k}: ${v}`).join(' · ')}><b>Actividad:</b> {resumenLista(asesor.tipos_actividad).slice(0,3).map(([k,v])=>`${k} (${v})`).join(' · ')||'Sin registros'}</div></div>
              <div className="v376-detalles">
                <div className="v376-subpanel"><h4>VIN y facturas · Nuevos / Usados</h4><div className="v376-vin"><VinAsesorCompacto asesor={asesor} estadoVN={estadoVN} parametros={parametros}/></div></div>
                <div className="v376-subpanel v376-tomas"><h4>Tomas y utilidad</h4>{admin?<TomasDetalleDesplegable asesor={asesor} parametros={parametros} habilitado={Boolean(fuente?.indicadores_estado?.tomas?.disponible)} admin={admin} valor={fuente?.indicadores_estado?.tomas?.disponible&&asesor.tomas_utilidad_bruta!=null?dinero(Number(asesor.tomas_utilidad_bruta)):'—'}/>:<span className="text-[10px] text-slate-500">Desglose financiero reservado a administradores</span>}</div>
              </div>
            </div>
          </div>
        </div>
      </>}
      {loading&&!asesor&&<p role="status" className="rounded-lg bg-blue-50 p-2 text-xs">Actualizando datos…</p>}
      {errorFotos&&admin&&<p role="alert" className="text-xs text-amber-700">{errorFotos}</p>}
      {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  </section>;
}

// V28.1: desglose de tomas en un dialogo accesible fuera del layout de la ficha.
// Conserva la consulta de solo lectura, la atribucion por fila de origen y los permisos.
function TomasDetalleDesplegable({asesor,parametros,habilitado,admin,valor}) {
  const [abierto,setAbierto]=useState(false);
  const tieneTomas=Number(asesor?.tomas_cerradas||0)>0;
  return <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white px-3.5 py-3 min-w-0 min-h-[88px] shadow-[0_3px_12px_rgba(15,23,42,0.045)]">
    <button type="button" onClick={()=>setAbierto(true)} disabled={!habilitado||!tieneTomas}
      aria-haspopup="dialog" aria-label={`Ver detalle de utilidad de tomas: ${valor}`}
      className="w-full text-left disabled:cursor-default group">
      <span className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
        Utilidad de tomas
        {habilitado&&tieneTomas&&<ChevronRight size={13} className="text-blue-700 group-hover:translate-x-0.5 transition-transform"/>}
      </span>
      <strong className="mt-2 block text-[18px] xl:text-[20px] leading-tight font-extrabold text-[#001E50] tabular-nums">{valor}</strong>
      {habilitado&&tieneTomas&&<span className="block mt-0.5 text-[10px] text-blue-700 font-semibold group-hover:underline">Ver VIN de {formato(asesor.tomas_cerradas)} {Number(asesor.tomas_cerradas)===1?'toma cerrada':'tomas cerradas'}</span>}
    </button>
    {abierto&&<TomasDetalleModal asesor={asesor} parametros={parametros} admin={admin} valor={valor} cerrar={()=>setAbierto(false)}/>}
  </div>;
}

function TomasDetalleModal({asesor,parametros,admin,valor,cerrar}) {
  const dialogo=useRef(null);
  const [registros,setRegistros]=useState(null);
  const [error,setError]=useState('');
  const [intento,setIntento]=useState(0);
  const fuentes=asesor?.registros_origen||[asesor].filter(Boolean);
  const candidatas=fuentes.filter(f=>f.id&&Number(f.tomas_cerradas||0)>0);
  const claveFuentes=candidatas.map(f=>`${f.agencia}|${f.id}`).join('::');
  useEffect(()=>{
    const nodo=dialogo.current;
    if(!nodo)return;
    if(!nodo.open)nodo.showModal();
    return ()=>{if(nodo.open)nodo.close();};
  },[]);
  useEffect(()=>{
    let activo=true;
    setRegistros(null);setError('');
    if(!candidatas.length){setRegistros([]);return()=>{activo=false};}
    Promise.all(candidatas.map(f=>apiReporteAsesores.list({
      ...parametros,agencia:f.agencia,detalle_tomas:'1',asesor_id:f.id,
    }))).then(respuestas=>{
      if(!activo)return;
      if(respuestas.some(r=>!Array.isArray(r?.registros)))throw new Error('El backend no devolvio el desglose actualizado.');
      const vistos=new Set();
      const unicos=respuestas.flatMap(r=>r.registros).filter(r=>{
        const clave=[r.vin,r.fecha_venta,r.factura,r.estado_venta].join('|');
        if(vistos.has(clave))return false;
        vistos.add(clave);return true;
      });
      setRegistros(unicos);
    }).catch(e=>{if(activo)setError(e?.message||'No se pudo consultar el detalle.');});
    return ()=>{activo=false};
  },[claveFuentes,parametros?.anio,parametros?.mes,parametros?.desde,parametros?.hasta,intento]);
  const totalDetalle=registros?.reduce((total,r)=>total+Number(r.utilidad||0),0)||0;
  return createPortal(<dialog ref={dialogo} onCancel={e=>{e.preventDefault();cerrar();}}
    aria-labelledby="titulo-modal-tomas" className="fixed inset-0 m-auto w-[min(94vw,560px)] max-h-[80dvh] rounded-xl border border-slate-200 bg-white p-0 text-[#001E50] shadow-2xl backdrop:bg-slate-950/50 overflow-hidden">
    <div className="flex max-h-[80dvh] flex-col min-h-0">
      <div className="shrink-0 flex items-start justify-between gap-2 border-b border-blue-100 bg-blue-50 px-3 py-2.5 sm:px-4">
        <div className="min-w-0 space-y-0.5">
          <h2 id="titulo-modal-tomas" className="font-bold text-sm sm:text-base">Unidades vinculadas a la utilidad de tomas</h2>
          <p className="text-[11px] sm:text-xs text-slate-600 break-words">{asesor?.nombre||'Asesor'} · {formato(asesor?.tomas_cerradas||0)} {Number(asesor?.tomas_cerradas||0)===1?'toma cerrada':'tomas cerradas'} en el periodo</p>
          {admin&&<p className="text-base font-bold tabular-nums">{valor} <span className="text-xs font-normal text-slate-500">utilidad estimada total</span></p>}
        </div>
        <button type="button" autoFocus onClick={cerrar} className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600">Cerrar</button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-3.5 space-y-2">
        {error?<div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{error} <button type="button" onClick={()=>setIntento(n=>n+1)} className="ml-2 font-semibold underline">Reintentar</button></div>
        :registros===null?<p role="status" className="py-8 text-center text-sm text-slate-600">Consultando VIN y facturas…</p>
        :registros.length===0?<p className="py-8 text-center text-sm text-slate-600">No se encontraron operaciones elegibles para este periodo.</p>
        :<>
          <p className="text-xs text-slate-600">{formato(registros.length)} {registros.length===1?'VIN de toma cerrada':'VIN de tomas cerradas'}. Las ventas de VW_VN y de inventario con estado V, factura y operación única forman parte de la utilidad estimada; las demás requieren revisión.</p>
          {registros.map((r,i)=><article key={`${r.vin}-${r.factura}-${r.fecha_venta}-${i}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
              <h3 className="font-bold text-sm">Unidad {i+1}</h3>
              {admin&&<span className="text-sm font-bold text-blue-800 tabular-nums">{r.utilidad!=null?dinero(Number(r.utilidad)):'Por confirmar'}</span>}
            </div>
            <p className={`text-[11px] font-semibold ${['confirmada_vw_vn','confirmada_inventario'].includes(r.estado_venta)?'text-emerald-700':'text-amber-800'}`}>
              {r.estado_venta==='confirmada_vw_vn'?'Venta confirmada · VW_VN':r.estado_venta==='confirmada_inventario'?'Venta registrada en inventario · estado V':r.estado_venta==='inventario_sin_importes'?'Venta en inventario · importes por revisar':r.estado_venta==='pendiente_validar_inventario'?'Movimiento usado en inventario · venta y utilidad pendientes de confirmar':r.estado_venta==='inventario_ambiguo'?'Varios movimientos de inventario · revisar':'Sin venta posterior confirmada'}
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] sm:text-xs">
              <div className="sm:col-span-2 min-w-0"><dt className="text-slate-500">Vehículo (avalúo)</dt><dd className="mt-0.5 font-semibold break-words">{r.vehiculo||'No especificado en el avalúo'}</dd></div>
              <div className="sm:col-span-2 min-w-0"><dt className="text-slate-500">Asesor que realizó la toma</dt><dd className="mt-0.5 font-semibold break-words">{r.asesor_toma||asesor?.nombre||'Sin identificar'}</dd></div>
              <div className="sm:col-span-2 min-w-0"><dt className="text-slate-500">Asesor que vendió la unidad</dt><dd className="mt-0.5 font-semibold break-words">{r.asesor_vendedor || 'No identificado'}</dd></div>
              <div className="sm:col-span-2 min-w-0"><dt className="text-slate-500">VIN completo</dt><dd className="mt-0.5 font-semibold font-mono break-all select-text">{r.vin||'Sin VIN'}</dd></div>
              <div><dt className="text-slate-500">{['confirmada_vw_vn','confirmada_inventario'].includes(r.estado_venta)?'Factura':'Referencia de factura en inventario'}</dt><dd className="font-semibold">{r.factura||'Sin número'}</dd></div>
              <div><dt className="text-slate-500">{['confirmada_vw_vn','confirmada_inventario'].includes(r.estado_venta)?'Fecha de venta':'Fecha de movimiento'}</dt><dd className="font-semibold">{r.fecha_venta||'Sin fecha'}</dd></div>
              <div className="sm:col-span-2"><dt className="text-slate-500">Fecha de referencia de la toma</dt><dd className="font-semibold">{r.fecha_base||'Sin fecha'}</dd></div>
            </dl>
          </article>)}
          {admin&&<div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"><strong>Utilidad estimada de las ventas confirmadas</strong><span className="font-bold text-base tabular-nums">{dinero(totalDetalle)}</span></div>}
        </>}
      </div>
    </div>
  </dialog>,document.body);
}

// V32: todas las operaciones de venta del asesor, visibles bajo demanda.
// Solo reutiliza el detalle de ventas existente; no transforma operaciones en tomas.
function VinVentasListadoModal({asesor,tipo,registros,cerrar}) {
  const dialogo=useRef(null);
  const etiqueta=tipo==='nuevos'?'nuevos':'usados';
  useEffect(()=>{
    const nodo=dialogo.current;
    if(!nodo)return;
    if(!nodo.open)nodo.showModal();
    return()=>{if(nodo.open)nodo.close();};
  },[]);
  return createPortal(<dialog ref={dialogo} onCancel={e=>{e.preventDefault();cerrar();}}
    aria-labelledby="titulo-modal-ventas-vin"
    className="fixed inset-0 m-auto w-[min(94vw,620px)] max-h-[80dvh] rounded-xl border border-slate-200 bg-white p-0 text-[#001E50] shadow-2xl backdrop:bg-slate-950/50 overflow-hidden">
    <div className="flex max-h-[80dvh] min-h-0 flex-col">
      <header className="shrink-0 flex items-start justify-between gap-3 border-b border-blue-100 bg-blue-50 px-4 py-3">
        <div className="min-w-0">
          <h2 id="titulo-modal-ventas-vin" className="font-bold text-sm sm:text-base">VIN y facturas · Ventas de {etiqueta}</h2>
          <p className="mt-0.5 text-xs text-slate-600 break-words">{asesor?.nombre||'Asesor'} · {formato(registros.length)} operaciones en el periodo</p>
        </div>
        <button type="button" autoFocus onClick={cerrar} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-100">Cerrar</button>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4 space-y-2">
        {registros.map((r,i)=><article key={`${r.vin||''}-${r.factura||''}-${r.fecha||''}-${i}`} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5 text-xs">
            <strong>Operación {i+1}</strong>
            <span className="text-slate-500">{r.fecha?String(r.fecha).slice(0,10):'Fecha no disponible'}</span>
          </div>
          <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <div className="sm:col-span-2 min-w-0"><dt className="text-slate-500">Vehículo / modelo</dt><dd className="font-semibold break-words">{r.modelo||'Sin modelo registrado'}</dd></div>
            <div className="sm:col-span-2 min-w-0"><dt className="text-slate-500">VIN completo</dt><dd className="font-semibold font-mono select-text break-all">{r.vin||'Sin VIN'}</dd></div>
            <div><dt className="text-slate-500">Factura</dt><dd className="font-semibold">{[r.serie,r.factura].filter(Boolean).join(' · ')||'Sin número'}</dd></div>
            <div><dt className="text-slate-500">Fecha de facturación</dt><dd className="font-semibold">{r.fecha?String(r.fecha).slice(0,10):'Sin fecha'}</dd></div>
          </dl>
        </article>)}
      </div>
    </div>
  </dialog>,document.body);
}

// Consulta de solo lectura. Detalles principales visibles en ficha sin modal.
// Nunca exponer importes sin autorización del backend.
function VinAsesorCompacto({asesor,estadoVN,parametros}) {
  const [datos,setDatos]=useState({nuevos:null,usados:null});
  const [errores,setErrores]=useState({});
  const [modalVentas,setModalVentas]=useState(null);
  const nuevos=Number(valorVN(asesor,'vn_unidades',estadoVN))||0;
  const usados=Number(valorVN(asesor,'vu_unidades',estadoVN))||0;
  const claveFuentesDetalle=(asesor?.registros_origen||[asesor].filter(Boolean)).map(f=>`${f.id}@${f.agencia}:${f.vn_unidades}/${f.vu_unidades}`).join('|');
  useEffect(()=>{
    let vivo=true;
    setDatos({nuevos:null,usados:null});setErrores({});setModalVentas(null);
    if(!asesor?.id||!parametros)return()=>{vivo=false};
    const fuentes=asesor.registros_origen||[asesor];
    for(const [tipo,k,cantidad] of [['nuevos','vn_unidades',nuevos],['usados','vu_unidades',usados]]){
      if(cantidad<=0)continue;
      const fuentesConVentas=fuentes.filter(f=>Number(f[k]||0)>0);
      Promise.all(fuentesConVentas.map(f=>apiReporteAsesores.list({...parametros,agencia:f.agencia,detalle_venta:k,asesor_id:f.id})))
        .then(respuestas=>{if(!vivo)return;if(respuestas.some(r=>!Array.isArray(r?.registros)))throw new Error('No se recibió detalle');
          setDatos(p=>({...p,[tipo]:{registros:respuestas.flatMap(r=>r.registros)}}));})
        .catch(()=>{if(vivo)setErrores(p=>({...p,[tipo]:true}));});
    }
    return()=>{vivo=false};
  },[claveFuentesDetalle,parametros?.anio,parametros?.mes,parametros?.desde,parametros?.hasta,nuevos,usados]);
  return <div className="space-y-1 text-[11px]">
    {[['nuevos','Nuevos',nuevos],['usados','Usados',usados]].map(([tipo,etiqueta,total])=><div key={tipo} className="flex gap-1 items-start">
      <span className="font-bold text-blue-800 min-w-[47px]">{etiqueta} ({total}):</span>
      <div className="flex-1 min-w-0">
        {!total?<span className="text-slate-400">Sin ventas</span>:errores[tipo]?<span className="text-amber-700">Detalle no disponible</span>:!datos[tipo]?<span className="text-slate-500">Consultando…</span>:<>
          {(datos[tipo].registros||[]).slice(0,2).map((r,i)=><div key={i} className="truncate" title={[r.vin,r.factura,r.modelo].filter(Boolean).join(' · ')}><b>{r.vin||'Sin VIN'}</b>{r.factura?` · Fact. ${r.factura}`:''}{r.modelo?` · ${r.modelo}`:''}</div>)}
          {datos[tipo].registros.length>0&&<button type="button" onClick={()=>setModalVentas(tipo)}
            className="mt-1 inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label={`Ver las ${datos[tipo].registros.length} operaciones de ${etiqueta.toLowerCase()} de ${asesor?.nombre||'este asesor'}`}>
            Ver {datos[tipo].registros.length===1?'la operación':`las ${formato(datos[tipo].registros.length)} operaciones`}
            <ChevronRight size={12}/>
          </button>}
          {!datos[tipo].registros.length&&<span>Sin registros detallados</span>}
        </>}
      </div>
    </div>)}
    {modalVentas&&datos[modalVentas]?.registros?.length>0&&<VinVentasListadoModal
      asesor={asesor} tipo={modalVentas} registros={datos[modalVentas].registros} cerrar={()=>setModalVentas(null)}/>}
  </div>;
}

// Dashboard visual: las selecciones en los gráficos cruzan agencias, indicadores y asesores.
// No se modifican los cálculos del backend ni los módulos inferiores de ventas y Salesforce.
const PALETA_GRAFICOS = ['#001E50','#1677FF','#0891b2','#059669','#d97706','#7c3aed','#db2777','#64748b','#ea580c','#0f766e','#4338ca','#b45309'];

function DonaInteractiva({datos,total,seleccionado,onSelect,etiqueta='Total',colores=PALETA_GRAFICOS}) {
  const segmentos=datos.filter(x=>x.valor>0);
  const suma=segmentos.reduce((v,x)=>v+x.valor,0);
  let acumulado=0;
  const rutas=segmentos.map((item,i)=>{
    const inicio=2*Math.PI*acumulado/suma-Math.PI/2;
    acumulado+=item.valor;
    const fin=2*Math.PI*acumulado/suma-Math.PI/2;
    const punto=t=>[110+86*Math.cos(t),110+86*Math.sin(t)];
    const [x1,y1]=punto(inicio),[x2,y2]=punto(fin);
    const d=segmentos.length===1?'M 110 24 A 86 86 0 1 1 109.99 24 Z':`M 110 110 L ${x1} ${y1} A 86 86 0 ${fin-inicio>Math.PI?1:0} 1 ${x2} ${y2} Z`;
    return {...item,d,color:colores[i%colores.length]};
  });
  return <div className="flex flex-col md:flex-row items-center gap-4">
    <svg viewBox="0 0 220 220" className="w-52 h-52 shrink-0" aria-label={`Distribución de ${etiqueta}`}>
      <circle cx="110" cy="110" r="86" fill="#e2e8f0"/>
      {rutas.map(x=><path key={x.id} d={x.d} fill={x.color} stroke="white" strokeWidth="2" opacity={!seleccionado||seleccionado===x.id?1:0.38} className="cursor-pointer hover:opacity-80 outline-none focus:opacity-80" role="button" tabIndex={0} aria-label={`${x.nombre}: ${formato(x.valor)}. Seleccionar`} onClick={()=>onSelect(x.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(x.id);}}}><title>{x.nombre}: {formato(x.valor)}</title></path>)}
      <circle cx="110" cy="110" r="52" fill="white"/><text x="110" y="107" textAnchor="middle" fontSize="22" fontWeight="800" fill="#001E50">{formato(total??suma)}</text><text x="110" y="125" textAnchor="middle" fontSize="10" fill="#64748b">{etiqueta}</text>
    </svg>
    <div className="flex-1 w-full space-y-1 max-h-[245px] overflow-y-auto">
      {segmentos.map((x,i)=><button type="button" key={x.id} onClick={()=>onSelect(x.id)} className={`w-full flex gap-2 items-center rounded-md p-2 text-sm text-left hover:bg-blue-50 ${seleccionado===x.id?'bg-blue-100 ring-1 ring-blue-300':''}`}><span className="w-3 h-3 shrink-0 rounded-sm" style={{background:colores[i%colores.length]}}/><span className="flex-1 truncate">{x.nombre}</span><strong>{formato(x.valor)}</strong><span className="w-12 text-right text-slate-500">{suma?(x.valor*100/suma).toFixed(1):0}%</span></button>)}
      {!segmentos.length&&<p className="text-sm text-slate-500">Sin registros para este indicador.</p>}
    </div>
  </div>;
}

// Parejas relacionadas sobre una misma escala por pareja. Seleccionar cada lado
// actualiza el indicador del ranking, la dona por agencia y el detalle.
function ComparativoParejas({parejas,valor,onElegir,metrica}) {
  return <div className="space-y-4 pt-1">
    {parejas.map(({titulo,izquierda,derecha})=>{
      const vi=valor(izquierda[0]),vd=valor(derecha[0]);
      const max=Math.max(1,vi,vd);
      return <div key={titulo} className="rounded-lg border border-slate-200 p-3 space-y-2">
        <div className="flex justify-between items-center gap-2"><span className="font-semibold text-sm">{titulo}</span><span className="text-[11px] text-slate-500">Selecciona un lado</span></div>
        <div className="grid grid-cols-2 gap-3">
          {[[izquierda,vi,'#001E50'],[derecha,vd,'#1677FF']].map(([[clave,nombre],cantidad,color],i)=><button key={clave} type="button" onClick={()=>onElegir(clave)} aria-pressed={metrica===clave} className={`min-w-0 rounded-md p-2 text-left transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${metrica===clave?'bg-blue-50 ring-1 ring-blue-300':''}`}>
            <div className="flex justify-between gap-2 text-xs"><span className="truncate">{nombre}</span><strong className="tabular-nums">{formato(cantidad)}</strong></div>
            <div className="mt-2 h-3 rounded bg-slate-100 overflow-hidden"><div className="h-full rounded transition-all duration-300" style={{width:`${100*cantidad/max}%`,backgroundColor:color}}/></div>
          </button>)}
        </div>
      </div>;
    })}
  </div>;
}

// El mapa visual unifica asesores por nombre para evitar que una atribución
// secundaria aparezca como otra persona. Los totales del reporte NO se alteran.
function unificarAsesoresVisuales(filas) {
  const grupos=new Map();
  for (const fila of filas) {
    if (fila.sin_asignar || !String(fila.nombre||'').trim()) continue;
    const clave=normaliza(fila.nombre).replace(/\s+/g,' ');
    const grupo=grupos.get(clave)||[];
    grupo.push(fila);
    grupos.set(clave,grupo);
  }
  return [...grupos.values()].map(grupo=>{
    const actividad=f=>Number(f.prospectos||0)+Number(f.sf_prospectos||0)+Number(f.citas||0)+Number(f.entregas||0);
    // La agencia con más registros atribuidos se toma solo como principal visual.
    // No se suman registros duplicados de otras agencias al asesor elegido.
    const principal=[...grupo].sort((a,b)=>Number(Boolean(b.agencia&&normaliza(b.agencia)!=='sin agencia asignada'))-Number(Boolean(a.agencia&&normaliza(a.agencia)!=='sin agencia asignada'))||actividad(b)-actividad(a))[0];
    return {...principal, otras_atribuciones:grupo.filter(x=>x!==principal).map(x=>x.agencia)};
  });
}

// Desglose integrado en la misma página: nunca abre ventanas adicionales.
// Para ventas se reutiliza exactamente el endpoint de operaciones del CRM.
function DetalleGraficoEnPagina({fila,metrica,valor,parametros}) {
  const [resultado,setResultado]=useState(null);
  const [error,setError]=useState('');
  const [reintento,setReintento]=useState(0);
  const esEntrega=metrica==='entregas';
  const cantidad=valor(fila,metrica);
  useEffect(()=>{
    let activo=true;
    setResultado(null);setError('');
    if(!cantidad)return ()=>{activo=false;};
    const detalleParams=esEntrega
      ? {...parametros,detalle_entrega:'1',asesor_id:fila.id}
      : {...parametros,detalle_venta:metrica,asesor_id:fila.id};
    apiReporteAsesores.list(detalleParams)
      .then(res=>{if(activo){if(!Array.isArray(res?.registros))throw new Error('El servidor no devolvió registros individuales.');setResultado(res);}})
      .catch(e=>{if(activo)setError(e?.message||'No se pudo consultar el detalle.');});
    return ()=>{activo=false;};
  },[fila.id,metrica,parametros?.anio,parametros?.mes,parametros?.agencia,parametros?.desde,parametros?.hasta,reintento,cantidad,esEntrega]);
  const columnas=esEntrega
    ? [['fecha','Fecha de entrega'],['cliente','Cliente'],['modelo','Modelo'],['vin','VIN'],['dias_stock','Días en stock'],['version','Versión'],['color','Color'],['tipo_venta','Tipo de venta']]
    : [['fecha','Fecha de facturación'],['fecha_compra','Fecha de compra'],['cliente','Cliente'],['modelo','Modelo'],['vin','VIN'],['dias_stock','Días en stock'],['serie','Serie'],['factura','Factura'],['condicion_pago','Condición de pago'],...(resultado?.finanzas_permitidas?[['importe','Importe de factura']]:[])];
  const textoCelda=(r,k)=>k==='dias_stock'?formatoDiasStock(r):k==='importe'?dinero(r[k]):(k==='fecha'||k==='fecha_compra')&&r[k]?String(r[k]).slice(0,10).split('-').reverse().join('/'):r[k]||'—';
  return <section aria-live="polite" className="rounded-lg bg-white overflow-hidden">
    {error ? <p role="alert" className="p-3 text-sm text-red-700">{error} <button type="button" className="underline" onClick={()=>setReintento(x=>x+1)}>Reintentar</button></p>
    : !resultado ? <p role="status" className="p-3 text-sm text-slate-600">Consultando {esEntrega?'entregas':'vehículos y facturas'}…</p>
    : <>
      {Number(resultado.total)!==cantidad&&<p className="px-3 py-2 text-xs text-amber-700">Se encontraron {formato(resultado.total)} registros; el indicador muestra {formato(cantidad)}. Revisa los filtros.</p>}
      <div className="overflow-x-auto rounded-lg border border-slate-200"><table className="w-full min-w-[850px] text-xs text-left"><thead className="bg-[#001E50] text-white"><tr>{columnas.map(([k,t])=><th className="px-3 py-2" key={k}>{t}</th>)}</tr></thead><tbody>{resultado.registros.map((r,i)=><tr className="border-b border-slate-100 even:bg-slate-50" key={i}>{columnas.map(([k])=><td className="px-3 py-2 break-words" key={k}>{textoCelda(r,k)}</td>)}</tr>)}</tbody></table></div>
      {!resultado.registros.length&&<p className="p-3 text-sm text-slate-500">No se encontraron registros para el periodo seleccionado.</p>}
    </>}
  </section>;
}

function GraficosProductividad({filas,data,estadoVN,estadoSF,anio,mes,prospectosPorAgencia,parametros,abrirVentas}) {
  const [metrica,setMetrica]=useState('prospectos');
  const [agenciaActiva,setAgenciaActiva]=useState('');
  const [asesorActivo,setAsesorActivo]=useState('');
  const [estadoElegido,setEstadoElegido]=useState('');
  const metricas=[['prospectos','Prospectos digitales'],['sf_prospectos','Prospectos Salesforce'],['citas','Citas concertadas'],['citas_asistidas','Citas asistidas'],['pruebas','Pruebas registradas'],['pruebas_realizadas','Pruebas realizadas'],['entregas','Entregas realizadas'],['entregas_programadas','Entregas registradas'],['piso','Tráfico de piso'],['creditos','Solicitudes de crédito'],['avaluos','Avalúos'],['facturadas_digitales','Ventas digitales'],['vn_unidades','Ventas nuevos'],['vu_unidades','Ventas usados']].filter(([k])=>k!=='sf_prospectos'||estadoSF?.disponible).filter(([k])=>k!=='vn_unidades'||estadoVN?.disponible).filter(([k])=>k!=='vu_unidades'||estadoVN?.usadosDisponible);
  const valor=(f,k=metrica)=>Number((k.startsWith('vn_')||k.startsWith('vu_'))?valorVN(f,k,estadoVN):k.startsWith('sf_')?valorSF(f,k,estadoSF):f?.[k])||0;
  const nombreMetrica=metricas.find(x=>x[0]===metrica)?.[1]||metrica;
  // Vista comercial: solo agencias VW. No se eliminan datos del reporte ni de la tabla principal.
  const esAgenciaVW = nombre => /^VW\s+/i.test(String(nombre || '').trim());
  const filasGraficos = filas.filter(f => esAgenciaVW(f.agencia));
  const agencias=[...new Set([...filasGraficos.map(f=>f.agencia),...(Array.isArray(data?.agencias_permitidas)?data.agencias_permitidas.filter(esAgenciaVW):[])])].sort((a,b)=>a.localeCompare(b,'es'));
  const filtradasAgencia=agenciaActiva?filasGraficos.filter(f=>f.agencia===agenciaActiva):filasGraficos;
  const filtradas=estadoElegido?filtradasAgencia.filter(f=>Number(f.estados_prospectos?.[estadoElegido]||0)>0):filtradasAgencia;
  const filasMapa=unificarAsesoresVisuales(filtradas).sort((a,b)=>Number(Boolean(b.es_digital))-Number(Boolean(a.es_digital)) || valor(b,metrica)-valor(a,metrica) || a.nombre.localeCompare(b.nombre,'es'));
  const suma=k=>filtradas.reduce((a,f)=>a+valor(f,k),0);
  const resumenAgencias=agencias.map((nombre,i)=>({id:nombre,nombre,valor:filasGraficos.filter(f=>f.agencia===nombre).reduce((a,f)=>a+valor(f),0),color:PALETA_GRAFICOS[i%PALETA_GRAFICOS.length]}));
  const escogerAgencia=id=>{setAgenciaActiva(a=>a===id?'':id);setAsesorActivo('');setEstadoElegido('');};
  const estados=Object.entries(filtradasAgencia.reduce((acc,f)=>{for(const [k,v] of Object.entries(f.estados_prospectos||{}))acc[k]=(acc[k]||0)+Number(v||0);return acc;},{})).map(([nombre,valor])=>({id:nombre,nombre,valor})).filter(x=>x.valor>0).sort((a,b)=>b.valor-a.valor);
  const totEstados=estados.reduce((a,x)=>a+x.valor,0);
  const barrasMetricas=[['prospectos','Digitales'],['sf_prospectos','Salesforce'],['citas','Citas'],['citas_asistidas','Asistencias'],['pruebas','Pruebas'],['entregas','Entregas'],['vn_unidades','Nuevos'],['vu_unidades','Usados']].filter(([k])=>metricas.some(m=>m[0]===k));
  const parejasComerciales=[
    {titulo:'Prospectos captados',izquierda:['prospectos','Digitales'],derecha:['sf_prospectos','Salesforce']},
    {titulo:'Citas y asistencia',izquierda:['citas','Concertadas'],derecha:['citas_asistidas','Asistidas']},
    {titulo:'Pruebas de manejo',izquierda:['pruebas','Registradas'],derecha:['pruebas_realizadas','Realizadas']},
    {titulo:'Entregas',izquierda:['entregas_programadas','Registradas'],derecha:['entregas','Realizadas']},
    {titulo:'Ventas por condición',izquierda:['vn_unidades','Nuevos'],derecha:['vu_unidades','Usados']},
  ].filter(p=>metricas.some(([k])=>k===p.izquierda[0])&&metricas.some(([k])=>k===p.derecha[0]));
  // El desglose se inserta justo después de la fila seleccionada. No desplazamos la página hasta el final.
  return <div className="space-y-4 text-[#001E50]">
    <div className="rounded-xl border border-blue-100 bg-gradient-to-r from-[#001E50] to-[#17458b] text-white p-4 flex flex-col md:flex-row md:items-end md:justify-between gap-3">
      <div><h3 className="font-vw-head font-bold text-lg">Dashboard interactivo de productividad</h3><p className="text-sm text-blue-100 mt-1"></p></div>
      <div className="flex gap-2 flex-wrap items-center"><span className="rounded-lg border border-white/30 bg-white/10 px-3 py-2 text-xs">Indicador: <strong>{nombreMetrica}</strong> · selección desde las gráficas</span>{agenciaActiva&&<button type="button" onClick={()=>escogerAgencia(agenciaActiva)} className="rounded-lg border border-white/50 px-3 py-2 text-xs font-semibold">Quitar agencia: {agenciaActiva} ×</button>}{estadoElegido&&<button type="button" onClick={()=>setEstadoElegido('')} className="rounded-lg border border-white/50 px-3 py-2 text-xs font-semibold">Quitar estado: {estadoElegido} ×</button>}</div>
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
      <div className="flex flex-col gap-4 min-w-0">
      <section className="rounded-xl border border-slate-200 p-4 space-y-3 min-w-0"><h4 className="font-bold">Distribución por agencia</h4><DonaInteractiva datos={resumenAgencias} seleccionado={agenciaActiva} onSelect={escogerAgencia} etiqueta="Total general"/>
        <div className="rounded-lg border-t border-slate-200 pt-3"><div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{[['Asesores visibles',unificarAsesoresVisuales(filtradasAgencia).length],['Asesores digitales',unificarAsesoresVisuales(filtradasAgencia).filter(f=>f.es_digital).length],['Agencias con actividad',resumenAgencias.filter(a=>a.valor>0).length]].map(([titulo,num])=><div key={titulo} className="rounded-lg bg-slate-50 border p-2"><div className="text-[11px] text-slate-500">{titulo}</div><strong className="text-lg">{formato(num)}</strong></div>)}</div></div>
      </section>
      <section className="rounded-xl border border-slate-200 p-4 space-y-3 min-w-0"><h4 className="font-bold">Estados de prospectos digitales</h4><DonaInteractiva datos={estados} total={totEstados} seleccionado={estadoElegido} onSelect={id=>setEstadoElegido(v=>v===id?'':id)} etiqueta="Estados"/>{estadoElegido&&<p className="rounded-lg bg-blue-50 p-2 text-sm"><strong>{estadoElegido}</strong>: {formato(estados.find(x=>x.id===estadoElegido)?.valor||0)} registros ({totEstados?(100*(estados.find(x=>x.id===estadoElegido)?.valor||0)/totEstados).toFixed(1):0}%).</p>}</section>
      </div>
      <div className="flex flex-col gap-4 min-w-0">
      <section className="rounded-xl border border-slate-200 p-4 space-y-3 min-w-0"><h4 className="font-bold">Comparativo comercial · indicadores relacionados</h4><ComparativoParejas parejas={parejasComerciales} valor={suma} metrica={metrica} onElegir={k=>{setMetrica(k);setAsesorActivo('');}}/></section>

      </div>
    </div>
    <section className="rounded-xl border border-slate-200 p-4 space-y-3 min-w-0">
      <div className="flex items-start justify-between gap-3 flex-wrap"><div><h4 className="font-bold">Mapa de productividad por asesor</h4></div><span className="text-xs text-slate-500">{formato(filasMapa.length)} asesores</span></div>
      <div className="overflow-x-auto"><table className="w-full text-xs border-separate border-spacing-1 min-w-[790px]">
        <thead><tr><th className="text-left p-2">Asesor</th>{barrasMetricas.map(([k,n])=><th key={k} className="text-center p-2">{n}</th>)}</tr></thead>
        <tbody>{filasMapa.map(f=><Fragment key={f.id}>
          <tr><th className="text-left font-medium p-1"><span className="text-left">{f.nombre}<span className="block text-[10px] text-slate-500">{f.agencia} · {f.es_digital?'Digital':(f.tipo_asesor||'Piso / sin clasificar')}</span></span></th>
            {barrasMetricas.map(([k])=>{
              const v=valor(f,k);
              const max=Math.max(1,...filasMapa.map(x=>valor(x,k)));
              const intensidad=v?Math.min(.82,.10+.72*v/max):0;
              const puedeVerDetalle=(k==='entregas'||k==='vn_unidades'||k==='vu_unidades')&&v>0;
              const activo=puedeVerDetalle&&asesorActivo===String(f.id)&&metrica===k;
              const estilo={background:v?`rgba(22,119,255,${intensidad})`:'#f8fafc',color:intensidad>.52?'white':'#001E50'};
              return <td key={k} className="text-center">
                {puedeVerDetalle ? <button type="button" aria-expanded={activo} title={`${f.nombre}: ${formato(v)} · Ver ${k==='entregas'?'entregas realizadas':'vehículos vendidos'}`} onClick={()=>{if(activo){setAsesorActivo('');}else{setMetrica(k);setAsesorActivo(String(f.id));}}} className={`w-full rounded p-2 font-semibold hover:ring-2 hover:ring-blue-400 ${activo?'ring-2 ring-blue-500':''}`} style={estilo}>{formato(v)}</button>
                : <span title={`${f.nombre}: ${formato(v)}`} className="block w-full rounded p-2 font-semibold" style={estilo}>{v?formato(v):'—'}</span>}
              </td>;
            })}
          </tr>
          {asesorActivo===String(f.id)&&(metrica==='entregas'||metrica==='vn_unidades'||metrica==='vu_unidades')&&<tr><td colSpan={barrasMetricas.length+1} className="p-0 pb-2"><DetalleGraficoEnPagina key={`${f.id}:${metrica}`} fila={f} metrica={metrica} valor={valor} parametros={parametros}/></td></tr>}
        </Fragment>)}</tbody>
      </table></div>
      {!filasMapa.length&&<p className="text-sm text-slate-500">El backend no devolvió asesores para estos filtros.</p>}
    </section>
  </div>;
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
  const columnas=[['fecha','Fecha de facturación'],['fecha_compra','Fecha de compra'],['cliente','Cliente'],['modelo','Modelo'],['vin','VIN'],['dias_stock','Días en stock'],['serie','Serie'],['factura','Factura'],['condicion_pago','Condición de pago'],...(resultado?.finanzas_permitidas?[['importe','Importe de factura']]:[])];
  const anchos={fecha:10,fecha_compra:10,cliente:21,modelo:16,vin:19,dias_stock:10,serie:6,factura:7,condicion_pago:12,importe:13};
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
        <div className="rounded-lg border border-slate-200"><table className="w-full table-fixed text-left text-xs sm:text-sm"><colgroup>{columnas.map(([k])=><col key={k} style={{width:`${100*anchos[k]/columnas.reduce((n,[c])=>n+anchos[c],0)}%`}}/>)}</colgroup><thead className="bg-[#001E50] text-white"><tr>{columnas.map(([k,l])=><th key={k} scope="col" className="px-2 py-2 whitespace-normal break-words">{l}</th>)}</tr></thead><tbody>{resultado.registros.map((r,i)=><tr key={i} className="border-b border-slate-100 even:bg-slate-50">{columnas.map(([k])=><td key={k} className="px-2 py-2 whitespace-normal [overflow-wrap:anywhere]">{k==='dias_stock'?formatoDiasStock(r):k==='importe'?dinero(r[k]):(k==='fecha'||k==='fecha_compra')&&r[k]?String(r[k]).slice(0,10).split('-').reverse().join('/'):r[k]??'—'}</td>)}</tr>)}</tbody></table>{!resultado.registros.length&&<p className="p-4 text-sm text-slate-500">No hay operaciones para los filtros seleccionados.</p>}</div>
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

function AnalisisSalesforce({filas}) {
  const grupos=[
    {titulo:'Procesos y facturación',campos:['sf_procesos','sf_facturas','sf_entregas','sf_facturado']},
    {titulo:'Actividad comercial',campos:['sf_act_prospectos','sf_act_procesos']},
  ];
  const datosAsesores = k => Object.fromEntries(filas.filter(f=>Number(f[k])!==0).map(f=>[`${f.nombre} · ${f.agencia}`,f[k]]));
  return <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
    <h2 className="font-vw-head font-bold text-xl">Análisis Salesforce</h2>
    <CompararProspectos filas={filas}/>
    {grupos.map(g=><details key={g.titulo} className="group rounded-xl border border-slate-200">
      <summary className="cursor-pointer select-none p-4 font-semibold text-[#001E50] flex items-center justify-between">{g.titulo}<ChevronDown size={18} className="group-open:rotate-180 transition-transform"/></summary>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 px-3 pb-3">{CAMPOS_SF.filter(([k])=>g.campos.includes(k)).map(([k,l,t])=><Barras key={k} titulo={l} scroll datos={datosAsesores(k)} formatear={v=>formatoVN(v,t)}/>)}</div>
    </details>)}
    <details className="group rounded-xl border border-slate-200">
      <summary className="cursor-pointer select-none p-4 font-semibold text-[#001E50] flex items-center justify-between">Estados y etapas <ChevronDown size={18} className="group-open:rotate-180 transition-transform"/></summary>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 px-3 pb-3"><Barras titulo="Estados de prospectos SF" scroll datos={sumaCampos(filas,'sf_estados')}/><Barras titulo="Etapas comerciales SF" scroll datos={sumaCampos(filas,'sf_etapas')}/></div>
    </details>
  </section>;
}

function AnalisisVentas({filas,filasRanking,estadoVN,historialDisponible,parametros}) {
  const [linea,setLinea] = useState('nuevos');
  const disponibleNuevos = Boolean(estadoVN?.disponible);
  const disponibleUsados = Boolean(estadoVN?.usadosDisponible);
  const lineaActiva = linea === 'usados' && disponibleUsados ? 'usados' : disponibleNuevos ? 'nuevos' : 'usados';
  const unidadesNuevos = disponibleNuevos ? filas.reduce((s,f)=>s+Number(f.vn_unidades||0),0) : null;
  const unidadesUsados = disponibleUsados ? filas.reduce((s,f)=>s+Number(f.vu_unidades||0),0) : null;
  const ingresosNuevos = disponibleNuevos && estadoVN?.finanzas_permitidas ? filas.reduce((s,f)=>s+Number(f.vn_ingresos||0),0) : null;
  const ingresosUsados = disponibleUsados && estadoVN?.finanzas_permitidas ? filas.reduce((s,f)=>s+Number(f.vu_ingresos||0),0) : null;
  const ventas = [
    {id:'nuevos',titulo:'Autos nuevos',unidades:unidadesNuevos,ingresos:ingresosNuevos,habilitado:disponibleNuevos},
    {id:'usados',titulo:'Autos usados',unidades:unidadesUsados,ingresos:ingresosUsados,habilitado:disponibleUsados},
  ];
  const maxUnidades=Math.max(1,...ventas.map(v=>Number(v.unidades||0)));
  const claveUnidades=lineaActiva==='nuevos'?'vn_unidades':'vu_unidades';
  const claveIngresos=lineaActiva==='nuevos'?'vn_ingresos':'vu_ingresos';
  return <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 shadow-sm">
    <h2 className="font-vw-head font-bold text-xl">Análisis de ventas</h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {ventas.map(v=><button key={v.id} type="button" disabled={!v.habilitado} aria-pressed={lineaActiva===v.id}
        onClick={()=>setLinea(v.id)} className={`rounded-xl border p-4 text-left transition-colors ${lineaActiva===v.id?'border-blue-500 bg-blue-50':'border-slate-200 bg-white hover:bg-slate-50'} disabled:cursor-not-allowed disabled:opacity-60`}>
        <div className="flex justify-between gap-2 items-center"><span className="font-semibold text-[#001E50]">{v.titulo}</span><span className="text-2xl font-bold tabular-nums text-[#001E50]">{formato(v.unidades)}</span></div>
        <div className="mt-3 h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-blue-600" style={{width:`${100*Number(v.unidades||0)/maxUnidades}%`}}/></div>
        {estadoVN?.finanzas_permitidas&&<div className="mt-2 text-sm text-slate-700">Ingresos: <strong>{dinero(v.ingresos)}</strong></div>}
      </button>)}
    </div>
    {!historialDisponible&&<p role="status" className="text-sm text-amber-700">Historial de vendedores no disponible; se muestra únicamente actividad del periodo.</p>}
    {(disponibleNuevos||disponibleUsados)&&<RankingVentasCombinado
      key={lineaActiva}
      titulo={`Ventas por asesor · ${lineaActiva==='nuevos'?'Nuevos':'Usados'}`}
      filas={rankingVNFilas(filasRanking,claveUnidades,estadoVN)}
      campoUnidades={claveUnidades}
      campoIngresos={claveIngresos}
      mostrarIngresos={Boolean(estadoVN?.finanzas_permitidas)}
      parametros={parametros}
    />}
    {disponibleNuevos&&<details className="group rounded-xl border border-slate-200">
      <summary className="cursor-pointer select-none p-4 font-semibold text-[#001E50] flex items-center justify-between">Modelos y condiciones de pago · Nuevos <ChevronDown size={18} className="group-open:rotate-180 transition-transform"/></summary>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 px-3 pb-3"><ModelosAgrupados modelos={sumaCampos(filas,'vn_modelos')}/><Barras titulo="Condiciones de pago" scroll datos={sumaCampos(filas,'vn_formas_pago')} color="#059669"/></div>
    </details>}
  </section>;
}

// Conserva la identidad real (fila.id) de cada asesor para abrir sus facturas.
// Los asesores históricos siguen visibles en el ranking, pero solo se puede
// abrir un detalle cuando tienen operaciones en el periodo seleccionado.
function rankingVNFilas(filas,k,estado) {
  const usados=k.startsWith('vu_');
  const campo=usados?'historial_usados':'historial_nuevos';
  return filas.filter(f=>{
    if(Number(f[usados?'vu_unidades':'vn_unidades'])>0) return true;
    const negocios=String(f.business||'').split(' / ').map(normaliza);
    const propio=usados?'usados':'nuevos';
    const opuesto=usados?'nuevos':'usados';
    if(negocios.includes(opuesto)&&!negocios.includes(propio)) return false;
    return f[campo]===true&&!f.sin_asignar;
  }).map(f=>({fila:f,valor:valorVN(f,k,estado)}))
    .filter(item=>item.valor!=null)
    .sort((a,b)=>Number(b.valor)-Number(a.valor)||String(a.fila.nombre).localeCompare(String(b.fila.nombre),'es'));
}

// Unifica los rankings de unidades e ingresos en una sola visualización por asesor.
// Se apilan participaciones relativas en sus respectivos totales; nunca pesos y unidades directamente.
function RankingVentasCombinado({titulo,filas,campoUnidades,campoIngresos,mostrarIngresos,parametros}) {
  const [abierto,setAbierto]=useState(null);
  const totalUnidades=Math.max(1,filas.reduce((s,{fila})=>s+Math.max(0,Number(fila[campoUnidades])||0),0));
  const totalIngresos=Math.max(1,filas.reduce((s,{fila})=>s+Math.max(0,Number(fila[campoIngresos])||0),0));
  const maxParticipacion=Math.max(0.000001,...filas.map(({fila})=>
    Math.max(0,Number(fila[campoUnidades])||0)/totalUnidades+
    (mostrarIngresos?Math.max(0,Number(fila[campoIngresos])||0)/totalIngresos:0)
  ));
  return <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="font-bold text-[#001E50]">{titulo}</h3>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <span><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#001E50] mr-1"/>Unidades</span>
        {mostrarIngresos&&<span><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#0891b2] mr-1"/>Ingresos</span>}
      </div>
    </div>
    <div className="max-h-[520px] overflow-y-auto overscroll-contain pr-2 space-y-2">
      {filas.map(({fila})=>{
        const unidades=Number(fila[campoUnidades])||0;
        const ingresos=Number(fila[campoIngresos])||0;
        const disponible=unidades>0&&Boolean(fila.id);
        const seleccionado=abierto===fila.id;
        return <div key={fila.id||`${fila.nombre}:${fila.agencia}`} className="min-w-0 rounded-lg border border-slate-100 p-2">
          <button type="button" disabled={!disponible} aria-expanded={disponible?seleccionado:undefined}
            onClick={()=>setAbierto(prev=>prev===fila.id?null:fila.id)}
            className={`w-full min-w-0 rounded-md text-left transition-colors ${disponible?'cursor-pointer hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500':'cursor-default'} ${seleccionado?'bg-blue-50':''}`}>
            <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
              <span className="min-w-0 font-medium text-[#001E50]">{fila.nombre} · {fila.agencia}</span>
              <span className="flex shrink-0 items-center gap-3 tabular-nums">
                <strong title="Unidades vendidas" className="text-[#001E50]">{formato(unidades)} uds.</strong>
                {mostrarIngresos&&<strong title="Ingresos netos" className="text-[#0891b2]">{dinero(ingresos)}</strong>}
                {disponible&&(seleccionado?<ChevronDown size={16}/>:<ChevronRight size={16}/>)}
              </span>
            </span>
            <span className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
              title={mostrarIngresos?'La barra apila la participación del asesor en unidades y en ingresos, cada una respecto de su total.':'Participación del asesor en las unidades vendidas.'}>
              <span className="h-full bg-[#001E50] transition-all" style={{width:`${100*(Math.max(0,unidades)/totalUnidades)/maxParticipacion}%`}}/>
              {mostrarIngresos&&<span className="h-full bg-[#0891b2] transition-all" style={{width:`${100*(Math.max(0,ingresos)/totalIngresos)/maxParticipacion}%`}}/>}
            </span>
          </button>
          {seleccionado&&disponible&&<div className="mt-2 rounded-lg border border-blue-200 bg-white p-2">
            <DetalleGraficoEnPagina key={`${fila.id}:${campoUnidades}`} fila={fila} metrica={campoUnidades} valor={f=>Number(f[campoUnidades])||0} parametros={parametros}/>
          </div>}
        </div>;
      })}
      {!filas.length&&<p className="text-sm text-slate-600">Sin ventas en el periodo.</p>}
    </div>
  </section>;
}

function RankingVentasInteractivo({titulo,filas,color,metrica,campoUnidades,parametros,formatear=formato}) {
  const [abierto,setAbierto]=useState(null);
  const max=Math.max(1,...filas.map(x=>Math.abs(Number(x.valor)||0)));
  return <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
    <h3 className="font-bold">{titulo}</h3>
    <div className="h-[420px] overflow-y-auto overscroll-contain pr-2 space-y-3">
      {filas.map(({fila,valor})=>{
        const cantidad=Number(fila[campoUnidades])||0;
        const disponible=cantidad>0&&Boolean(fila.id);
        const seleccionado=abierto===fila.id;
        return <div key={fila.id||`${fila.nombre}:${fila.agencia}`} className="min-w-0">
          <button type="button" disabled={!disponible} aria-expanded={disponible?seleccionado:undefined}
            onClick={()=>setAbierto(prev=>prev===fila.id?null:fila.id)}
            title={disponible?'Ver los vehículos y las facturas de este asesor':undefined}
            className={`w-full rounded-md text-left transition-colors ${disponible?'cursor-pointer hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500':'cursor-default'} ${seleccionado?'bg-blue-50':''}`}>
            <span className="flex items-center justify-between gap-2 text-base">
              <span className="min-w-0 break-words">{fila.nombre} · {fila.agencia}</span>
              <span className="flex shrink-0 items-center gap-1"><strong>{formatear(valor)}</strong>{disponible&&(seleccionado?<ChevronDown size={15}/>:<ChevronRight size={15}/>)}</span>
            </span>
            <span className="mt-1 block h-2 rounded-full bg-slate-100 overflow-hidden"><span className="block h-full rounded-full" style={{width:`${100*Math.abs(Number(valor))/max}%`,backgroundColor:color}}/></span>
          </button>
          {seleccionado&&disponible&&<div className="mt-2 rounded-lg border border-blue-200 bg-white p-2">
            <DetalleGraficoEnPagina key={`${fila.id}:${metrica}`} fila={fila} metrica={metrica} valor={f=>Number(f[campoUnidades])||0} parametros={parametros}/>
          </div>}
        </div>;
      })}
      {!filas.length&&<p className="text-sm text-slate-600">Sin registros asociados.</p>}
    </div>
  </section>;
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
    
  </section>;
}

function Barras({titulo, datos, color='#1677FF',formatear=formato,sinDatos='Sin registros asociados.',scroll=false,compacto=false}) {
  const filas=Object.entries(datos || {}).filter(([,v])=>v!=null&&(!compacto||Number(v)!==0)).sort((a,b)=>Number(b[1])-Number(a[1]));
  const max=Math.max(1,...filas.map(([,v])=>Math.abs(Number(v))));
  return <section className="rounded-xl border border-slate-200 bg-white p-4 min-w-0 space-y-3"><h3 className="font-bold">{titulo}</h3><div className={scroll?'h-[420px] overflow-y-auto overscroll-contain pr-2 space-y-3':'max-h-[420px] overflow-y-auto overscroll-contain pr-2 space-y-3'}>{filas.map(([k,v])=><div key={k}><div className="flex justify-between gap-2 text-base"><span className="break-words min-w-0">{k}</span><strong>{formatear(v)}</strong></div><div className="h-2 rounded-full bg-slate-100 mt-1 overflow-hidden"><div className="h-full rounded-full" style={{width:`${100*Math.abs(Number(v))/max}%`,backgroundColor:Number(v)<0?'#b91c1c':color}}/></div></div>)}{!filas.length&&<p className="text-sm text-slate-600">{sinDatos}</p>}</div></section>;
}

// Agrupa las versiones vendidas por familia sin alterar los conteos del backend.
// La versión exacta se conserva y puede consultarse abriendo la familia.
const FAMILIAS_VW = [
  'TERAMONT', 'TRANSPORTER', 'AMAROK', 'SAVEIRO', 'VIRTUS', 'TIGUAN',
  'JETTA', 'POLO', 'TAOS', 'GOLF', 'CADDY', 'T-CROSS', 'T-ROC',
  'NIVUS', 'VENTO', 'PASSAT', 'TOUAREG', 'ID.4', 'ID. BUZZ',
];
function familiaVehiculo(modelo) {
  const texto = String(modelo || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toUpperCase().replace(/[^A-Z0-9. -]+/g,' ').replace(/\s+/g,' ').trim();
  for (const familia of FAMILIAS_VW) {
    const patron = familia.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    // Reconoce «POLO TRACK», «NUEVO POLO», «NUEVOJETTA» y evita coincidir con partes de otros nombres.
    if (new RegExp(`(^|[^A-Z])(?:NUEVO\\s*)?${patron}(?=$|[^A-Z])`).test(texto)) return familia === 'ID. BUZZ' ? 'ID. Buzz' : familia;
  }
  return texto || 'Sin modelo';
}
function ModelosAgrupados({modelos}) {
  const [familiaAbierta,setFamiliaAbierta] = useState(null);
  const grupos = useMemo(() => {
    const mapa = new Map();
    for (const [modelo,cantidad] of Object.entries(modelos || {})) {
      const n = Number(cantidad) || 0;
      if (n <= 0) continue;
      const familia = familiaVehiculo(modelo);
      if (!mapa.has(familia)) mapa.set(familia,{familia,total:0,versiones:[]});
      const grupo = mapa.get(familia);
      grupo.total += n;
      grupo.versiones.push({nombre:modelo,cantidad:n});
    }
    return [...mapa.values()].map(g=>({...g,versiones:g.versiones.sort((a,b)=>b.cantidad-a.cantidad||a.nombre.localeCompare(b.nombre,'es'))}))
      .sort((a,b)=>b.total-a.total||a.familia.localeCompare(b.familia,'es'));
  },[modelos]);
  const max = Math.max(1,...grupos.map(g=>g.total));
  return <section className="rounded-xl border border-slate-200 bg-white p-4 min-w-0 space-y-3">
    <h3 className="font-bold">Modelos / familias vendidos</h3>
    
    <div className="h-[420px] overflow-y-auto overscroll-contain pr-2 space-y-2">
      {grupos.map(grupo=>{
        const abierto=familiaAbierta===grupo.familia;
        return <div key={grupo.familia} className={`rounded-lg ${abierto?'border border-blue-200 bg-blue-50/40':'border border-transparent'}`}>
          <button type="button" aria-expanded={abierto} aria-label={`${grupo.familia}: ${formato(grupo.total)} unidades. ${abierto?'Ocultar':'Ver'} versiones`} onClick={()=>setFamiliaAbierta(abierto?null:grupo.familia)} className="w-full rounded-lg p-1.5 text-left hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
            <span className="flex items-center justify-between gap-3 text-base">
              <span className="flex items-center gap-2 min-w-0"><ChevronRight size={16} aria-hidden="true" className={`shrink-0 transition-transform ${abierto?'rotate-90':''}`}/><span className="break-words">{grupo.familia}</span></span>
              <strong className="tabular-nums shrink-0">{formato(grupo.total)}</strong>
            </span>
            <span className="block ml-6 mt-1 h-2 rounded-full bg-slate-100 overflow-hidden"><span className="block h-full rounded-full bg-blue-600" style={{width:`${100*grupo.total/max}%`}}/></span>
          </button>
          {abierto && <div className="ml-6 mr-2 mb-2 mt-1 space-y-2 rounded-md bg-white border border-blue-100 p-3">
            <p className="text-xs font-semibold text-[#001E50]">Versiones de {grupo.familia} · {formato(grupo.total)} unidades</p>
            {grupo.versiones.map(version=><div key={version.nombre}>
              <div className="flex justify-between gap-2 text-sm"><span className="break-words">{version.nombre}</span><strong className="tabular-nums">{formato(version.cantidad)}</strong></div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-sky-400" style={{width:`${100*version.cantidad/grupo.total}%`}}/></div>
            </div>)}
          </div>}
        </div>;
      })}
      {!grupos.length && <p className="text-sm text-slate-600">Sin registros asociados.</p>}
    </div>
  </section>;
}

function Progreso({label,num,den,color}) {
  const pct=den>0 && num!=null ? 100*num/den : null;
  return <div><div className="flex justify-between gap-2 text-base"><span>{label}</span><strong>{pct==null?'—':`${pct.toFixed(1)}%`}</strong></div><div className="h-2.5 bg-slate-100 rounded-full mt-2 overflow-hidden"><div className="h-full rounded-full" style={{width:`${Math.max(0,Math.min(100,pct||0))}%`,backgroundColor:color}}/></div><p className="text-sm text-slate-600 mt-1">{pct==null?'Sin base para calcular':`${formato(num)} de ${formato(den)}`}</p></div>;
}

function TarjetasSF({fila,estado,campos=CAMPOS_SF,compacto=false}) {
  return <div className={`grid grid-cols-2 ${compacto?'sm:grid-cols-3 xl:grid-cols-6':'md:grid-cols-3 xl:grid-cols-5'} gap-2`}>{campos.map(([k,l,t],i)=><div key={k} className={`rounded-lg border border-slate-200 min-w-0 ${compacto?'px-2.5 py-2':'p-3'}`} style={{borderLeft:`3px solid ${COLORES[i%4]}`}}><p className={`${compacto?'text-xs leading-snug':'text-sm'} text-slate-600`}>{l}</p><strong className={`block break-words tabular-nums ${compacto?'mt-1 text-base':'text-lg'}`} style={{color:COLORES[i%4]}}>{formatoVN(valorSF(fila,k,estado),t)}</strong></div>)}</div>;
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
    <section className="rounded-xl border border-slate-200 p-4 space-y-3"><div><h3 className="font-bold">Indicadores del periodo</h3></div><div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-4">{indicadores.map(([label,num,den,color])=><Progreso key={label} label={label} num={num} den={den} color={color}/>)}</div></section>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{[
      ['Asistencia a citas',asesor.citas_asistidas,asesor.citas],['Pruebas realizadas',asesor.pruebas_realizadas,asesor.pruebas],['Entregas realizadas',asesor.entregas,asesor.entregas_programadas]
    ].map(([l,n,d],i)=><div key={l} className="rounded-xl border border-slate-200 p-3 text-center min-w-0"><h3 className="text-base font-bold">{l}</h3><div className="relative mx-auto w-24 h-24 mt-3"><div className="absolute inset-0 rounded-full" style={{background:`conic-gradient(${COLORES[i%4]} ${d?Math.min(100,100*n/d):0}%, #e2e8f0 0)`}}/><div className="absolute inset-2.5 rounded-full bg-white flex items-center justify-center text-lg font-bold">{d?`${(100*n/d).toFixed(1)}%`:'—'}</div></div><p className="text-sm text-slate-600 mt-2">{formato(n)} de {formato(d)}</p></div>)}</div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start"><Barras compacto titulo="Estados de prospectos digitales" datos={asesor.estados_prospectos} color="#2563eb"/><Barras compacto titulo="Forma de pago" datos={asesor.formas_pago} color="#0891b2"/><Barras compacto titulo="Buró de crédito" datos={asesor.estados_buro} color="#059669"/></div>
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
      })}<FilasComparativoExtra anterior={anterior} actual={actual}/></tbody></table></div>
    </>}
  </section>;
}
