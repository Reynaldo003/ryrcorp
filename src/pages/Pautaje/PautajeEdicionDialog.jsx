import { useEffect, useRef, useState } from "react";
import { http } from "../../lib/apiClient";

const nombres = {
  intereses:"Intereses", zonas:"Zonas", creativo:"Creativo",
  name: "Nombre", daily_budget: "Presupuesto diario (MXN)", lifetime_budget: "Presupuesto total (MXN)",
  start_time: "Inicio", end_time: "Cierre", age_min: "Edad mínima", age_max: "Edad máxima",
};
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
const boton = "rounded-xl bg-[#131E5C] px-4 py-2 text-sm font-bold text-white disabled:opacity-40";
const secundario = "rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40";
function mismoValor(k, a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  if (fecha(k) && a && b) return Date.parse(a) === Date.parse(b);
  return a === b;
}
function cambiosEdicion(base, form, extra) {
  const cambios = {};
  for (const [k,v] of Object.entries(form)) {
    if (v === mostrar(k,base.valores[k])) continue;
    const normalizado = convertir(k,v);
    if (!mismoValor(k,normalizado,base.valores[k])) cambios[k] = normalizado;
  }
  for (const [k,v] of Object.entries(extra)) {
    if (k==="zonas" && !v.length) throw new Error("Selecciona al menos una zona.");
    if (!mismoValor(k,v,base.opciones?.[k])) cambios[k] = v;
  }
  if (!Object.keys(cambios).length) throw new Error("Modifica algún campo para aplicar cambios.");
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
export default function PautajeEdicionDialog({ account, item, nivel, onClose, onSaved }) {
  const modal = useRef(null);
  const lock = useRef(false);
  const consultado = useRef(false);
  const [extra,setExtra]=useState({});
  const [etiquetas,setEtiquetas]=useState({});
  const resumen=(k,v)=> Array.isArray(v) ? v.map(x=>(etiquetas[x]||x)+" ("+x+")").join(", ") || "Sin filtro"
    : k==="creativo" ? [etiquetas[v],v].filter(Boolean).join(" · ") : mostrar(k,v);
  const [busy, setBusy] = useState(false);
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
    lock.current = true;
    setBusy(true);
    setMessage("");
    let confirma = false;
    const pedir = (paso, body) => http(url+paso+"/", {method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body), retryWithoutAuth:false});
    try {
      setFase(accion === "consultar" ? "Consultando valores de Meta…" : "Validando cambios con Meta…");
      const r = accion === "aplicar"
        ? await aplicarEdicion(pedir, base, cambiosEdicion(base, form, extra), () => {
            confirma = true;
            setFase("Aplicando cambios en Meta…");
          })
        : await pedir("consultar", {});
      if (accion === "consultar" && r?.estado === "consultado") {
        setBase(r);
        setExtra(r.opciones||{});
        setEtiquetas(r.etiquetas||{});
        setForm(Object.fromEntries(Object.entries(r.valores).map(([k,v])=>[k,mostrar(k,v)])));
      } else if (confirma && r?.estado === "confirmado" && String(r.registro?.meta_id) === String(item.meta_id)
          && String(r.registro?.cuenta_id) === String(account.id)) {
        setStop(true);
        onSaved(r.registro, r.solicitud);
      } else {
        if (confirma && r?.estado !== "bloqueado") setStop(true);
        setMessage((r?.detail || "Respuesta no reconocida. Verifica el historial.") + (r?.solicitud ? " #"+r.solicitud : ""));
      }
    } catch (e) {
      if (confirma) setStop(true);
      setMessage(confirma ? "Sin confirmación. No repitas el cambio. Comprueba Meta y el historial." : e.message || "No se completó la consulta.");
    } finally {
      lock.current = false;
      setBusy(false);
      setFase("");
    }
  }

  return <dialog ref={modal} onCancel={e=>{e.preventDefault(); if(!busy) onClose();}}
    aria-labelledby="titulo-edicion" className="m-auto max-h-[94dvh] w-[95vw] max-w-3xl rounded-2xl p-0 text-slate-800 backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm">
    <header className="bg-[#131E5C] p-5 text-white">
      <p className="text-xs opacity-80">{account.nombre}</p>
      <h2 id="titulo-edicion" className="mt-1 text-xl font-bold">Editar {nivel==="campana"?"campaña":nivel}</h2>
      <p className="mt-1 break-words text-sm">{item.nombre} · ID {item.meta_id}</p>
    </header>
    <div className="space-y-4 p-5 text-sm">
      <p className="rounded-xl bg-slate-50 p-3">Valores vigentes consultados en Meta. El estado y la activación se gestionan por separado.{nivel==="conjunto"?" Fechas en "+zona+".":""}</p>
      {nivel==="anuncio" && (item.destino?.imagen_url || item.creative?.thumbnail_url || item.creative?.body) && <section className="flex gap-3 rounded-xl border border-slate-200 p-3">
        {(item.destino?.imagen_url || item.creative?.thumbnail_url) && <img src={item.destino?.imagen_url || item.creative?.thumbnail_url} alt="Creativo actual" className="h-20 w-20 rounded-lg object-cover"/>}
        <div><strong>Creativo actual</strong><p className="text-xs text-slate-500">Vista del CRM · no editable directamente</p><p>{item.creative?.body || item.destino?.texto || ""}</p></div>
      </section>}
      {base && !stop && <>
        <p>Configuración en Meta: <strong>{base.configurado === "ACTIVE" ? "Activa" : "Pausada"}</strong></p>
        {!base.politica.editar && <p className="text-amber-800">Solo revisión. Django no autoriza guardar ediciones en esta agencia.</p>}
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          {Object.entries(form).map(([k,v])=>{
            const limite = k==="daily_budget" ? base.politica.tope_diario_centavos : base.politica.tope_total_centavos;
            return <label className={k==="name"?"sm:col-span-2":""} key={k}>{nombres[k]}
              <input type={fecha(k)?"datetime-local":"text"} step={fecha(k)?1:undefined}
                disabled={(dinero(k) && limite === 0) || (k==="start_time" && (!base.valores[k] || Date.parse(base.valores[k])<=Date.now()))}
                value={v} onChange={e=>setForm({...form,[k]:e.target.value})}
                className="mt-1 w-full rounded-lg border p-2 disabled:bg-slate-100"/>
              {dinero(k) && <small>{limite === null ? "Sin tope interno · sujeto a Meta" : limite ? "Tope del CRM $"+mostrar(k,limite) : "Sin autorización de presupuesto"}</small>}
            </label>;
          })}
        </fieldset>
        {nivel==="conjunto" && !extra.intereses && <p className="text-xs">Se conservan los filtros de intereses de esta audiencia. Solo se pueden editar grupos simples en audiencias manuales compatibles.</p>}
        {Object.keys(extra).length>0 && <fieldset disabled={busy} className="space-y-2">
          {!base.politica.avanzada?.[nivel==="anuncio"?"creativo":"audiencia"] &&
            <p className="text-xs text-amber-800">{nivel==="anuncio"?"Reemplazo de creativo":"Zonas e intereses"} disponible solo para revisión en esta agencia.</p>}
          {Object.entries(extra).map(([k,v])=><SeleccionEdicion key={k+base.base} campo={k} cuenta={account.id} url={url} base={base.base}
            etiquetas={etiquetas} valor={v} cambiar={(valor,x)=>{
              setExtra(prev=>({...prev,[k]:valor}));
              if(x)setEtiquetas(prev=>({...prev,[x.id]:x.texto}));
            }}/>)}
        </fieldset>}
        {base.politica.editar && <section className="space-y-2 rounded-xl bg-slate-50 p-3">
          {Object.entries(form).filter(([k,v])=>v!==mostrar(k,base.valores[k])).map(([k,v])=>
            <p key={k} className="break-words">{nombres[k]}: {mostrar(k,base.valores[k]) || "Sin definir"} → {v || "Sin definir"}</p>)}
          {Object.entries(extra).filter(([k,v])=>!mismoValor(k,v,base.opciones?.[k])).map(([k,v])=>
            <p key={k} className="break-words">{nombres[k]}: {resumen(k,base.opciones[k])} → {resumen(k,v)}</p>)}
          {base.configurado === "ACTIVE" && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">El objeto está activo. Aplicar cambios puede modificar el gasto, la entrega o iniciar una nueva revisión de Meta.</p>}
          {extra.intereses?.length===0 && base.opciones?.intereses?.length>0 && <p className="text-amber-800">Quitar todos los intereses puede ampliar el público.</p>}
          <p>Al aplicar, confirmas los cambios mostrados. Se validarán en Meta antes de enviarlos y se conservará el estado configurado.</p>
        </section>}

      </>}
      {message && <p role="alert" className="text-rose-700">{message}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
        <button disabled={busy} onClick={onClose} className={secundario}>Cerrar</button>
        {!stop && <button disabled={busy} className={secundario} onClick={()=>enviar("consultar")}>{base?"Recargar valores":"Reintentar consulta"}</button>}
        {!stop && base?.politica?.editar && <button disabled={busy} className={boton} onClick={()=>enviar("aplicar")}>{busy && fase ? fase : "Aplicar cambios"}</button>}
      </div>
      {busy && <p role="status">{fase || "Comprobando la operación…"}</p>}
    </div>
  </dialog>;
}


const clase = "rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#131E5C] disabled:opacity-50";
function SeleccionEdicion({cuenta, url, base, campo, valor, etiquetas, cambiar}) {
  const [q,setQ] = useState("");
  const [resultados,setResultados] = useState([]);
  const [cursor,setCursor] = useState("");
  const [busy,setBusy] = useState(false);
  const [aviso,setAviso] = useState("");
  const creativo = campo==="creativo";
  const zona = campo==="zonas";
  const [origen,setOrigen]=useState("biblioteca");
  async function buscar(after="",fuente="biblioteca") {
    const conjunto=fuente==="del_conjunto";
    if(busy) return;
    setBusy(true);
    setOrigen(fuente);
    setAviso("");
    setResultados([]);
    setCursor("");
    try {
      const data=creativo
        ? await http(url+fuente+"/", {method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({base, after}), retryWithoutAuth:false})
        : await http("/pautaje/api/cuentas/"+cuenta+"/segmentacion/buscar/?tipo="+
            (zona?"ubicacion":"interes")+"&q="+encodeURIComponent(q.trim()));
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
  return <section className="space-y-2 rounded-xl border p-3">
    <h3 className="font-semibold">{creativo?"Creativo del anuncio":zona?"Zonas geográficas":"Intereses"}</h3>
    {creativo ? <p className="break-words">{etiquetas[valor]||"ID actual"} · {valor}</p> :
      <div className="flex flex-wrap gap-1">{valor.map(id=><button key={id} type="button" className={clase}
        onClick={()=>cambiar(valor.filter(x=>x!==id))}>{etiquetas[id]||id} ×</button>)}
        {!valor.length && <span>{zona?"Selecciona una zona.":"Sin filtro de intereses."}</span>}</div>}
    <div className="flex flex-wrap gap-2">
      {creativo && <button type="button" disabled={busy} className={clase}
        onClick={()=>buscar("","del_conjunto")}>Del mismo conjunto</button>}
      {!creativo && <input aria-label={zona?"Buscar zona":"Buscar interés"} placeholder={zona?"Ciudad, estado o país":"Buscar interés"}
        value={q} disabled={busy} onChange={e=>{setQ(e.target.value);setResultados([]);}}
        className="min-w-0 flex-1 rounded-lg border p-2"/>}
      <button type="button" className={clase} disabled={busy||(!creativo&&q.trim().length<2)}
        onClick={()=>buscar()}>{busy?"Consultando…":creativo?"Biblioteca filtrada":"Buscar"}</button>
    </div>
    {aviso && <p role="status">{aviso}</p>}
    <div className="max-h-44 overflow-auto">{resultados.map(x=><button type="button" key={x.id}
      disabled={busy||(creativo?valor===x.id:valor.includes(x.id))}
      className="flex w-full items-center gap-2 border-b p-2 text-left hover:bg-slate-50 disabled:opacity-40"
      onClick={()=>{cambiar(creativo?x.id:[...valor,x.id].sort(),x); if(creativo){setResultados([]);setCursor("");setAviso("");}}}>
      {x.foto && <img alt="" className="h-12 w-12 rounded object-cover" src={x.foto}/>}
      <span className="break-words min-w-0">
        {x.estado==="coinciden" && <strong className="block text-emerald-800">Destinos coincidentes · pendiente de validar</strong>}
        {x.estado==="conjunto" && <strong className="block text-blue-800">En otro anuncio del conjunto · pendiente de validar</strong>}
        {x.texto} · {x.id}</span></button>)}</div>
    {cursor && <button className={clase} type="button" disabled={busy} onClick={()=>buscar(cursor,origen)}>Siguiente página</button>}
  </section>;
}
