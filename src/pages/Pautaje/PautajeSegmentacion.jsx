import { useEffect, useState } from "react";
import { http } from "../../lib/apiClient";

const API = "/pautaje/api";
const LIMIT = 100000; // Cota estructural existente en Django; Meta decide el rango del perfil.

export function radioValido(radio, unidad) {
  return !unidad ? (radio == null || radio === "") : (["kilometer", "mile"].includes(unidad) &&
    /^\d+(?:\.\d+)?$/.test(String(radio ?? "")) &&
    Number.isFinite(Number(radio)) && Number(radio) > 0 && Number(radio) < LIMIT);
}

export function separarZona(token) {
  const [tipo, key, unidad, radio] = token.split(":");
  return { tipo, key, unidad: unidad || "", radio: radio ?? "" };
}

export function tokenZona(tipo, key, unidad = "", radio = "") {
  return tipo + ":" + key + (unidad ? ":" + unidad + ":" + radio : "");
}

export function normalizarZona(token) {
  const { tipo, key, unidad, radio } = separarZona(token);
  if (!unidad || !radioValido(radio, unidad)) return token;
  const [entero, decimal = ""] = String(radio).split(".");
  const a = entero.replace(/^0+(?=\d)/, "");
  const b = decimal.replace(/0+$/, "");
  return tokenZona(tipo,key,unidad,a+(b?"."+b:""));
}

export function zonaValida(token) {
  const { tipo, key, unidad, radio } = separarZona(token);
  if (!key || token !== tokenZona(tipo, key, unidad, radio)) return false;
  if (tipo === "custom") return coordenadasValidas(...key.split(",")) && key.split(",").length === 2 &&
    Boolean(unidad) && radioValido(radio, unidad);
  if (tipo === "country") return /^[A-Z]{2}$/.test(key) && !unidad;
  return ["city", "region"].includes(tipo) && /^\d{1,32}$/.test(key) &&
    (!unidad || (tipo === "city" && radioValido(radio, unidad)));
}

// Compartida por creación y edición. La respuesta vieja nunca reemplaza la nueva búsqueda.
export function useBusquedaSegmentacion(cuenta, tipo, consulta, habilitado = true, pais = "", estado = "") {
  const query = consulta.trim();
  const clave = JSON.stringify([cuenta, tipo, query, pais, estado]);
  const activo = Boolean(habilitado && cuenta && query.length >= 2);
  const [resultado, setResultado] = useState(null);
  const [intento, reintentar] = useState(0);
  useEffect(() => {
    if (!activo) { setResultado(null); return; }
    let vigente = true;
    setResultado(null);
    const timer = setTimeout(async () => {
      try {
        const data = await http(API + "/cuentas/" + cuenta + "/segmentacion/buscar/?tipo=" +
          tipo + "&q=" + encodeURIComponent(query) + (tipo === "ubicacion" ? "&pais=" + encodeURIComponent(pais) + "&estado=" + encodeURIComponent(estado) : ""));
        if (!Array.isArray(data?.resultados)) throw new Error("Respuesta no reconocida");
        if (vigente) setResultado({ clave, filas: data.resultados, error: "" });
      } catch {
        if (vigente) setResultado({ clave, filas: [], error: "No se pudo consultar el catálogo de Meta. Reintenta la búsqueda." });
      }
    }, 450);
    return () => { vigente = false; clearTimeout(timer); };
  }, [activo, clave, intento]);
  const actual = activo && resultado?.clave === clave ? resultado : null;
  return { resultados: actual?.filas || [], cargando: activo && !actual, error: actual?.error || "",
    reintentar: () => { setResultado(null); reintentar(n => n + 1); } };
}

// Los campos de radio conservan decimales, pero nunca aceptan letras, signos
// ni exponentes. Se rechaza toda edición inválida, incluso texto pegado.
export function entradaRadio(valor) {
  const texto=String(valor ?? "");
  if (/[^0-9.,]/.test(texto) || !/^\d*(?:[.,]\d*)?$/.test(texto)) return null;
  const normalizado=texto.replace(",",".");
  return normalizado.startsWith(".") ? "0"+normalizado : normalizado;
}
export function CampoRadio({ value, onChange, unidad="kilometer", disabled=false, className="" }) {
  return <div className={"flex items-center rounded-lg border bg-white focus-within:ring-2 focus-within:ring-blue-200 "+(radioValido(value,unidad)?"border-slate-300":"border-rose-400")+" "+className}>
    <input type="text" inputMode="decimal" autoComplete="off" aria-label={"Radio en "+(unidad==="mile"?"millas":"kilómetros")}
      aria-invalid={!radioValido(value,unidad)} disabled={disabled} value={value}
      onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}}
      onChange={e=>{const siguiente=entradaRadio(e.target.value);if(siguiente!==null)onChange(siguiente);}}
      className="min-w-0 w-full bg-transparent px-3 py-2 text-sm font-semibold outline-none disabled:opacity-60"/>
    <span aria-hidden="true" className="shrink-0 border-l border-slate-200 px-3 py-2 text-xs font-medium text-slate-500">{unidad==="mile"?"mi":"km"}</span>
  </div>;
}

export function RadioCiudad({ unidad = "", radio = "", onChange, disabled = false, obligatorio = false }) {
  const valido = radioValido(radio, unidad);
  return <div className="space-y-1.5">
    <div className="flex flex-wrap items-end gap-2">
      {(!obligatorio || unidad!=="kilometer") && <label className="min-w-0 text-xs font-medium text-slate-600">Cobertura
        <select disabled={disabled} value={unidad} onChange={e => {
          const nueva = e.target.value;
          onChange(nueva, nueva ? (unidad === "mile" && nueva === "kilometer" && valido
            ? String(Math.round(Number(radio) * 1.609344 * 100) / 100) : "20") : "");
        }} className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm">
          {!obligatorio && <option value="">Área de la ciudad</option>}
          <option value="kilometer">{obligatorio ? "Radio (km)" : "Ciudad + radio (km)"}</option>
          {unidad === "mile" && <option value="mile">Radio existente (mi)</option>}
        </select>
      </label>}
      {unidad && <div className="w-36 min-w-0">
        <div className="mb-1 text-xs font-medium text-slate-600">Radio de cobertura</div>
        <CampoRadio unidad={unidad} disabled={disabled} value={radio} onChange={v=>onChange(unidad,v)}/>
      </div>}
    </div>
    {!valido && <p role="alert" className="text-xs text-rose-700">Introduce un radio positivo válido.</p>}
  </div>;
}

// Mismo rango adulto admitido por Django en creación y edición.
export const EDAD_MIN = 18;
export const EDAD_MAX = 65;
export function edadesDisponibles(lado, otra) {
  const n = Number(otra);
  const valida = Number.isInteger(n) && n >= EDAD_MIN && n <= EDAD_MAX;
  const desde = lado === "max" && valida ? n : EDAD_MIN;
  const hasta = lado === "min" && valida ? n : EDAD_MAX;
  return Array.from({length: hasta - desde + 1}, (_, i) => desde + i);
}
export function EdadSeleccion({ lado, value, otra, onChange, opcional = false, ...props }) {
  const opciones = edadesDisponibles(lado, otra);
  return <select {...props} value={String(value ?? "")} onChange={e => {
    const v = e.target.value;
    if ((opcional && v === "") || opciones.includes(Number(v))) onChange(v);
  }}>
    {opcional && <option value="">Sin definir</option>}
    {value !== "" && value != null && !opciones.includes(Number(value)) &&
      <option value={String(value)} disabled>{value} · fuera del rango</option>}
    {opciones.map(n => <option key={n} value={String(n)}>{lado === "max" && n === EDAD_MAX ? "65+" : n}</option>)}
  </select>;
}

export function coordenadasValidas(lat, lon) {
  return [lat, lon].every(v => /^-?\d+(?:\.\d+)?$/.test(String(v ?? "")) && Number.isFinite(Number(v))) &&
    Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180;
}
export const clavePin = (lat, lon) => [lat, lon].map(v => (Number(Number(v).toFixed(7)) === 0 ? "0" : Number(v).toFixed(7).replace(/\.?0+$/, ""))).join(",");
export function FiltrosGeo({pais, estado, cambiarPais, cambiarEstado, compacto=false}) {
  return <div className={"grid grid-cols-2 gap-2 "+(compacto?"min-w-0":"my-2")}>
    <label className="min-w-0 text-xs text-slate-600">País
      <select className={"block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm "+(compacto?"mt-1":"")} value={pais} onChange={e=>cambiarPais(e.target.value)}>
        <option value="MX">México</option><option value="">Todos los países</option><option value="US">Estados Unidos</option><option value="CA">Canadá</option>
      </select>
    </label>
    <label className="min-w-0 text-xs text-slate-600">{compacto?"Estado (opcional)":"Estado / región (opcional)"}
      <input className={"block w-full rounded-lg border border-slate-300 p-2 text-sm "+(compacto?"mt-1":"")} placeholder="Ej. Veracruz" value={estado} onChange={e=>cambiarEstado(e.target.value)}/>
    </label>
  </div>;
}
export function EnlaceMapa({latitude, longitude}) {
  if (!coordenadasValidas(latitude, longitude)) return <span className="text-xs text-slate-500">Sin coordenadas confirmadas por Meta</span>;
  return <a className="text-xs underline text-blue-700" href={`https://www.openstreetmap.org/?mlat=${Number(latitude)}&mlon=${Number(longitude)}#map=12/${Number(latitude)}/${Number(longitude)}`} target="_blank" rel="noopener noreferrer">Ver centro en mapa · {latitude}, {longitude}</a>;
}
export function MarcadorGeo({agregar, disabled=false}) {
  const [lat,setLat] = useState("");
  const [lon,setLon] = useState("");
  const [radio,setRadio] = useState("20");
  const valido = coordenadasValidas(lat,lon) && radioValido(radio,"kilometer");
  return <details className="my-2 rounded-lg border p-3">
    <summary className="cursor-pointer text-sm font-semibold">Agregar marcador por coordenadas</summary>
    <div className="grid grid-cols-2 gap-2 mt-3">
      <label className="text-xs">Latitud<input disabled={disabled} value={lat} onChange={e=>setLat(e.target.value)} className="w-full rounded-lg border p-2" placeholder="Latitud decimal"/></label>
      <label className="text-xs">Longitud<input disabled={disabled} value={lon} onChange={e=>setLon(e.target.value)} className="w-full rounded-lg border p-2" placeholder="Longitud decimal"/></label>
      <label className="text-xs">Radio (km)<CampoRadio disabled={disabled} value={radio} onChange={setRadio}/></label>
      <button type="button" disabled={disabled || !valido} className="self-end rounded-lg bg-[#131E5C] text-white p-2 text-sm disabled:opacity-40" onClick={()=>{
        const key=clavePin(lat,lon), [latitude,longitude]=key.split(",").map(Number);
        agregar({type:"custom",key,name:"Marcador "+key,latitude,longitude,radius:Number(radio),distance_unit:"kilometer"});
      }}>Agregar marcador</button>
    </div>
    {valido && <EnlaceMapa latitude={lat} longitude={lon}/>}
    <p className="mt-2 text-xs text-slate-500">Comprueba el centro y el radio antes de aplicar. Meta debe validar la cobertura.</p>
  </details>;
}
