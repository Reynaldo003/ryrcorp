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
  if (token !== tokenZona(tipo, key, unidad, radio)) return false;
  if (tipo === "country") return /^[A-Z]{2}$/.test(key) && !unidad;
  return ["city", "region"].includes(tipo) && /^\d{1,32}$/.test(key) &&
    (!unidad || (tipo === "city" && radioValido(radio, unidad)));
}

// Compartida por creación y edición. La respuesta vieja nunca reemplaza la nueva búsqueda.
export function useBusquedaSegmentacion(cuenta, tipo, consulta, habilitado = true) {
  const query = consulta.trim();
  const clave = JSON.stringify([cuenta, tipo, query]);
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
          tipo + "&q=" + encodeURIComponent(query));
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

export function RadioCiudad({ unidad = "", radio = "", onChange, disabled = false }) {
  const valido = radioValido(radio, unidad);
  return <div className="flex flex-wrap items-end gap-2">
    <label className="text-xs">Cobertura
      <select disabled={disabled} value={unidad} onChange={e => {
        const nueva = e.target.value;
        onChange(nueva, nueva ? (unidad === "mile" && nueva === "kilometer" && valido
          ? String(Math.round(Number(radio) * 1.609344 * 100) / 100) : "20") : "");
      }} className="mt-1 block rounded-lg border bg-white px-2 py-1 text-sm">
        <option value="">Área de la ciudad</option>
        <option value="kilometer">Ciudad + radio (km)</option>
        {unidad === "mile" && <option value="mile">Radio existente (mi)</option>}
      </select>
    </label>
    {unidad && <label className="text-xs">Radio ({unidad === "mile" ? "mi" : "km"})
      <input type="text" inputMode="decimal" aria-invalid={!valido}
        disabled={disabled} value={radio} onChange={e => onChange(unidad, e.target.value)}
        className="mt-1 block w-28 rounded-lg border bg-white px-2 py-1 text-sm"/>
    </label>}
    {!valido && <span role="alert" className="text-xs text-rose-700">Introduce un radio positivo válido.</span>}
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
