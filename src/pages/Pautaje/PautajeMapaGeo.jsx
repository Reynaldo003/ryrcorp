import { useEffect, useId, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, Crosshair, Search, Plus, X, LocateFixed, AlertTriangle, CheckCircle2 } from "lucide-react";
import { http } from "../../lib/apiClient";
import { FiltrosGeo, RadioCiudad, CampoRadio, clavePin, coordenadasValidas, radioValido } from "./PautajeSegmentacion";

const TILE = import.meta.env.VITE_PAUTAJE_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATRIB = import.meta.env.VITE_PAUTAJE_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const idZona = item => item.type + ":" + item.key;
const centroValido = item => coordenadasValidas(item.latitude,item.longitude) && Math.abs(Number(item.latitude)) <= 85.0511;
const metros = item => item.distance_unit && radioValido(item.radius,item.distance_unit) ? Number(item.radius)*(item.distance_unit==="mile"?1609.344:1000) : 0;
const nombre = item => item.name || item.key;
const detalle = item => [item.region,item.country_name].filter(Boolean).join(" · ");
const esMarcador = item=>item.type==="custom";

function Mapa({zonas,borrador,colocar,permitido,onPick,enfoque,centrar}) {
  const nodo=useRef(null), mapa=useRef(null), capas=useRef(null), estado=useRef({});
  const [fallo,setFallo]=useState(false),[intento,setIntento]=useState(0);
  estado.current={colocar,permitido,onPick};
  useEffect(()=>{
    if (!nodo.current) return;
    let m;
    try {
      m=L.map(nodo.current,{scrollWheelZoom:false,zoomControl:true,worldCopyJump:true, maxZoom:19}).setView([19.5,-96.7],7);
      mapa.current=m; capas.current=L.layerGroup().addTo(m);
      L.tileLayer(TILE,{attribution:ATRIB,maxZoom:19,noWrap:true,updateWhenIdle:true})
        .on("tileerror",()=>setFallo(true)).on("tileload",()=>setFallo(false)).addTo(m);
      m.on("click", e=>{const s=estado.current;if(s.colocar&&s.permitido)s.onPick(e.latlng.lat,e.latlng.lng);});
      const ro=typeof ResizeObserver!=="undefined" ? new ResizeObserver(()=>m.invalidateSize()) : null;
      ro?.observe(nodo.current);
      return ()=>{ro?.disconnect();m.remove();mapa.current=null;capas.current=null;};
    } catch { setFallo(true);m?.remove();mapa.current=null;capas.current=null; }
  },[intento]);
  useEffect(()=>{
    if (!mapa.current || !capas.current) return;
    const grupo=capas.current;grupo.clearLayers();
    const pintar=(item,preview=false)=>{
      if(!centroValido(item))return;
      const latlng=[Number(item.latitude),Number(item.longitude)], color=preview?"#d97706":"#3455a2";
      const radius=metros(item);
      if(radius>0)L.circle(latlng,{radius,color,weight:2,fillColor:color,fillOpacity:0.13,dashArray:preview?"6 5":undefined,interactive:false}).addTo(grupo);
      L.circleMarker(latlng,{radius:6,color:"#fff",weight:2,fillColor:color,fillOpacity:1,interactive:false}).addTo(grupo);
    };
    zonas.forEach(z=>pintar(z));if(borrador)pintar(borrador,true);
  },[zonas,borrador,intento]);
  useEffect(()=>{
    const m=mapa.current;if(!m||!enfoque||!centroValido(enfoque))return;
    const p=[Number(enfoque.latitude),Number(enfoque.longitude)];
    if(metros(enfoque)>0)m.fitBounds(L.latLng(p).toBounds(metros(enfoque)*2),{padding:[25,25],maxZoom:12});
    else m.setView(p,10);
  },[enfoque,intento]);
  useEffect(()=>{
    const m=mapa.current;if(!m||!centrar)return;
    const bounds=L.latLngBounds([]);
    for(const z of [...zonas,...(borrador?[borrador]:[])].filter(centroValido)){
      const p=[Number(z.latitude),Number(z.longitude)];
      if(metros(z)>0)bounds.extend(L.latLng(p).toBounds(metros(z)*2));
      else bounds.extend(p);
    }
    if(bounds.isValid())m.fitBounds(bounds,{padding:[25,25],maxZoom:12});
  // Solo al pulsar encuadrar: evitar resetear el zoom al editar radios.
  },[centrar,intento]);
  return <div className="relative rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
    <div ref={nodo} aria-label="Mapa de segmentación geográfica" style={{height:330,zIndex:0,cursor:colocar&&permitido?"crosshair":undefined}}/>
    {fallo&&<div role="status" className="absolute top-2 right-2 max-w-[75%] rounded-lg bg-amber-50 border border-amber-200 px-2 py-1 text-xs text-amber-900" style={{zIndex:400}}>No se cargaron todas las teselas. <button type="button" className="underline" onClick={()=>{setFallo(false);setIntento(x=>x+1);}}>Reintentar</button></div>}
  </div>;
}

export default function SelectorGeo({cuenta,zonas,agregar,quitar,cambiarRadio,permitido=true,onPendiente}) {
  const idBusqueda=useId();
  const [q,setQ]=useState(""),[pais,setPais]=useState("MX"),[estado,setEstado]=useState("");
  const [filas,setFilas]=useState([]),[busy,setBusy]=useState(false),[aviso,setAviso]=useState("");
  const [borrador,setBorrador]=useState(null),[colocar,setColocar]=useState(false),[radio,setRadio]=useState("20");
  const [enfoque,setEnfoque]=useState(zonas.find(centroValido)||null),[centrar,setCentrar]=useState(zonas.some(centroValido)?1:0);
  const secuencia=useRef(0),activo=useRef(true),previewRef=useRef(null),buscadorRef=useRef(null);
  const [resolviendo,setResolviendo]=useState(false),[agregado,setAgregado]=useState("");
  const pendiente=Boolean(borrador||resolviendo);
  const pendienteRef=useRef(pendiente);pendienteRef.current=pendiente;
  useEffect(()=>{onPendiente?.(pendiente);},[pendiente,onPendiente]);
  useEffect(()=>()=>onPendiente?.(false),[onPendiente]);
  useEffect(()=>{if(borrador)previewRef.current?.scrollIntoView({block:"nearest"});},[borrador]);
  useEffect(()=>{activo.current=true;return()=>{activo.current=false;secuencia.current++;};},[]);
  function actualizar(setter,valor){if(pendienteRef.current)return;secuencia.current++;setBusy(false);setFilas([]);setAviso("");setAgregado("");setter(valor);}
  const [fuente,setFuente]=useState("INEGI");
  async function buscar(externo=false){
    if(pendienteRef.current||q.trim().length<3||!cuenta)return;
    const n=++secuencia.current;setBusy(true);setAviso("");setFilas([]);
    setFuente(externo?"OpenStreetMap":"INEGI");
    try{
      const url="/pautaje/api/cuentas/"+cuenta+"/segmentacion/buscar/?"+new URLSearchParams({tipo:externo?"mapa":"mapa_catalogo",q:q.trim(),pais,estado});
      const data=await http(url);
      if(!Array.isArray(data?.resultados))throw new Error();
      if(activo.current&&n===secuencia.current){setFilas(data.resultados);if(!data.resultados.length)setAviso("Sin coincidencias.");}
    }catch{if(activo.current&&n===secuencia.current)setAviso("No se pudo realizar la búsqueda.");}
    finally{if(activo.current&&n===secuencia.current)setBusy(false);}
  }
  useEffect(()=>{
    if(!permitido||pais!=="MX"||q.trim().length<3||!cuenta)return;
    const t=setTimeout(()=>buscar(),700);
    return ()=>{clearTimeout(t);secuencia.current++;};
  },[q,pais,estado,cuenta,permitido]);
  async function elegirResultado(x){
    if(!permitido||pendienteRef.current)return;
    const etiqueta=[x.name,x.municipality,x.region,x.source==="INEGI"?"México":null].filter(Boolean).join(", ");
    if(centroValido(x)){elegir(x.latitude,x.longitude,etiqueta);setFilas([]);return;}
    const n=++secuencia.current;pendienteRef.current=true;setBusy(true);setResolviendo(true);setAviso("");
    try{
      const url="/pautaje/api/cuentas/"+cuenta+"/segmentacion/buscar/?"+new URLSearchParams({tipo:"mapa_centro",q:x.id});
      const centro=await http(url);
      if(!centroValido(centro))throw new Error();
      if(activo.current&&n===secuencia.current){elegir(centro.latitude,centro.longitude,etiqueta);setFilas([]);}
    }catch{if(activo.current&&n===secuencia.current)setAviso("Centro no disponible. Coloca un marcador en el mapa.");}
    finally{if(activo.current&&n===secuencia.current){pendienteRef.current=false;setBusy(false);setResolviendo(false);}}
  }
  function elegir(lat,lon,label,pan=true){
    if(!permitido)return;
    const key=clavePin(lat,lon),[latitude,longitude]=key.split(",").map(Number);
    if(!centroValido({latitude,longitude}))return;
    const punto={type:"custom",key,name:label||"Marcador "+key,latitude,longitude,distance_unit:"kilometer"};
    pendienteRef.current=true;secuencia.current++;setBusy(false);setResolviendo(false);setFilas([]);setAviso("");setAgregado("");
    setColocar(false);setBorrador(punto);
    if(pan)setEnfoque({...punto,radius:radio});
  }
  const preview=borrador?{...borrador,radius:radio}:null;
  const repetido=preview&&zonas.some(z=>idZona(z)===idZona(preview));
  const desconocidas=zonas.filter(z=>!centroValido(z)).length;
  const addPin=()=>{
    if(!permitido||!preview||repetido||!radioValido(radio,"kilometer"))return;
    agregar({...preview,radius:Number(radio)});
    setAgregado(preview.name+" · "+radio+" km");setBorrador(null);setColocar(false);setFilas([]);setQ("");setCentrar(n=>n+1);
    requestAnimationFrame(()=>buscadorRef.current?.focus({preventScroll:true}));
  };
  const descartar=()=>{
    secuencia.current++;setBusy(false);setResolviendo(false);setBorrador(null);setColocar(false);setFilas([]);setQ("");setAviso("");
    if(zonas.some(centroValido))setCentrar(n=>n+1);
    requestAnimationFrame(()=>buscadorRef.current?.focus({preventScroll:true}));
  };
  return <section className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-base font-bold text-[#131E5C]"><MapPin className="h-5 w-5"/> Zonas geográficas{permitido&&<span className="text-rose-600" aria-label="obligatorio">*</span>}</h3>
      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#131E5C]">{zonas.length} {zonas.length===1?"zona agregada":"zonas agregadas"}</span>
    </div>
    {permitido&&<fieldset disabled={pendiente} className="min-w-0 space-y-2 disabled:opacity-60">
      <div className="grid gap-2 lg:grid-cols-2 lg:items-end">
        <div className="min-w-0">
          <label htmlFor={idBusqueda} className="mb-1 block text-xs font-medium text-slate-600">Municipio o localidad</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/>
            <input id={idBusqueda} ref={buscadorRef} type="search" value={q} onChange={e=>actualizar(setQ,e.target.value)} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}} autoComplete="off" placeholder="Ej. Poza Rica" className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]"/>
          </div>
        </div>
        <FiltrosGeo compacto pais={pais} estado={estado} cambiarPais={v=>actualizar(setPais,v)} cambiarEstado={v=>actualizar(setEstado,v)}/>
      </div>
      {busy&&!resolviendo&&<p role="status" className="text-xs text-slate-500">Buscando…</p>}
      {aviso&&<p role="status" className="text-xs text-amber-800">{aviso}</p>}
      {filas.length>0&&!pendiente&&<div className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
        {filas.map(x=><button key={x.id||x.latitude+","+x.longitude} type="button" disabled={!permitido||busy} onClick={()=>elegirResultado(x)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-blue-50 disabled:opacity-50"><MapPin className="h-4 w-4 shrink-0 text-[#131E5C]"/><span className="min-w-0 flex-1"><span className="block font-semibold text-slate-800">{x.name}</span>{x.kind&&<span className="block text-xs text-slate-500">{[x.kind,x.municipality,x.region,"México"].filter(Boolean).join(" · ")}</span>}</span><span className="shrink-0 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#131E5C]">Seleccionar</span></button>)}
        <div className="px-3 py-1 text-[11px] text-slate-500">Fuente: {fuente==="INEGI"?"INEGI":"© OpenStreetMap"}</div>
      </div>}
      {q.trim().length>=3&&!busy&&!pendiente&&(pais!=="MX"||aviso)&&<button type="button" onClick={()=>buscar(true)} className="text-xs font-semibold text-blue-800 underline">Buscar en el mapa</button>}
    </fieldset>}
    {resolviendo&&<div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-[#131E5C]"><span>Ubicando el centro del lugar…</span><button type="button" onClick={descartar} className="font-semibold underline">Cancelar</button></div>}
    {agregado&&!preview&&<div role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900"><CheckCircle2 className="h-4 w-4 shrink-0"/><span><strong>Zona agregada:</strong> {agregado}</span></div>}
    {preview&&<div ref={previewRef} className="space-y-2.5 rounded-xl border border-amber-400 bg-amber-50 p-3">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-amber-100 p-2 text-amber-800"><MapPin className="h-5 w-5"/></span><div className="min-w-0 flex-1"><div className="text-xs font-bold uppercase tracking-wide text-amber-800">Pendiente de agregar</div><div className="text-base font-bold break-words text-[#131E5C]">{preview.name}</div></div></div>
      <div className="flex flex-wrap items-end gap-3"><div className="w-36"><div className="mb-1 text-xs font-medium text-slate-700">Radio de cobertura</div><CampoRadio value={radio} onChange={setRadio} disabled={!permitido}/></div>
        <div className="flex flex-wrap gap-1.5">{[10,20,30,35,50].map(r=><button type="button" aria-pressed={Number(radio)===r} key={r} onClick={()=>setRadio(String(r))} className={"rounded-lg border px-3 py-2 text-xs font-semibold "+(Number(radio)===r?"border-[#131E5C] bg-[#131E5C] text-white":"border-slate-300 bg-white text-slate-700 hover:bg-blue-50")}>{r} km</button>)}</div>
      </div>
      {!radioValido(radio,"kilometer")&&<p role="alert" className="text-xs text-rose-700">Radio inválido.</p>}
      {repetido&&<p role="alert" className="text-xs font-medium text-amber-900">Esta zona ya está agregada.</p>}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <button type="button" disabled={!permitido||repetido||!radioValido(radio,"kilometer")} onClick={addPin} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#131E5C] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#25367e] disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-5 w-5"/>Agregar zona</button>
        <button type="button" onClick={descartar} className="rounded-lg border border-amber-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-amber-100">Descartar</button>
      </div>
    </div>}
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {permitido&&<button type="button" aria-pressed={colocar} disabled={pendiente} onClick={()=>setColocar(v=>!v)} className={"flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 "+(colocar?"border-amber-300 bg-amber-50 text-amber-900":"border-slate-300 text-[#131E5C]")}><Crosshair className="h-4 w-4"/>{colocar?"Haz clic en el mapa":"Colocar marcador"}</button>}
        <button type="button" disabled={!preview&&!zonas.some(centroValido)} onClick={()=>setCentrar(n=>n+1)} className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#131E5C] disabled:opacity-40"><LocateFixed className="h-4 w-4"/>Encuadrar cobertura</button>
      </div>
      <Mapa zonas={zonas} borrador={preview} colocar={colocar} permitido={permitido&&!pendiente} onPick={(lat,lon)=>{if(!pendienteRef.current)elegir(lat,lon,"",false);}} enfoque={enfoque} centrar={centrar}/>
      <div className="flex flex-wrap gap-3 text-[11px] text-slate-500"><span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-blue-700"/>Zona agregada</span>{preview&&<span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-500"/>Pendiente de agregar</span>}{desconocidas>0&&<span>{desconocidas} sin centro confirmado (no se dibujan)</span>}</div>
    </div>
    <div className="border-t border-slate-100 pt-3">
      <h4 className="text-sm font-bold text-slate-800">Zonas agregadas</h4>
      {!zonas.length&&<div className="mt-2 rounded-xl border border-dashed p-4 text-center text-sm text-slate-500">Sin zonas agregadas.</div>}
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {zonas.map(z=><div key={idZona(z)} className="min-w-0 rounded-xl border border-blue-100 bg-blue-50/50 p-3 space-y-2">
          <div className="flex items-start gap-2"><MapPin className="h-4 w-4 shrink-0 mt-0.5 text-[#131E5C]"/><div className="min-w-0 flex-1"><div className="text-sm font-semibold break-words text-[#131E5C]">{nombre(z)}</div>{!esMarcador(z)&&detalle(z)&&<div className="text-xs text-slate-500">{detalle(z)}</div>}</div>
            <button type="button" disabled={!permitido} onClick={()=>{quitar(z);setAgregado("");}} aria-label={"Quitar "+nombre(z)} className="rounded-full p-1 disabled:opacity-40 hover:bg-blue-100"><X className="h-4 w-4"/></button></div>
          <div className="flex flex-wrap items-end justify-between gap-2">
            {["city","custom"].includes(z.type)&&<RadioCiudad obligatorio={esMarcador(z)} disabled={!permitido} unidad={z.distance_unit||""} radio={z.radius??""} onChange={(u,r)=>{cambiarRadio(z,u,r);setAgregado("");}}/>}
            {centroValido(z)?<button type="button" onClick={()=>setEnfoque({...z})} className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100"><LocateFixed className="h-3.5 w-3.5"/>Ver en mapa</button>:<span className="flex items-center gap-1 text-xs text-amber-800"><AlertTriangle className="h-3 w-3"/>Sin centro confirmado</span>}
          </div>
        </div>)}
      </div>
    </div>
  </section>;
}
