import { EdadSeleccion, RadioCiudad, radioValido, useBusquedaSegmentacion } from "./PautajeSegmentacion";
import { canales, alternarCanal, opcionesMensajeria } from "./utilidades";
import { useEffect, useMemo, useState, useRef } from "react";
import { http } from "../../lib/apiClient";
import {

  CheckCircle2,
  LockKeyhole,
  MapPin,
  LayoutList,
  Smartphone,
  Clapperboard,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";

const LISTA_VACIA = [];
const BILLING_EVENTS = [
  ["IMPRESSIONS", "Impresiones"],
  ["LINK_CLICKS", "Clics en enlace"],
  ["THRUPLAY", "Reproducciones ThruPlay"],
  ["APP_INSTALLS", "Instalaciones de aplicación"],
];

const OPTIMIZATION_BY_OBJECTIVE = {
  OUTCOME_AWARENESS: [["REACH", "Alcance"]],
  OUTCOME_TRAFFIC: [["LANDING_PAGE_VIEWS", "Visitas a la página de destino"]],
  OUTCOME_ENGAGEMENT: [["CONVERSATIONS", "Conversaciones"]],
  OUTCOME_LEADS: [["CONVERSATIONS", "Conversaciones"], ["LEAD_GENERATION", "Clientes potenciales"]],
};

const BID_STRATEGIES = [
  ["LOWEST_COST_WITHOUT_CAP", "Mayor volumen"],
  ["LOWEST_COST_WITH_BID_CAP", "Límite de puja"],
  ["COST_CAP", "Límite de costo"],
];

const PUJA_AUTOMATICA = "LOWEST_COST_WITHOUT_CAP";
const PUJAS_CON_IMPORTE = ["LOWEST_COST_WITH_BID_CAP", "COST_CAP"];

const DESTINATION_TYPES = [...opcionesMensajeria, ["ON_AD", "Formulario instantáneo"]];
const sinDestinoExplicito = objetivo => ["OUTCOME_AWARENESS", "OUTCOME_TRAFFIC"].includes(objetivo);

const COUNTRY_NAMES = { MX: "México", US: "Estados Unidos", CA: "Canadá" };
const API = "/pautaje/api";

function mensajeErrorApi(error, fallback) {
  const raw = String(error?.message || error || "");
  const pareceHtml = /<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>]|Page not found at|Using the URLconf defined in|Request Method:/i.test(raw)
    || /&lt;!doctype\s+html|&lt;html[\s&gt;]/i.test(raw);
  if (pareceHtml || /\b404\b/.test(raw)) {
    return "El servidor no reconoce esta ruta de Pautaje. Comprueba la versión del backend y reinicia Django.";
  }
  const limpio = raw.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
  return limpio ? limpio.slice(0, 220) : fallback;
}

function presupuestoCampana(campana) {
  return Number(campana?.presupuesto_diario) > 0 ? campana.presupuesto_diario :
    Number(campana?.presupuesto_total) > 0 ? campana.presupuesto_total : null;
}

function opcionesConversacion(campana, destino) {
  return opcionesMensajeria.some(([id]) => id === destino) &&
    OPTIMIZATION_BY_OBJECTIVE[campana?.objetivo]?.some(([id]) => id === "CONVERSATIONS");
}

function toAmount(value) {
  if (value === null || value === undefined || value === "") return "";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(parsed) : "";
}

function toLocalDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function toIsoDateTime(value) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function locationLabel(item) {
  return [item?.name, item?.region, item?.country_name || COUNTRY_NAMES[item?.country_code]]
    .filter(Boolean)
    .join(", ");
}

function readLocations(targeting = {}) {
  const geo = targeting?.geo_locations || {};
  const locations = [];
  (geo.countries || []).forEach((code) => {
    const key = String(code || "").trim();
    if (key) locations.push({ key, type: "country", name: COUNTRY_NAMES[key] || key });
  });
  (geo.regions || []).forEach((item) => {
    if (item?.key) locations.push({ ...item, key: String(item.key), type: "region", name: item.name || item.key });
  });
  (geo.cities || []).forEach((item) => {
    if (item?.key) locations.push({ ...item, key: String(item.key), type: "city", name: item.name || item.key, ...(item.radius == null ? {distance_unit: ""} : {}) });
  });
  return locations.filter((item, index, all) => (
    all.findIndex((candidate) => candidate.type === item.type && candidate.key === item.key) === index
  ));
}

function readInterests(targeting = {}) {
  return (targeting?.flexible_spec || [])
    .flatMap((spec) => spec?.interests || [])
    .filter((item) => item?.id)
    .map((item) => ({ id: String(item.id), name: String(item.name || item.id) }))
    .filter((item, index, all) => all.findIndex((candidate) => candidate.id === item.id) === index);
}

function buildTargeting(base, locations, ageMin, ageMax, gender, interests) {
  const targeting = { ...(base || {}) };
  const geo = { ...(targeting.geo_locations || {}) };
  const countries = locations.filter((item) => item.type === "country").map((item) => item.key);
  const regions = locations.filter((item) => item.type === "region").map((item) => ({ key: item.key }));
  const cities = locations.filter((item) => item.type === "city").map((item) => ({
    key: item.key,
    ...(item.distance_unit && item.radius !== undefined && item.radius !== "" ?
      { radius: Number(item.radius), distance_unit: item.distance_unit } : {}),
  }));

  if (countries.length) geo.countries = countries;
  else delete geo.countries;
  if (regions.length) geo.regions = regions;
  else delete geo.regions;
  if (cities.length) geo.cities = cities;
  else delete geo.cities;

  if (Object.keys(geo).length) targeting.geo_locations = geo;
  else delete targeting.geo_locations;

  if (ageMin !== "" && ageMax !== "") {
    targeting.age_min = Number(ageMin);
    targeting.age_max = Number(ageMax);
  } else {
    delete targeting.age_min;
    delete targeting.age_max;
  }

  if (gender === "male") targeting.genders = [1];
  else if (gender === "female") targeting.genders = [2];
  else delete targeting.genders;

  const existingSpecs = Array.isArray(targeting.flexible_spec)
    ? targeting.flexible_spec.map((spec) => ({ ...spec }))
    : [];
  let interestSpecIndex = existingSpecs.findIndex((spec) => Array.isArray(spec.interests));
  const nextSpecs = existingSpecs.map((spec) => ({ ...spec }));

  if (interests.length) {
    if (interestSpecIndex < 0) {
      nextSpecs.push({ interests: interests.map((item) => ({ id: item.id, name: item.name })) });
    } else {
      nextSpecs[interestSpecIndex] = {
        ...nextSpecs[interestSpecIndex],
        interests: interests.map((item) => ({ id: item.id, name: item.name })),
      };
    }
    targeting.flexible_spec = nextSpecs;
  } else {
    const withoutInterests = nextSpecs
      .map((spec) => {
        const { interests: _interests, ...rest } = spec;
        return rest;
      })
      .filter((spec) => Object.keys(spec).length > 0);
    if (withoutInterests.length) targeting.flexible_spec = withoutInterests;
    else delete targeting.flexible_spec;
  }

  return targeting;
}

const REDES = [
  { clave: "facebook", nombre: "Facebook", opciones: [["feed", "Feed"], ["story", "Stories"], ["facebook_reels", "Reels"]] },
  { clave: "instagram", nombre: "Instagram", opciones: [["stream", "Feed"], ["story", "Stories"], ["reels", "Reels"]] },
];

function posicionesGuardadas(base) {
  return Object.keys(base).filter((key) => key === "publisher_platforms" ||
    (key.endsWith("_positions") && !key.startsWith("effective_")));
}

function iniciarUbicaciones(base, editar) {
  const lista = (valor) => Array.isArray(valor) ? valor : [];

  const elegidas = {};
  for (const red of REDES) {
    const configuradas = lista(base[red.clave + "_positions"]);
    elegidas[red.clave] = red.opciones.map(([id]) => id).filter((id) => configuradas.includes(id));

  }
  return { modo: editar ? "conservar" : "auto", elegidas, confirmar: false };
}

function prepararUbicaciones(base, seleccion) {
  const { modo, elegidas, confirmar } = seleccion;
  const llaves = posicionesGuardadas(base);
  const datos = { ...base };
  const original = llaves.map((key) => {
    const valor = base[key];
    return Array.isArray(valor) ? valor.join(", ") : String(valor || "");
  }).filter(Boolean).join(" · ");
  if (modo === "conservar") {
    return { datos, resumen: original || "Sin restricciones de plataforma registradas", error: "" };
  }
  const errorCambio = llaves.length && !confirmar
    ? "Confirma el reemplazo de las ubicaciones anteriores o selecciona Conservar." : "";
  llaves.forEach((key) => { delete datos[key]; });
  if (modo === "auto") return { datos, resumen: "Meta elige las ubicaciones disponibles", error: errorCambio };
  const redes = REDES.filter(({ clave }) => elegidas[clave].length);
  const fb = elegidas.facebook;
  const ig = elegidas.instagram;
  let error = "";
  if (!redes.length) error = "Selecciona al menos una ubicación de entrega.";
  if (fb.includes("story") && !fb.includes("feed") && !ig.includes("story")) {
    error = "Para Facebook Stories agrega Feed de Facebook o Stories de Instagram.";
  }
  if (fb.includes("story") && !error) {
    const dispositivos = base.device_platforms;
    if (Array.isArray(dispositivos) && dispositivos.length && !dispositivos.includes("mobile")) {
      error = "El conjunto solo admite escritorio. Quita Facebook Stories para conservar esa restricción.";
    } else {
      datos.device_platforms = ["mobile"];
    }
  }
  if (redes.length) datos.publisher_platforms = redes.map((red) => red.clave);
  const resumen = redes.map(({ clave, nombre, opciones }) => {
    datos[clave + "_positions"] = [...elegidas[clave]];
    return nombre + " · " + opciones.filter(([id]) => elegidas[clave].includes(id)).map(([, etiqueta]) => etiqueta).join(", ");
  }).join("  /  ");
  return { datos, resumen, error: error || errorCambio };
}

function UbicacionesEntrega({ base, valor, cambiar, editar, resultado }) {
  const modos = [...(editar ? [["conservar", "Conservar"]] : []), ["auto", "Automáticas"], ["manual", "Manuales"]];
  const previas = posicionesGuardadas(base);
  function alternar(clave, id) {
    const actual = valor.elegidas[clave];
    const nueva = actual.includes(id) ? actual.filter((v) => v !== id) : [...actual, id];
    cambiar({ ...valor, elegidas: { ...valor.elegidas, [clave]: nueva } });
  }
  return (
    <section aria-labelledby="rr-posiciones" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="rr-posiciones" className="text-sm font-bold text-[#131E5C]">Ubicaciones de entrega</h3>
          <p className="mt-1 text-xs text-slate-500">Elige dónde aparecerán los anuncios.</p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {modos.map(([id, titulo]) => (
            <button key={id} type="button" aria-pressed={valor.modo === id}
              onClick={() => cambiar({ ...valor, modo: id, confirmar: false })}
              className={`rounded-lg px-3 py-2 text-xs font-bold ${valor.modo === id ? "bg-[#131E5C] text-white" : "text-slate-600 hover:bg-white"}`}>
              {titulo}
            </button>
          ))}
        </div>
      </div>
      {valor.modo === "manual" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {REDES.map(({ clave, nombre, opciones }) => (
            <fieldset key={clave} className="min-w-0 rounded-xl border border-slate-200 px-3 pb-3 pt-1">
              <legend className="px-1 text-sm font-semibold text-slate-800">{nombre}</legend>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {opciones.map(([id, titulo]) => {
                  const activa = valor.elegidas[clave].includes(id);
                  const Icono = titulo === "Feed" ? LayoutList : titulo === "Stories" ? Smartphone : Clapperboard;
                  return (
                    <button key={id} type="button" aria-pressed={activa} aria-label={nombre + " " + titulo}
                      onClick={() => alternar(clave, id)}
                      className={`flex flex-col items-center gap-2 rounded-lg border py-3 text-xs font-semibold ${activa
                        ? "border-[#244B9A] bg-blue-50 text-[#131E5C]" : "border-slate-200 text-slate-500 hover:bg-slate-50"}`}>
                      <Icono size={19} aria-hidden="true" />{titulo}
                      <span className={`h-1.5 w-1.5 rounded-full ${activa ? "bg-blue-700" : "bg-slate-200"}`} />
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}
      {valor.modo === "manual" && valor.elegidas.facebook.includes("story") && (
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Facebook Stories limita la entrega de todo el conjunto a dispositivos móviles.</p>
      )}
      {valor.modo !== "conservar" && previas.length > 0 && (
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <input type="checkbox" checked={valor.confirmar} onChange={(e) => cambiar({ ...valor, confirmar: e.target.checked })} />
          <span>Reemplazar la selección anterior, incluidas las ubicaciones avanzadas.
            <span className="mt-1 block break-words">{prepararUbicaciones(base, { ...valor, modo: "conservar" }).resumen}</span>
          </span>
        </label>
      )}
      <div aria-live="polite" className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
        {resultado.resumen && <p className="break-words font-semibold text-[#131E5C]">{resultado.resumen}</p>}
        {resultado.error && <p className="font-semibold text-amber-800">{resultado.error}</p>}
        {valor.modo === "manual" && valor.elegidas.instagram.length > 0 &&
          <p>La identidad de Instagram se elige en el anuncio. Esta selección solo define la entrega.</p>}
        {valor.modo === "auto" && <p>Puede incluir otras plataformas compatibles. Las restricciones de dispositivos existentes se mantienen.</p>}
      </div>
    </section>
  );
}

function mostrarFecha(valor) {
  return new Date(valor).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
}

function ValidacionDjango({ cuenta, borrador, alAutorizar = () => {} }) {
  const [resultado, setResultado] = useState(null);
  const [consultando, setConsultando] = useState(false);
  const [error, setError] = useState("");
  const [limites, setLimites] = useState(null);
  const modo = "validate_only";
  const vigente = useRef(false);
  const consultaLock = useRef(false);
  const [permisoCreacion, setPermisoCreacion] = useState(null);
  const [autorizado, setAutorizado] = useState(false);
  const validar = async () => {
    if (consultaLock.current || !vigente.current) return;
    consultaLock.current = true;
    alAutorizar(null);
    setAutorizado(false);
    setLimites(null);
    setPermisoCreacion(null);
    setConsultando(true);
    setError("");
    setResultado(null);
    try {
      const url = `${API}/cuentas/${cuenta}/campanas/${borrador.campaign_id}/validar-con-meta/`;
      const datos = await http(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(borrador),
      });
      if (datos?.solo_lectura !== false || datos.modo !== "validate_only" || datos.cuenta !== String(cuenta) ||
          datos.campana !== String(borrador.campaign_id) || !Array.isArray(datos.comprobaciones) ||
          !datos.comprobaciones.length || !datos.comprobaciones.every(x =>
            ["ok", "aviso", "error"].includes(x?.estado) && typeof x.titulo === "string" && typeof x.mensaje === "string")) {
        throw new Error();
      }
      if (!vigente.current) return;
      const filas = datos.comprobaciones;
      if (!filas.some(x => x.estado === "error" || (x.titulo === "Validación de Meta" && x.estado === "ok"))) {
        throw new Error();
      }
      setLimites(datos.limites);
      setPermisoCreacion(datos.creacion_habilitada === true);
      setResultado(filas);
      if (datos.creacion_habilitada === true && typeof datos.autorizacion_creacion === "string" &&
          !filas.some(x => x.estado === "error") &&
          filas.some(x => x.titulo === "Validación de Meta" && x.estado === "ok")) {
        setAutorizado(true);
        alAutorizar({ ticket: datos.autorizacion_creacion, clave: JSON.stringify([cuenta, borrador]), vence: Date.now() + 600000 });
      }
    } catch (e) {
      if (!vigente.current) return;
      const estado = Number(e?.status || e?.response?.status);
      setError([401, 403].includes(estado) ? "Comprueba tu sesión y tus permisos de gestión de Pautaje." :
        estado === 404 ? "Verifica las rutas de Pautaje y sincroniza la campaña de esta cuenta." :
        estado === 409 ? "Comprueba el modo compartido de Pautaje en Django." :
        "No se pudo validar. Comprueba el servidor de Django y vuelve a intentarlo.");
    } finally {
      consultaLock.current = false;
      if (vigente.current) setConsultando(false);
    }
  };
  // Solo al entrar explícitamente en el resumen final, no en cada paso del formulario.
  useEffect(() => {
    vigente.current = true;
    const id = setTimeout(validar, 0);
    return () => { vigente.current = false; clearTimeout(id); };
  }, []);
  const errores = resultado?.filter(x => x.estado === "error").length;
  const avisos = resultado?.filter(x => x.estado === "aviso").length;
  return (
    <section aria-busy={consultando} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold text-[#131E5C]">Comprobación en Django</h3>
        <button type="button" data-consulta="borrador" disabled={consultando} onClick={validar}
          className="rounded-xl bg-[#131E5C] px-4 py-2 font-semibold text-white disabled:opacity-60">
          {consultando ? "Validando…" : autorizado ? "Renovar validación" : "Validar con Meta"}
        </button>
      </div>
      <p className="text-xs text-slate-600">Django comprueba los activos y solicita a Meta una validación sin crear ni activar conjuntos.</p>
      {limites?.fin && <p className="text-sm font-medium">Cierre informado por Meta · {mostrarFecha(limites.fin)} (hora del navegador)</p>}
      {consultando && modo === "validate_only" && <p role="status">Comprobando los campos del conjunto con Meta…</p>}
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      {resultado && <div aria-live="polite">
        <p className="mb-2 font-semibold">{errores ? "Revisión con errores" : modo === "validate_only" ? "Meta validó el conjunto sin crearlo" : avisos ? "Revisión con avisos" : "Comprobaciones de Django superadas"} · Errores {errores} · Avisos {avisos}</p>
        {resultado.filter(x => x.estado !== "ok").map(({estado, titulo, mensaje}, i) => (
          <div key={i} role={estado === "error" ? "alert" : undefined} className={`mb-2 rounded-lg border p-3 text-sm ${estado === "error" ? "border-rose-200 bg-rose-50 text-rose-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
            <strong>{titulo}</strong><p className="mt-1">{mensaje}</p>
          </div>
        ))}
        <details className="rounded-lg border border-slate-200 bg-white px-3 py-2" open={!errores && !avisos}>
          <summary className="cursor-pointer text-sm font-medium text-emerald-800">{resultado.filter(x => x.estado === "ok").length} comprobaciones correctas</summary>
          <ul className="mt-2 divide-y divide-slate-200">
            {resultado.filter(x => x.estado === "ok").map(({titulo, mensaje}, i) => (
              <li key={i} className="py-2 text-sm"><strong className="text-emerald-800">✓ · {titulo}</strong><p className="text-slate-700">{mensaje}</p></li>
            ))}
          </ul>
        </details>
      </div>}
      {modo === "validate_only" && resultado && !errores && permisoCreacion === false && <p className="text-xs text-slate-600">El servidor mantiene deshabilitada la creación.</p>}
    </section>
  );
}

export default function PautajeAdSetDialog({
  open,
  account,
  campaign,
  campaigns = LISTA_VACIA,
  adSet,
  saving = false,
  saveError = "",
  onDismissError,
  onClose,
  onCreated,
  puedeActivar,
}) {
  const [campaignId, setCampaignId] = useState("");
  const [campaignSearch, setCampaignSearch] = useState("");
  const [name, setName] = useState("");
  const [optimizationGoal, setOptimizationGoal] = useState("LEAD_GENERATION");
  const [billingEvent, setBillingEvent] = useState("IMPRESSIONS");
  const [budgetType, setBudgetType] = useState("daily");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [bidStrategy, setBidStrategy] = useState(PUJA_AUTOMATICA);
  const [bidAmount, setBidAmount] = useState("");
  const [contextoPuja, setContextoPuja] = useState(null);
  const [consultaPuja, setConsultaPuja] = useState(0);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [destinationType, setDestinationType] = useState("");
  const [status, setStatus] = useState("PAUSED");
  const [formError, setFormError] = useState("");
  const [panel, setPanel] = useState(0);

  const [ubicaciones, setUbicaciones] = useState(() => iniciarUbicaciones({}, false));
  const [revision, setRevision] = useState(null);
  const [autorizacion, setAutorizacion] = useState(null);
  const [creando, setCreando] = useState(false);
  const [confirmado, setConfirmado] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [incierto, setIncierto] = useState(false);
  const [errorCreacion, setErrorCreacion] = useState("");
  const bloqueoCreacion = useRef(false);
  const [targetingBase, setTargetingBase] = useState({});
  const [advantage, setAdvantage] = useState("0");
  const [selectedLocations, setSelectedLocations] = useState([]);
  const [locationQuery, setLocationQuery] = useState("");
  const { resultados: locationResults, cargando: locationLoading, error: locationError, reintentar: reintentarUbicaciones } = useBusquedaSegmentacion(account?.id, "ubicacion", locationQuery, open);
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [gender, setGender] = useState("all");
  const [interestQuery, setInterestQuery] = useState("");
  const { resultados: interestResults, cargando: interestLoading, error: interestError, reintentar: reintentarIntereses } = useBusquedaSegmentacion(account?.id, "interes", interestQuery, open);
  const [selectedInterests, setSelectedInterests] = useState([]);

  const [pages, setPages] = useState([]);
  const [pagesCuenta, setPagesCuenta] = useState("");
  const [pageSearch, setPageSearch] = useState("");
  const [pagesLoading, setPagesLoading] = useState(false);
  const [pagesError, setPagesError] = useState("");
  const [pagesWarning, setPagesWarning] = useState("");
  const [pagesSource, setPagesSource] = useState("");
  const [promotedPageId, setPromotedPageId] = useState("");

  const selectedCampaign = useMemo(
    () => campaigns.find((item) => String(item.meta_id) === String(campaignId)) || campaign || null,
    [campaigns, campaignId, campaign],
  );
  const campaignsFiltered = useMemo(() => {
    const needle = campaignSearch.trim().toLocaleLowerCase("es-MX");
    if (!needle) return campaigns;
    return campaigns.filter((item) => [item.nombre, item.objetivo]
      .some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle)));
  }, [campaigns, campaignSearch]);
  const hasCampaignBudget = Boolean(
    presupuestoCampana(selectedCampaign),
  );
  const clavePuja = JSON.stringify([account?.id, campaignId]);
  const pujaConfirmada = contextoPuja?.clave === clavePuja && contextoPuja?.estrategia;
  const estrategiaVigente = hasCampaignBudget ? (pujaConfirmada || "") : bidStrategy;
  const requiereImporte = PUJAS_CON_IMPORTE.includes(estrategiaVigente);
  const perfilEspecial = sinDestinoExplicito(selectedCampaign?.objetivo);
  const esTrafico = selectedCampaign?.objetivo === "OUTCOME_TRAFFIC";
  const objectiveOptions = (OPTIMIZATION_BY_OBJECTIVE[selectedCampaign?.objetivo] || []).filter(([id]) => perfilEspecial || (destinationType === "ON_AD" ? id === "LEAD_GENERATION" : id === "CONVERSATIONS"));
  const currency = account?.moneda || "MXN";
  const budgetLocked = (hasCampaignBudget);
  const hasUnlistedGeo = Boolean(
    targetingBase?.geo_locations?.zips?.length || targetingBase?.geo_locations?.custom_locations?.length,
  );
  const pagesFiltered = useMemo(() => {
    const needle = pageSearch.trim().toLocaleLowerCase("es-MX");
    const filtered = !needle ? pages : pages.filter((item) => [item.name, item.category]
      .some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle)));
    const selected = pages.find((item) => String(item.id) === String(promotedPageId));
    if (selected && !filtered.some((item) => String(item.id) === String(selected.id))) {
      return [selected, ...filtered];
    }
    return filtered;
  }, [pages, pageSearch, promotedPageId]);

  useEffect(() => {
    if (!open) return;
    const initialCampaignId = campaign?.meta_id || adSet?.campana_meta_id || "";
    const initialCampaign = campaigns.find(
      (item) => String(item.meta_id) === String(initialCampaignId),
    ) || campaign || null;
    const campaignHasBudget = Boolean(
      presupuestoCampana(initialCampaign),
    );
    const currentDaily = adSet?.presupuesto_diario;
    const currentLifetime = adSet?.presupuesto_total;
    const initialTargeting = adSet?.targeting && typeof adSet.targeting === "object"
      ? adSet.targeting
      : {};

    setCampaignId(String(initialCampaignId));
    setCampaignSearch("");
    setName(adSet?.nombre || "");
    setOptimizationGoal(
      adSet?.objetivo_optimizacion
      || (OPTIMIZATION_BY_OBJECTIVE[initialCampaign?.objetivo]?.[0]?.[0] || ""),
    );
    setBillingEvent(adSet?.evento_facturacion || "IMPRESSIONS");
    if (currentDaily !== null && currentDaily !== undefined) {
      setBudgetType("daily");
      setBudgetAmount(toAmount(currentDaily));
    } else if (currentLifetime !== null && currentLifetime !== undefined) {
      setBudgetType("lifetime");
      setBudgetAmount(toAmount(currentLifetime));
    } else if (campaignHasBudget) {
      setBudgetType("campaign");
      setBudgetAmount("");
    } else {
      setBudgetType("daily");
      setBudgetAmount("");
    }
    setBidStrategy(adSet?.estrategia_puja || PUJA_AUTOMATICA);
    setBidAmount(toAmount(adSet?.importe_puja));
    setStartTime(toLocalDateTime(adSet?.inicio));
    setEndTime(toLocalDateTime(adSet?.fin));
    setDestinationType(sinDestinoExplicito(initialCampaign?.objetivo) ? "UNDEFINED" : adSet?.tipo_destino || "");
    setStatus(String(adSet?.estado || "PAUSED").toUpperCase() === "ACTIVE" ? "ACTIVE" : "PAUSED");

    setTargetingBase(initialTargeting);
    setAdvantage("0");
    setRevision(null);
    setAutorizacion(null);
    setConfirmado(null);
    setIncierto(false);
    setConfirmacion(null);
    setErrorCreacion("");
    setPanel(0);
    setUbicaciones(iniciarUbicaciones(initialTargeting, false));
    setSelectedLocations(readLocations(initialTargeting));
    setAgeMin(initialTargeting.age_min === undefined ? "" : String(initialTargeting.age_min));
    setAgeMax(initialTargeting.age_max === undefined ? "" : String(initialTargeting.age_max));
    const initialGenders = initialTargeting.genders || [];
    setGender(initialGenders.includes(1) && !initialGenders.includes(2) ? "male" : initialGenders.includes(2) && !initialGenders.includes(1) ? "female" : "all");
    setSelectedInterests(readInterests(initialTargeting));
    setLocationQuery("");
    setInterestQuery("");
    setPageSearch("");
    setPromotedPageId(String(adSet?.objeto_promocionado?.page_id || ""));
    setFormError("");
  }, [open, campaign, adSet, campaigns, account?.id]);

  useEffect(() => {
    if (!open || !account?.id || !campaignId || !hasCampaignBudget) return;
    let active = true;
    setContextoPuja({clave: clavePuja, cargando: true});
    setRevision(null);
    setAutorizacion(null);
    http(`${API}/cuentas/${account.id}/campanas/${campaignId}/validar-borrador/`)
      .then(datos => {
        if (!active) return;
        if (datos?.cuenta !== String(account.id) || datos?.campana !== String(campaignId) ||
            datos?.presupuesto_campana !== true || !BID_STRATEGIES.some(([id]) => id === datos.estrategia_puja)) {
          throw new Error("No se confirmó la estrategia de campaña.");
        }
        setContextoPuja({clave: clavePuja, estrategia: datos.estrategia_puja});
        if (!PUJAS_CON_IMPORTE.includes(datos.estrategia_puja)) setBidAmount("");
      })
      .catch(() => {
        if (active) setContextoPuja({clave: clavePuja, error: "No se pudo confirmar la puja vigente. Sincroniza la campaña o vuelve a consultar."});
      });
    return () => { active = false; };
  }, [open, account?.id, campaignId, hasCampaignBudget, clavePuja, consultaPuja]);

  useEffect(() => {
    if (!open || !account?.id) return undefined;
    let active = true;
    setPages([]);
    setPagesCuenta("");
    setPagesLoading(true);
    setPagesError("");
    setPagesWarning("");
    setPagesSource("");
    http(`${API}/cuentas/${account.id}/identidades/`)
      .then((payload) => {
        if (!active) return;
        const visibles = Array.isArray(payload?.pages) ? payload.pages : [];
        setPages(visibles);
        setPagesCuenta(String(account.id));
        setPagesWarning(String(payload?.advertencia_paginas || ""));
        setPagesSource(String(payload?.fuente_paginas || ""));
      })
      .catch((error) => {
        if (active) setPagesError(mensajeErrorApi(error, "No fue posible consultar las páginas de la cuenta."));
      })
      .finally(() => {
        if (active) setPagesLoading(false);
      });
    return () => { active = false; };
  }, [open, account?.id]);

  useEffect(() => {
    if (open && pagesCuenta === String(account?.id) && pages.length === 1 && pages[0]?.id && !promotedPageId) {
      setPromotedPageId(String(pages[0].id));
    }
  }, [open, account?.id, pagesCuenta, pages, promotedPageId]);

  const [directorio, setDirectorio] = useState(null);
  const [seleccionLocal, setSeleccionLocal] = useState("");
  const [consultaDirectorio, setConsultaDirectorio] = useState(0);
  const mensajes = opcionesMensajeria.some(([id]) => id === destinationType);
  const usaWA = mensajes && destinationType.includes("WHATSAPP");
  const usaIG = mensajes && destinationType.includes("INSTAGRAM_DIRECT");
  // La página única se resuelve al abrir. Anticipar el directorio mientras
  // se rellenan General y Audiencia; no esperar a que se elija WhatsApp.
  const paginaVisible = pagesCuenta === String(account?.id) && pages.some(page => String(page.id) === promotedPageId);
  const pedirLineas = paginaVisible && !perfilEspecial;
  const consultarCanales = paginaVisible && (pedirLineas || usaIG);
  const conjuntoConsulta = ("");
  const claveDirectorio = JSON.stringify([account?.id, promotedPageId, pedirLineas, conjuntoConsulta, consultaDirectorio]);
  const datosCanal = directorio?.clave === claveDirectorio ? directorio : null;
  const lineas = datosCanal?.lineas || [];
  const destinoWA = datosCanal?.destino;
  const actual = destinoWA?.estado === "confirmado" ? destinoWA.fin : "";
  const prevista = lineas.find(x => x.origen + "|" + x.fin === seleccionLocal);
  const resumenWA = ("Elige la línea para el borrador");
  const vistaWA = prevista?.vista_previa;
  const borradorWA = usaWA && vistaWA && String(vistaWA.page_id) === String(promotedPageId) &&
    /^\d{4,9}$/.test(prevista.fin) && vistaWA.whatsapp_phone_number === "•••• " + prevista.fin
    ? { page_id: String(promotedPageId), whatsapp_phone_number: vistaWA.whatsapp_phone_number } : null;
  const diferente = prevista && actual && prevista.fin !== actual;
  useEffect(() => {
    setSeleccionLocal("");
    setDirectorio(null);
    if (!open || !account?.id || !promotedPageId || !consultarCanales) return;
    let vigente = true;
    const parametros = new URLSearchParams({ page_id: promotedPageId });
    if (pedirLineas) parametros.set("lineas", "1");
    if (conjuntoConsulta) parametros.set("conjunto_id", conjuntoConsulta);
    const url = `${API}/cuentas/${account.id}/identidades/?${parametros}`;
    http(url).then(data => {
      if (!vigente) return;
      if (String(data?.page_id) !== String(promotedPageId)) throw new Error();
      const cuentaIG = data.estado_vinculo === "coincide" && data.instagram_accounts?.length === 1
        ? data.instagram_accounts[0] : null;
      const destino = data.mensajeria?.destino;
      const actualizada = destino?.estado === "confirmado" && conjuntoConsulta &&
        String(destino.conjunto_id) === conjuntoConsulta;
      const linea = actualizada && data.mensajeria?.lineas?.find(x => x.fin === destino.fin);
      setSeleccionLocal(linea ? linea.origen + "|" + linea.fin : "");
      setDirectorio({
        clave: claveDirectorio,
        destino: destino?.estado === "confirmado" && !actualizada ? null : destino,
        vinculo: ["coincide", "solo_pagina", "conexion_visible"].includes(data.estado_vinculo),
        instagram: cuentaIG?.username ? "@" + cuentaIG.username.replace(/^@/, "") : cuentaIG?.name || (String(data.page_id) === String(promotedPageId) && data.detalle_instagram) || "Vínculo sin confirmar",
        lineas: data.mensajeria?.lineas || [],
        avisos: data.mensajeria?.avisos || (pedirLineas ? ["No se recibió el directorio. Revisa la actualización de Django."] : []),
      });
    }).catch(() => {
      if (vigente) setDirectorio({ clave: claveDirectorio, instagram: "Consulta no disponible", avisos: ["No se pudieron consultar las identidades."] });
    });
    return () => { vigente = false; };
  }, [open, account?.id, promotedPageId, pedirLineas, consultarCanales, conjuntoConsulta, claveDirectorio]);

  if (!open) return null;

  const addLocation = (item) => {
    if (!item?.key) return;
    const next = {
      ...item,
      key: String(item.key),
      type: String(item.type || item.location_type || "").toLowerCase(),
      name: String(item.name || item.key),
    };
    if (!["country", "region", "city"].includes(next.type)) return;
    setSelectedLocations((current) => (
      current.some((candidate) => candidate.type === next.type && candidate.key === next.key)
        ? current
        : [...current, next]
    ));
    setLocationQuery("");
  };

  const addInterest = (item) => {
    if (!item?.id) return;
    const next = { id: String(item.id), name: String(item.name || item.id) };
    setSelectedInterests((current) => (
      current.some((candidate) => candidate.id === next.id) ? current : [...current, next]
    ));
    setInterestQuery("");
  };

  const entrega = prepararUbicaciones(targetingBase, ubicaciones);
  const cambiarDestino = (nuevo) => {
    setDestinationType(nuevo);
    
    if (nuevo === "ON_AD" && selectedCampaign?.objetivo === "OUTCOME_LEADS") {
      setOptimizationGoal("LEAD_GENERATION");
      setBillingEvent("IMPRESSIONS");
    } else if (opcionesConversacion(selectedCampaign, nuevo)) {
      setOptimizationGoal("CONVERSATIONS");
      setBillingEvent("IMPRESSIONS");
    } else if (mensajes && optimizationGoal === "CONVERSATIONS" && !opcionesMensajeria.some(([id]) => id === nuevo)) {
      setOptimizationGoal(objectiveOptions[0]?.[0] || "");
    }
  };

  const submit = (event) => {
    event.preventDefault();
    setFormError("");
    // Reveal the first invalid field before asking the browser to focus it.
    const invalid = event.currentTarget?.querySelector("input:invalid, select:invalid");
    if (invalid) {
      setPanel(Number(invalid.closest("[data-panel]")?.dataset.panel || 0));
      requestAnimationFrame(() => { invalid.focus(); invalid.reportValidity(); });
      return;
    }

    if (saving || bloqueoCreacion.current || confirmado) return;
    if (entrega.error) {
      setPanel(2);
      setFormError(entrega.error);
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setPanel(0);
      setFormError("Escribe un nombre para el conjunto de anuncios.");
      return;
    }
    if (!campaignId || ((String(selectedCampaign?.meta_id) !== campaignId))) {
      setPanel(0);
      setFormError("Selecciona la campaña a la que pertenecerá el conjunto.");
      return;
    }
    if (!selectedLocations.length && !hasUnlistedGeo) {
      setPanel(1);
      setFormError("Agrega al menos una ubicación para definir dónde se mostrará el anuncio.");
      return;
    }
    if (selectedLocations.some(item => item.type === "city" && !radioValido(item.radius, item.distance_unit))) {
      setPanel(1); setFormError("Revisa el radio de cada ciudad."); return;
    }
    if ((ageMin === "") !== (ageMax === "")) {
      setPanel(1);
      setFormError("Completa las dos edades o deja ambos campos vacíos.");
      return;
    }
    if (ageMin !== "" && ageMax !== "") {
      const min = Number(ageMin);
      const max = Number(ageMax);
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 18 || max > 65 || min > max) {
        setPanel(1);
        setFormError("El rango de edad debe estar entre 18 y 65 años, y la edad mínima no puede superar la máxima.");
        return;
      }
    }

    const amount = budgetAmount === "" ? null : Number(budgetAmount);
    if (budgetType !== "campaign" && (!Number.isFinite(amount) || amount <= 0)) {
      setPanel(0);
      setFormError("Indica un presupuesto mayor que cero.");
      return;
    }
    if (budgetType === "campaign" && !hasCampaignBudget) {
      setPanel(0);
      setFormError("La campaña no tiene presupuesto configurado. Define un presupuesto para el conjunto.");
      return;
    }
    if ((startTime && !toIsoDateTime(startTime)) || (endTime && !toIsoDateTime(endTime))) {
      setPanel(0);
      setFormError("Revisa el formato de las fechas.");
      return;
    }
    if (startTime && endTime && new Date(startTime) >= new Date(endTime)) {
      setPanel(0);
      setFormError("La fecha de fin debe ser posterior a la fecha de inicio.");
      return;
    }

    const targeting = buildTargeting(
      entrega.datos,
      selectedLocations,
      ageMin,
      ageMax,
      gender,
      selectedInterests,
    );
    // En creación enviamos siempre una elección explícita; en edición conservamos Meta.
    targeting.targeting_automation = { advantage_audience: Number(advantage) };
    // Mantener las estructuras avanzadas que el editor visual no representa.
    
    if (!targeting.geo_locations || !Object.keys(targeting.geo_locations).length) {
      setPanel(1);
      setFormError("La segmentación necesita al menos una ubicación válida.");
      return;
    }

    const payload = ({
          campaign_id: campaignId,
          name: cleanName,
          billing_event: billingEvent,
          optimization_goal: optimizationGoal,
          targeting,
        });

    
    const budgetMinor = amount === null ? null : Math.round(amount * 100);
    if (budgetType === "daily" && budgetMinor !== null) payload.daily_budget = budgetMinor;
    if (budgetType === "lifetime" && budgetMinor !== null) payload.lifetime_budget = budgetMinor;
    if (hasCampaignBudget && !pujaConfirmada) {
      setPanel(0);
      setFormError("Espera a que Meta confirme la estrategia de puja de la campaña.");
      return;
    }
    // La estrategia de campaña solo se declara como referencia al servidor;
    // Django la contrasta y elimina ese campo antes de enviar a Meta.
    payload.bid_strategy = estrategiaVigente || PUJA_AUTOMATICA;
    if (requiereImporte) {
      const parsedBid = Number(bidAmount);
      if (!Number.isFinite(parsedBid) || Math.round(parsedBid * 100) <= 0) {
        setPanel(0);
        setFormError("La estrategia vigente requiere un importe de puja mayor que cero.");
        return;
      }
      payload.bid_amount = Math.round(parsedBid * 100);
    }
    if (startTime) payload.start_time = toIsoDateTime(startTime);
    if (endTime) payload.end_time = toIsoDateTime(endTime);

    const promotedObject = ({});
    if (promotedPageId) promotedObject.page_id = String(promotedPageId);
    else delete promotedObject.page_id;
    // El teléfono del borrador se revisa por separado del objeto heredado.
    delete promotedObject.whatsapp_phone_number;
    if (!esTrafico && Object.keys(promotedObject).length) payload.promoted_object = promotedObject;
    if (destinationType.trim()) payload.destination_type = destinationType.trim();

      setAutorizacion(null);
      setRevision({ ...payload, targeting, status });
      setPanel(3);
  };

  const genderLabel = gender === "male" ? "Hombres" : gender === "female" ? "Mujeres" : "Todos";
  const ageLabel = ageMin && ageMax ? `${ageMin}–${Number(ageMax) === 65 ? "65+" : ageMax} años` : ageMin ? `Desde ${ageMin} años` : ageMax ? `Hasta ${Number(ageMax) === 65 ? "65+" : ageMax} años` : "Sin filtro de edad";
  const zonas = selectedLocations.map(item => locationLabel(item) + (item.radius && item.distance_unit ? " +" + item.radius + " " + (item.distance_unit === "mile" ? "mi" : "km") : "")).join(", ") || (hasUnlistedGeo ? "Zonas avanzadas" : "Sin zona seleccionada");
  const intereses = selectedInterests.length === 1 ? "1 interés" : selectedInterests.length ? `${selectedInterests.length} intereses` : "Sin filtro de intereses";
  const importe = budgetType === "campaign" ? presupuestoCampana(selectedCampaign) : budgetAmount;
  const monto = toAmount(importe) ? `${Number(importe).toLocaleString("es-MX", {maximumFractionDigits:2})} ${currency}` : "Sin monto disponible";
  const periodo = budgetType === "campaign" ? (Number(selectedCampaign?.presupuesto_diario) > 0 ? "Diario de campaña" : "Total de campaña") : budgetType === "daily" ? "Diario" : "Total";
  const pagina = pages.find(page => String(page.id) === String(promotedPageId))?.name;
  const cierre = (selectedCampaign?.fin) ? toLocalDateTime(selectedCampaign.fin) : "";
  const inicioCampana = (selectedCampaign?.inicio) ? toLocalDateTime(selectedCampaign.inicio) : "";
  const pendientes = (revision) ? [
    [!objectiveOptions.length, "Esta campaña no admite creación de conjuntos en el flujo actual.", 0],
    [!destinationType, "Selecciona un destino para completar el borrador.", 0],
    [mensajes && !opcionesConversacion(selectedCampaign, destinationType),
      "El formulario aún no valida conversaciones para este objetivo de campaña.", 0],
    [mensajes && opcionesConversacion(selectedCampaign, destinationType) && optimizationGoal !== "CONVERSATIONS",
      "Elige Conversaciones para revisar este borrador de mensajes.", 0],
    [mensajes && billingEvent !== "IMPRESSIONS", "Usa Impresiones para esta revisión de mensajes.", 0],
    [!mensajes && destinationType !== "ON_AD" && !(perfilEspecial && destinationType === "UNDEFINED"), "Elige un destino admitido.", 0],
    [perfilEspecial && (destinationType !== "UNDEFINED" || optimizationGoal !== objectiveOptions[0]?.[0] || billingEvent !== "IMPRESSIONS"), "Revisa la optimización del perfil.", 0],
    [destinationType === "ON_AD" && (selectedCampaign?.objetivo !== "OUTCOME_LEADS" || optimizationGoal !== "LEAD_GENERATION" || billingEvent !== "IMPRESSIONS"), "Selecciona Clientes potenciales y Formulario instantáneo.", 0],
    [!startTime, "Define la fecha de inicio del borrador.", 0],
    [startTime && new Date(startTime).getTime() <= Date.now(), "Elige una hora de inicio futura.", 0],
    [cierre && !endTime && !Number(selectedCampaign?.presupuesto_total) && budgetType !== "lifetime",
      "Indica una fecha final dentro del periodo de la campaña.", 0],
    [cierre && (startTime >= cierre || endTime > cierre), "Ajusta las fechas al cierre de la campaña.", 0],
    [!endTime && (budgetType === "lifetime" || (budgetType === "campaign" && Number(selectedCampaign?.presupuesto_total) > 0)),
      "Indica la fecha final para revisar el presupuesto total.", 0],
    [endTime && new Date(endTime).getTime() <= Date.now(), "La fecha final ya pasó.", 0],
    [!esTrafico && (!pagina || pagesLoading || pagesError), "Comprueba la página asociada en Entrega.", 2],
    [usaIG && !datosCanal?.vinculo, "Falta confirmar el vínculo de Instagram con la página.", 2],
    [usaWA && !borradorWA, "Elige una línea de WhatsApp verificada para la página.", 2],
  ].filter(([falta]) => falta) : [];
  const vistaCreacion = (revision) ? {
    ...revision,
    status: revision.status,
    targeting: Object.fromEntries(Object.entries(revision.targeting)
      .filter(([k]) => !/^effective_(publisher_platforms|device_platforms|.+_positions)$/.test(k))),
    ...(usaWA && borradorWA ? { promoted_object: borradorWA } : {}),
  } : null;
  const paso = panel === 3 && !revision ? 2 : panel;

  const claveCreacion = vistaCreacion && JSON.stringify([account?.id, vistaCreacion]);
  const puedeCrear = (paso === 3) && !pendientes.length && !creando && !confirmado && !incierto &&
    autorizacion?.clave === claveCreacion && autorizacion?.vence > Date.now() && Boolean(autorizacion?.ticket);
  const solicitarConfirmacion = () => {
    if (!puedeCrear || bloqueoCreacion.current) return;
    setConfirmacion({clave:claveCreacion,ticket:autorizacion.ticket});
  };
  const crearPausado = async () => {
    const solicitud=confirmacion;
    setConfirmacion(null);
    if (!solicitud || solicitud.clave!==claveCreacion || solicitud.ticket!==autorizacion?.ticket) return;
    if (!puedeCrear || bloqueoCreacion.current) return;
    if (Date.now() >= autorizacion.vence) { setAutorizacion(null); setErrorCreacion("La validación venció. Repite la revisión."); return; }
    bloqueoCreacion.current = true;
    setCreando(true);
    setErrorCreacion("");
    const ticket = autorizacion.ticket;
    setAutorizacion(null);
    try {
      const datos = await http(`${API}/cuentas/${account.id}/campanas/${vistaCreacion.campaign_id}/crear-pausado/`, {
        method: "POST", retryWithoutAuth:false, headers: {"Content-Type":"application/json"},
        body: JSON.stringify({borrador:vistaCreacion, autorizacion:ticket}),
      });
      if (!["creado","creado_pendiente"].includes(datos?.estado) || !/^\d{1,32}$/.test(datos?.meta_id || ""))
        throw new Error("No se confirmó la creación.");
      setConfirmado({...datos,confirmadoEn:new Date().toISOString()});
      if (datos.estado === "creado" && onCreated) {
        try { await onCreated({...datos}); } catch { setErrorCreacion("Creado en Meta. No fue posible consultar el registro local. No lo crees otra vez."); }
      }
    } catch (e) {
      setIncierto(true);
      setErrorCreacion("No se confirmó la operación. Comprueba Ads Manager antes de volver a intentarlo. La reserva impide reenviar el mismo nombre.");
    } finally {
      bloqueoCreacion.current = false;
      setCreando(false);
    }
  };

  const destino = perfilEspecial ? (esTrafico ? "Sitio web · enlace del creativo" : "Alcance · sin destino explícito") : DESTINATION_TYPES.find(([id]) => id === destinationType)?.[1] || destinationType;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-1 sm:p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pautaje-adset-dialog-title"
        className="flex h-[96dvh] max-h-[960px] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 bg-[#131E5C] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold uppercase tracking-wider text-indigo-200">
              Conjunto　/　{account?.nombre || account?.alias || "Cuenta publicitaria"}　/　{currency}
            </p>
            <h2 id="pautaje-adset-dialog-title" className="mt-1 text-lg font-bold leading-tight text-white sm:text-xl">
              {("Crear conjunto de anuncios")}
            </h2>
            <div className="mt-2 flex items-center gap-2 text-xs text-indigo-100">
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-1 font-semibold text-white">
                {(("Creación controlada"))}
              </span>
              <span className="truncate">{(selectedCampaign?.nombre || "Selecciona una campaña")}</span>
              {(campaignId) && <span className="hidden sm:inline">· ID de campaña {campaignId}</span>}
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={saving || creando} aria-label="Cerrar"
            className="shrink-0 rounded-full border border-white/30 bg-white/10 p-2 text-white hover:bg-white/20 disabled:opacity-50">
            <X className="h-4 w-4" />
          </button>
        </header>

        <nav aria-label="Secciones del conjunto" className="grid grid-cols-4 gap-1 border-b border-slate-200 bg-white px-1 sm:px-5">
          {["General", "Audiencia", "Entrega", "Revisión"].map((titulo, i) => (
            <button type="button" key={titulo} aria-current={paso === i ? "step" : undefined}
              onClick={() => setPanel(i)} disabled={saving || creando || Boolean(confirmado) || incierto || (i === 3 && !revision)}
              className={`border-b-2 py-3 text-xs font-semibold disabled:opacity-50 sm:text-sm ${paso === i ? "border-[#131E5C] bg-blue-50 text-[#131E5C]" : "border-transparent text-slate-600 hover:bg-slate-50"}`}>
              <span className="hidden sm:inline">{i + 1}. </span>{titulo}
            </button>
          ))}
        </nav>
        <form noValidate onSubmit={submit} onChange={() => { setRevision(null); setAutorizacion(null); setFormError(""); }}
          onClickCapture={(event) => {
            if (event.target.closest('button[type="button"]:not([data-consulta])')) {
              setRevision(null);
              setAutorizacion(null);
              setFormError("");
            }
          }}
          className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-3 sm:p-5"
            ref={node => { if (node) node.inert = saving || creando || Boolean(confirmado) || incierto || Boolean(confirmacion); if (node && node.dataset.actual !== String(paso)) { node.dataset.actual = String(paso); node.scrollTop = 0; } }}>
          <div data-panel="0" hidden={paso !== 0}>
          <div className="space-y-3">
          {(<div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">{("Creación controlada")}</p>
                <p className="mt-1 text-xs leading-5">Puedes preparar y revisar el conjunto. La revisión no modifica Meta. La creación requiere una validación y confirmación explícitas.</p>
              </div>
            </div>)}

          <div className="rounded-2xl border border-slate-200 bg-white p-4"><label className="block text-sm font-semibold text-slate-700">Estado inicial
                <select value={status} onChange={e=>setStatus(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
                  <option value="PAUSED">Pausado</option><option value="ACTIVE" disabled={!puedeActivar}>Activo</option>
                </select>
                {status === "ACTIVE" && <span className="mt-2 block rounded-lg bg-amber-50 p-2 text-xs font-normal text-amber-900">Puede iniciar entrega y generar gasto cuando todos los niveles estén activos y Meta lo apruebe. No se activarán otros niveles.</span>}
              </label></div>
          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <div className={(campaign) ? "min-w-0" : "sm:col-span-2"}>
              <label htmlFor="pautaje-adset-campaign" className="mb-1.5 block text-sm font-semibold text-slate-700">Campaña</label>
              {(campaign) ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  <p className="font-semibold">{selectedCampaign?.nombre || campaign?.nombre || adSet?.campana_nombre || "Campaña seleccionada"}</p>

                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={campaignSearch}
                      onChange={(event) => setCampaignSearch(event.target.value)}
                      placeholder="Buscar campaña por nombre u objetivo..."
                      className="min-w-0 w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]"
                    />
                  </div>
                  <select
                    id="pautaje-adset-campaign"
                    value={campaignId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      const nextCampaign = campaigns.find((item) => String(item.meta_id) === String(nextId));
                      setCampaignId(nextId);
                      setBidAmount("");
                      setBidStrategy(PUJA_AUTOMATICA);
                      setContextoPuja(null);
                      if (presupuestoCampana(nextCampaign)) {
                        setBudgetType("campaign");
                        setBudgetAmount("");
                      } else if (budgetType === "campaign") {
                        setBudgetType("daily");
                      }
                      setDestinationType(sinDestinoExplicito(nextCampaign?.objetivo) ? "UNDEFINED" : "");
                      const options = OPTIMIZATION_BY_OBJECTIVE[nextCampaign?.objetivo];
                      setOptimizationGoal(options?.[0]?.[0] || "");
                      setBillingEvent("IMPRESSIONS");
                    }}
                    required
                    className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C]"
                  >
                    <option value="">Selecciona una campaña ({campaignsFiltered.length} resultados)</option>
                    {campaignsFiltered.map((item) => (
                      <option key={item.meta_id} value={item.meta_id}>{item.nombre}</option>
                    ))}
                  </select>
                  {campaignsFiltered.length === 0 && <p className="text-xs text-amber-700">No hay campañas que coincidan con la búsqueda.</p>}
                </div>
              )}
            </div>

            <div className="min-w-0">
              <label htmlFor="pautaje-adset-name" className="mb-1.5 block text-sm font-semibold text-slate-700">Nombre del conjunto</label>
              <input
                id="pautaje-adset-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={500}
                required
                className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#131E5C]"
                placeholder="Ej. Leads · Córdoba · 25-55"
              />
            </div>

            <div>
              <label htmlFor="pautaje-adset-optimization" className="mb-1.5 block text-sm font-semibold text-slate-700">Objetivo de optimización</label>
              {objectiveOptions.length === 1 && objectiveOptions[0][0] === optimizationGoal ? <input id="pautaje-adset-optimization" readOnly value={objectiveOptions[0][1]} className="min-w-0 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm"/> : <select id="pautaje-adset-optimization" value={optimizationGoal} onChange={(event) => setOptimizationGoal(event.target.value)} className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C]">
                {objectiveOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                {!objectiveOptions.some(([value]) => value === optimizationGoal) && <option value={optimizationGoal}>{optimizationGoal}</option>}
              </select>}
            </div>

            <div>
              <label htmlFor="pautaje-adset-billing" className="mb-1.5 block text-sm font-semibold text-slate-700">Evento de facturación</label>
              <input id="pautaje-adset-billing" readOnly value={BILLING_EVENTS.find(([value]) => value === billingEvent)?.[1] || billingEvent} className="min-w-0 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm"/>
            </div>

            <h3 className="border-t border-slate-100 pt-3 text-sm font-bold text-[#131E5C] sm:col-span-2">Presupuesto y calendario</h3>
            {budgetType === "campaign" && budgetLocked ? (
              <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-blue-50 px-3 py-3 text-sm text-[#131E5C] sm:col-span-2">
                <span>{periodo}</span><strong>{monto}</strong>
              </div>
            ) : <>
            <div>
              <label htmlFor="pautaje-adset-budget-type" className="mb-1.5 block text-sm font-semibold text-slate-700">Presupuesto</label>
              <select id="pautaje-adset-budget-type" value={budgetType} onChange={(event) => setBudgetType(event.target.value)} disabled={budgetLocked} className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C] disabled:bg-slate-100">
                {hasCampaignBudget && <option value="campaign">Utilizar presupuesto de campaña</option>}
                <option value="daily">Diario</option>
                <option value="lifetime">Total</option>
              </select>
              {hasCampaignBudget && <p className="mt-1 text-[11px] text-slate-500">La campaña ya administra el presupuesto.</p>}
            </div>

            <div>
              <label htmlFor="pautaje-adset-budget-amount" className="mb-1.5 block text-sm font-semibold text-slate-700">Monto ({currency})</label>
              <input id="pautaje-adset-budget-amount" type="number" min="0.01" step="0.01" value={budgetAmount} onChange={(event) => setBudgetAmount(event.target.value)} disabled={budgetType === "campaign"} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#131E5C] disabled:bg-slate-100" placeholder="Ej. 300.00" />
            </div>

            </>}
            {hasCampaignBudget ? (
              <div className="sm:col-span-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-[#131E5C]">
                <p className="font-semibold">Estrategia administrada por la campaña</p>
                {pujaConfirmada ? <>
                  <p className="mt-1">{BID_STRATEGIES.find(([id]) => id === pujaConfirmada)?.[1]}</p>
                  <p className="mt-1 text-xs">{requiereImporte ? "Indica el límite para este conjunto." : "Meta no admite importe de puja para esta estrategia. Se omitirá automáticamente."}</p>
                </> : contextoPuja?.clave === clavePuja && contextoPuja?.error ? (
                  <p role="alert" className="mt-1 text-rose-800">{contextoPuja.error}</p>
                ) : <p role="status" className="mt-1">Consultando la estrategia vigente en Meta…</p>}
                <button type="button" data-consulta="puja" disabled={contextoPuja?.clave === clavePuja && contextoPuja?.cargando}
                  className="mt-2 text-xs font-semibold underline disabled:opacity-50" onClick={() => setConsultaPuja(n => n + 1)}>Volver a consultar</button>
              </div>
            ) : (
              <div className={requiereImporte ? "" : "sm:col-span-2"}>
                <label htmlFor="pautaje-adset-bid-strategy" className="mb-1.5 block text-sm font-semibold text-slate-700">Estrategia de puja</label>
                <select id="pautaje-adset-bid-strategy" value={bidStrategy} onChange={(event) => { setBidStrategy(event.target.value); setBidAmount(""); }} className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C]">
                  {BID_STRATEGIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                {!requiereImporte && <p className="mt-1 text-xs text-slate-500">Mayor volumen no requiere importe de puja.</p>}
              </div>
            )}
            {requiereImporte && <div className={hasCampaignBudget ? "sm:col-span-2" : ""}>
              <label htmlFor="pautaje-adset-bid-amount" className="mb-1.5 block text-sm font-semibold text-slate-700">Importe de puja ({currency})</label>
              <input id="pautaje-adset-bid-amount" type="number" min="0.01" step="0.01" required value={bidAmount} onChange={(event) => setBidAmount(event.target.value)} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#131E5C]" placeholder="Ej. 25.00" />
            </div>}

            <div>
              <label htmlFor="pautaje-adset-start" className="mb-1.5 block text-sm font-semibold text-slate-700">Fecha de inicio</label>
              <input id="pautaje-adset-start" type="datetime-local" min={inicioCampana || undefined} max={cierre || undefined} value={startTime} onChange={(event) => setStartTime(event.target.value)} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#131E5C]" />
            </div>
            <div>
              <label htmlFor="pautaje-adset-end" className="mb-1.5 block text-sm font-semibold text-slate-700">Fecha de finalización {budgetType === "daily" && !cierre || budgetType === "campaign" && !Number(selectedCampaign?.presupuesto_total) && !cierre ? "(opcional)" : "(requerida)"}</label>
              <input id="pautaje-adset-end" type="datetime-local" min={(startTime) ? startTime : undefined} max={cierre || undefined} value={endTime} onChange={(event) => setEndTime(event.target.value)} className="min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#131E5C]" />
            </div>

            {cierre && (
              <div className="rounded-xl bg-blue-50 p-3 text-sm text-[#131E5C] sm:col-span-2">
                <strong>Cierre de campaña en el CRM · {mostrarFecha(cierre)}</strong>
                <p className="text-xs">Hora del navegador. Django vuelve a consultar la fecha en Meta.</p>
                {new Date(cierre).getTime() <= Date.now() ?
                  <p role="alert">Esta campaña ya cerró. Sincroniza los datos o elige otra campaña.</p> :
                  <button type="button" onClick={() => setEndTime(cierre)} className="mt-2 font-semibold underline">Usar cierre como fecha final</button>}
              </div>
            )}

            <div className="sm:col-span-2">
              <fieldset>
                <legend className="text-sm font-semibold text-slate-700">Destino</legend>
                {perfilEspecial ? <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm">{esTrafico ? "Sitio web · el enlace y la página se verifican en el creativo existente." : "Alcance · página y creativo existentes."}</p> : <>
                {selectedCampaign?.objetivo === "OUTCOME_LEADS" && <div className="my-2 grid gap-2 sm:grid-cols-2">
                  <label className="flex gap-2 rounded-xl border p-3 text-sm"><input type="radio" checked={destinationType === "ON_AD"} onChange={() => cambiarDestino("ON_AD")} /> Formulario instantáneo</label>
                  <label className="flex gap-2 rounded-xl border p-3 text-sm"><input type="radio" checked={destinationType !== "ON_AD"} onChange={() => { cambiarDestino(""); setOptimizationGoal("CONVERSATIONS"); }} /> Mensajería</label>
                </div>}
                {destinationType === "ON_AD" ? <p className="text-xs text-slate-600">En el anuncio podrás reutilizar un creativo con formulario existente.</p> : <>
                <p className="mt-1 text-xs text-slate-500">Elige una o varias aplicaciones. Las ubicaciones del anuncio se configuran en Entrega.</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {canales.map(([id, label]) => {
                    const checked = mensajes && destinationType.includes(id);
                    return <label key={id} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${checked ? "border-blue-700 bg-blue-50 text-[#131E5C]" : "border-slate-200 text-slate-600"}`}>
                      <input type="checkbox" className="mt-1 accent-[#131E5C]" checked={checked}
                        onChange={() => cambiarDestino(alternarCanal(mensajes ? destinationType : "", id))}/>
                      <span className="min-w-0 break-words"><strong>{label}</strong>
                        {checked && <span className="mt-1 block text-xs">{!promotedPageId ? "Elige página en Entrega" :
                          id === "INSTAGRAM_DIRECT" ? datosCanal?.instagram || "Consultando…" :
                          id === "WHATSAPP" ? "Ver líneas en Entrega" : pagina || "Página seleccionada"}</span>}
                      </span>
                    </label>;
                  })}
                </div></>}</>}
              </fieldset>
            </div>
          </div>
          </div></div>

          <section data-panel="1" hidden={paso !== 1} className="bg-white space-y-4 rounded-2xl border border-slate-200 p-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-[#131E5C]/5 p-2 text-[#131E5C]"><Users className="h-5 w-5" /></div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Audiencia y segmentación</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">Elige al menos una zona. La edad, el género y los intereses son opcionales.</p>
              </div>
            </div>

            {(<div className="rounded-xl border border-slate-200 p-3">
                <label htmlFor="pautaje-adset-advantage" className="mb-1.5 block text-sm font-semibold text-slate-700">Público Advantage+</label>
                <select id="pautaje-adset-advantage" value={advantage} onChange={e => setAdvantage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="0">Desactivado · segmentación manual</option>
                  <option value="1">Activado · público Advantage+</option>
                </select>
                <p className="mt-2 text-xs text-slate-600">{advantage === "1"
                  ? "Meta puede ampliar el público más allá de algunas sugerencias de edad, género e intereses."
                  : "Se envía la segmentación elegida con la automatización de público Advantage+ desactivada."}</p>
              </div>)}

            <div>
              <label htmlFor="pautaje-location-search" className="mb-1.5 block text-sm font-semibold text-slate-700">Zonas geográficas <span className="text-rose-600">*</span></label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input id="pautaje-location-search" type="search" value={locationQuery} onChange={(event) => setLocationQuery(event.target.value)} placeholder="Buscar ciudad, estado o país..." className="min-w-0 w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]" />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Escribe al menos dos caracteres. Selecciona una o varias ubicaciones que Meta devuelva.</p>
              {locationLoading && <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Buscando ubicaciones...</p>}
              {locationError && <p role="alert" className="mt-2 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{locationError} <button type="button" data-consulta="ubicacion" className="underline" onClick={reintentarUbicaciones}>Reintentar</button></p>}
              {locationResults.length > 0 && (
                <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                  {locationResults.map((item) => (
                    <button key={`${item.type}-${item.key}`} type="button" onClick={() => addLocation(item)} className="flex w-full items-start justify-between gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-b-0 hover:bg-slate-50">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-800">{item.name}</span>
                        <span className="mt-0.5 block text-[11px] text-slate-500">{[item.region, item.country_name || COUNTRY_NAMES[item.country_code]].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase text-slate-600">{item.type === "city" ? "Ciudad" : item.type === "region" ? "Estado" : "País"}</span>
                    </button>
                  ))}
                </div>
              )}
              {locationQuery.trim().length >= 2 && !locationLoading && !locationError && locationResults.length === 0 && <p className="mt-2 text-xs text-slate-500">No se encontraron ubicaciones para esa búsqueda.</p>}
              {selectedLocations.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedLocations.map((item) => (
                    <div key={`${item.type}-${item.key}`} className="w-full space-y-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
                      <div className="flex items-center justify-between gap-2">
                        <span className="break-words min-w-0 font-semibold">{locationLabel(item)}</span>
                        <button type="button" onClick={() => setSelectedLocations((current) => current.filter((candidate) => !(candidate.type === item.type && candidate.key === item.key)))} className="rounded-full p-1 hover:bg-blue-100" aria-label={`Quitar ${item.name}`}><X className="h-4 w-4" /></button>
                      </div>
                      {item.type === "city" && <RadioCiudad unidad={item.radius !== undefined ? item.distance_unit : ""} radio={item.radius ?? ""}
                        onChange={(unidad, radio) => setSelectedLocations(current => current.map(candidate =>
                          candidate.type === item.type && candidate.key === item.key ? {...candidate, distance_unit: unidad, radius: radio} : candidate))}/>}
                    </div>
                  ))}
                </div>
              )}
              {hasUnlistedGeo && <p className="mt-2 text-[11px] text-slate-500">Este conjunto conserva ubicaciones avanzadas que no se muestran en el selector.</p>}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="pautaje-adset-age-min" className="mb-1.5 block text-sm font-semibold text-slate-700">Edad mínima</label>
                <EdadSeleccion id="pautaje-adset-age-min" lado="min" value={ageMin} otra={ageMax} onChange={setAgeMin} opcional className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C]" />
              </div>
              <div>
                <label htmlFor="pautaje-adset-age-max" className="mb-1.5 block text-sm font-semibold text-slate-700">Edad máxima</label>
                <EdadSeleccion id="pautaje-adset-age-max" lado="max" value={ageMax} otra={ageMin} onChange={setAgeMax} opcional className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C]" />
              </div>
              <div>
                <label htmlFor="pautaje-adset-gender" className="mb-1.5 block text-sm font-semibold text-slate-700">Género</label>
                <select id="pautaje-adset-gender" value={gender} onChange={(event) => setGender(event.target.value)} className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C]">
                  <option value="all">Todos</option>
                  <option value="male">Hombres</option>
                  <option value="female">Mujeres</option>
                </select>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">Rango adulto: 18 a 65+. Puedes dejar ambas edades sin definir. Si también eliges «Todos», no se agregan filtros de edad ni género.</p>

            <div>
              <label htmlFor="pautaje-interest-search" className="mb-1.5 block text-sm font-semibold text-slate-700">Intereses <span className="font-normal text-slate-400">(opcional)</span></label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input id="pautaje-interest-search" type="search" value={interestQuery} onChange={(event) => setInterestQuery(event.target.value)} placeholder="Buscar intereses en Meta..." className="min-w-0 w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]" />
              </div>
              {interestLoading && <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Buscando intereses...</p>}
              {interestError && <p role="alert" className="mt-2 rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{interestError} <button type="button" data-consulta="interes" className="underline" onClick={reintentarIntereses}>Reintentar</button></p>}
              {interestResults.length > 0 && (
                <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                  {interestResults.map((item) => (
                    <button key={item.id} type="button" onClick={() => addInterest(item)} className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-b-0 hover:bg-slate-50">
                      <span className="text-sm font-semibold text-slate-800">{item.name}</span>
                      <span className="text-[11px] text-slate-500">Agregar</span>
                    </button>
                  ))}
                </div>
              )}
              {interestQuery.trim().length >= 2 && !interestLoading && !interestError && interestResults.length === 0 && <p className="mt-2 text-xs text-slate-500">No se encontraron intereses para esa búsqueda.</p>}
              {selectedInterests.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedInterests.map((item) => (
                    <span key={item.id} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-violet-100 bg-violet-50 py-1 pl-3 pr-1.5 text-xs text-violet-900">
                      <span className="truncate">{item.name}</span>
                      <button type="button" onClick={() => setSelectedInterests((current) => current.filter((candidate) => candidate.id !== item.id))} className="rounded-full p-1 hover:bg-violet-100" aria-label={`Quitar interés ${item.name}`}><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">{selectedLocations.length || hasUnlistedGeo ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <MapPin className="h-4 w-4 text-amber-600" />} Resumen de audiencia</div>
              <p className="mt-1 text-xs leading-5 text-slate-600">{zonas} · {ageLabel} · {genderLabel} · {intereses}</p>
            </div>
          </section>

          <div data-panel="2" hidden={paso !== 2}>
          <div className="space-y-3">
          {esTrafico ? <p className="rounded-xl bg-white p-4 text-sm">La página se selecciona al crear el anuncio de tráfico.</p> : <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Página asociada</h3>

            </div>
            {pagesLoading && <p className="flex items-center gap-2 text-xs text-slate-500"><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Consultando páginas de Meta...</p>}
            {pagesError && <p role="alert" className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{pagesError}</p>}
            {pages.length > 5 && <input aria-label="Buscar página" type="search" value={pageSearch} onChange={(event) => setPageSearch(event.target.value)} disabled={pagesLoading || pages.length === 0} placeholder="Buscar página por nombre..." className="mb-2 min-w-0 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#131E5C] disabled:bg-slate-100" />}
            {!pagesLoading && !pagesError && pages.length === 1 && String(pages[0].id) === promotedPageId ?
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-sm">
                <span className="font-medium text-slate-800">{pages[0].name}</span>
                <span className="text-xs text-emerald-700">Asignada automáticamente</span>
              </div> : <select aria-label="Página asociada" value={promotedPageId} onChange={(event) => setPromotedPageId(event.target.value)} disabled={pagesLoading || (pages.length === 0 && !promotedPageId)} className="min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#131E5C] disabled:bg-slate-100">
              <option value="">Sin página asociada / no aplica</option>
              {promotedPageId && !pages.some((page) => String(page.id) === promotedPageId) && <option value={promotedPageId}>Página configurada anteriormente (no disponible en la consulta)</option>}
              {pagesFiltered.map((page) => <option key={page.id} value={page.id}>{page.name}</option>)}
            </select>}
            {pagesSource && !["cuenta", "ninguna"].includes(pagesSource) && <p className="text-[11px] text-slate-500">Origen de las páginas: {pagesSource === "mixta" ? "páginas promocionadas y otros activos autorizados" : pagesSource === "negocio" ? "activos del negocio asociado" : pagesSource === "usuario" ? "páginas promocionables del usuario" : "páginas asignadas al usuario comercial"}.</p>}
            {pagesWarning && <p role="status" className="rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-800">{pagesWarning}</p>}
            {!pagesLoading && pages.length === 0 && !pagesError && !pagesWarning && <p className="text-xs text-amber-700">No se encontraron páginas disponibles en Meta para esta cuenta.</p>}
          </section>}

          {usaWA && <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-bold text-[#131E5C]">WhatsApp · Directorio de Meta</h3>
            {!promotedPageId ? <p>Selecciona una página para revisar sus líneas.</p> : !pedirLineas ?
              <p className="text-sm">Directorio sin configurar para esta página.</p> : <>
              <p className="text-xs text-slate-600">{resumenWA}</p>
              <select aria-label="Línea de WhatsApp" disabled={!lineas.length} value={prevista ? seleccionLocal : ""} onChange={e => setSeleccionLocal(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">{!datosCanal ? "Cargando líneas…" : lineas.length ? (("Selecciona una línea para el borrador")) : "Sin líneas confirmadas"}</option>
                {lineas.map(x => <option key={x.origen+"|"+x.fin} value={x.origen+"|"+x.fin}>•••• {x.fin} · {x.nombre || x.origen}{x.origen!=="Directorio de Meta" ? " · "+x.origen : ""}</option>)}
              </select>
              {!datosCanal && <p role="status" className="text-xs">Consultando Meta…</p>}
              {datosCanal?.avisos?.map(aviso => <p key={aviso} className="text-xs text-slate-600">{aviso}</p>)}
              {datosCanal && !lineas.length && <button type="button" onClick={()=>setConsultaDirectorio(n=>n+1)} className="text-xs font-semibold text-[#131E5C] underline">Volver a consultar líneas</button>}
              {diferente && <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Elegiste •••• {prevista.fin} para revisar. El conjunto sigue usando •••• {actual}.</p>}
              <p className="text-xs text-slate-500">Líneas de cuentas WhatsApp, número principal de la página y referencias de conjuntos sincronizados de esta cuenta. El origen no garantiza vínculo vigente; Meta lo comprobará en Revisión.</p>
            </>}
          </section>}
          <UbicacionesEntrega base={targetingBase} valor={ubicaciones} editar={false}
            cambiar={(nueva) => { setUbicaciones(nueva); setFormError(""); setRevision(null); setAutorizacion(null); }}
            resultado={entrega} />
          </div></div>
          <div hidden={paso !== 3}>

          {revision && (
            <div role="status" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-800">
              <strong className="flex items-center gap-2 text-[#131E5C]"><CheckCircle2 size={18} className="text-emerald-600"/> {confirmado ? "Resultado de creación en Meta" : "Revisión local · Sin creación en Meta"}</strong>
              <dl className="divide-y divide-slate-100">
                {[
                  ["Campaña", selectedCampaign?.nombre || campaign?.nombre || adSet?.campana_nombre],
                  ["Conjunto", revision.name],
                  ...(([])),
                  ["ID de campaña", campaignId],
                  ["Optimización", objectiveOptions.find(([id]) => id === revision.optimization_goal)?.[1] || revision.optimization_goal],
                  ["Facturación", BILLING_EVENTS.find(([id]) => id === revision.billing_event)?.[1] || revision.billing_event],
                  ["Estado", revision.status === "ACTIVE" ? "Activo" : "Pausado"],
                  [periodo, monto],
                  ["Estrategia de puja", (BID_STRATEGIES.find(([id]) => id === estrategiaVigente)?.[1] || "Por confirmar") + (hasCampaignBudget ? " · De campaña" : "")],
                  ...(requiereImporte ? [["Importe de puja", `${bidAmount} ${currency}`]] : []),
                  ["Calendario", [startTime, endTime].map((v,i) => v ? new Date(v).toLocaleString("es-MX", {dateStyle:"medium",timeStyle:"short"}) : i ? "Sin fecha final" : "Sin fecha inicial").join(" – ")],
                  ...(([["Público Advantage+", revision.targeting?.targeting_automation?.advantage_audience === 1 ? "Activado · admite expansión" : "Desactivado · manual"]])),
                  ["Audiencia", [zonas, ageLabel, genderLabel, selectedInterests.map(item => item.name).join(", ") || intereses].join(" · ")],
                  ["Página", esTrafico ? "Se seleccionará en el anuncio" : pagina || (promotedPageId ? "Página configurada anteriormente" : "Sin página")],
                  ["Destino", destino || "Sin especificar"],
                  ...(usaIG ? [["Instagram", datosCanal?.instagram || "Sin confirmar"]] : []),
                  ...(([])),
                  ...(usaWA && prevista && prevista.fin !== actual ? [["WhatsApp · selección local", "•••• " + prevista.fin + (diferente ? " · Difiere de la línea del conjunto" : " · Solo revisión")]] : []),
                  ["Ubicaciones", entrega.resumen]
                ].map(([label, value]) => <div key={label} className="grid gap-1 py-2 sm:grid-cols-3">
                  <dt className="text-slate-500">{label}</dt><dd className="break-words font-medium sm:col-span-2">{value}</dd>
                </div>)}
              </dl>
              {usaWA && (borradorWA ? (
                <details className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-[#131E5C]">Borrador de WhatsApp · {borradorWA.whatsapp_phone_number}</summary>
                  <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify({ promoted_object: borradorWA }, null, 2)}</pre>
                  <p className="mt-2 text-xs text-slate-600">Vista local con número oculto. La publicación requiere validación de Meta.</p>
                </details>
              ) : (
                <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  {prevista ? "No se pudo comprobar el borrador de la línea elegida." : "Elige una línea en Entrega para preparar el destino de WhatsApp."}
                </p>
              ))}
              <p className="text-xs text-slate-600">Meta aún debe confirmar la compatibilidad del objetivo, el destino y el creativo con las ubicaciones.</p>

              {vistaCreacion && <>
                {pendientes.length > 0 ? (
                  <section className="rounded-xl bg-amber-50 p-3 text-amber-950">
                    <h3 className="font-bold">Borrador incompleto · {pendientes.length} pendientes</h3>
                    {pendientes.map(([, aviso, tab]) => (
                      <button type="button" key={aviso} data-consulta="ajuste" onClick={() => setPanel(tab)}
                        className="block py-1 text-left underline underline-offset-2">{aviso}</button>
                    ))}
                  </section>
                ) : <p className="rounded-xl bg-blue-50 p-3 text-[#131E5C]">Django solicita una validación final de Meta. No se crea el conjunto hasta que confirmes.</p>}
                {!pendientes.length && !incierto && !confirmado && ((mensajes || destinationType === "ON_AD" || perfilEspecial) ? (
                  <ValidacionDjango key={JSON.stringify([account?.id, vistaCreacion])}
                    cuenta={account?.id} borrador={vistaCreacion} alAutorizar={setAutorizacion} />
                ) : <p className="text-sm text-slate-600">El destino no está admitido para validación.</p>)}
                <details className="rounded-xl border border-slate-200 p-3">
                  <summary className="cursor-pointer font-semibold">Ver borrador completo · JSON local</summary>
                  <p className="my-2 text-xs">Importes del conjunto en centavos para MXN y fechas en UTC. El presupuesto administrado por la campaña se omite. Los números ocultos son solo para revisión. {perfilEspecial && "UNDEFINED es una etiqueta local que no se envía a Meta."}</p>
                  <pre className="max-h-80 overflow-auto rounded-lg bg-slate-50 p-3 text-xs">{JSON.stringify(vistaCreacion, null, 2)}</pre>
                </details>
              </>}
              <details>
                <summary className="cursor-pointer font-semibold">Ver configuración de entrega</summary>
                <pre className="mt-2 overflow-auto rounded-lg bg-white p-3">{JSON.stringify(
                  Object.fromEntries([...posicionesGuardadas(revision.targeting), "device_platforms"]
                    .filter((key) => revision.targeting[key] !== undefined)
                    .map((key) => [key, revision.targeting[key]])), null, 2)}</pre>
              </details>
            </div>
          )}

          </div></div>
          {saveError && (
            <div role="alert" className="max-h-[28vh] shrink-0 overflow-y-auto border-t border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950">
              <div className="flex items-center justify-between gap-3">
                <strong>{("No se confirmó la creación del conjunto")}</strong>
                <button type="button" data-consulta="cerrar-error" aria-label="Cerrar aviso" onClick={onDismissError} className="rounded p-1 hover:bg-rose-100"><X size={16}/></button>
              </div>
              <p className="whitespace-pre-wrap break-words">{String(saveError)}</p>
              {(<p className="mt-2 text-xs">Antes de reintentar, busca el conjunto en Meta para evitar duplicados.</p>)}
            </div>
          )}
          {confirmado && <div role="status" className={`shrink-0 border-t p-3 text-sm ${confirmado.estado === "creado" ? "bg-emerald-50 text-emerald-950" : "bg-amber-50 text-amber-950"}`}>
            <strong>{confirmado.estado === "creado" ? (status === "ACTIVE" ? "Conjunto creado activo" : "Conjunto creado en pausa") : "ID recibido · confirmación o sincronización pendiente"}</strong>
            <p>ID Meta: {confirmado.meta_id}</p>
            {confirmado.estado !== "creado" && <p>{confirmado.detail}</p>}
            <p className="text-xs mt-1">Confirmación CRM: {mostrarFecha(confirmado.confirmadoEn)}</p>
            {confirmado.estado === "creado" && errorCreacion && onCreated && (
              <button type="button" disabled={creando} data-consulta="actualizar" className="mt-2 underline disabled:opacity-50"
                onClick={async () => {
                  if (creando) return;
                  setCreando(true);
                  try {
                    await onCreated({...confirmado});
                    setErrorCreacion("");
                  } catch {
                    setErrorCreacion("Creado en Meta. El registro local aún no está disponible. No lo crees otra vez.");
                  } finally { setCreando(false); }
                }}>{creando ? "Consultando…" : "Reintentar consulta local"}</button>
            )}
            {confirmado.estado === "creado_pendiente" && <p className="mt-2">No lo vuelvas a crear. Espera la reconciliación del CRM y comprueba el ID en Meta.</p>}
          </div>}
          {errorCreacion && <p role="alert" className="shrink-0 bg-rose-50 px-4 py-2 text-sm text-rose-800">{errorCreacion}</p>}
          {formError && <p role="alert" className="max-h-20 overflow-auto bg-rose-50 px-4 py-2 text-sm text-rose-800">{formError}</p>}
          <footer className="grid grid-cols-2 items-center gap-2 border-t border-slate-200 p-3 sm:flex sm:justify-end sm:px-5">
            <span className="hidden items-center gap-1 text-xs text-slate-600 sm:mr-auto sm:flex">
              Estado inicial: {status === "ACTIVE" ? "Activo" : "Pausado"}
            </span>
            <button type="button" onClick={onClose} disabled={saving || creando} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{confirmado ? "Finalizar" : "Cancelar"}</button>
            {paso < 2 && <button type="button" onClick={() => setPanel(paso + 1)} disabled={saving || creando || Boolean(confirmado) || incierto} className="rounded-xl bg-[#131E5C] px-4 py-2.5 text-sm font-semibold text-white">Siguiente</button>}
            {paso === 2 && <button type="submit" value="revisar" disabled={saving || creando || Boolean(confirmado) || incierto} className="rounded-xl border border-[#131E5C] px-4 py-2.5 text-sm font-semibold text-[#131E5C] hover:bg-slate-50">Revisar conjunto</button>}
            {paso === 3 && <button type={("button")} data-consulta="crear-pausado" value="enviar" onClick={(solicitarConfirmacion)} disabled={(!puedeCrear || saving)} className="col-span-2 rounded-xl bg-[#131E5C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D2D80] disabled:cursor-not-allowed disabled:opacity-50">
              {creando && confirmado ? "Consultando listado..." : saving || creando ? "Guardando..." : confirmado ? (confirmado.estado === "creado" ? (status === "ACTIVE" ? "Creado activo" : "Creado en pausa") : "ID recibido") : (status === "ACTIVE" ? "Crear conjunto activo" : "Crear conjunto pausado")}
            </button>}
          </footer>
        </form>
        {confirmacion && <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/65 p-4" onKeyDown={e=>{if(e.key==="Escape")setConfirmacion(null);if(e.key==="Tab"){const botones=e.currentTarget.querySelectorAll("button");if(e.shiftKey&&document.activeElement===botones[0]){e.preventDefault();botones[1].focus();}else if(!e.shiftKey&&document.activeElement===botones[1]){e.preventDefault();botones[0].focus();}}}}>
          <section role="alertdialog" aria-modal="true" aria-labelledby="confirmar-conjunto-titulo" className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <header className="bg-[#131E5C] p-4 text-white"><h3 id="confirmar-conjunto-titulo" className="font-bold">Confirmar creación {status === "ACTIVE" ? "activa" : "en pausa"}</h3></header>
            <div className="space-y-3 p-5 text-sm text-slate-700"><p>Se creará el conjunto en Meta con el estado elegido. No se modifica la campaña ni otros anuncios.</p><dl className="rounded-xl bg-slate-50 p-3 space-y-2"><div><dt className="text-xs text-slate-500">Agencia</dt><dd className="font-semibold">{account?.nombre||account?.alias}</dd></div><div><dt className="text-xs text-slate-500">Conjunto</dt><dd className="font-semibold break-words">{vistaCreacion?.name}</dd></div><div><dt className="text-xs text-slate-500">Presupuesto</dt><dd className="font-semibold">{periodo} · {importe} MXN</dd></div><div><dt className="text-xs text-slate-500">Estado</dt><dd className="font-semibold">{status === "ACTIVE" ? "Activo" : "Pausado"}</dd></div></dl>{status === "ACTIVE" && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Los anuncios activos podrán generar gasto si la campaña está activa y Meta autoriza la entrega.</p>}</div>
            <footer className="flex justify-end gap-2 border-t p-4"><button type="button" autoFocus onClick={()=>setConfirmacion(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">Cancelar</button><button type="button" onClick={crearPausado} className="rounded-xl bg-[#131E5C] px-4 py-2 text-sm font-bold text-white">Confirmar creación</button></footer>
          </section>
        </div>}

      </section>
    </div>
  );
}
