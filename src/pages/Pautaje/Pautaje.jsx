import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./Pautaje.css";
import {
  Activity,
  AlertCircle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock3,
  Filter,
  ExternalLink,
  Image as ImageIcon,
  Layers3,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Target,
  Video,
} from "lucide-react";
import { http } from "../../lib/apiClient";
import PautajeCrearCampanaDialog from "./PautajeCrearCampanaDialog";
import PautajeAdSetDialog from "./PautajeAdSetDialog";
import PautajeAdDialog from "./PautajeAdDialog";
import PautajeEdicionDialog from "./PautajeEdicionDialog";
import PautajeEstadoDialog from "./PautajeEstadoDialog";
import PautajeAdministracionDialog from "./PautajeAdministracionDialog";
import {
  ESTADOS, estadoLabel, estadoVista, estadoConfigurado, estadoEfectivo,
  estadoEsActivo, estadoEsPausado, esEliminado, coincideFiltroEstado, contarEstados,
  enlaceAdsManager, priorizarRegistro, fechaOrdenMeta, ordenarPorActualizacion
} from "./utilidades";
import { destinoDelConjunto, canalesInformados, enlaceWhatsappInformado } from "./utilidades";
const API = "/pautaje/api";
function agenciaLabel(cuenta) {
  return cuenta?.agencias?.join(" / ") || cuenta?.alias || cuenta?.nombre || "Agencia";
}
function integrarRegistro(rows, cuenta, data) {
  const index = rows.findIndex((row) => String(row.cuenta_id) === String(cuenta.id)
    && String(row.meta_id) === String(data.meta_id));
  const saved = { ...data, cuenta, agencia_label: data.agencia_label || agenciaLabel(cuenta) };
  if (index < 0) return [saved, ...rows];
  return rows.map((row, i) => i === index ? { ...row, ...saved } : row);
}
function actualizarNombre(rows, data, campoId, campoNombre) {
  return rows.map((row) => String(row.cuenta_id) === String(data.cuenta_id)
    && String(row[campoId]) === String(data.meta_id)
    ? { ...row, [campoNombre]: data.nombre } : row);
}
function estadoClass(value) {
  const estado = String(value || "").toUpperCase();
  if (estadoEsActivo(estado)) return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (estadoEsPausado(estado)) return "bg-amber-50 text-amber-700 ring-amber-200";
  if (["DELETED", "DISAPPROVED", "WITH_ISSUES", "DISCREPANCIA"].includes(estado)) {
    return "bg-rose-50 text-rose-700 ring-rose-200";
  }
  if (["IN_PROCESS", "PENDING_REVIEW", "PREAPPROVED", "PENDING_BILLING_INFO"].includes(estado)) {
    return "bg-blue-50 text-blue-700 ring-blue-200";
  }
  return "bg-slate-100 text-slate-600 ring-slate-200";
}
function EstadoRegistro({ item }) {
  const cfg = estadoConfigurado(item);
  const eff = estadoEfectivo(item);
  const vista = estadoVista(item);
  return (
    <div className="min-w-[115px]">
      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${estadoClass(vista)}`}
        title={vista === "COMPLETED" ? "Calendario finalizado; el interruptor de Meta puede seguir habilitado." : `Configuración: ${estadoLabel(cfg)} · Entrega Meta: ${estadoLabel(eff)}`}>
        {vista ? estadoLabel(vista) : "Entrega sin informar"}
      </span>
      {vista !== "COMPLETED" && cfg !== eff && <>
        {cfg && cfg !== vista && <p className="mt-1 text-xs text-slate-600">Configuración · {estadoLabel(cfg)}</p>}
        {cfg === vista && cfg === "PAUSED" && <p className="mt-1 text-xs text-slate-600">Configuración en pausa</p>}
        <p className={`mt-1 text-xs ${["WITH_ISSUES", "DISAPPROVED", "PENDING_BILLING_INFO"].includes(eff) || vista === "DISCREPANCIA" ? "text-rose-700" : "text-slate-600"}`}>Entrega Meta · {estadoLabel(eff)}</p>
      </>}
    </div>
  );
}
function AbrirMeta({ item, nivel, alAbrir }) {
  const href = enlaceAdsManager(item, nivel);
  return href ? <a href={href} onClick={() => alAbrir?.(item, nivel)} target="_blank" rel="noopener noreferrer"
    title="Abrir en el Administrador de anuncios de Meta (sin publicar)"
    className="mt-1 block w-fit text-xs font-semibold text-blue-700 hover:underline">
    <ExternalLink aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" /> Ver en Meta
  </a> : null;
}
const OBJETIVO_LABELS = {
  OUTCOME_AWARENESS: "Reconocimiento",
  OUTCOME_TRAFFIC: "Tráfico",
  OUTCOME_ENGAGEMENT: "Interacción",
  OUTCOME_LEADS: "Clientes potenciales",
  OUTCOME_APP_PROMOTION: "Promoción de aplicaciones",
  OUTCOME_SALES: "Ventas",
  BRAND_AWARENESS: "Reconocimiento de marca",
  REACH: "Alcance",
  LINK_CLICKS: "Clics en enlace",
  POST_ENGAGEMENT: "Interacción con publicaciones",
  CONVERSIONS: "Conversiones",
  CONVERSATIONS: "Conversaciones",
  LEAD_GENERATION: "Generación de clientes potenciales",
  VIDEO_VIEWS: "Reproducciones de video",
  MESSAGES: "Mensajes",
};
const FACTURACION_LABELS = {
  IMPRESSIONS: "Impresiones",
  LINK_CLICKS: "Clics en enlace",
  POST_ENGAGEMENT: "Interacción con publicaciones",
  THRUPLAY: "Reproducciones ThruPlay",
  VIDEO_VIEWS: "Reproducciones de video",
  PAGE_LIKES: "Me gusta de la página",
  OFFER_CLAIMS: "Solicitudes de oferta",
  APP_INSTALLS: "Instalaciones de aplicación",
  CONVERSIONS: "Conversiones",
};
const CTA_LABELS = {
  GET_PROMOTIONS: "Obtener promociones",
  LEARN_MORE: "Más información",
  CONTACT_US: "Contactar",
  SIGN_UP: "Registrarse",
  SHOP_NOW: "Comprar",
  CALL_NOW: "Llamar",
  GET_QUOTE: "Solicitar cotización",
  SEND_MESSAGE: "Enviar mensaje",
  MESSAGE_PAGE: "Enviar mensaje",
  WHATSAPP_MESSAGE: "Enviar mensaje por WhatsApp",
  BOOK_NOW: "Reservar",
  GET_DIRECTIONS: "Cómo llegar",
  DOWNLOAD: "Descargar",
  WATCH_MORE: "Ver más",
  NO_BUTTON: "Sin botón",
};
const FORMATO_LABELS = {
  PHOTO: "Imagen",
  VIDEO: "Video",
  SHARE: "Publicación compartida",
  STATUS: "Publicación de texto",
  PAGE: "Página",
  LINK: "Enlace",
  CAROUSEL: "Carrusel",
  POST_DELETED: "Publicación eliminada",
};
function metaLabel(value, labels) {
  const key = String(value || "").toUpperCase();
  return labels[key] || String(value || "—").replaceAll("_", " ");
}
function objetivoLabel(value) { return metaLabel(value, OBJETIVO_LABELS); }
function facturacionLabel(value) { return metaLabel(value, FACTURACION_LABELS); }
function ctaLabel(value) { return metaLabel(value, CTA_LABELS); }
function formatoLabel(value) { return metaLabel(value, FORMATO_LABELS); }
function money(value, currency = "MXN") {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: currency || "MXN",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}
function fecha(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}
function fechaHoraMeta(value) {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "short", timeStyle: "medium", timeZone: "America/Mexico_City",
  }).format(d) + " (CDMX)";
}
function porcentaje(value) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(2)}%` : "—";
}
function numero(value, decimals = 0) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number)
    ? new Intl.NumberFormat("es-MX", { maximumFractionDigits: decimals }).format(number)
    : "—";
}
function resumenAudiencia(targeting = {}) {
  if (!targeting || typeof targeting !== "object") return "Sin datos de segmentación";
  const parts = [];
  const min = targeting.age_min;
  const max = targeting.age_max;
  if (min || max) parts.push(`${min || 18}-${max || 65} años`);
  const geo = targeting.geo_locations || {};
  const cities = (geo.cities || []).map((item) => item.name || item.key).filter(Boolean);
  const regions = (geo.regions || []).map((item) => item.name || item.key).filter(Boolean);
  const countries = (geo.countries || []).filter(Boolean);
  const pins = (geo.custom_locations || []).map(p => "Marcador "+p.latitude+", "+p.longitude);
  const locations = [...cities, ...regions, ...countries, ...pins].slice(0, 2);
  if (locations.length) parts.push(locations.join(", "));
  const genders = (targeting.genders || []).map((value) => (
    Number(value) === 1 ? "Hombres" : Number(value) === 2 ? "Mujeres" : ""
  )).filter(Boolean);
  if (genders.length && genders.length < 2) parts.push(genders.join(", "));
  const platformLabels = {
    facebook: "Facebook", instagram: "Instagram", audience_network: "Audience Network",
    messenger: "Messenger", whatsapp: "WhatsApp", threads: "Threads", oculus: "Oculus",
  };
  const platforms = (targeting.publisher_platforms || []).filter(Boolean);
  if (platforms.length) parts.push(platforms.map((value) => platformLabels[String(value).toLowerCase()] || String(value).replaceAll("_", " ")).join(", "));
  const interests = (targeting.flexible_spec || [])
    .flatMap((item) => item.interests || [])
    .map((item) => item.name)
    .filter(Boolean)
    .slice(0, 2);
  if (interests.length) parts.push(interests.join(", "));
  return parts.length ? parts.join(" · ") : "Segmentación configurada en Meta";
}
function urlDestinoValida(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    const host = url.hostname.toLowerCase();
    const path = url.pathname.toLowerCase();
    if (["fb.com", "www.fb.com", "facebook.com", "www.facebook.com"].includes(host) && path.startsWith("/messenger_doc")) return "";
    if (["fb.me", "www.fb.me"].includes(host)) return "";
    if (["api.whatsapp.com", "www.api.whatsapp.com"].includes(host) && path.replace(/\/$/, "") === "/send") {
      const phone = (url.searchParams.get("phone") || "").replace(/\D/g, "");
      return phone.length >= 11 && phone.length <= 15 ? `https://wa.me/${phone}` : "";
    }
    if (["wa.me", "www.wa.me"].includes(host) && ["/", "/send"].includes(path)) return "";
    if (["l.facebook.com", "lm.facebook.com"].includes(host) && path.replace(/\/$/, "") === "/l.php") {
      return urlDestinoValida(url.searchParams.get("u") || url.searchParams.get("href") || "");
    }
    if (["facebook.com", "www.facebook.com", "m.facebook.com"].includes(host) && path.startsWith("/ads/leadgen")) return "";
    return raw.startsWith("//") ? "https:" + raw : raw;
  } catch {
    return "";
  }
}
function miniaturaVigente(value) {
  try {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const url = new URL(raw.startsWith("//") ? "https:" + raw : raw);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    const host = url.hostname.toLowerCase();
    const oe = url.searchParams.get("oe") || "";
    if (["fbcdn.net", "fbsbx.com", "cdninstagram.com"].some(d => host === d || host.endsWith("." + d))
      && /^[0-9a-f]{8}$/i.test(oe) && parseInt(oe, 16) * 1000 <= Date.now()) return "";
    return url.href;
  } catch { return ""; }
}
const reportesMiniatura = new Set();

function datosCreativo(creative = {}, destinoGuardado = null, miniaturaRecuperacion = null) {
  const spec = creative?.object_story_spec || {};
  const link = spec.link_data || {};
  const photo = spec.photo_data || {};
  const video = spec.video_data || {};
  const template = spec.template_data || {};
  const bloques = [link, video, photo, template].filter((item) => item && typeof item === "object");
  const llamadas = bloques.map((item) => item.call_to_action || {}).filter(Boolean);
  const valores = llamadas.map((item) => item.value || {});
  const cta = llamadas[0]?.type || creative.call_to_action_type || "";
  const appDestino = valores.find((value) => value.app_destination)?.app_destination || "";
  const formularioId = valores.find((value) => value.lead_gen_form_id)?.lead_gen_form_id || "";
  const destinoTipo = String(destinoGuardado?.tipo || "").toUpperCase();
  const destinosNoWeb = ["WHATSAPP", "MESSENGER", "FORMULARIO", "INSTAGRAM"];
  const esDestinoDeMensajeria = destinosNoWeb.includes(destinoTipo);
  // Para mensajería y formularios solo aceptamos el destino validado por
  // backend; nunca usamos link_url/object_url como fallback genérico.
  const candidatos = esDestinoDeMensajeria
    ? [destinoGuardado?.url]
    : [
      destinoGuardado?.url,
      ...valores.map((value) => value.link),
      ...bloques.map((item) => item.link),
      ...bloques.flatMap((item) => (item.child_attachments || []).map((child) => child?.link)),
      ...(creative.asset_feed_spec?.link_urls || []).map((item) => item?.website_url || item?.url || item?.link),
      creative.object_url,
      creative.link_url,
    ];
  const url = formularioId || destinoTipo === "FORMULARIO"
    ? ""
    : (candidatos.map(urlDestinoValida).find(Boolean) || "");
  const publicacionUrl = urlDestinoValida(destinoGuardado?.url_publicacion || creative.instagram_permalink_url);
  const contextoDestino = `${cta} ${appDestino} ${destinoGuardado?.app_destino || ""}`.toUpperCase();
  let destinoEtiqueta = destinoGuardado?.etiqueta || "";
  if (!destinoEtiqueta) {
    if (formularioId || destinoTipo === "FORMULARIO" || contextoDestino.includes("LEAD")) destinoEtiqueta = "Formulario instantáneo";
    else if (destinoTipo === "WHATSAPP" || contextoDestino.includes("WHATSAPP")) destinoEtiqueta = "Destino de WhatsApp";
    else if (destinoTipo === "MESSENGER" || contextoDestino.includes("MESSENGER") || contextoDestino.includes("MESSAGE_PAGE")) destinoEtiqueta = "Destino de Messenger";
    else if (destinoTipo === "INSTAGRAM" || contextoDestino.includes("INSTAGRAM_DIRECT")) destinoEtiqueta = "Destino de Instagram";
  }
  const adjuntos = bloques.flatMap((item) => Array.isArray(item.child_attachments) ? item.child_attachments : []);
  const imagenesDinamicas = creative.asset_feed_spec?.images || [];
  const videosDinamicos = creative.asset_feed_spec?.videos || [];
  const imagenesPersonalizadas = Object.values(creative.platform_customizations || {});
  const imagenFallida = String(miniaturaRecuperacion?.url_fallida || "").trim();
  const candidatosImagen = [
    creative.imagen_media_resuelta,
    destinoGuardado?.imagen_url,
    ...(Array.isArray(creative.miniaturas_alternativas) ? creative.miniaturas_alternativas : []),
    link.picture,
    photo.image_url,
    photo.url,
    video.image_url,
    video.picture,
    template.picture,
    creative.image_url,
    ...adjuntos.map((item) => (
      item?.picture
      || item?.image_url
      || item?.thumbnail_url
      || item?.media?.image?.url
      || item?.media?.thumbnail?.url
    )),
    ...imagenesDinamicas.map((item) => item?.url || item?.image_url || item?.thumbnail_url),
    ...videosDinamicos.map((item) => item?.thumbnail_url || item?.image_url || item?.picture),
    ...imagenesPersonalizadas.map((item) => (
      item?.image_url || item?.picture || item?.thumbnail_url || item?.image?.url
    )),
    creative.thumbnail_url,
  ];
  const imagenes = [...new Set(candidatosImagen.map(miniaturaVigente).filter(value => value && value !== miniaturaVigente(imagenFallida)))];
  return {
    titulo: creative.title || link.name || photo.name || video.title || template.name || "",
    texto: creative.body || link.message || photo.caption || video.message || template.message || "",
    url,
    publicacionUrl,
    destinoEtiqueta: url ? "Abrir destino" : destinoEtiqueta,
    cta,
    imagenes,
    storyId: creative.effective_object_story_id || creative.object_story_id || "",
    tipo: creative.object_type || (video.video_id ? "VIDEO" : "PUBLICACIÓN"),
  };
}
function PreviewImage({ imagenes, tipo, cuenta, anuncio }) {
  const [fallidas, setFallidas] = useState([]);
  const clase = "h-16 w-20 shrink-0 rounded-lg border border-slate-200";
  const src = imagenes.find(url => !fallidas.includes(url));
  const reportar = () => {
    setFallidas(prev => [...prev, src]);
    // Solo registra la primera URL fallida en Django: no consulta Meta ni bloquea el listado.
    if (src !== imagenes[0] || !cuenta || !anuncio) return;
    const key = JSON.stringify([cuenta, anuncio, src]);
    if (reportesMiniatura.has(key) || reportesMiniatura.size >= 300) return;
    reportesMiniatura.add(key);
    http(`${API}/cuentas/${cuenta}/anuncios/${anuncio}/preview/`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ solo_registrar: true, imagen_url_fallida: src }),
    }).catch(() => { reportesMiniatura.delete(key); });
  };
  if (src) {
    return (
      <img key={src} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        onError={reportar} className={clase + " bg-slate-50 object-cover"} />
    );
  }
  const Icon = tipo === "VIDEO" ? Video : tipo === "CAROUSEL" ? Layers3
    : tipo === "PHOTO" ? ImageIcon : Megaphone;
  const label = "Vista previa no disponible · " + formatoLabel(tipo);
  return (
    <span role="img" aria-label={label} title={label}
      className={clase + " flex items-center justify-center bg-slate-50 text-[#131E5C]"}>
      <Icon aria-hidden="true" className="h-6 w-6 opacity-70" strokeWidth={1.6} />
    </span>
  );
}
function coincideOrigen(item, origen) {
  if (!origen) return true;
  const id = origen.tipo === "campanas" ? item.campana_meta_id || item.campaign_id
    : item.conjunto_meta_id || item.adset_id;
  return String(origen.cuenta) === String(item.cuenta_id) && String(id) === String(origen.id);
}
function paginar(filas, pagina, limite) {
  const paginas = Math.max(1, Math.ceil(filas.length / limite));
  const actual = Math.min(paginas, Math.max(1, pagina));
  const inicio = (actual - 1) * limite;
  return { paginas, actual, inicio, visibles: filas.slice(inicio, inicio + limite) };
}
const DIA_MS = 86400000;
function diaISO(fechaFin, desplazamiento) {
  return new Date(Date.parse(fechaFin) + desplazamiento * DIA_MS).toISOString().slice(0, 10);
}
function fechaCorte(item) {
  const fin = item.metricas?.date_stop;
  if (/^\d{4}-\d{2}-\d{2}$/.test(fin) && Number.isFinite(Date.parse(fin))) return fin;
  const fechaBase = new Date(item.metricas_actualizadas_en || Date.now());
  const base = Number.isFinite(fechaBase.getTime()) ? fechaBase : new Date();
  try {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: item.cuenta?.zona_horaria || undefined }).format(base);
  } catch {
    return base.toISOString().slice(0, 10);
  }
}
function resumenDiario(rows) {
  // Una columna incompleta no debe parecer un total conocido.
  function suma(key) {
    if (!rows.length || rows.some((row) => row[key] == null || String(row[key]).trim() === ""
      || !Number.isFinite(Number(row[key])))) return null;
    return rows.reduce((total, row) => total + Number(row[key]), 0);
  }
  const gasto = suma("inversion");
  const impresiones = suma("impresiones");
  const clics = suma("clics");
  return {
    gasto, impresiones, clics,
    ctr: impresiones > 0 && clics != null ? clics * 100 / impresiones : null,
    cpc: clics > 0 && gasto != null ? gasto / clics : null,
    cpm: impresiones > 0 && gasto != null ? gasto * 1000 / impresiones : null,
  };
}
function montoCuenta(valor, moneda) {
  if (valor == null || valor === "" || !Number.isFinite(Number(valor))) return "—";
  return moneda ? money(valor, moneda) : numero(valor, 2);
}
function Presupuesto({ item, padre }) {
  const divisa = item.cuenta?.moneda || item.moneda || padre?.moneda;
  const importes = [["Diario", item.presupuesto_diario], ["Total", item.presupuesto_total]]
    .filter(([, valor]) => valor != null && valor !== "" && Number(valor)>0);
  const heredados = [["Diario", padre?.presupuesto_diario], ["Total", padre?.presupuesto_total]]
    .filter(([, valor]) => valor != null && valor !== "" && Number(valor)>0);
  return <div className="rr-amount">{importes.length ? importes.map(([nombre, valor]) => (
    <div key={nombre}><small>{nombre}</small><strong>{montoCuenta(valor, divisa)}</strong></div>
  )) : heredados.length === 1 ? <div title="Presupuesto compartido de campaña según último catálogo"><small>{heredados[0][0]} · De campaña</small><strong>{montoCuenta(heredados[0][1], divisa)}</strong></div> :
    <span title="Sin presupuesto registrado a este nivel">—</span>}</div>;
}

function DetalleRendimiento({ item, nivel, cerrar }) {
  const dialog = useRef(null);
  const corte = fechaCorte(item);
  const [rango, setRango] = useState(() => ({ desde: diaISO(corte, -89), hasta: corte }));
  const [borrador, setBorrador] = useState(rango);
  const [consulta, setConsulta] = useState({ filas: [], cargando: true });
  const id = String(item.meta_id || item.id);
  const cuenta = String(item.cuenta_id);
  const moneda = item.cuenta?.moneda || item.moneda;
  const monto = (valor) => montoCuenta(valor, moneda);
  const dias = (Date.parse(rango.hasta) - Date.parse(rango.desde)) / DIA_MS + 1;
  const duracion = (Date.parse(borrador.hasta) - Date.parse(borrador.desde)) / DIA_MS + 1;
  const valido = duracion >= 1 && duracion <= 366;
  const tipo = { campana: "Campaña", conjunto: "Conjunto", anuncio: "Anuncio" }[nivel];
  useEffect(() => {
    const elemento = dialog.current;
    elemento.showModal();
    return () => elemento.close();
  }, []);
  useEffect(() => {
    let vigente = true;
    const params = new URLSearchParams({ nivel, objeto_id: id, ...rango });
    async function consultar() {
      try {
        const data = await http(`${API}/cuentas/${encodeURIComponent(cuenta)}/insights/?${params}`);
        if (!vigente) return;
        if (String(data?.cuenta_id) !== cuenta || data?.nivel !== nivel || !Array.isArray(data.insights)) {
          throw new Error("Respuesta inesperada");
        }
        const filas = data.insights.filter((row) => row.nivel === nivel && String(row.objeto_meta_id) === id
          && row.fecha >= rango.desde && row.fecha <= rango.hasta);
        setConsulta({ filas, cargando: false });
      } catch {
        if (vigente) setConsulta({ filas: [], error: true, cargando: false });
      }
    }
    consultar();
    return () => { vigente = false; };
  }, [cuenta, nivel, id, rango]);
  function aplicar(nuevo) {
    setCompleto(false);
    setBorrador(nuevo);
    setConsulta({ filas: [], cargando: true });
    setRango({ ...nuevo });
  }
  const { filas, cargando, error } = consulta;
  const resumen = resumenDiario(filas);
  const porDia = new Map(filas.map((row) => [row.fecha, row]));
  const pico = Math.max(0, ...filas.map((row) => Number(row.inversion) || 0));
  const [completo, setCompleto] = useState(false);
  const primero = filas[0]?.fecha || rango.desde;
  const ultimo = filas[filas.length - 1]?.fecha || rango.hasta;
  const inicioGrafica = completo ? rango.desde : primero;
  const finGrafica = completo ? rango.hasta : ultimo;
  const cantidad = (Date.parse(finGrafica) - Date.parse(inicioGrafica)) / DIA_MS + 1;
  const dia = (iso, year = false) => new Intl.DateTimeFormat("es-MX", {
    day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC",
  }).format(new Date(iso));

  const indicadores = [
    ["Gasto", monto(resumen.gasto)], ["Impresiones", numero(resumen.impresiones)],
    ["Clics", numero(resumen.clics)], ["CTR", porcentaje(resumen.ctr)],
    ["Costo por clic", monto(resumen.cpc)], ["Costo por mil impresiones", monto(resumen.cpm)],
  ];
  return (
    <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); cerrar(); }}
      aria-labelledby="titulo-rendimiento"
      className="rr-insights">
      <header>
        <div>
          <small>{tipo} &nbsp; / &nbsp; {item.agencia_label} &nbsp; / &nbsp; {moneda || "Moneda sin confirmar"}</small>
          <h2 id="titulo-rendimiento">{item.nombre || id}</h2>
          <div className="rr-meta"><span>{estadoLabel(estadoVista(item))}{estadoVista(item) === "COMPLETED" ? "" : " · Meta: " + estadoLabel(estadoEfectivo(item))}</span> ID {id}</div>
        </div>
        <div className="rr-budget">
          {nivel !== "anuncio" && <Presupuesto item={item} />}
        </div>
        <button type="button" aria-label="Cerrar rendimiento" onClick={cerrar}>×</button>
      </header>
      <div className="rr-body">
        <div className="rr-controls">
          <div className="rr-dates">
            <small>Periodo al {dia(corte, true)}</small>
            <div>
              {[7, 30, 90].map((n) => (
                <button key={n} type="button" aria-pressed={dias === n && rango.hasta === corte}
                  onClick={() => aplicar({ desde: diaISO(corte, 1 - n), hasta: corte })}
                  className="rounded-lg border px-3 py-2 font-semibold aria-pressed:bg-[#131E5C] aria-pressed:text-white">{n} días</button>
              ))}
            </div>
          </div>
          <form className="flex flex-wrap items-end gap-3 text-sm" onSubmit={(e) => { e.preventDefault(); if (valido) aplicar(borrador); }}>
            {["desde", "hasta"].map((k) => (
              <label key={k} className="grid gap-1 text-xs font-semibold">{k === "desde" ? "Desde" : "Hasta"}
                <input type="date" required className="rounded-lg border px-3 py-2" value={borrador[k]}
                  onChange={(e) => setBorrador({ ...borrador, [k]: e.target.value })} />
              </label>
            ))}
            <button disabled={!valido} className="rounded-lg bg-[#131E5C] px-4 py-2 font-semibold text-white disabled:opacity-40">Aplicar fechas</button>
            {!valido && <p role="alert" className="text-xs text-rose-700">Selecciona un periodo de 1 a 366 días.</p>}
          </form>
        </div>
        <div aria-live="polite" className="rr-coverage"><b>{dia(rango.desde, true)} – {dia(rango.hasta, true)}</b>
          {!cargando && !error && <span>{filas.length} de {dias} días con registro{filas.length < dias && " · Totales parciales"}</span>}</div>
        {cargando ? <p role="status">Consultando el histórico…</p> : error ? (
          <p role="alert">No se pudo consultar el histórico. <button type="button" className="underline" onClick={() => aplicar(rango)}>Reintentar</button></p>
        ) : !filas.length ? (
          <p className="rounded-lg bg-slate-50 p-5 text-sm">No hay datos diarios guardados en este periodo. Prueba con otras fechas.</p>
        ) : (
          <>
            <div className="rr-values">
              {indicadores.map(([label, valor]) => (
                <div key={label} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">{label}</p>
                  <strong className="break-words text-lg tabular-nums text-[#131E5C]">{valor}</strong>
                </div>
              ))}
            </div>
            <section className="rr-plot">
              <div className="rr-caption">
                <h3>Gasto diario</h3>
                {(primero !== rango.desde || ultimo !== rango.hasta) &&
                  <button type="button" aria-pressed={completo} onClick={() => setCompleto(!completo)}>
                    {completo ? "Ajustar a los registros" : "Ver periodo completo"}
                  </button>}
              </div>
              <div className="rr-bars-scroll">
                <div className="rr-bars" style={{ minWidth: cantidad <= 6 ? cantidad * 66 : cantidad * 9 }}>
                  {Array.from({ length: cantidad }, (_, i) => {
                    const key = diaISO(inicioGrafica, i);
                    const gasto = porDia.get(key)?.inversion;
                    const vacio = gasto == null || gasto === "";
                    const titulo = dia(key, true) + " · " + (vacio ? "Sin dato" : monto(gasto));
                    const paso = Math.ceil(cantidad / 5);
                    return <div key={key} title={titulo} aria-label={titulo} role="img">
                      {cantidad <= 6 && <b>{vacio ? "—" : monto(gasto)}</b>}
                      <i className={vacio ? "rr-empty" : Number(gasto) === pico ? "rr-peak" : ""}
                        style={{ height: vacio ? 3 : Math.max(2, pico ? Number(gasto) * 90 / pico : 2) }} />
                      <small>{i % paso === 0 ? dia(key) : ""}</small>
                    </div>;
                  })}
                </div>
              </div>
              <div className="rr-key"><span>{dia(inicioGrafica, true)}{cantidad > 1 && " – " + dia(finGrafica, true)}</span>
                <span>Gris · Sin registro &nbsp; / &nbsp; Máximo · {filas.some(f => f.inversion != null && f.inversion !== "") ? monto(pico) : "—"}</span>
              </div>
            </section>
            <div className="rr-history">
              <table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
                <thead className="sticky top-0 bg-[#131E5C] text-white"><tr>
                  {["Fecha", "Gasto", "Impresiones", "Clics", "CTR", "CPC"].map((t) => <th key={t} className="p-3">{t}</th>)}
                </tr></thead>
                <tbody>{filas.slice().reverse().map((f) => (
                  <tr key={f.fecha} className="border-t">
                    <td className="p-3">{dia(f.fecha, true)}</td><td className="p-3">{monto(f.inversion)}</td>
                    <td className="p-3">{numero(f.impresiones)}</td><td className="p-3">{numero(f.clics)}</td>
                    <td className="p-3">{porcentaje(f.ctr)}</td><td className="p-3">{monto(f.cpc)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
function Kpi({ icon: Icon, label, value, hint, tone = "blue" }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        <span className={`rounded-xl p-2.5 ${tones[tone] || tones.blue}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </div>
  );
}
export default function Pautaje() {
  const [config, setConfig] = useState(null);
  const [edicion, setEdicion] = useState(null);
  const [estadoDialog, setEstadoDialog] = useState(null);
  const [adminDialog, setAdminDialog] = useState(null);
  const [cuentas, setCuentas] = useState([]);
  const [seleccion, setSeleccion] = useState("todas");
  const [campanas, setCampanas] = useState([]);
  const [conjuntos, setConjuntos] = useState([]);
  const [anuncios, setAnuncios] = useState([]);
  const [revisionAnunciosV14, refrescarAnunciosV14] = useState(0);
  const [anuncioReciente, setAnuncioReciente] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("todos");
  const incluirEliminados = filtroEstado === "eliminados";
  const [vista, setVista] = useState("campanas");
  const [cargando, setCargando] = useState(true);
  const [origen, setOrigen] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [limite, setLimite] = useState(50);
  const [cargandoAds, setCargandoAds] = useState(false);
  const [errorAds, setErrorAds] = useState("");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);
  const [actualizandoMeta, setActualizandoMeta] = useState(false);
  const [resultadoMeta, setResultadoMeta] = useState({});
  const [avisoMeta, setAvisoMeta] = useState("");
  const actualizandoRef = useRef(false);
  const salidaMetaRef = useRef(null);
  const [diagnostico, setDiagnostico] = useState(null);
  const [diagnosticando, setDiagnosticando] = useState(false);
  const diagnosticoRef = useRef(0);

  const [campaignDialog, setCampaignDialog] = useState(null);
  const [adSetDialog, setAdSetDialog] = useState(null);
  const [adDialog, setAdDialog] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [ampliada, setAmpliada] = useState(false);
  const cargarBase = useCallback(async () => {
    setError("");
    const [cfg, accounts] = await Promise.all([
      http(`${API}/configuracion/`),
      http(`${API}/cuentas/`),
    ]);
    setConfig(cfg);
    setCuentas(Array.isArray(accounts) ? accounts : []);
    return Array.isArray(accounts) ? accounts : [];
  }, []);
  const cargarCampanas = useCallback(async (accountsArg = [], vigente = () => true) => {
    if (!accountsArg.length) {
      setCampanas([]);
      return [];
    }
    // Cargar campañas de todas las cuentas para que las tarjetas siempre
    // muestren el total real por agencia, independientemente del selector.
    const targets = accountsArg;
    const responses = await Promise.allSettled(
      targets.map((account) => http(`${API}/cuentas/${account.id}/campanas/${incluirEliminados ? "?incluir_eliminados=1" : ""}`)),
    );
    const rows = [];
    const failures = [];
    responses.forEach((result, index) => {
      const account = targets[index];
      if (result.status === "fulfilled") {
        const payload = result.value || {};
        (payload.campanas || []).forEach((campaign) => {
          rows.push({
            ...campaign,
            cuenta: payload.cuenta || account,
            agencia_label: agenciaLabel(payload.cuenta || account),
          });
        });
      } else {
        failures.push(`${agenciaLabel(account)}: ${result.reason?.message || "Error de consulta"}`);
      }
    });
    if (!vigente()) return;
    setCampanas(rows);
    if (failures.length) setError(failures.join(" · "));
    else setError("");
    return rows;
  }, [incluirEliminados]);
  const cargarConjuntos = useCallback(async (accountsArg = [], vigente = () => true) => {
    // La consulta local incluye también agencias fuera de la fase activa;
    // solo sus operaciones de sincronización permanecen bloqueadas.
    const targets = accountsArg;
    if (!targets.length) {
      setConjuntos([]);
      return [];
    }
    const responses = await Promise.allSettled(
      targets.map((account) => http(`${API}/cuentas/${account.id}/conjuntos/${incluirEliminados ? "?incluir_eliminados=1" : ""}`)),
    );
    const rows = [];
    const failures = [];
    responses.forEach((result, index) => {
      const account = targets[index];
      if (result.status === "fulfilled") {
        const payload = result.value || {};
        (payload.conjuntos || []).forEach((item) => {
          rows.push({
            ...item,
            cuenta: payload.cuenta || account,
            agencia_label: item.agencia_label || agenciaLabel(payload.cuenta || account),
          });
        });
      } else {
        failures.push(`${agenciaLabel(account)}: ${result.reason?.message || "Error de consulta de conjuntos"}`);
      }
    });
    if (!vigente()) return;
    setConjuntos(rows);
    if (failures.length) setError(failures.join(" · "));
    return rows;
  }, [incluirEliminados]);
  const cargarAnuncios = useCallback(async (accountsArg, vigente) => {
    // Los anuncios históricos siguen siendo consultables aunque la agencia
    // todavía no esté habilitada para sincronizarse desde Meta.
    const targets = accountsArg;
    if (!targets.length) {
      setAnuncios([]);
      return [];
    }
    const responses = await Promise.allSettled(
      targets.map((account) => http(`${API}/cuentas/${account.id}/anuncios/${incluirEliminados ? "?incluir_eliminados=1" : ""}`)),
    );
    const rows = [];
    const failures = [];
    responses.forEach((result, index) => {
      const account = targets[index];
      if (result.status === "fulfilled") {
        const payload = result.value || {};
        (payload.anuncios || []).forEach((ad) => {
          rows.push({
            ...ad,
            cuenta: payload.cuenta || account,
            agencia_label: ad.agencia_label || agenciaLabel(payload.cuenta || account),
          });
        });
      } else {
        failures.push(`${agenciaLabel(account)}: ${result.reason?.message || "Error de consulta de anuncios"}`);
      }
    });
    if (!vigente()) return;
    setAnuncios(rows);
    setErrorAds(failures.join(" · "));
    return rows;
  }, [incluirEliminados]);
  const cargarTodo = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      await cargarBase();
      setCargando(false);
    } catch (err) {
      setError(err?.message || "No fue posible cargar Pautaje.");
      setCargando(false);
    }
  }, [cargarBase]);
  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]); // Carga inicial del catálogo de agencias.
  useEffect(() => {
    if (!cuentas.length) return undefined;
    let vigente = true;
    setCargando(true);
    Promise.all([
      cargarCampanas(cuentas, () => vigente),
      cargarConjuntos(cuentas, () => vigente),
    ]).finally(() => {
      if (vigente) {
        setUltimaActualizacion(new Date());
        setCargando(false);
      }
    });
    return () => { vigente = false; };
  }, [cuentas, cargarCampanas, cargarConjuntos]);
  useEffect(() => {
    if (!cuentas.length || vista !== "anuncios") {
      setCargandoAds(false);
      return undefined;
    }
    const targets = seleccion === "todas" ? cuentas
      : cuentas.filter((account) => String(account.id) === seleccion);
    let vigente = true;
    setCargandoAds(true);
    setErrorAds("");
    cargarAnuncios(targets, () => vigente)
      .then(rows => {
        if (!vigente) return;
        setUltimaActualizacion(new Date());
        if (!incluirEliminados && anuncioReciente && targets.some(a => String(a.id) === anuncioReciente.cuenta)
          && !rows?.some(r => String(r.cuenta_id) === anuncioReciente.cuenta && String(r.meta_id) === anuncioReciente.id)) {
          setErrorAds(prev => [prev, "Anuncio confirmado en Meta, pero aún no aparece en la consulta local. No lo crees otra vez."].filter(Boolean).join(" · "));
        }
      })
      .catch(() => { if (vigente) setErrorAds("No se pudieron consultar los anuncios."); })
      .finally(() => { if (vigente) setCargandoAds(false); });
    return () => { vigente = false; };
  }, [cuentas, seleccion, vista, cargarAnuncios, revisionAnunciosV14, anuncioReciente, incluirEliminados]);
  const actualizarDesdeMeta = async (account) => {
    if (!account?.sincronizacion_habilitada || actualizandoRef.current) return;
    actualizandoRef.current = true;
    setActualizandoMeta(true);
    setAvisoMeta("");
    setMensaje("");
    setResultadoMeta(prev => ({ ...prev, [account.id]: null }));
    try {
      const res = await http(`${API}/cuentas/${account.id}/actualizar/`, {
        method: "POST", retryWithoutAuth: false,
      });
      if (!res?.etapas || String(res.cuenta_id) !== String(account.id)) {
        throw new Error("No se confirmó el resultado de la actualización.");
      }
      setResultadoMeta(prev => ({ ...prev, [account.id]: res }));
    } catch (err) {
      setAvisoMeta(`${agenciaLabel(account)}: ${err?.message || "No se confirmó la actualización."} Consulta el catálogo local antes de reintentar.`);
    } finally {
      // También si hubo timeout: algunas etapas pueden haberse persistido.
      try { await cargarTodo(); }
      finally {
        actualizandoRef.current = false;
        setActualizandoMeta(false);
      }
    }
  };
  const refrescarEstadoPuntual = useCallback(async ({ cuenta, nivel, mid, confirmado = false }) => {
    if (actualizandoRef.current) return;
    actualizandoRef.current = true;
    setActualizandoMeta(true);
    setAvisoMeta("");
    if (!confirmado) setMensaje("");
    setResultadoMeta({});
    try {
      const res = await http(`${API}/cuentas/${cuenta}/refrescar-estados/${nivel}/${mid}/`, {
        method: "POST", retryWithoutAuth: false,
      });
      if (String(res?.cuenta_id) !== String(cuenta) || String(res?.meta_id) !== String(mid)
          || res?.nivel !== nivel || !["ok", "parcial"].includes(res?.estado)) {
        throw new Error("No se confirmó la lectura de estados.");
      }
      setResultadoMeta({ [cuenta]: { ...res, puntual: true } });
    } catch (err) {
      setAvisoMeta(`Lectura puntual no confirmada: ${err?.message || "Error de consulta"}. Usa Actualizar si necesitas comprobar el catálogo.`);
    } finally {
      try { await cargarTodo(); }
      finally { actualizandoRef.current = false; setActualizandoMeta(false); }
    }
  }, [cargarTodo]);
  useEffect(() => {
    const marcarFuera = () => { if (salidaMetaRef.current) salidaMetaRef.current.salio = true; };
    const alRegresar = () => {
      const salida = salidaMetaRef.current;
      if (document.visibilityState !== "visible" || !salida?.salio || actualizandoRef.current) return;
      salidaMetaRef.current = null;
      if (config?.puede_gestionar === true && cuentas.some(c => String(c.id) === salida.cuenta && c.sincronizacion_habilitada)) {
        refrescarEstadoPuntual(salida);
      } else {
        cargarTodo();
      }
    };
    const alCambiarVisibilidad = () => document.visibilityState === "hidden" ? marcarFuera() : alRegresar();
    window.addEventListener("blur", marcarFuera);
    window.addEventListener("focus", alRegresar);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => {
      window.removeEventListener("blur", marcarFuera);
      window.removeEventListener("focus", alRegresar);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [cargarTodo, config, cuentas, refrescarEstadoPuntual]);
  const registrarSalidaMeta = (item, nivel) => {
    salidaMetaRef.current = { cuenta: String(item.cuenta_id), nivel, mid: String(item.meta_id), salio: false };
  };
  const consultarDiagnostico = async (account) => {
    if (!account?.pagina_principal || diagnosticando) return;
    const solicitud = ++diagnosticoRef.current;
    setDiagnosticando(true);
    setDiagnostico({ cuenta: String(account.id), cargando: true });
    try {
      const data = await http(`${API}/cuentas/${account.id}/identidades/?page_id=${encodeURIComponent(account.pagina_principal)}&refresh=1`);
      if (solicitud === diagnosticoRef.current) setDiagnostico({ cuenta: String(account.id), data });
    } catch (err) {
      if (solicitud === diagnosticoRef.current) setDiagnostico({ cuenta: String(account.id), error: err?.message || "No se confirmaron las identidades." });
    } finally {
      if (solicitud === diagnosticoRef.current) setDiagnosticando(false);
    }
  };
  useEffect(() => {
    if (mensaje) {
      setResultadoMeta({});
      setAvisoMeta("");
    }
  }, [mensaje]);
  const abrirCrearCampana = () => {
    if (seleccion === "todas") {
      setError("Selecciona una cuenta publicitaria específica para crear una campaña.");
      return;
    }
    const account = cuentas.find((item) => String(item.id) === String(seleccion));
    if (!account) {
      setError("No se encontró la cuenta publicitaria seleccionada.");
      return;
    }
    setError("");
    setMensaje("");
    setCampaignDialog({ mode: "create", account, campaign: null });
  };
  function editarObjeto(item, nivel) {
    if (esEliminado(item) || !puedeEscribir(item)) return;
    const account = cuentas.find(c => String(c.id) === String(item.cuenta_id));
    if (!config?.estados_operativos?.[account?.alias]?.revisar) return setError("Revisión no disponible para esta agencia.");
    setError("");
    setMensaje("");
    setEdicion({ item, nivel, account });
  }
  const [selectorPadre, setSelectorPadre] = useState(null);
  const [busquedaPadre, setBusquedaPadre] = useState("");
  const abrirSelectorPadre = (tipo) => { setBusquedaPadre(""); setSelectorPadre(tipo); };
  const abrirCrearConjunto = (campaign = null) => {
    if (campaign && !["OUTCOME_ENGAGEMENT", "OUTCOME_LEADS", "OUTCOME_TRAFFIC", "OUTCOME_AWARENESS"].includes(campaign.objetivo)) {
      setError("Esta campaña no admite conjuntos en el flujo actual.");
      return;
    }
    if (campaign && (esEliminado(campaign) || estadoVista(campaign) === "ARCHIVED")) {
      setError("No se pueden crear conjuntos dentro de una campaña eliminada o archivada.");
      return;
    }
    const accountId = campaign?.cuenta_id ?? seleccion;
    if (accountId === "todas") {
      abrirSelectorPadre("campana");
      return;
    }
    const account = cuentas.find((item) => String(item.id) === String(accountId));
    if (!account?.conjuntos_habilitados) {
      setError("No se encontró la cuenta publicitaria del conjunto.");
      return;
    }
    const campaignsForAccount = campanas.filter((item) => (
      String(item.cuenta_id) === String(account.id)
      && ["OUTCOME_ENGAGEMENT", "OUTCOME_LEADS", "OUTCOME_TRAFFIC", "OUTCOME_AWARENESS"].includes(item.objetivo)
      && !(esEliminado(item) || estadoVista(item) === "ARCHIVED")
    ));
    if (!campaign && campaignsForAccount.length === 0) {
      setError("Primero crea una campaña para esta cuenta.");
      return;
    }
    setError("");
    setMensaje("");
    setAdSetDialog({
      mode: "create",
      account,
      campaign,
      campaigns: campaignsForAccount,
      adSet: null,
    });
  };
  const abrirCrearAnuncio = (adSet = null) => {
    const accountId = adSet?.cuenta_id ?? seleccion;
    if (accountId === "todas") {
      abrirSelectorPadre("conjunto");
      return;
    }
    const account = cuentas.find((item) => String(item.id) === String(accountId));
    if (!account?.conjuntos_habilitados) {
      setError("No se encontró la cuenta publicitaria del anuncio.");
      return;
    }
    const adSetsForAccount = conjuntos.filter((item) => (
      String(item.cuenta_id) === String(account.id)
      && !(esEliminado(item) || estadoVista(item) === "ARCHIVED")
    ));
    if (!adSet && !adSetsForAccount.length) {
      setError("Primero crea un conjunto de anuncios disponible para esta cuenta.");
      return;
    }
    if (adSet && (esEliminado(adSet) || estadoVista(adSet) === "ARCHIVED")) {
      setError("No se pueden crear anuncios dentro de un conjunto eliminado o archivado.");
      return;
    }
    setError("");
    setMensaje("");
    setAdDialog({ mode: "create", account, adSet, adSets: adSet && !adSetsForAccount.some(x => String(x.meta_id) === String(adSet.meta_id)) ? [adSet, ...adSetsForAccount] : adSetsForAccount, ad: null });
  };
  function navegar(destino, filtro = null) {
    setVista(destino);
    setOrigen(filtro);
    setBusqueda("");
    setFiltroEstado("todos");
    setPagina(1);
  }
  function verHijos(item) {
    setSeleccion(String(item.cuenta_id));
    navegar(vista === "campanas" ? "conjuntos" : "anuncios", {
      tipo: vista, id: item.meta_id, cuenta: item.cuenta_id, nombre: item.nombre, anterior: origen,
    });
  }
  function limpiarFiltros() {
    setOrigen(null);
    setBusqueda("");
    setFiltroEstado("todos");
    setPagina(1);
  }
  const tiposConjunto = useMemo(() => new Map(conjuntos.map(item =>
    [String(item.cuenta_id) + ":" + String(item.meta_id), { tipo: item.tipo_destino, parcial: item.destino_parcial }])), [conjuntos]);
  const campanasDeAgencia = useMemo(() => (
    seleccion === "todas"
      ? campanas
      : campanas.filter((item) => String(item.cuenta_id) === String(seleccion))
  ), [campanas, seleccion]);
  const conjuntosDeAgencia = useMemo(() => (
    conjuntos.filter((item) => (seleccion === "todas" || String(item.cuenta_id) === seleccion)
      && coincideOrigen(item, origen))
  ), [conjuntos, seleccion, origen]);
  const campanasFiltradas = useMemo(() => {
    const needle = busqueda.trim().toLocaleLowerCase("es-MX");
    return campanasDeAgencia.filter((item) => {
      const matchesSearch = !needle || [
        item.nombre,
        item.objetivo,
        item.agencia_label,
        item.meta_id,
      ].some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle));
      const matchesState = coincideFiltroEstado(item, filtroEstado);
      return matchesSearch && matchesState;
    });
  }, [campanasDeAgencia, busqueda, filtroEstado]);
  const conjuntosFiltrados = useMemo(() => {
    const needle = busqueda.trim().toLocaleLowerCase("es-MX");
    return conjuntosDeAgencia.filter((item) => {
      const matchesSearch = !needle || [
        item.nombre,
        item.campana_nombre,
        item.campana_meta_id,
        item.objetivo_optimizacion,
        item.agencia_label,
        item.meta_id,
      ].some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle));
      const matchesState = coincideFiltroEstado(item, filtroEstado);
      return matchesSearch && matchesState;
    });
  }, [conjuntosDeAgencia, busqueda, filtroEstado]);
  const anunciosDeAgencia = useMemo(() => (
    anuncios.filter((item) => (seleccion === "todas" || String(item.cuenta_id) === seleccion)
      && coincideOrigen(item, origen))
  ), [anuncios, seleccion, origen]);
  const anunciosFiltrados = useMemo(() => {
    const needle = busqueda.trim().toLocaleLowerCase("es-MX");
    return anunciosDeAgencia.filter((item) => {
      const creative = needle ? datosCreativo(item.creative || {}) : {};
      const matchesSearch = !needle || [
        item.nombre,
        item.meta_id,
        item.id,
        item.conjunto_nombre,
        item.conjunto_meta_id,
        item.campana_nombre,
        item.campana_meta_id,
        item.agencia_label,
        creative.titulo,
        creative.texto,
      ].some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle));
      const matchesState = coincideFiltroEstado(item, filtroEstado);
      return matchesSearch && matchesState;
    });
  }, [anunciosDeAgencia, busqueda, filtroEstado]);
  const padreActual = origen ? (origen.tipo === "campanas" ? campanas : conjuntos).find(
    (item) => String(item.cuenta_id) === String(origen.cuenta) && String(item.meta_id) === String(origen.id),
  ) : null;
  const filas = useMemo(() => ordenarPorActualizacion(
    vista === "campanas" ? campanasFiltradas
      : vista === "conjuntos" ? conjuntosFiltrados : anunciosFiltrados
  ), [vista, campanasFiltradas, conjuntosFiltrados, anunciosFiltrados]);
  // El anuncio recién creado se destaca únicamente dentro de su conjunto.
  // En el listado global se respeta siempre el orden cronológico.
  const filasPaginacion = vista === "anuncios" && origen?.tipo === "conjuntos" && seleccion !== "todas"
    ? priorizarRegistro(filas, anuncioReciente) : filas;
  const { paginas, actual, inicio, visibles } = paginar(filasPaginacion, pagina, limite);
  const base = vista === "campanas" ? campanasDeAgencia
    : vista === "conjuntos" ? conjuntosDeAgencia : anunciosDeAgencia;
  const registrosActuales = base.filter(item => !esEliminado(item)).length;
  const { activas: activosActuales, pausadas: pausadosActuales, finalizadas: finalizadosActuales, otras: otrosEstadosActuales } = contarEstados(base);
  const esperando = cargando || (vista === "anuncios" && cargandoAds);
  const conFiltros = Boolean(origen || busqueda.trim() || filtroEstado !== "todos");
  const botonEstado = (item, nivel) => {
    if (esEliminado(item)) return null;
    const account = cuentas.find(c => String(c.id) === String(item.cuenta_id));
    if (!account?.conjuntos_habilitados) return null;
    const operativo = config?.estados_operativos?.[account.alias]?.revisar;
    const admin = config?.administracion?.[account.alias];
    const cfg = estadoConfigurado(item);
    if (!["ACTIVE", "PAUSED"].includes(cfg)) return null;
    if (!operativo && !admin) return null;
    return <>
      {operativo && <button type="button" role="switch" aria-checked={cfg === "ACTIVE"}
        aria-label={(cfg === "ACTIVE" ? "Pausar " : "Activar ") + item.nombre}
        disabled={!config?.estados_operativos?.[account.alias]?.[cfg === "ACTIVE" ? "pausar" : "activar"]}
        onClick={() => setEstadoDialog({ item, nivel, account, modo: "operativo", destinoInicial: cfg === "ACTIVE" ? "PAUSED" : "ACTIVE" })}
        title={estadoVista(item) === "COMPLETED" ? "Interruptor habilitado en Meta; la fecha de entrega ya terminó. Puedes editar el calendario." : cfg === "ACTIVE" ? "Pausar en Meta" : "Activar en Meta"}
        className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50">
        <span aria-hidden="true" className={"relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors " + (cfg === "ACTIVE" ? "bg-[#131E5C]" : "bg-slate-300")}>
          <span className={"absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform " + (cfg === "ACTIVE" ? "translate-x-[18px]" : "translate-x-0.5")} />
        </span>{cfg === "ACTIVE" ? (estadoVista(item) === "COMPLETED" ? "Habilitado" : "Activo") : "Pausado"}
      </button>}
      {admin?.duplicar && <button type="button" onClick={() => setAdminDialog({ item, nivel, account, operacion: "duplicar" })} className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-[#131E5C]">Duplicar</button>}
      {admin?.eliminar && <button type="button" onClick={() => setAdminDialog({ item, nivel, account, operacion: "eliminar" })} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700">Eliminar</button>}
    </>;
  };
  const puedeEscribir = item => cuentas.some(c => String(c.id) === String(item.cuenta_id) && c.conjuntos_habilitados);
  const seleccionActual = cuentas.find((item) => String(item.id) === String(seleccion));
  const cuentaHabilitada = seleccion === "todas" || seleccionActual?.conjuntos_habilitados;
  const puedeGestionar = config?.puede_gestionar === true;
  const resultadoActual = resultadoMeta[seleccion];
  return (
    <main className="rr-pautaje mx-auto w-full max-w-[1800px] space-y-5 px-4 pb-8 md:px-6 lg:px-8">
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-[#131E5C]/10 p-2 text-[#131E5C]"><Megaphone className="h-5 w-5" /></span>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#131E5C]">Pautaje</h1>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{puedeGestionar ? "Creación controlada" : "Solo consulta"}</span>
          </div>
          <p className="mt-2 text-sm text-slate-500">Administración centralizada de publicidad de Grupo Automotriz R&amp;R.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {puedeGestionar && (
            <button type="button" onClick={() => consultarDiagnostico(seleccionActual)}
              disabled={diagnosticando || actualizandoMeta || !seleccionActual?.pagina_principal || !seleccionActual?.sincronizacion_habilitada}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-[#131E5C] hover:bg-slate-50 disabled:opacity-45">
              <Activity className="h-4 w-4" /> {diagnosticando ? "Consultando activos…" : "Diagnóstico"}
            </button>
          )}
          {puedeGestionar && (
            <button type="button"
              onClick={() => actualizarDesdeMeta(seleccionActual)}
              disabled={actualizandoMeta || diagnosticando || cargando || !seleccionActual?.sincronizacion_habilitada}
              title={!seleccionActual ? "Selecciona una cuenta publicitaria" : "Actualizar catálogo desde Meta sin métricas históricas ni recuperación masiva de imágenes"}
              className="inline-flex items-center gap-2 rounded-xl border border-[#131E5C] px-4 py-2.5 text-sm font-bold text-[#131E5C] hover:bg-[#131E5C]/5 disabled:cursor-not-allowed disabled:opacity-45">
              <RefreshCw className={`h-4 w-4 ${actualizandoMeta ? "animate-spin" : ""}`} />
              {actualizandoMeta ? "Actualizando…" : "Actualizar"}
            </button>
          )}
          {puedeGestionar && vista === "campanas" && (
            <button
              type="button"
              onClick={abrirCrearCampana}
              disabled={!cuentas.length || seleccion === "todas" || !cuentaHabilitada}
              title={seleccion === "todas" ? "Selecciona una cuenta específica para crear una campaña." : !cuentaHabilitada ? "Esta cuenta no tiene configuración de escritura disponible." : "Preparar una nueva campaña en Meta."}
              className="inline-flex items-center gap-2 rounded-xl border border-[#131E5C] px-4 py-2.5 text-sm font-bold text-[#131E5C] transition hover:bg-[#131E5C]/5 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-4 w-4" /> Crear campaña
            </button>
          )}
          {puedeGestionar && vista === "conjuntos" && (
            <button
              type="button"
              onClick={() => abrirCrearConjunto(padreActual)}
              disabled={!cuentas.length || !cuentaHabilitada || (origen && !padreActual) || !campanas.some((item) => (
                (!origen || String(item.meta_id) === String(origen.id)) &&
                (seleccion === "todas" || String(item.cuenta_id) === String(seleccion))
                && puedeEscribir(item) && !(esEliminado(item) || estadoVista(item) === "ARCHIVED")
              ))}
              title={seleccion === "todas" ? "Selecciona una campaña de cualquier agencia habilitada." : "Crear un conjunto dentro de una campaña existente."}
              className="inline-flex items-center gap-2 rounded-xl border border-[#131E5C] px-4 py-2.5 text-sm font-bold text-[#131E5C] transition hover:bg-[#131E5C]/5 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-4 w-4" /> Crear conjunto
            </button>
          )}
          {puedeGestionar && vista === "anuncios" && (
            <button
              type="button"
              onClick={() => abrirCrearAnuncio(padreActual)}
              disabled={!cuentaHabilitada || (origen && !padreActual) || !conjuntos.some((item) => (
                (!origen || String(item.meta_id) === String(origen.id)) &&
                (seleccion === "todas" || String(item.cuenta_id) === String(seleccion))
                && puedeEscribir(item) && !(esEliminado(item) || estadoVista(item) === "ARCHIVED")
              ))}
              title={seleccion === "todas" ? "Selecciona un conjunto de cualquier agencia habilitada." : "Crear un anuncio dentro de un conjunto existente."}
              className="inline-flex items-center gap-2 rounded-xl border border-[#131E5C] px-4 py-2.5 text-sm font-bold text-[#131E5C] transition hover:bg-[#131E5C]/5 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-4 w-4" /> Crear anuncio
            </button>
          )}
        </div>
      </section>
      {avisoMeta && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{avisoMeta}</p>}
      {resultadoActual && (
        <section role="status" className={`rounded-xl border px-4 py-2 text-sm ${resultadoActual.estado === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-bold">{resultadoActual.puntual ? (resultadoActual.estado === "ok" ? "Estados comprobados" : "Estados parcialmente comprobados") : (resultadoActual.estado === "ok" ? "Actualización incremental completada" : "Actualización incompleta")}</p>
            <span className="text-xs">{fechaHoraMeta(resultadoActual.finalizado_en)}</span>
            {resultadoActual.puntual ? <span>{resultadoActual.consultados} verificados · {resultadoActual.modificados} modificados{resultadoActual.no_verificados ? ` · ${resultadoActual.no_verificados} no verificados` : ""}</span> :
              Object.entries(resultadoActual.cambios || {}).map(([nivel, c]) => (
                <span key={nivel} title="Modificados incluye eliminaciones" className="capitalize">{nivel}: +{c.nuevos} / {c.modificados} mod. / {c.eliminados_actividad} elim.</span>
              ))}
            <button type="button" onClick={() => setResultadoMeta(prev => ({ ...prev, [seleccion]: null }))} className="ml-auto text-xs underline">Cerrar</button>
          </div>
          {resultadoActual.puntual && resultadoActual.mensaje && <p className="mt-1">{resultadoActual.mensaje}</p>}
          {Object.entries(resultadoActual.etapas || {}).filter(([, e]) => e.estado !== "ok").map(([nivel, e]) => (
            <p className="mt-1" key={nivel}>{nivel.replaceAll("_", " ")}: {e.mensaje || "Consulta incompleta."}</p>
          ))}
        </section>
      )}
      {diagnostico?.cuenta === seleccion && (
        <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm" role="status">
          <div className="flex justify-between items-center gap-2"><h2 className="font-bold text-[#131E5C]">Activos de {agenciaLabel(seleccionActual)}</h2>
            <button type="button" className="text-xs underline" onClick={() => { diagnosticoRef.current++; setDiagnosticando(false); setDiagnostico(null); }}>Cerrar</button>
          </div>
          {diagnostico.cargando && <p className="mt-2">Consultando página e Instagram en Meta…</p>}
          {diagnostico.error && <p className="mt-2 text-amber-800">{diagnostico.error}</p>}
          {diagnostico.data && <div className="mt-2 space-y-1">
            <p>Cuenta publicitaria (dato local): {seleccionActual?.account_status === 1 ? "Activa" : `Estado ${seleccionActual?.account_status ?? "no informado"}`} · {seleccionActual?.moneda || "Moneda no informada"}</p>
            <p>Página principal: {(diagnostico.data.pages || []).find(p => String(p.id) === String(seleccionActual?.pagina_principal))?.name || "No confirmada"} · {diagnostico.data.fuente_paginas || "Fuente no informada"}</p>
            <p>Instagram: {({ coincide: "Identidad visible en cuenta y página", conexion_visible: "Conexión visible; uso publicitario no confirmado", solo_pagina: "Solo vínculo de página; acceso publicitario no confirmado", sin_vinculo_visible: "Sin vínculo visible", no_verificable: "No verificable" })[diagnostico.data.estado_vinculo] || "No confirmado"}</p>
            {diagnostico.data.advertencia_paginas && <p className="text-amber-800">{diagnostico.data.advertencia_paginas}</p>}
            {diagnostico.data.advertencia_instagram && <p className="text-amber-800">{diagnostico.data.advertencia_instagram}</p>}
            <p className="text-xs text-slate-500">WhatsApp, facturación y autorización de publicación no se comprobaron. No equivale a validación publicitaria.</p>
          </div>}
        </section>
      )}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}
      {mensaje && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{mensaje}</p>
        </div>
      )}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="pautaje-agencias" className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Building2 className="h-4 w-4 text-[#131E5C]" /> Agencias
          </h2>
          {seleccionActual?.ultima_sincronizacion && (
            <span className="text-xs text-slate-600">Último catálogo de cuenta/campañas: {fechaHoraMeta(seleccionActual.ultima_sincronizacion)}</span>
          )}
          {ultimaActualizacion && (
            <span className="text-xs text-slate-500">
              Consulta local · {ultimaActualizacion.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </div>
        <div role="group" aria-labelledby="pautaje-agencias" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {[null, ...cuentas].map((account) => {
            const id = account ? String(account.id) : "todas";
            const selected = String(seleccion) === id;
            const pertenece = (item) => !esEliminado(item) && (!account || String(item.cuenta_id) === id);
            const cantidad = campanas.filter(pertenece).length;
            const grupos = conjuntos.filter(pertenece).length;
            return (
              <button key={id} type="button" aria-pressed={selected}
                onClick={() => { setSeleccion(id); setOrigen(null); setPagina(1); setMensaje(""); setAvisoMeta(""); }}
                className={`rounded-xl border p-3 text-left transition focus-visible:outline-offset-2 focus-visible:outline-[#131E5C] ${selected
                  ? "border-[#131E5C] bg-[#131E5C] text-white"
                  : "border-slate-200 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50"}`}>
                <span className="flex items-center justify-between gap-1 text-sm font-bold">
                  {account ? agenciaLabel(account) : "Todas las agencias"}
                  {selected && <BadgeCheck className="h-4 w-4 shrink-0" />}
                </span>
                <span className="mt-1 block text-xs opacity-80">
                  {account ? account.act_id : `${cuentas.length} cuentas publicitarias`}
                </span>
                <span className="mt-2 block text-xs font-semibold">
                  {cantidad} {cantidad === 1 ? "campaña" : "campañas"} · {grupos} {grupos === 1 ? "conjunto" : "conjuntos"}
                </span>
                {account && !account.conjuntos_habilitados && (
                  <span className="mt-1 block text-xs">{account.sincronizacion_habilitada ? "Solo consulta · página pendiente" : "Solo consulta histórica"}</span>
                )}
              </button>
            );
          })}
        </div>
      </section>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          icon={vista === "conjuntos" ? Layers3 : vista === "anuncios" ? Target : Megaphone}
          label={vista === "conjuntos" ? "Conjuntos consultados" : vista === "anuncios" ? "Anuncios consultados" : "Campañas consultadas"}
          value={registrosActuales.toLocaleString("es-MX")}
          hint={origen ? "Según el filtro de origen" : "Según la agencia seleccionada"}
        />
        <Kpi icon={Activity} label={vista === "campanas" ? "Activas" : "Activos"} value={activosActuales.toLocaleString("es-MX")} hint="Activas según Meta, sin finalización confirmada" tone="green" />
        <Kpi icon={Clock3} label={vista === "campanas" ? "Pausadas" : "Pausados"} value={pausadosActuales.toLocaleString("es-MX")} hint="Configuración en pausa o pausa heredada" tone="amber" />
        <Kpi icon={CheckCircle2} label={vista === "campanas" ? "Finalizadas" : "Finalizados"} value={finalizadosActuales.toLocaleString("es-MX")} hint="Calendario concluido" />
        <Kpi icon={AlertCircle} label="Otros estados" value={otrosEstadosActuales.toLocaleString("es-MX")} hint="Revisión, incidencias, archivadas y discrepancias" tone="violet" />
        <Kpi icon={Building2} label="Cuentas configuradas" value={cuentas.length.toLocaleString("es-MX")} hint="Agencias registradas" tone="violet" />
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-[#131E5C]">Administración publicitaria</h2>
            <p className="mt-1 text-xs text-slate-500">
              {vista === "conjuntos"
                ? "Consulta de conjuntos, segmentación y rendimiento de los últimos 90 días."
                : vista === "anuncios"
                  ? "Consulta de anuncios, creatividades y rendimiento de los últimos 90 días."
                  : "Indicadores del último periodo de 90 días guardado. Abre Rendimiento para consultar otras fechas."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 lg:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={busqueda}
                onChange={(event) => { setBusqueda(event.target.value); setPagina(1); }}
                placeholder={vista === "anuncios" ? "Buscar anuncio, conjunto o campaña..." : vista === "conjuntos" ? "Buscar conjunto, campaña o agencia..." : "Buscar campaña o agencia..."}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]"
              />
            </div>
            <div className="relative">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                aria-label="Filtrar por estado publicitario" value={filtroEstado}
                onChange={(event) => { setFiltroEstado(event.target.value); setPagina(1); }}
                className="rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-[#131E5C]"
              >
                <option value="todos">Todos excepto eliminados</option>
                <option value="eliminados">Eliminados (historial)</option>
                <option value="activas">Activas</option>
                <option value="pausadas">Todas las pausadas</option>
                <option value="finalizadas">{vista === "campanas" ? "Finalizadas" : "Finalizados"}</option>
                <option value="otras">Otros estados</option>
                <optgroup label="Estado del listado">
                  {["PAUSED", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "DISCREPANCIA"].map(code => (
                    <option key={code} value={code}>{code === "PAUSED" ? "Pausa propia" : estadoLabel(code)}</option>
                  ))}
                </optgroup>
                <optgroup label="Estado técnico de Meta (API)">
                  {Object.keys(ESTADOS).filter(code => !["DISCREPANCIA", "DELETED", "COMPLETED"].includes(code)).map(code => (
                    <option key={code} value={"entrega:" + code}>{estadoLabel(code)}</option>
                  ))}
                  <option value="sin_estado">Entrega sin informar</option>
                </optgroup>
              </select>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          <button type="button" onClick={() => navegar("campanas")} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold ${vista === "campanas" ? "bg-[#131E5C] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            <Megaphone className="h-4 w-4" /> Campañas
          </button>
          <button type="button" onClick={() => navegar("conjuntos")} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold ${vista === "conjuntos" ? "bg-[#131E5C] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            <Layers3 className="h-4 w-4" /> Conjuntos de anuncios
          </button>
          <button type="button" onClick={() => navegar("anuncios")} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold ${vista === "anuncios" ? "bg-[#131E5C] text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            <Target className="h-4 w-4" /> Anuncios
          </button>
          <button type="button" className="rr-toggle" aria-pressed={ampliada} onClick={() => setAmpliada(!ampliada)}>
            <Layers3 size={15} /> {ampliada ? "Vista compacta" : "Todas las columnas"}
          </button>
        </div>
        {vista === "anuncios" && errorAds && <div role="alert" className="px-4 py-2 text-sm text-rose-700">
          <p>{errorAds}</p>
          <button type="button" disabled={cargandoAds} onClick={() => refrescarAnunciosV14(n => n + 1)}
            className="mt-1 font-semibold underline disabled:opacity-50">Reintentar consulta local</button>
        </div>}
        {origen && (
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm text-[#131E5C]">
            <button type="button" className="font-bold hover:underline" onClick={() => navegar(origen.tipo, origen.anterior)}>
              ← Volver a {origen.tipo === "campanas" ? "campañas" : "conjuntos"}
            </button>
            <span className="min-w-0 truncate">{origen.tipo === "campanas" ? "Campaña" : "Conjunto"} · {origen.nombre || origen.id}</span>
          </div>
        )}
        {!esperando && (
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-2 text-xs text-slate-600">
            <span aria-live="polite">{filas.length ? (inicio + 1) + "–" + (inicio + visibles.length) : "0"} de {filas.length.toLocaleString("es-MX")} {filas.length === 1 ? "resultado" : "resultados"}</span>
            {conFiltros && <button type="button" className="font-bold text-[#131E5C] hover:underline" onClick={limpiarFiltros}>Limpiar filtros</button>}
            <nav aria-label="Paginación" className="ml-auto flex flex-wrap items-center gap-2">
              <select aria-label="Filas por página" className="rounded-md border border-slate-200 bg-white p-1.5" value={limite}
                onChange={(event) => { setLimite(Number(event.target.value)); setPagina(1); }}>
                {[25, 50, 100].map((n) => <option key={n} value={n}>{n} filas</option>)}
              </select>
              <button type="button" className="rounded-md border px-2 py-1.5 disabled:opacity-40" disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>Anterior</button>
              <span>Página {actual} de {paginas}</span>
              <button type="button" className="rounded-md border px-2 py-1.5 disabled:opacity-40" disabled={actual >= paginas} onClick={() => setPagina(actual + 1)}>Siguiente</button>
            </nav>
          </div>
        )}
        {esperando ? (
          <div className="flex items-center justify-center gap-3 p-12 text-sm text-slate-500">
            <RefreshCw className="h-5 w-5 animate-spin text-[#131E5C]" /> Consultando Pautaje...
          </div>
        ) : !filas.length ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="rounded-2xl bg-slate-100 p-4 text-slate-500">
              {vista === "conjuntos" ? <Layers3 className="h-8 w-8" /> : vista === "anuncios" ? <Target className="h-8 w-8" /> : <Megaphone className="h-8 w-8" />}
            </div>
            <h3 className="mt-4 font-bold text-slate-800">
              {vista === "conjuntos" ? "No hay conjuntos para mostrar" : vista === "anuncios" ? "No hay anuncios para mostrar" : "No hay campañas para mostrar"}
            </h3>
            <p className="mt-1 max-w-xl text-sm text-slate-500">
              {conFiltros
                ? "Prueba con otra búsqueda o cambia el filtro de estado."
                : "Todavía no hay registros guardados para esta selección."}
            </p>
          </div>
        ) : vista === "campanas" ? (
          <div key={actual + "-" + limite} className="max-h-[65vh] overflow-auto" style={{ scrollbarWidth: "thin", scrollbarColor: "#94a3b8 #f1f5f9" }}>
            <table data-vista={vista} data-full={ampliada} className="rr-grid min-w-[1100px] w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-20 bg-[#131E5C] text-[11px] uppercase tracking-wide text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Campaña</th>
                  {seleccion === "todas" && <th className="px-4 py-3 font-bold">Agencia</th>}
                  <th className="rr-extra px-4 py-3 font-bold">Objetivo</th>
                  <th className="px-4 py-3 font-bold">Estado</th>
                  <th className="text-right">Presupuesto</th>
                  <th className="px-4 py-3 text-right font-bold">Gasto · 90 días</th>
                  <th className="px-4 py-3 text-right font-bold">Clics</th>
                  <th className="px-4 py-3 text-right font-bold">CTR</th>
                  <th className="px-4 py-3 font-bold" aria-sort="descending" title="Último cambio en Meta, más reciente primero">Actualización ↓</th>
                  <th className="px-4 py-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibles.map((item) => (
                  <tr key={`${item.cuenta_id}-${item.meta_id}`} className="transition hover:bg-slate-50">
                    <td className="max-w-[340px] px-4 py-3">
                      <p className="truncate font-semibold text-slate-900" title={item.nombre}>{item.nombre}</p>
                      <p className="mt-1 text-[11px] text-slate-400">ID {item.meta_id}</p>
                      <button type="button" onClick={() => verHijos(item)}
                        className="mt-1 text-xs font-semibold text-[#131E5C] hover:underline">Ver conjuntos →</button>
                      <button type="button" className="mt-1 block text-xs font-semibold text-blue-700 hover:underline"
                        onClick={() => setDetalle({ item, nivel: "campana" })}>
                        <Activity aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" /> Rendimiento
                      </button>
                      <AbrirMeta item={item} nivel="campana" alAbrir={registrarSalidaMeta} />
                    </td>
                    {seleccion === "todas" && <td className="px-4 py-3 text-slate-600">{item.agencia_label}</td>}
                    <td className="rr-extra px-4 py-3 text-slate-600">{objetivoLabel(item.objetivo)}</td>
                    <td className="px-4 py-3">
                      <EstadoRegistro item={item} />
                    </td>
                    <td className="text-right"><Presupuesto item={item} /></td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {item.metricas?.spend != null && item.metricas.spend !== ""
                        ? <strong>{montoCuenta(item.metricas.spend, item.cuenta?.moneda)} {item.cuenta?.moneda || "· moneda sin confirmar"}</strong>
                        : <span className="text-xs text-slate-500">{item.metricas_actualizadas_en ? "Sin dato de gasto" : "Sin consultar"}</span>}
                      {item.metricas?.date_stop && <p className="text-xs text-slate-500">Al {fecha(item.metricas.date_stop + "T12:00:00")}</p>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{numero(item.metricas?.clicks)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{porcentaje(item.metricas?.ctr)}</td>
                    <td className="px-4 py-3 text-slate-500">{fecha(fechaOrdenMeta(item))}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="rr-row-actions">
                        {puedeGestionar && !["DELETED", "ARCHIVED"].includes(
                          String(item.estado_efectivo || item.estado || "").toUpperCase(),
                        ) && (
                            <button
                              type="button"
                              onClick={() => abrirCrearConjunto(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#131E5C]/30 px-2.5 py-1.5 text-xs font-bold text-[#131E5C] hover:bg-[#131E5C]/5"
                              title="Crear un conjunto dentro de esta campaña"
                            >
                              <Plus className="h-3.5 w-3.5" /> Conjunto
                            </button>
                          )}
                        {botonEstado(item, "campana")}
                        {puedeGestionar && <button
                          type="button"
                          onClick={() => editarObjeto(item, "campana")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-[#131E5C] hover:text-[#131E5C]"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Editar
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : vista === "conjuntos" ? (
          <div key={actual + "-" + limite} className="max-h-[65vh] overflow-auto" style={{ scrollbarWidth: "thin", scrollbarColor: "#94a3b8 #f1f5f9" }}>
            <table data-vista={vista} data-full={ampliada} className="rr-grid min-w-[2050px] w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-20 bg-[#131E5C] text-[11px] uppercase tracking-wide text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Conjunto de anuncios</th>
                  <th className="rr-extra px-4 py-3 font-bold">Campaña</th>
                  {seleccion === "todas" && <th className="px-4 py-3 font-bold">Agencia</th>}
                  <th className="px-4 py-3 font-bold">Estado</th>
                  <th className="rr-extra px-4 py-3 font-bold">Optimización / puja</th>
                  <th className="rr-extra px-4 py-3 font-bold">Evento de facturación</th>
                  <th className="rr-extra px-4 py-3 font-bold">Audiencia</th>
                  <th className="text-right">Presupuesto</th>
                  <th className="px-4 py-3 text-right font-bold">Gasto 90 días</th>
                  <th className="rr-extra px-4 py-3 text-right font-bold">Impresiones</th>
                  <th className="rr-extra px-4 py-3 text-right font-bold">Alcance</th>
                  <th className="px-4 py-3 text-right font-bold">CTR</th>
                  <th className="px-4 py-3 text-right font-bold">CPC</th>
                  <th className="rr-extra px-4 py-3 text-right font-bold">CPM</th>
                  <th className="rr-extra px-4 py-3 text-right font-bold">Frecuencia</th>
                  <th className="rr-extra px-4 py-3 font-bold" aria-sort="descending" title="Último cambio en Meta, más reciente primero">Actualización ↓</th>
                  <th className="px-4 py-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibles.map((item) => {
                  const metricas = item.metricas || {};
                  return (
                    <tr key={item.cuenta_id + "-" + item.meta_id} className="transition hover:bg-slate-50">
                      <td className="max-w-[260px] px-4 py-3">
                        <p className="truncate font-semibold text-slate-900" title={item.nombre}>{item.nombre}</p>
                        <p className="mt-1 text-[11px] text-slate-400">ID {item.meta_id}</p>
                        <button type="button" onClick={() => verHijos(item)}
                          className="mt-1 text-xs font-semibold text-[#131E5C] hover:underline">Ver anuncios →</button>
                        <button type="button" className="mt-1 block text-xs font-semibold text-blue-700 hover:underline"
                          onClick={() => setDetalle({ item, nivel: "conjunto" })}>
                          <Activity aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" /> Rendimiento
                        </button>
                        <AbrirMeta item={item} nivel="conjunto" alAbrir={registrarSalidaMeta} />
                        {(item.tipo_destino || ["OUTCOME_TRAFFIC","OUTCOME_AWARENESS"].includes(item.campana_objetivo)) && <p className="mt-1 text-[11px] text-slate-600">{item.destino_parcial ? "Último destino informado" : "Destino"} · {item.tipo_destino === "ON_AD" && item.objetivo_optimizacion === "LEAD_GENERATION" ? "Formulario instantáneo" : ["","UNDEFINED"].includes(item.tipo_destino || "") && item.campana_objetivo === "OUTCOME_TRAFFIC" && item.objetivo_optimizacion === "LANDING_PAGE_VIEWS" ? "Sitio web" : ["","UNDEFINED"].includes(item.tipo_destino || "") && item.campana_objetivo === "OUTCOME_AWARENESS" && item.objetivo_optimizacion === "REACH" ? "Alcance" : destinoDelConjunto(item.tipo_destino).etiqueta || "Sin destino informado"}</p>}
                      </td>
                      <td className="rr-extra max-w-[220px] px-4 py-3">
                        <p className="truncate text-slate-700" title={item.campana_nombre}>{item.campana_nombre || "—"}</p>
                        <p className="mt-1 text-[11px] text-slate-400">ID {item.campana_meta_id}</p>
                      </td>
                      {seleccion === "todas" && <td className="px-4 py-3 text-slate-600">{item.agencia_label}</td>}
                      <td className="px-4 py-3">
                        <EstadoRegistro item={item} />
                      </td>
                      <td className="rr-extra px-4 py-3 text-slate-600">
                        <p>{objetivoLabel(item.objetivo_optimizacion)}</p>
                        <p className="mt-1 text-[11px] text-slate-400">{item.estrategia_puja || "Estrategia no informada"}</p>
                      </td>
                      <td className="rr-extra px-4 py-3 text-slate-600">{facturacionLabel(item.evento_facturacion)}</td>
                      <td className="rr-extra max-w-[260px] px-4 py-3 text-xs text-slate-600">{resumenAudiencia(item.targeting)}</td>
                      <td className="text-right"><Presupuesto item={item} padre={campanas.find(c=>String(c.cuenta_id)===String(item.cuenta_id)&&String(c.meta_id)===String(item.campana_meta_id))} /></td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {Object.keys(metricas).length
                          ? money(metricas.spend, item.moneda)
                          : item.periodo_metricas === "last_90d" && item.metricas_actualizadas_en
                            ? <span className="text-xs font-medium text-slate-400">Sin entrega en 90 días</span>
                            : <span className="text-xs text-slate-400">Sin consultar</span>}
                      </td>
                      <td className="rr-extra px-4 py-3 text-right tabular-nums text-slate-700">{numero(metricas.impressions)}</td>
                      <td className="rr-extra px-4 py-3 text-right tabular-nums text-slate-700">{numero(metricas.reach)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{porcentaje(metricas.ctr)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{money(metricas.cpc, item.moneda)}</td>
                      <td className="rr-extra px-4 py-3 text-right tabular-nums text-slate-700">{money(metricas.cpm, item.moneda)}</td>
                      <td className="rr-extra px-4 py-3 text-right tabular-nums text-slate-700">{numero(metricas.frequency, 2)}</td>
                      <td className="rr-extra px-4 py-3 text-slate-500">{fecha(fechaOrdenMeta(item))}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="rr-row-actions">
                          {puedeGestionar && <button
                            type="button"
                            onClick={() => abrirCrearAnuncio(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#131E5C]/30 px-2.5 py-1.5 text-xs font-bold text-[#131E5C] hover:bg-[#131E5C]/5"
                            title="Crear un anuncio dentro de este conjunto"
                          >
                            <Plus className="h-3.5 w-3.5" /> Anuncio
                          </button>}
                          {botonEstado(item, "conjunto")}
                          {puedeGestionar && <button
                            type="button"
                            onClick={() => editarObjeto(item, "conjunto")}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-[#131E5C] hover:text-[#131E5C]"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Editar
                          </button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div key={actual + "-" + limite} className="max-h-[65vh] overflow-auto" style={{ scrollbarWidth: "thin", scrollbarColor: "#94a3b8 #f1f5f9" }}>
            <table data-vista={vista} data-full={ampliada} className="rr-grid min-w-[2020px] w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-20 bg-[#131E5C] text-[11px] uppercase tracking-wide text-white">
                <tr>
                  <th className="px-4 py-3 font-bold">Anuncio / creatividad</th>
                  <th className="rr-extra px-4 py-3 font-bold">Conjunto</th>
                  <th className="rr-extra px-4 py-3 font-bold">Campaña</th>
                  {seleccion === "todas" && <th className="px-4 py-3 font-bold">Agencia</th>}
                  <th className="px-4 py-3 font-bold">Estado</th>
                  <th className="px-4 py-3 font-bold">Texto publicitario</th>
                  <th className="rr-extra px-4 py-3 font-bold">Formato / CTA</th>
                  <th className="px-4 py-3 text-right font-bold">Gasto 90 días</th>
                  <th className="rr-extra px-4 py-3 text-right font-bold">Impresiones</th>
                  <th className="rr-extra px-4 py-3 text-right font-bold">Alcance</th>
                  <th className="px-4 py-3 text-right font-bold">Clics</th>
                  <th className="px-4 py-3 text-right font-bold">CTR</th>
                  <th className="px-4 py-3 text-right font-bold">CPC</th>
                  <th className="rr-extra px-4 py-3 text-right font-bold">CPM</th>
                  <th className="rr-extra px-4 py-3 font-bold" aria-sort={origen?.tipo === "conjuntos" && seleccion !== "todas" && anuncioReciente ? "other" : "descending"} title="Último cambio en Meta">Actualización ↓</th>
                  <th className="px-4 py-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibles.map((item) => {
                  const creative = datosCreativo(
                    item.creative || {},
                    item.destino || null,
                    item.miniatura_recuperacion || null,
                  );
                  const padre = tiposConjunto.get(String(item.cuenta_id) + ":" + String(item.conjunto_meta_id || item.adset_id));
                  const destino = destinoDelConjunto(item.tipo_destino_conjunto ?? padre?.tipo);
                  const destinoParcial = item.destino_conjunto_parcial ?? padre?.parcial;
                  const informados = canalesInformados(item.creative || {});
                  const linkWA = destinoParcial ? "" : enlaceWhatsappInformado(item.destino?.url, destino);
                  const metrics = item.metricas || {};
                  return (
                    <tr key={`${item.cuenta_id}-${item.id}`} className="align-top transition hover:bg-slate-50">
                      <td className="max-w-[300px] px-4 py-3">
                        <div className="flex items-start gap-3">
                          <PreviewImage imagenes={creative.imagenes} tipo={creative.tipo} cuenta={puedeGestionar ? item.cuenta_id : undefined} anuncio={item.id} />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900" title={item.nombre}>{item.nombre || "Anuncio sin nombre"}</p>
                            <p className="mt-1 text-[11px] text-slate-400">ID {item.id}</p>
                            <button type="button" className="mt-1 block text-xs font-semibold text-blue-700 hover:underline"
                              onClick={() => setDetalle({ item, nivel: "anuncio" })}>
                              <Activity aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" /> Rendimiento
                            </button>
                            <AbrirMeta item={item} nivel="anuncio" alAbrir={registrarSalidaMeta} />
                            {destino.etiqueta && <p className="mt-1 text-[11px] font-medium text-slate-600">{destinoParcial ? "Último destino del conjunto" : "Conjunto"} · {destino.etiqueta}</p>}
                            {destino.mensajeria ? (
                              <>
                                <p className="mt-1 text-[11px] text-slate-500">
                                  {informados.length ? "Canales informados por el creativo · " + informados.join(" + ") : "Canales del creativo no informados"}
                                </p>
                                {creative.cta && <p className="mt-1 text-[11px] text-slate-500">CTA informado · {ctaLabel(creative.cta)}</p>}
                                {linkWA && <a href={linkWA} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11px] font-semibold text-blue-700 hover:underline">Enlace de WhatsApp informado</a>}
                                {creative.publicacionUrl && <a href={creative.publicacionUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block text-[11px] font-semibold text-blue-700 hover:underline">Ver publicación</a>}
                              </>
                            ) : creative.url ? (
                              <a href={creative.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[11px] font-semibold text-blue-700 hover:underline">Abrir destino</a>
                            ) : creative.destinoEtiqueta && creative.destinoEtiqueta !== "Ver publicación" ? (
                              <span className="mt-1 inline-block text-[11px] font-medium text-slate-500">{creative.destinoEtiqueta}</span>
                            ) : creative.publicacionUrl ? (
                              <a href={creative.publicacionUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[11px] font-semibold text-blue-700 hover:underline">Ver publicación</a>
                            ) : creative.destinoEtiqueta ? (
                              <span className="mt-1 inline-block text-[11px] font-medium text-slate-500">{creative.destinoEtiqueta}</span>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="rr-extra max-w-[220px] px-4 py-3 text-slate-700">
                        <p className="truncate" title={item.conjunto_nombre}>{item.conjunto_nombre || "—"}</p>
                        <p className="mt-1 text-[11px] text-slate-400">ID {item.conjunto_meta_id || item.adset_id}</p>
                      </td>
                      <td className="rr-extra max-w-[220px] px-4 py-3 text-slate-700">
                        <p className="truncate" title={item.campana_nombre}>{item.campana_nombre || "—"}</p>
                        <p className="mt-1 text-[11px] text-slate-400">ID {item.campana_meta_id || item.campaign_id}</p>
                      </td>
                      {seleccion === "todas" && <td className="px-4 py-3 text-slate-600">{item.agencia_label}</td>}
                      <td className="px-4 py-3">
                        <EstadoRegistro item={item} />
                      </td>
                      <td className="max-w-[300px] px-4 py-3 text-xs text-slate-600">
                        {creative.titulo && <p className="font-semibold text-slate-800">{creative.titulo}</p>}
                        <p className="mt-1 line-clamp-3">{creative.texto || "Texto no disponible en la creatividad consultada."}</p>
                      </td>
                      <td className="rr-extra px-4 py-3 text-xs text-slate-600">
                        <p>{formatoLabel(creative.tipo)}</p>
                        <p className="mt-1 text-slate-400">{creative.cta ? ctaLabel(creative.cta) : "Sin CTA informado"}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {Object.keys(metrics).length ? money(metrics.spend, item.moneda) : item.periodo_metricas === "last_90d" && item.metricas_actualizadas_en ? <span className="text-xs text-slate-400">Sin entrega en 90 días</span> : <span className="text-xs text-slate-400">Sin consultar</span>}
                      </td>
                      <td className="rr-extra px-4 py-3 text-right tabular-nums text-slate-700">{numero(metrics.impressions)}</td>
                      <td className="rr-extra px-4 py-3 text-right tabular-nums text-slate-700">{numero(metrics.reach)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{numero(metrics.clicks)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{porcentaje(metrics.ctr)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{money(metrics.cpc, item.moneda)}</td>
                      <td className="rr-extra px-4 py-3 text-right tabular-nums text-slate-700">{money(metrics.cpm, item.moneda)}</td>
                      <td className="rr-extra px-4 py-3 text-slate-500">{fecha(fechaOrdenMeta(item))}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="rr-row-actions">
                          {botonEstado(item, "anuncio")}
                          {puedeGestionar && <button
                            type="button"
                            onClick={() => editarObjeto(item, "anuncio")}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-[#131E5C] hover:text-[#131E5C]"
                          >
                            <Pencil className="h-3.5 w-3.5" /> Editar
                          </button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-col gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {vista === "anuncios"
              ? "Puedes preparar una imagen o un video, usar una publicación o elegir un creativo. La creación exige validación y confirmación."
              : "La creación y la edición se revisan por separado. Las operaciones disponibles dependen de la agencia."}
          </span>
        </div>
      </section>
      {edicion && <PautajeEdicionDialog {...edicion} onClose={() => setEdicion(null)}
        onSaved={(row, solicitud) => {
          const { account, nivel } = edicion;
          const setter = nivel === "campana" ? setCampanas : nivel === "conjunto" ? setConjuntos : setAnuncios;
          const cambios = { ...row };
          // La lectura puntual no incluye las estadísticas del período seleccionado.
          for (const k of ["metricas", "periodo_metricas", "metricas_actualizadas_en"]) delete cambios[k];
          setter(rows => integrarRegistro(rows, account, cambios));
          if (nivel === "campana") {
            setConjuntos(rows => actualizarNombre(rows, row, "campana_meta_id", "campana_nombre"));
            setAnuncios(rows => actualizarNombre(rows, row, "campana_meta_id", "campana_nombre"));
          } else if (nivel === "conjunto") {
            setAnuncios(rows => actualizarNombre(rows, row, "conjunto_meta_id", "conjunto_nombre"));
          }
          setEdicion(null);
          setMensaje("Edición confirmada en Meta · Solicitud #" + solicitud);
          if (nivel !== "anuncio") cargarTodo();
        }} />}
      {adminDialog && <PautajeAdministracionDialog {...adminDialog} onClose={() => setAdminDialog(null)} onChanged={res => {
        const { account, nivel, operacion } = adminDialog;
        if (operacion === "eliminar" && res.registro) {
          const setter = nivel === "campana" ? setCampanas : nivel === "conjunto" ? setConjuntos : setAnuncios;
          const row = { ...res.registro };
          for (const k of ["metricas", "periodo_metricas", "metricas_actualizadas_en"]) delete row[k];
          setter(rows => integrarRegistro(rows, account, row));
          for (const hijo of res.descendientes_confirmados || []) {
            if (String(hijo.registro?.cuenta_id) !== String(account.id)) continue;
            const guardar = hijo.nivel === "conjunto" ? setConjuntos : hijo.nivel === "anuncio" ? setAnuncios : null;
            if (guardar) {
              const registro = {...hijo.registro};
              for (const k of ["metricas", "periodo_metricas", "metricas_actualizadas_en"]) delete registro[k];
              guardar(rows => integrarRegistro(rows, account, registro));
            }
          }
          if (nivel !== "anuncio") cargarTodo();
          if (nivel === "anuncio") setAnuncioReciente(prev => prev && String(prev.cuenta) === String(account.id) && String(prev.id) === String(row.meta_id) ? null : prev);
          setMensaje("Eliminación confirmada · Solicitud #" + res.solicitud + (res.descendientes_pendientes ? " · Descendientes pendientes de sincronizar: " + res.descendientes_pendientes : ""));
        } else if (operacion === "duplicar") {
          if (res.registro && String(res.registro.meta_id) === String(res.meta_id) && String(res.registro.cuenta_id) === String(account.id)) {
            const setter = nivel === "campana" ? setCampanas : nivel === "conjunto" ? setConjuntos : setAnuncios;
            setter(rows => integrarRegistro(rows, account, res.registro));
            setMensaje("Copia confirmada en pausa y guardada · ID " + res.meta_id);
            if (nivel === "conjunto") cargarTodo();
          } else setMensaje("Copia confirmada en pausa · ID " + res.meta_id + " · Pendiente de sincronización");
        }
      }} />}
      {estadoDialog && <PautajeEstadoDialog
        {...estadoDialog}
        permisos={config?.estados_operativos?.[estadoDialog.account.alias]}
        onClose={() => setEstadoDialog(null)}
        onChanged={row => {
          const { account, nivel } = estadoDialog;
          const setter = nivel === "campana" ? setCampanas : nivel === "conjunto" ? setConjuntos : setAnuncios;
          setter(rows => integrarRegistro(rows, account, row));
          setMensaje("Estado configurado confirmado en Meta · " + row.meta_id);
          if (nivel !== "anuncio") {
            refrescarEstadoPuntual({ cuenta: String(account.id), nivel, mid: String(row.meta_id), confirmado: true });
          }
        }}
      />}
      {detalle && <DetalleRendimiento {...detalle} cerrar={() => setDetalle(null)} />}
      {selectorPadre && <div className="fixed inset-0 z-[125] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
        <section role="dialog" aria-modal="true" aria-label="Seleccionar registro existente" className="flex max-h-[85dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
          <header className="flex items-center justify-between bg-[#131E5C] p-5 text-white"><h2 className="text-lg font-bold">{selectorPadre === "campana" ? "Seleccionar campaña existente" : "Seleccionar conjunto existente"}</h2><button type="button" onClick={() => setSelectorPadre(null)} className="rounded-lg border border-white/30 px-3 py-2">Cerrar</button></header>
          <div className="p-4"><input autoFocus type="search" aria-label="Buscar registro" placeholder="Buscar nombre, agencia o ID" value={busquedaPadre} onChange={e => setBusquedaPadre(e.target.value)} className="w-full rounded-xl border border-slate-300 p-3" /></div>
          <div className="min-h-0 overflow-y-auto px-4 pb-4 space-y-2">
            {(selectorPadre === "campana" ? campanas : conjuntos).filter(item => cuentas.some(c => String(c.id) === String(item.cuenta_id) && c.conjuntos_habilitados) && !(esEliminado(item) || estadoVista(item) === "ARCHIVED") && (selectorPadre !== "campana" || ["OUTCOME_ENGAGEMENT", "OUTCOME_LEADS", "OUTCOME_TRAFFIC", "OUTCOME_AWARENESS"].includes(item.objetivo)) && [item.nombre, item.agencia_label, item.meta_id, item.campana_nombre].some(v => String(v || "").toLowerCase().includes(busquedaPadre.toLowerCase()))).map(item => <button key={`${item.cuenta_id}:${item.meta_id}`} type="button" onClick={() => { setSelectorPadre(null); selectorPadre === "campana" ? abrirCrearConjunto(item) : abrirCrearAnuncio(item); }} className="block w-full rounded-xl border border-slate-200 p-3 text-left hover:border-[#131E5C] hover:bg-blue-50"><strong className="block text-slate-900">{item.nombre}</strong><span className="text-xs text-slate-600">{cuentas.find(c => String(c.id) === String(item.cuenta_id))?.nombre} · {item.estado_configurado || item.estado} · {item.meta_id}</span></button>)}
          </div>
        </section>
      </div>}
      {campaignDialog?.mode === "create" && <PautajeCrearCampanaDialog
        account={campaignDialog.account}
        permisos={config?.campanas_controladas}
        puedeActivar={Boolean(config?.estados_operativos?.[campaignDialog.account.alias]?.activar)}
        onClose={() => setCampaignDialog(null)}
        onCreated={(row) => {
          const account = campaignDialog.account;
          setCampanas(rows => integrarRegistro(rows, account, row));
          setSeleccion(String(account.id));
          navegar("campanas");
          setUltimaActualizacion(new Date());
          setMensaje("Campaña creada " + ((row.estado_configurado || row.estado) === "ACTIVE" ? "activa" : "en pausa") + " · ID " + row.meta_id);
          setCampaignDialog(null);
        }}
      />}
      <PautajeAdSetDialog
        open={Boolean(adSetDialog)}
        account={adSetDialog?.account}
        puedeActivar={Boolean(config?.estados_operativos?.[adSetDialog?.account?.alias]?.activar)}
        campaign={adSetDialog?.campaign}
        campaigns={adSetDialog?.campaigns || []}
        adSet={adSetDialog?.adSet}
        saveError={adSetDialog?.saveError}
        onDismissError={() => setAdSetDialog(current => current && { ...current, saveError: "" })}
        onClose={() => setAdSetDialog(null)}
        onCreated={async ({ meta_id, diagnostico_advantage }) => {
          const account = adSetDialog?.account;
          if (!account) throw new Error("Cuenta no disponible.");
          const result = await http(API + "/cuentas/" + account.id + "/conjuntos/");
          const row = (result?.conjuntos || []).find(item =>
            String(item.meta_id) === String(meta_id) && String(item.cuenta_id) === String(account.id));
          if (!row) throw new Error("Conjunto confirmado; listado pendiente.");
          setConjuntos(rows => integrarRegistro(rows, account, row));
          setSeleccion(String(account.id));
          navegar("conjuntos", {
            tipo: "campanas", cuenta: account.id,
            id: row.campana_meta_id, nombre: row.campana_nombre, anterior: null
          });
          setUltimaActualizacion(new Date());
          setMensaje("Conjunto creado " + ((row.estado_configurado || row.estado) === "ACTIVE" ? "activo" : "en pausa") + " · ID " + meta_id);
          if(diagnostico_advantage && !diagnostico_advantage.coincide){
            const modo=v=>v===1?"activado":v===0?"desactivado":"no confirmado";
            setAvisoMeta("Advantage+: solicitado "+modo(diagnostico_advantage.solicitado)+", devuelto por Meta "+modo(diagnostico_advantage.observado)+". Revisa la audiencia antes de activar anuncios.");
          } else if(diagnostico_advantage?.coincide) {
            setMensaje("Conjunto creado · ID "+meta_id+" · Advantage+ confirmado "+(diagnostico_advantage.observado===1?"activado":"desactivado"));
          }
          setAdSetDialog(null);
          cargarTodo();
        }}
      />
      <PautajeAdDialog
        open={Boolean(adDialog)}
        account={adDialog?.account}
        puedeActivar={Boolean(config?.estados_operativos?.[adDialog?.account?.alias]?.activar)}
        adSet={adDialog?.adSet}
        adSets={adDialog?.adSets || []}
        ad={adDialog?.ad}
        saveError={adDialog?.saveError}
        onClose={() => setAdDialog(null)}
        onCreado={({ meta_id, conjunto, estadoConfigurado }) => {
          const account = adDialog?.account;
          const grupo = adDialog?.adSets?.find(item => String(item.cuenta_id) === String(account?.id)
            && String(item.meta_id) === String(conjunto));
          if (!account || !grupo) {
            setError("Anuncio confirmado, pero no se localizó su conjunto en la vista. ID " + meta_id + ". No lo crees otra vez.");
            return;
          }
          setSeleccion(String(account.id));
          navegar("anuncios", {
            tipo: "conjuntos", cuenta: account.id, id: grupo.meta_id,
            nombre: grupo.nombre, anterior: { tipo: "campanas", cuenta: account.id, id: grupo.campana_meta_id, nombre: grupo.campana_nombre, anterior: null }
          });
          setAnuncioReciente({ cuenta: String(account.id), id: String(meta_id) });
          refrescarAnunciosV14(n => n + 1);
          setMensaje("Anuncio creado " + (estadoConfigurado === "ACTIVE" ? "activo" : "en pausa") + " · ID " + meta_id);
          setAdDialog(null);
        }}
      />
    </main>
  );
}
