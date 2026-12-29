import SelectorGeo from "./PautajeMapaGeo";
import { EdadSeleccion, RadioCiudad, separarZona, tokenZona, zonaValida, normalizarZona, useBusquedaSegmentacion, FiltrosGeo, EnlaceMapa } from "./PautajeSegmentacion";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, LayoutList, LockKeyhole, Pencil, RefreshCw, Settings, Search, MapPin, Users, X } from "lucide-react";
import { http } from "../../lib/apiClient";

const nombres = {
  intereses:"Intereses", zonas:"Zonas", creativo:"Creativo", genero:"Género", ubicaciones:"Ubicaciones de entrega",
  texto:"Texto principal", titulo:"Título", descripcion:"Descripción", medio:"Archivo multimedia",
  name: "Nombre", daily_budget: "Presupuesto diario (MXN)", lifetime_budget: "Presupuesto total (MXN)",
  start_time: "Inicio", end_time: "Cierre", age_min: "Edad mínima", age_max: "Edad máxima",
};
const GENEROS = {all:"Todos", male:"Hombres", female:"Mujeres"};
const REDES_ENTREGA = [
  {nombre:"Facebook", opciones:[["facebook:feed","Feed"],["facebook:story","Stories"],["facebook:facebook_reels","Reels"]]},
  {nombre:"Instagram", opciones:[["instagram:stream","Feed"],["instagram:story","Stories"],["instagram:reels","Reels"]]},
];
const POSICIONES_ENTREGA = Object.fromEntries(REDES_ENTREGA.flatMap(r=>r.opciones.map(([id,label])=>[id,r.nombre+" · "+label])));
function errorEntrega(ids) {
  if (!Array.isArray(ids) || new Set(ids).size!==ids.length ||
      ids.some(id=>!["auto","manual","device:mobile"].includes(id) && !Object.prototype.hasOwnProperty.call(POSICIONES_ENTREGA,id))) return "Ubicaciones inválidas.";
  const posiciones=ids.filter(id=>Object.prototype.hasOwnProperty.call(POSICIONES_ENTREGA,id));
  if (ids.includes("auto")===ids.includes("manual") || ids.includes("manual")!==Boolean(posiciones.length))
    return "Selecciona al menos una ubicación manual o vuelve a Automáticas.";
  if (ids.includes("facebook:story") && !ids.includes("facebook:feed") && !ids.includes("instagram:story"))
    return "Para Facebook Stories agrega Feed de Facebook o Stories de Instagram.";
  if (ids.includes("facebook:story") && !ids.includes("device:mobile"))
    return "Para Facebook Stories selecciona Solo dispositivos móviles.";
  return "";
}
function resumenEntrega(ids) {
  if (!Array.isArray(ids)) return "Sin confirmar";
  return [ids.includes("auto") ? "Automáticas (Meta elige)" : "Manuales",
    ...ids.filter(id=>POSICIONES_ENTREGA[id]).map(id=>POSICIONES_ENTREGA[id]),
    ids.includes("device:mobile") ? "Solo dispositivos móviles" : "Sin restricción explícita de dispositivo"].join(" · ");
}
function EditorEntrega({valor, cambiar, permitido}) {
  const manual=valor.includes("manual");
  const error=errorEntrega(valor);
  const cambiarModo=modo=>cambiar([modo,...(valor.includes("device:mobile")?["device:mobile"]:[])].sort());
  const alternar=id=>cambiar((valor.includes(id)?valor.filter(x=>x!==id):[...valor,id]).sort());
  const botonModo=activo=>"rounded-lg px-4 py-2 text-sm font-medium "+(activo?"bg-[#131E5C] text-white":"text-slate-600 hover:bg-slate-200");
  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
    <h3 className="flex items-center gap-2 font-semibold text-[#131E5C]"><LayoutList className="h-5 w-5"/> Ubicaciones de entrega</h3>
    <div className="flex w-fit flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Modo de ubicaciones">
      <button type="button" disabled={!permitido} aria-pressed={!manual} className={botonModo(!manual)} onClick={()=>{if(manual)cambiarModo("auto");}}>Automáticas</button>
      <button type="button" disabled={!permitido} aria-pressed={manual} className={botonModo(manual)} onClick={()=>{if(!manual)cambiarModo("manual");}}>Manuales</button>
    </div>
    {manual ? <div className="grid gap-3 sm:grid-cols-2">{REDES_ENTREGA.map(red=><div key={red.nombre} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <h4 className="font-medium text-[#131E5C]">{red.nombre}</h4>
      {red.opciones.map(([id,label])=><label key={id} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2.5"><input type="checkbox" disabled={!permitido} checked={valor.includes(id)} onChange={()=>alternar(id)}/>{label}</label>)}
    </div>)}</div> : <p className="text-sm text-slate-600">Meta elige las ubicaciones compatibles con el anuncio.</p>}
    <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" disabled={!permitido} checked={valor.includes("device:mobile")} onChange={()=>alternar("device:mobile")}/> Solo dispositivos móviles</label>
    {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">{error}</p>}
    <p className="text-xs text-slate-500">Meta determina la compatibilidad con el objetivo, destino y creativo.</p>
  </section>;
}
const dinero = k => k.endsWith("_budget");
const fecha = k => k.endsWith("_time");
const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
function mostrar(k, v) {
  if (v == null) return "";
  if (dinero(k)) return (v / 100).toFixed(2);
  if (!fecha(k)) return String(v);
  const d = new Date(v);
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}
function convertir(k, v) {
  if (k === "name") return v.trim();
  if (fecha(k)) {
    const d = new Date(v);
    if (!Number.isFinite(+d)) throw new Error("Completa la fecha y hora.");
    return d.toISOString();
  }
  if (dinero(k)) {
    if (!/^\d+(\.\d{1,2})?$/.test(v)) throw new Error("Usa pesos con máximo dos decimales.");
    return Math.round(Number(v) * 100);
  }
  if (!/^\d+$/.test(v)) throw new Error("Usa edades enteras.");
  return Number(v);
}
function edadVisible(k,v) {
  return k==="age_max" && Number(v)===65 ? "65+" : v || "Sin definir";
}
const boton = "rounded-xl bg-[#131E5C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#202d76] disabled:opacity-40";
const secundario = "rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
function mismoValor(k, a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  if (fecha(k) && a && b) return Date.parse(a) === Date.parse(b);
  return a === b;
}
function cambiosEdicion(base, form, extra, permiteVacio=false) {
  const cambios = {};
  for (const [k,v] of Object.entries(form)) {
    if (v === mostrar(k,base.valores[k])) continue;
    const normalizado = convertir(k,v);
    if (fecha(k) && Date.parse(normalizado)<=Date.now()) throw new Error("Elige una fecha y hora futuras.");
    if (k==="start_time" && base.calendario_campana?.inicio && Date.parse(normalizado)<Date.parse(base.calendario_campana.inicio)) throw new Error("El inicio no puede ser anterior al de la campaña.");
    if (fecha(k) && base.calendario_campana?.fin && Date.parse(normalizado)>Date.parse(base.calendario_campana.fin)) throw new Error("La fecha supera el cierre de la campaña.");
    if (!mismoValor(k,normalizado,base.valores[k])) cambios[k] = normalizado;
  }
  for (const [k,v] of Object.entries(extra)) {
    if (k==="ubicaciones" && errorEntrega(v)) throw new Error(errorEntrega(v));
    if (k==="genero" && !Object.prototype.hasOwnProperty.call(GENEROS,v)) throw new Error("Selecciona un género válido.");
    if (k==="zonas" && (!v.length || !v.every(zonaValida))) throw new Error("Selecciona al menos una zona y comprueba los radios.");
    const normalizado = k==="zonas" ? v.map(normalizarZona).sort() : v;
    if (!mismoValor(k,normalizado,base.opciones?.[k])) cambios[k] = normalizado;
  }
  if (!permiteVacio && !Object.keys(cambios).length) throw new Error("Modifica algún campo para aplicar cambios.");
  return cambios;
}
// La pulsación de Aplicar autoriza únicamente los valores visibles.
// No confirmar respuestas incompletas, cambios distintos ni una revisión sin autorización.
async function aplicarEdicion(pedir, base, cambios, antesDeConfirmar) {
  const revision = await pedir("revisar", {base:base.base, cambios});
  if (revision?.estado !== "revisado") return revision;
  if (typeof revision.autorizacion !== "string" || !revision.autorizacion) {
    return {estado:"bloqueado", detail:"La agencia no autoriza guardar esta combinación. No se aplicaron cambios."};
  }
  const delta = revision.cambios;
  const keys = Object.keys(cambios);
  if (!["ACTIVE","PAUSED"].includes(base.configurado) || revision.configurado !== base.configurado ||
      !delta || Object.keys(delta).length !== keys.length ||
      !keys.every(k => Object.prototype.hasOwnProperty.call(delta,k) && mismoValor(k,cambios[k],delta[k]))) {
    return {estado:"bloqueado", detail:"La revisión no coincide con los cambios solicitados. Recarga los valores; no se envió la edición."};
  }
  antesDeConfirmar();
  return pedir("confirmar", {cambios:delta, autorizacion:revision.autorizacion, confirmacion:"PUBLICAR CAMBIOS"});
}
function FotoCreativo({ item, className, alt }) {
  const c = item?.creative || {};
  const urls = [...new Set([c.imagen_media_resuelta, item?.destino?.imagen_url,
    ...(Array.isArray(c.miniaturas_alternativas)?c.miniaturas_alternativas:[]),
    c.object_story_spec?.video_data?.image_url, c.object_story_spec?.link_data?.picture,
    c.image_url, c.thumbnail_url].filter(x=>typeof x==="string" && /^https?:\/\//i.test(x)))];
  const [fallidas,setFallidas] = useState([]);
  const src = urls.find(x=>!fallidas.includes(x));
  if (!src) return <div className={className+" flex min-h-16 items-center justify-center text-xs text-slate-500"}>Vista previa no disponible</div>;
  return <img key={src} src={src} alt={alt} className={className} onError={()=>setFallidas(prev=>[...prev,src])}/>;
}

export default function PautajeEdicionDialog({ account, item, nivel, onClose, onSaved }) {
  const modal = useRef(null);
  const lock = useRef(false);
  const consultado = useRef(false);
  const [extra,setExtra]=useState({});
  const [contenido,setContenido]=useState(null);
  const [archivo,setArchivo]=useState(null);
  const [portada,setPortada]=useState(null);
  const [vistaMedio,setVistaMedio]=useState("");
  const [vistaPortada,setVistaPortada]=useState("");
  const [reciboMedio,setReciboMedio]=useState("");
  useEffect(()=>{
    const url=archivo ? URL.createObjectURL(archivo) : "";
    setVistaMedio(url);
    return ()=>{if(url) URL.revokeObjectURL(url);};
  },[archivo]);
  useEffect(()=>{
    const url=portada ? URL.createObjectURL(portada) : "";
    setVistaPortada(url);
    return ()=>{if(url) URL.revokeObjectURL(url);};
  },[portada]);
  const [etiquetas,setEtiquetas]=useState({});
  const resumen=(k,v)=> k==="genero" ? GENEROS[v] || "Sin confirmar" : k==="ubicaciones" ? resumenEntrega(v) : Array.isArray(v) ? v.map(x=>k==="zonas"? etiquetaZona(x,etiquetas) : (etiquetas[x]||x)+" ("+x+")").join(", ") || "Sin filtro"
    : k==="creativo" ? [etiquetas[v],v].filter(Boolean).join(" · ") : mostrar(k,v);
  const [busy, setBusy] = useState(false);
  const [geoPendiente,setGeoPendiente] = useState(false);
  const [base, setBase] = useState(null);
  const [form, setForm] = useState({});
  const [fase, setFase] = useState("");
  const [message, setMessage] = useState("");
  const [stop, setStop] = useState(false);
  useEffect(() => {
    const el = modal.current;
    el.showModal();
    if (!consultado.current) { consultado.current = true; enviar("consultar"); }
    return () => el.close();
  }, []);
  const url = `/pautaje/api/cuentas/${account.id}/edicion/${nivel}/${item.meta_id}/`;
  async function enviar(accion) {
    if (lock.current || stop) return;
    if (geoPendiente) {setMessage("Agrega o descarta la zona pendiente antes de aplicar o recargar.");return;}
    lock.current = true;
    setBusy(true);
    setMessage("");
    let confirma = false;
    let preparando = false;
    let nuevoId = "";
    let reciboSeguro = reciboMedio;
    const pedir = (paso, body) => http(url+paso+"/", {method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body), retryWithoutAuth:false});
    try {
      setFase(accion === "consultar" ? "Consultando valores de Meta…" : "Validando cambios con Meta…");
      let r;
      if (accion === "aplicar") {
        const editaTexto = Boolean(contenido && Object.keys(contenido).some(k=>contenido[k]!==base.contenido?.textos[k]));
        const editaMedio = Boolean(archivo);
        const cambios = cambiosEdicion(base, form, extra, editaTexto || editaMedio);
        if (editaTexto || editaMedio) {
          if ("name" in cambios && (!cambios.name || cambios.name.length>500 || /[\u0000-\u001f\u007f]/.test(cambios.name))) throw new Error("Revisa el nombre antes de preparar el creativo.");
          if ("creativo" in cambios) throw new Error("Elige editar el contenido actual o seleccionar otro creativo de la biblioteca, no ambas opciones.");
          if (!contenido.texto.trim() || !contenido.titulo.trim()) throw new Error("Completa el texto principal y el título.");
          if (editaMedio && base.contenido.tipo==="video" && !portada) throw new Error("Selecciona una portada JPG o PNG.");
          setFase("Preparando nuevo creativo en Meta…");
          preparando = true;
          const datos = {base:base.base,prueba:base.contenido.prueba,textos:contenido};
          let preparado;
          if (editaMedio) {
            if (reciboMedio) {
              preparado=await pedir("preparar_medio",{...datos,recibo:reciboMedio});
            } else {
              const multipart=new FormData();
              multipart.append("base",datos.base);
              multipart.append("prueba",datos.prueba);
              multipart.append("textos",JSON.stringify(datos.textos));
              multipart.append("archivo",archivo);
              if (portada) multipart.append("portada",portada);
              preparado=await http(url+"preparar_medio/",{method:"POST",body:multipart,retryWithoutAuth:false});
            }
            const pendiente = p=>["procesando","verificando"].includes(p?.estado);
            const comprobarRecibo = p=>{
              if (!/^[a-f0-9]{64}$/.test(p.recibo || "") || p.original!==base.contenido.id ||
                  (reciboSeguro && reciboSeguro!==p.recibo) ||
                  (p.estado==="verificando" && (!/^\d{1,32}$/.test(p.creativo_id || "") || p.creativo_id===p.original)))
                throw new Error("Recibo no confirmado.");
              reciboSeguro=p.recibo;
              setReciboMedio(p.recibo);
            };
            for(let i=0; pendiente(preparado) && i<6; i++) {
              comprobarRecibo(preparado);
              setFase(preparado.estado==="verificando" ? "Comprobando el creativo ya creado…" : "Meta está procesando el video…");
              await new Promise(resolve=>setTimeout(resolve,5000));
              preparado=await pedir("preparar_medio",{...datos,recibo:reciboSeguro});
            }
            if (pendiente(preparado)) {
              comprobarRecibo(preparado);
              setMessage((preparado.detail || "Activos registrados en Meta.")+" Pulsa Continuar preparación para consultar sin volver a cargar.");
              preparando=false;
              return;
            }
          } else preparado = await pedir("preparar_texto",datos);
          preparando = false;
          if (preparado?.estado !== "preparado") {
            if (preparado?.estado !== "bloqueado") setStop(true);
            setMessage((preparado?.detail || "No se confirmó la preparación. No se modificó el anuncio.") +
              (preparado?.creativo_id ? " · Creativo "+preparado.creativo_id : ""));
            return;
          }
          if (typeof preparado.creativo_id!=="string" || !/^\d{1,32}$/.test(preparado.creativo_id) ||
              preparado.original!==base.contenido.id || preparado.creativo_id===preparado.original ||
              (editaMedio && preparado.tipo!==base.contenido.tipo) ||
              !Object.keys(contenido).every(k=>contenido[k]===preparado.textos?.[k])) {
            setStop(true);
            setMessage("El nuevo creativo no coincide con el contenido solicitado. No se modificó el anuncio.");
            return;
          }
          nuevoId = preparado.creativo_id;
          cambios.creativo = nuevoId;
          setFase("Validando nuevo creativo con Meta…");
        }
        r = await aplicarEdicion(pedir, base, cambios, () => {
          confirma = true;
          setFase("Aplicando cambios en Meta…");
        });
      } else r = await pedir("consultar", {});
      if (accion === "consultar" && r?.estado === "consultado") {
        setBase(r);
        setContenido(r.contenido?.textos || null);
        setArchivo(null);setPortada(null);setReciboMedio("");
        setExtra(r.opciones||{});
        setEtiquetas(r.etiquetas||{});
        setForm(Object.fromEntries(Object.entries(r.valores).map(([k,v])=>[k,mostrar(k,v)])));
      } else if (confirma && r?.estado === "confirmado" && String(r.registro?.meta_id) === String(item.meta_id)
          && String(r.registro?.cuenta_id) === String(account.id)) {
        setStop(true);
        onSaved(r.registro, r.solicitud);
      } else {
        if (confirma && r?.estado !== "bloqueado") setStop(true);
        setMessage((r?.detail || "Respuesta no reconocida. Verifica el historial.") + (r?.solicitud ? " #"+r.solicitud : "") + (nuevoId ? " · Creativo preparado: "+nuevoId : ""));
      }
    } catch (e) {
      if (preparando && reciboSeguro && !confirma) {
        setReciboMedio(reciboSeguro);
        setMessage("No se pudo completar la consulta. Pulsa Continuar preparación; no se volverán a subir los archivos.");
        return;
      }
      if (confirma || preparando) setStop(true);
      setMessage(preparando ? "No se confirmó la preparación. No repitas la solicitud; revisa la biblioteca. El anuncio no se modificó." : confirma ? "Sin confirmación. No repitas el cambio. Comprueba Meta y el historial." : e.message || "No se completó la consulta.");
    } finally {
      lock.current = false;
      setBusy(false);
      setFase("");
    }
  }

  const nivelLabel = nivel === "campana" ? "campaña" : nivel === "conjunto" ? "conjunto de anuncios" : "anuncio";
  const cambiosVisibles = base ? [
    ...Object.entries(form).filter(([k,v])=>v!==mostrar(k,base.valores[k])).map(([k,v])=>({
      k, antes: edadVisible(k, mostrar(k,base.valores[k])), despues: edadVisible(k,v)
    })),
    ...Object.entries(contenido||{}).filter(([k,v])=>v!==base.contenido?.textos[k]).map(([k,v])=>({
      k, antes:base.contenido.textos[k] || "Sin descripción", despues:v || "Sin descripción"
    })),
    ...(archivo ? [{k:"medio",antes:base.contenido?.tipo==="video"?"Video actual":"Imagen actual",despues:archivo.name+(portada?" · Portada: "+portada.name:"")}] : []),
    ...Object.entries(extra).filter(([k,v])=>!mismoValor(k,v,base.opciones?.[k])).map(([k,v])=>({
      k, antes: resumen(k,base.opciones[k]), despues: resumen(k,v)
    }))
  ] : [];
  const puedeAudiencia=Boolean(base?.politica?.avanzada?.audiencia);
  const camposEdad = Object.entries(form).filter(([k])=>["age_min","age_max"].includes(k));
  const camposGenerales = Object.entries(form).filter(([k])=>!["age_min","age_max"].includes(k));
  const camposPresupuesto = camposGenerales.filter(([k])=>dinero(k));
  const camposCalendario = camposGenerales.filter(([k])=>fecha(k));
  const camposIdentidad = camposGenerales.filter(([k])=>!dinero(k)&&!fecha(k));
  const renderCampo = ([k,v])=>{
    const limite = k==="daily_budget" ? base.politica.tope_diario_centavos : base.politica.tope_total_centavos;
    const minimo = fecha(k) ? Math.max(Date.now()+1000,
      Date.parse(base.calendario_campana?.inicio)||0,
      k==="end_time" ? (Date.parse(form.start_time)||0)+1000 : 0) : 0;
    const campo = "mt-1.5 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-[#131E5C] focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100";
    return <label className="block min-w-0 text-sm font-medium text-slate-700" key={k}>{nombres[k] || k}
      {["age_min","age_max"].includes(k) ? <EdadSeleccion lado={k === "age_min" ? "min" : "max"}
        value={v} otra={form[k === "age_min" ? "age_max" : "age_min"]} onChange={valor=>setForm(prev=>({...prev,[k]:valor}))}
        className={campo}/> : <input type={fecha(k)?"datetime-local":"text"} step={fecha(k)?1:undefined} min={fecha(k)?mostrar(k,new Date(minimo)):undefined} max={fecha(k)&&base.calendario_campana?.fin?mostrar(k,base.calendario_campana.fin):undefined}
        disabled={(dinero(k) && limite === 0) || (k==="start_time" && (!base.valores[k] || Date.parse(base.valores[k])<=Date.now()))}
        value={v} onChange={e=>setForm(prev=>({...prev,[k]:e.target.value}))} className={campo}/>}
      {dinero(k) && <small className="mt-1 block font-normal text-slate-500">{limite === null ? "Sin tope interno · sujeto a Meta" : limite ? "Tope del CRM $"+mostrar(k,limite) : "Sin autorización de presupuesto"}</small>}
    </label>;
  };
  const seccion = "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5";
  return <dialog ref={modal} onCancel={e=>{e.preventDefault(); if(!busy) onClose();}}
    aria-labelledby="titulo-edicion" className="m-auto max-h-[94dvh] w-[96vw] max-w-[1440px] overflow-hidden rounded-2xl border-0 p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm">
    <div className="flex max-h-[94dvh] flex-col">
      <header className="flex shrink-0 items-start justify-between gap-4 bg-[#131E5C] px-5 py-4 text-white sm:px-6">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-blue-100">{account.nombre}</p>
          <h2 id="titulo-edicion" className="mt-1 text-xl font-semibold">Editar {nivelLabel}</h2>
          <p className="mt-1 break-words text-sm text-blue-100">{item.nombre} · ID {item.meta_id}</p>
        </div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar edición" className="shrink-0 rounded-full border border-white/30 p-2 hover:bg-white/10 disabled:opacity-40"><X className="h-5 w-5"/></button>
      </header>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3 text-xs sm:px-6">
        <div className="flex items-center gap-2 text-slate-600">
          {base ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700"/> : <RefreshCw className={"h-4 w-4 shrink-0 text-slate-500 "+(busy?"animate-spin":"")}/>}
          {base ? "Valores consultados en Meta" : busy ? "Consultando Meta…" : "Consulta pendiente"}
        </div>
        {base && <span className={"inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-semibold "+(base.configurado==="ACTIVE"?"bg-emerald-50 text-emerald-800":"bg-amber-50 text-amber-800")}><span className="h-2 w-2 rounded-full bg-current"/> {base.configurado==="ACTIVE"?"Activo":"Pausado"}</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-4 text-sm sm:p-6">
        {base && !stop ? <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(270px,340px)]">
          <div className="min-w-0 space-y-4">
            {!base.politica.editar && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Solo revisión. Django no autoriza guardar ediciones en esta agencia.</p>}
            <fieldset disabled={busy} className={seccion}>
              <h3 className="flex items-center gap-2 font-semibold text-[#131E5C]"><Pencil className="h-4 w-4"/> General</h3>
              <div className="grid gap-4">{camposIdentidad.map(renderCampo)}</div>
              {camposPresupuesto.length>0 && <div className="grid gap-4 sm:grid-cols-2">{camposPresupuesto.map(renderCampo)}</div>}
              {camposCalendario.length>0 && <div className="space-y-2">
                <div className="grid gap-4 sm:grid-cols-2">{camposCalendario.map(renderCampo)}</div>
                <p className="text-xs text-slate-500">Zona horaria: {zona}</p>
              </div>}
            </fieldset>
            {nivel==="anuncio" && !contenido && (item.destino?.imagen_url || item.creative?.imagen_media_resuelta || item.creative?.thumbnail_url || item.creative?.body) && <section className={"flex gap-4 "+seccion}>
              <FotoCreativo item={item} alt="Creativo actual" className="h-24 w-24 shrink-0 rounded-lg object-cover bg-slate-50"/>
              <div className="min-w-0"><h3 className="font-semibold text-[#131E5C]">Creativo actual</h3><p className="text-xs text-slate-500">Vista del CRM · no editable directamente</p><p className="mt-2 break-words text-sm">{item.creative?.body || item.destino?.texto || ""}</p></div>
            </section>}
            {nivel==="anuncio" && contenido && <fieldset disabled={busy || Boolean(reciboMedio) || extra.creativo!==base.opciones?.creativo} className={seccion}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold text-[#131E5C]"><Pencil className="h-5 w-5"/> Contenido publicitario</h3>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs text-[#131E5C]">{base.contenido.tipo==="video"?"Video":"Imagen"} · WhatsApp</span>
              </div>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,280px)]">
                <div className="min-w-0 space-y-4">
                  {base.contenido.medio_editable && <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <h4 className="text-sm font-semibold text-[#131E5C]">{base.contenido.tipo==="video"?"Reemplazar video":"Reemplazar imagen"}</h4>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-600 focus-within:ring-2 focus-within:ring-blue-300">
                      <span className="min-w-0 flex-1 truncate" title={archivo?.name}>{archivo?.name || "Conservar el archivo actual"}</span>
                      <span className="shrink-0 rounded-md border border-slate-300 px-3 py-2 font-medium text-[#131E5C]">Seleccionar archivo</span>
                      <input type="file" accept={base.contenido.tipo==="video"?".mp4,.mov,.m4v":".jpg,.jpeg,.png"} className="sr-only"
                        onChange={e=>{
                          const f=e.target.files?.[0]; e.target.value="";
                          if (!f) return;
                          const video=base.contenido.tipo==="video";
                          if (!(video?/\.(mp4|mov|m4v)$/i:/\.(jpg|jpeg|png)$/i).test(f.name) || !f.size || f.size>(video?100:30)*1024*1024) {setMessage("Formato o tamaño de archivo inválido.");return;}
                          setArchivo(f);setPortada(null);setMessage("");
                        }}/>
                    </label>
                    {archivo && base.contenido.tipo==="video" && <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-600 focus-within:ring-2 focus-within:ring-blue-300">
                      <span className="min-w-0 flex-1 truncate" title={portada?.name}>Portada · {portada?.name || "JPG o PNG"}</span>
                      <span className="shrink-0 rounded-md border border-slate-300 px-3 py-2 font-medium text-[#131E5C]">Seleccionar portada</span>
                      <input type="file" accept=".jpg,.jpeg,.png" className="sr-only"
                        onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f && /\.(jpg|jpeg|png)$/i.test(f.name) && f.size>0 && f.size<=30*1024*1024){setPortada(f);setMessage("");} else if(f)setMessage("Portada inválida (JPG/PNG, máximo 30 MB).");}}/>
                    </label>}
                    {archivo && <button type="button" onClick={()=>{setArchivo(null);setPortada(null);}} className="text-xs font-medium text-[#131E5C] underline">Conservar archivo original</button>}
                    <p className="text-xs text-slate-500">{base.contenido.tipo==="video"?"MP4/MOV/M4V · hasta 100 MB. Portada hasta 30 MB.":"JPG/PNG · hasta 30 MB."} Se cargará al aplicar los cambios.</p>
                  </div>}
                  {[["texto",2200,5],["titulo",255,2],["descripcion",255,2]].map(([k,max,rows])=><label key={k} className="block text-sm font-medium text-slate-700">
                    <span className="flex items-center justify-between gap-2">{nombres[k]}<span className="text-xs font-normal text-slate-500">{contenido[k].length}/{max}</span></span>
                    <textarea rows={rows} maxLength={max} value={contenido[k]} onChange={e=>setContenido(prev=>({...prev,[k]:e.target.value}))}
                      className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-[#131E5C] focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"/>
                  </label>)}
                </div>
                <div className="min-w-0">
                  <p className="mb-2 text-xs font-semibold text-slate-600">Vista previa orientativa</p>
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="space-y-2 p-3"><p className="text-sm font-semibold text-slate-800">{account.label || "Página del conjunto"}</p>
                      <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{contenido.texto}</p>
                    </div>
                    {archivo && vistaMedio ? (base.contenido.tipo==="video" ?
                      <video src={vistaMedio} poster={vistaPortada || undefined} controls muted playsInline className="max-h-52 w-full bg-slate-950"/> :
                      <img src={vistaMedio} alt="Nueva imagen seleccionada" className="max-h-52 w-full object-contain bg-slate-100"/>) :
                      String(item.creative?.id)===base.contenido.id &&
                      <FotoCreativo item={item} alt="Medio original" className="max-h-52 w-full object-contain bg-slate-100"/>}
                    <div className="space-y-1 border-t border-slate-100 bg-slate-50 p-3">
                      <p className="break-words text-sm font-semibold">{contenido.titulo}</p>
                      <p className="break-words text-xs text-slate-600">{contenido.descripcion}</p>
                      <span className="mt-2 inline-block rounded-lg bg-white px-3 py-2 text-xs font-medium text-slate-700">Enviar mensaje por WhatsApp</span>
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">{archivo?"Se reemplaza el medio; se conservan el botón y la conversación comprobada.":"Se conserva el medio, el botón y la configuración de conversación comprobada."} Meta recibirá un creativo nuevo: no se modificará el original ni otros anuncios. La interacción de la publicación original puede no transferirse.</p>
            </fieldset>}
            {nivel==="anuncio" && !contenido && base.motivo_contenido && <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">{base.motivo_contenido} Puedes sustituir el creativo desde la biblioteca.</p>}
                        {(camposEdad.length>0 || Object.keys(extra).length>0 || nivel==="conjunto") && <fieldset disabled={busy} className="min-w-0 space-y-4">
              {nivel==="conjunto" && <div className={seccion}>
                <h3 className="flex items-center gap-2 font-semibold text-[#131E5C]"><Users className="h-5 w-5"/> Audiencia</h3>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-slate-700">Público Advantage+</span>
                  <span className={"rounded-full px-2.5 py-1 font-medium "+(base.modo_publico===1?"bg-emerald-50 text-emerald-800":"bg-slate-100 text-slate-700")}>{base.modo_publico===1?"Activado":base.modo_publico===0?"Desactivado · Manual":"No confirmado"}</span>
                  <span className="text-slate-500">Estado consultado; se conserva al editar.</span>
                </div>
                {(camposEdad.length>0 || "genero" in extra) && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {camposEdad.map(renderCampo)}
                  {"genero" in extra && <label className="block min-w-0 text-sm font-medium text-slate-700">Género
                    <select disabled={!puedeAudiencia} value={extra.genero} onChange={e=>setExtra(prev=>({...prev,genero:e.target.value}))}
                      className="mt-1.5 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 disabled:bg-slate-100">
                      {Object.entries(GENEROS).map(([id,label])=><option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>}
                </div>}
                {!extra.intereses && <p className="text-xs text-slate-500">Se conservan los filtros de intereses de esta audiencia. Solo se pueden editar grupos simples en audiencias manuales compatibles.</p>}
              </div>}
              {nivel!=="conjunto" && camposEdad.length>0 && <div className={seccion}>{camposEdad.map(renderCampo)}</div>}
              {Object.keys(extra).length>0 && !base.politica.avanzada?.[nivel==="anuncio"?"creativo":"audiencia"] &&
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{nivel==="anuncio"?"Reemplazo de creativo":"Edición avanzada de audiencia"} disponible solo para revisión en esta agencia.</p>}
              {nivel==="conjunto" && !("zonas" in extra) && base.geo_lectura?.length>0 && <div className="space-y-2">
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Vista de la audiencia actual. Este perfil no admite edición avanzada en el CRM; no se cambiarán sus zonas ni Advantage+.</p>
                <SelectorGeo cuenta={account.id} zonas={base.geo_lectura} permitido={false}/>
              </div>}
              {Object.entries(extra).filter(([k])=>!["genero","ubicaciones"].includes(k)).sort(([a],[b])=>nivel==="conjunto"?((a==="zonas"?-1:a==="intereses"?1:0)-(b==="zonas"?-1:b==="intereses"?1:0)):0).map(([k,v])=><SeleccionEdicion key={k+base.base} campo={k} cuenta={account.id} url={url} base={base.base}
                etiquetas={etiquetas} geoLectura={base.geo_lectura||[]} onPendiente={k==="zonas"?setGeoPendiente:undefined} valor={v} permitido={Boolean(base.politica.avanzada?.[nivel==="anuncio"?"creativo":"audiencia"]) && !(k==="creativo" && (archivo || (contenido && Object.keys(contenido).some(c=>contenido[c]!==base.contenido.textos[c]))))} cambiar={(valor,x)=>{
                  setExtra(prev=>({...prev,[k]:valor}));
                  if(x)setEtiquetas(prev=>({...prev,[x.id]:x.texto}));
                }}/>)}
              {"ubicaciones" in extra && <EditorEntrega valor={extra.ubicaciones} permitido={puedeAudiencia}
                cambiar={valor=>setExtra(prev=>({...prev,ubicaciones:valor}))}/>}
            </fieldset>}
          </div>
          <aside className="min-w-0 lg:sticky lg:top-0 lg:max-h-[60dvh] lg:overflow-y-auto">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4">
                <h3 className="flex items-center gap-2 font-semibold text-[#131E5C]"><LayoutList className="h-5 w-5"/> Cambios</h3>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#131E5C]">{cambiosVisibles.length}</span>
              </div>
              <div className="space-y-3 p-4 text-sm">
                {!cambiosVisibles.length && <p className="text-slate-500">Sin cambios pendientes.</p>}
                {cambiosVisibles.map(({k,antes,despues})=><div key={k} className="space-y-1.5 border-b border-slate-100 pb-3 last:border-b-0 last:pb-0">
                  <p className="font-medium text-slate-800">{nombres[k]||k}</p>
                  <div className="break-words rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-600"><span className="block font-semibold">Anterior</span>{antes}</div>
                  <div className="break-words rounded-lg bg-blue-50 px-2.5 py-2 text-xs text-[#131E5C]"><span className="block font-semibold">Nuevo</span>{despues}</div>
                </div>)}
                {base.configurado === "ACTIVE" && base.politica.editar && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">El objeto está activo. Aplicar cambios puede modificar el gasto, la entrega o iniciar una nueva revisión de Meta.</p>}
                {extra.intereses?.length===0 && base.opciones?.intereses?.length>0 && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Quitar todos los intereses puede ampliar el público.</p>}
              </div>
            </section>
            <p className="mt-3 px-1 text-xs leading-relaxed text-slate-500">Al aplicar, se validarán los cambios en Meta y se conservará el estado configurado. La activación se gestiona por separado.</p>
          </aside>
        </div> : <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">{busy ? "Cargando los datos del objeto…" : stop ? "Operación finalizada. Comprueba el resultado." : "No hay valores disponibles. Reintenta la consulta."}</div>}
      </div>
      <footer className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
        {geoPendiente&&<p role="status" className="mb-2 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-900">Agrega o descarta la zona pendiente antes de aplicar cambios.</p>}
        {message && <p role="alert" className={"mb-3 max-h-24 overflow-y-auto break-words rounded-lg p-3 text-sm "+(reciboMedio && message.includes("Continuar preparación")?"bg-blue-50 text-[#131E5C]":"bg-rose-50 text-rose-700")}>{message}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-600" role="status">
            {busy ? <>{archivo && base?.contenido?.tipo==="video" ? <span aria-hidden="true" className="relative h-8 w-10 shrink-0 text-[#131E5C]"><Settings size={23} className="absolute left-0 top-0 motion-safe:animate-spin" style={{animationDuration:"3s"}}/><Settings size={16} className="absolute bottom-0 right-0 motion-safe:animate-spin" style={{animationDuration:"2s",animationDirection:"reverse"}}/></span> : <RefreshCw className="h-4 w-4 shrink-0 motion-safe:animate-spin"/>}{fase || "Comprobando la operación…"}</> : <><LockKeyhole className="h-4 w-4 shrink-0"/>{stop ? "Comprueba el resultado" : cambiosVisibles.length ? cambiosVisibles.length+" campo(s) pendiente(s)" : "Sin cambios pendientes"}</>}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" disabled={busy} onClick={onClose} className={secundario}>Cerrar</button>
            {!stop && <button type="button" disabled={busy||geoPendiente} className={secundario} onClick={()=>enviar("consultar")}>{base?"Recargar valores":"Reintentar consulta"}</button>}
            {!stop && base?.politica?.editar && <button type="button" disabled={busy||geoPendiente} className={boton} onClick={()=>enviar("aplicar")}>{busy && fase ? fase : reciboMedio ? "Continuar preparación" : "Aplicar cambios"}</button>}
          </div>
        </div>
      </footer>
    </div>
  </dialog>;
}


const clase = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#131E5C] disabled:opacity-50";
function etiquetaZona(token, etiquetas) {
  const { tipo, key, unidad, radio } = separarZona(token);
  const base = tokenZona(tipo,key);
  const etiqueta = etiquetas[base] || Object.entries(etiquetas).find(([k])=>k.startsWith(base+":"))?.[1] || base;
  const limpia = etiqueta.replace(/ · [\d.]+ (?:mile|kilometer)$/, "");
  return limpia + (unidad ? " +" + radio + " " + (unidad === "mile" ? "mi" : "km") : "");
}
function SeleccionEdicion(props) {
  return props.campo==="zonas" ? <ZonasEdicion {...props}/> : <SeleccionOtro {...props}/>;
}
function ZonasEdicion({cuenta,valor,etiquetas,cambiar,permitido,geoLectura=[],onPendiente}) {
  const [metadatos,setMetadatos]=useState({});
  const zonas=valor.map(id=>{
    const {tipo,key,unidad,radio}=separarZona(id), identidad=tokenZona(tipo,key);
    const label=etiquetas[identidad]||Object.entries(etiquetas).find(([k])=>k.startsWith(identidad+":"))?.[1]||identidad;
    const [latitude,longitude]=tipo==="custom"?key.split(","):[undefined,undefined];
    const original=geoLectura.find(z=>z.type===tipo&&z.key===key)||{};
    return {...original,...(metadatos[identidad]||{}),type:tipo,key,token:id,
      name:metadatos[identidad]?.name||original.name||label.replace(/ · [\d.]+ (?:mile|kilometer)$/,""),
      ...(tipo==="custom"?{latitude,longitude}:{}),distance_unit:unidad,radius:radio};
  });
  return <SelectorGeo cuenta={cuenta} zonas={zonas} permitido={permitido} onPendiente={onPendiente}
    agregar={item=>{
      const identidad=tokenZona(item.type,item.key);
      if(zonas.some(z=>tokenZona(z.type,z.key)===identidad))return;
      const id=tokenZona(item.type,item.key,item.distance_unit||"",String(item.radius??""));
      setMetadatos(prev=>({...prev,[identidad]:item}));
      cambiar([...valor,id].sort(),{id:identidad,texto:item.name});
    }}
    quitar={item=>cambiar(valor.filter(id=>id!==item.token))}
    cambiarRadio={(item,u,r)=>cambiar(valor.map(id=>id===item.token?tokenZona(item.type,item.key,u,r):id).sort())}/>;
}
function SeleccionOtro({cuenta, url, base, campo, valor, etiquetas, cambiar, permitido}) {
  const [q,setQ] = useState("");
  const [resultados,setResultados] = useState([]);
  const [cursor,setCursor] = useState("");
  const [busy,setBusy] = useState(false);
  const [aviso,setAviso] = useState("");
  const creativo = campo==="creativo";
  const zona = campo==="zonas";
  const [origen,setOrigen]=useState("biblioteca");
  const [geoPais,setGeoPais]=useState("MX");
  const [geoEstado,setGeoEstado]=useState("");
  const consulta = useBusquedaSegmentacion(cuenta, zona?"ubicacion":"interes", q, !creativo, geoPais, geoEstado);
  const opciones = creativo ? resultados : consulta.resultados.map(x=>({
    latitude:x.latitude,longitude:x.longitude,
    id:zona?x.type+":"+x.key:String(x.id),
    texto:zona?[x.name,x.region,x.country_name].filter(Boolean).join(", "):x.name||x.id
  }));
  const tieneZona = id => valor.some(x=> {
    const {tipo,key}=separarZona(x); return tokenZona(tipo,key)===id;
  });
  async function buscar(after="",fuente="biblioteca") {
    const conjunto=fuente==="del_conjunto";
    if(busy || !creativo) return;
    setBusy(true);
    setOrigen(fuente);
    setAviso("");
    setResultados([]);
    setCursor("");
    try {
      const data=await http(url+fuente+"/", {method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({base, after}), retryWithoutAuth:false});
      if(creativo && data?.estado!=="biblioteca"){
        setAviso(data?.detail || "No se pudo confirmar la página del conjunto.");
        return;
      }
      const opciones=(creativo?data.creativos:data.resultados).map(x=>({
        id:zona?x.type+":"+x.key:String(x.id),
        texto:zona?[x.name,x.region,x.country_name].filter(Boolean).join(", "):x.nombre||x.name||x.id,
        estado:x.revision_destinos,
        foto:creativo?x.thumbnail_url:null
      }));
      setResultados(opciones);
      setCursor(creativo && data.next_cursor!==after ? data.next_cursor||"" : "");
      if(creativo) {
        const apps={MESSENGER:"Messenger",INSTAGRAM_DIRECT:"Instagram Direct",WHATSAPP:"WhatsApp"};
        const destinos=(data.destinos||[]).map(x=>apps[x]||x).join(" + ");
        const d=data.descartados||{};
        const resumen=[conjunto?"Este conjunto":"Biblioteca","Página "+data.pagina, destinos,
          data.omitidos && data.omitidos+" sin identidad coincidente",
          d.sin_coincidencia && d.sin_coincidencia+" sin destinos confirmados",
          d.distintos && d.distintos+" con otros destinos",
          d.sin_especificacion && d.sin_especificacion+" sin especificación multidestino visible"
        ].filter(Boolean).join(" · ");
        const mensaje=opciones.length ? "Selecciona una opción y revisa los cambios para validarla en Meta."
          : data.next_cursor && data.next_cursor!==after ? "Sin candidatos en esta tanda. Consulta la siguiente página."
          : conjunto ? "Sin alternativas en esta tanda. Consulta la biblioteca filtrada."
          : "Sin coincidencias en esta tanda. Busca en este conjunto o prepara un creativo para sus destinos.";
        setAviso(resumen+". "+mensaje);
      } else if(!opciones.length) setAviso("Sin resultados.");
    } catch {
      setAviso("No se pudo cargar el catálogo de Meta.");
    } finally { setBusy(false); }
  }
  return <section className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
    <h3 className="flex items-center gap-2 font-semibold text-[#131E5C]">{zona && <MapPin className="h-5 w-5"/>}{creativo?"Creativo del anuncio":zona?"Zonas geográficas":"Intereses"}</h3>
    <div className="flex flex-wrap gap-2">
      {creativo && <button type="button" disabled={busy} className={clase}
        onClick={()=>buscar("","del_conjunto")}>Del mismo conjunto</button>}
      {!creativo && <div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400"/><input aria-label={zona?"Buscar zona":"Buscar interés"} placeholder={zona?"Ciudad, estado o país":"Buscar interés"}
        value={q} onChange={e=>setQ(e.target.value)}
        className="w-full min-w-0 rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 outline-none focus:border-[#131E5C]"/> </div>}
      {creativo && <button type="button" className={clase} disabled={busy}
        onClick={()=>buscar()}>{busy?"Consultando…":"Biblioteca filtrada"}</button>}
    </div>
    {zona && <FiltrosGeo pais={geoPais} estado={geoEstado} cambiarPais={setGeoPais} cambiarEstado={setGeoEstado}/>}
    {aviso && <p role="status">{aviso}</p>}
    {!creativo && consulta.cargando && <p role="status">Buscando en Meta…</p>}
    {!creativo && consulta.error && <p role="alert">{consulta.error} <button type="button" className="underline" onClick={consulta.reintentar}>Reintentar</button></p>}
    {!creativo && q.trim().length>=2 && !consulta.cargando && !consulta.error && !opciones.length && <p>Sin resultados.</p>}
    <div className={opciones.length?"max-h-56 overflow-auto rounded-lg border border-slate-200":"hidden"}>{opciones.map(x=><button type="button" key={x.id}
      disabled={!permitido||busy||(creativo?valor===x.id:zona?tieneZona(x.id):valor.includes(x.id))}
      className="flex w-full items-center gap-2 border-b border-slate-100 p-3 text-left hover:bg-blue-50 disabled:opacity-40"
      onClick={()=>{cambiar(creativo?x.id:[...valor,x.id].sort(),x); if(creativo){setResultados([]);setCursor("");setAviso("");}else setQ("");}}>
      {x.foto && <img alt="" className="h-12 w-12 rounded object-cover" src={x.foto}/>}
      <span className="break-words min-w-0">
        {x.estado==="coinciden" && <strong className="block text-emerald-800">Destinos coincidentes · pendiente de validar</strong>}
        {x.estado==="conjunto" && <strong className="block text-blue-800">En otro anuncio del conjunto · pendiente de validar</strong>}
        {x.texto} · {x.id}{zona && x.latitude != null && x.longitude != null ? " · "+x.latitude+", "+x.longitude : ""}</span></button>)}</div>
    {creativo ? <p className="break-words">{etiquetas[valor]||"ID actual"} · {valor}</p> :
      <div className={zona?"grid gap-3 xl:grid-cols-2":"flex flex-wrap gap-2"}>{valor.map(id=>{
        const {tipo,key,unidad,radio}=zona?separarZona(id):{};
        const identidad=zona?tokenZona(tipo,key):id;
        return <div key={identidad} className={zona?"min-w-0 space-y-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3":"flex rounded-lg border border-slate-200 bg-slate-50 px-2"}>
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 break-words font-medium text-[#131E5C]">{zona?etiquetaZona(id,etiquetas):etiquetas[id]||id}</span>
            <button disabled={!permitido} type="button" className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-white disabled:opacity-40" aria-label={"Quitar "+identidad}
              onClick={()=>cambiar(valor.filter(x=>x!==id))}><X className="h-4 w-4"/></button>
          </div>
          {zona && tipo==="custom" && <EnlaceMapa latitude={key.split(",")[0]} longitude={key.split(",")[1]}/>}
          {zona && ["city","custom"].includes(tipo) && <div className="[&_input]:border-slate-300 [&_select]:border-slate-300 [&_label]:text-slate-600"><RadioCiudad obligatorio={tipo==="custom"} disabled={!permitido} unidad={unidad} radio={radio}
            onChange={(u,r)=>cambiar(valor.map(x=>x===id?tokenZona(tipo,key,u,r):x).sort())}/></div>}
        </div>;
      })}
        {!valor.length && <span>{zona?"Selecciona una zona.":"Sin filtro de intereses."}</span>}</div>}
    {cursor && <button className={clase} type="button" disabled={busy} onClick={()=>buscar(cursor,origen)}>Siguiente página</button>}
  </section>;
}
