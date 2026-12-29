// Criterios de presentación: no se usan para autorizar escrituras a Meta.
export const ESTADOS = {
  ACTIVE: "Activa",
  COMPLETED: "Finalizada",
  PAUSED: "Pausada",
  CAMPAIGN_PAUSED: "Campaña pausada",
  ADSET_PAUSED: "Conjunto pausado",
  DELETED: "Eliminada",
  ARCHIVED: "Archivada",
  IN_PROCESS: "En proceso",
  WITH_ISSUES: "Con incidencias",
  PENDING_REVIEW: "En revisión",
  PREAPPROVED: "Preaprobada",
  PENDING_BILLING_INFO: "Pendiente de facturación",
  DISAPPROVED: "Rechazada",
  INACTIVE: "Inactiva",
  DISCREPANCIA: "Estados distintos",
};

const codigo = value => String(value || "").trim().toUpperCase();
export function estadoLabel(value) {
  return ESTADOS[codigo(value)] || String(value || "Sin informar").replaceAll("_", " ");
}
export function estadoConfigurado(item = {}) {
  return codigo(item.estado_configurado || item.estado);
}
export function estadoEfectivo(item = {}) {
  return codigo(item.estado_efectivo);
}
export function estadoEsActivo(value) {
  return codigo(value) === "ACTIVE";
}
export function estadoEsPausado(value) {
  return ["PAUSED", "CAMPAIGN_PAUSED", "ADSET_PAUSED"].includes(codigo(value));
}

// Meta puede devolver IN_PROCESS después de crear un activo confirmado PAUSED.
// No perdemos el estado efectivo ni hacemos pasar ACTIVE configurado por entrega activa.
export function esEliminado(item = {}) {
  return [item.estado, item.estado_configurado, item.estado_efectivo].some(value => codigo(value) === "DELETED");
}
export function estadoVista(item = {}) {
  if (esEliminado(item)) return "DELETED";
  const cfg = estadoConfigurado(item);
  const eff = estadoEfectivo(item);
  if (["DELETED", "ARCHIVED"].includes(eff)) return eff;
  if (["DELETED", "ARCHIVED"].includes(cfg)) return cfg;
  if (["COMPLETED", "FINISHED"].includes(eff)) return "COMPLETED";
  if (cfg === "PAUSED") return eff === "ACTIVE" ? "DISCREPANCIA" : "PAUSED";
  if (cfg === "ACTIVE" && eff === "ACTIVE" && codigo(item.estado_entrega) === "COMPLETED") return "COMPLETED";
  return eff;
}

export function coincideFiltroEstado(item, filtro) {
  if (["eliminados", "DELETED", "entrega:DELETED"].includes(filtro)) return esEliminado(item);
  if (esEliminado(item)) return false;
  const value = estadoVista(item);
  if (filtro === "todos") return true;
  if (filtro === "activas") return estadoEsActivo(value);
  if (filtro === "pausadas") return estadoEsPausado(value);
  if (filtro === "finalizadas") return value === "COMPLETED";
  if (filtro === "otras") return !estadoEsActivo(value) && !estadoEsPausado(value) && value !== "COMPLETED";
  if (filtro === "sin_estado") return !estadoEfectivo(item);
  if (filtro.startsWith("entrega:")) return estadoEfectivo(item) === filtro.slice(8);
  return value === filtro;
}
export function contarEstados(rows) {
  const counts = { activas: 0, pausadas: 0, finalizadas: 0, otras: 0 };
  for (const row of rows) {
    if (esEliminado(row)) continue;
    const value = estadoVista(row);
    counts[estadoEsActivo(value) ? "activas" : estadoEsPausado(value) ? "pausadas" : value === "COMPLETED" ? "finalizadas" : "otras"]++;
  }
  return counts;
}

// Identificadores de Meta se manejan como cadenas, no como números JS.
export function enlaceAdsManager(item, nivel) {
  const opciones = {
    campana: ["campaigns", "selected_campaign_ids"],
    conjunto: ["adsets", "selected_adset_ids"],
    anuncio: ["ads", "selected_ad_ids"],
  };
  const opcion = opciones[nivel];
  const cuenta = String(item?.cuenta?.meta_id || item?.cuenta?.act_id || "").replace(/^act_/, "");
  const id = String(item?.meta_id || "");
  if (!opcion || !/^\d{1,40}$/.test(cuenta) || !/^\d{1,80}$/.test(id)) return "";
  const url = new URL("https://adsmanager.facebook.com/adsmanager/manage/" + opcion[0]);
  url.searchParams.set("act", cuenta);
  url.searchParams.set(opcion[1], id);
  return url.href;
}

// Fecha del objeto en Meta, nunca la fecha del último lote de sincronización
// ni la actualización de métricas: ambas pueden cambiar sin editar publicidad.
export function fechaOrdenMeta(item = {}) {
  const fechas = [
    item.actualizada_en_meta, item.actualizado_en_meta,
    item.creada_en_meta, item.creado_en_meta,
  ];
  return fechas.find(valor => typeof valor === "string" && valor.trim() !== ""
    && Number.isFinite(Date.parse(valor))) || null;
}

export function ordenarPorActualizacion(rows) {
  // Orden global antes de paginar. Los registros sin fecha quedan al final.
  // Se conserva el array original y los IDs de Meta se comparan como texto.
  return rows.map(row => {
    const fecha = fechaOrdenMeta(row);
    return { row, instante: fecha === null ? -Infinity : Date.parse(fecha),
      cuenta: String(row.cuenta_id ?? ""), id: String(row.meta_id ?? row.id ?? "") };
  }).sort((a, b) => {
    if (a.instante !== b.instante) return b.instante - a.instante;
    return a.cuenta.localeCompare(b.cuenta) || a.id.localeCompare(b.id);
  }).map(({ row }) => row);
}

export function priorizarRegistro(rows, esperado) {
  if (!esperado) return rows;
  const index = rows.findIndex(row => String(row.cuenta_id) === String(esperado.cuenta)
    && String(row.meta_id) === String(esperado.id));
  return index > 0 ? [rows[index], ...rows.slice(0, index), ...rows.slice(index + 1)] : rows;
}

export const canales = [
  ["INSTAGRAM_DIRECT", "Instagram Direct"],
  ["MESSENGER", "Messenger"],
  ["WHATSAPP", "WhatsApp"],
];

export const opcionesMensajeria = [1, 2, 4, 3, 5, 6, 7].map(mask => {
  const activos = canales.filter((_, index) => mask & (1 << index));
  const id = activos.map(([key]) => key).join("_");
  return [activos.length === 1 ? id : "MESSAGING_" + id, activos.map(([, label]) => label).join(" + ")];
});

export function nombreDestino(valor) {
  return valor === "ON_AD" ? "Formulario instantáneo" : opcionesMensajeria.find(([id]) => id === valor)?.[1] || valor;
}

export function alternarCanal(destino, canal) {
  const activos = canales.filter(([key]) => destino === key || destino.startsWith("MESSAGING_") && destino.includes(key));
  const mask = canales.reduce((mask, [key], i) => mask |
    ((activos.some(([id]) => id === key) !== (key === canal)) ? (1 << i) : 0), 0);
  const keys = canales.filter((_, i) => mask & (1 << i)).map(([key]) => key);
  return (keys.length > 1 ? "MESSAGING_" : "") + keys.join("_");
}


// Separa la configuración del conjunto de los canales informados por el creativo.
const CANALES = canales;
const TIPOS = { WEBSITE: "Sitio web", ON_AD: "En el anuncio", APP: "Aplicación",
  PHONE_CALL: "Llamada telefónica", LEAD_FORM: "Formulario instantáneo",
  INSTAGRAM_PROFILE: "Perfil de Instagram", FACEBOOK_PAGE: "Página de Facebook" };
const normalizar = value => String(value || "").trim().toUpperCase();
const opciones = new Map();
for (let mask = 1; mask < 8; mask++) {
  const seleccion = CANALES.filter((_, i) => mask & (1 << i));
  // Aceptar todas las permutaciones de los tres canales sin coincidencias parciales.
  const permutar = (resto, usados = []) => {
    if (!resto.length) {
      opciones.set((usados.length > 1 ? "MESSAGING_" : "") + usados.join("_"), seleccion);
      return;
    }
    resto.forEach((key, i) => permutar(resto.filter((_, j) => j !== i), [...usados, key]));
  };
  permutar(seleccion.map(([key]) => key));
}
export function destinoDelConjunto(value) {
  const tipo = normalizar(value);
  const canales = opciones.get(tipo) || [];
  const mensajeria = canales.length > 0 || tipo === "MESSAGING" || tipo.startsWith("MESSAGING_");
  return {
    tipo, mensajeria, canales: canales.map(([key]) => key),
    etiqueta: canales.length ? canales.map(([, label]) => label).join(" + ")
      : mensajeria ? "Mensajería (canales no informados)" : TIPOS[tipo] || tipo.replaceAll("_", " "),
  };
}
export function canalesInformados(creative = {}) {
  const spec = creative?.object_story_spec || {};
  const feed = creative?.asset_feed_spec || {};
  const llamadas = [
    ...["link_data","photo_data","video_data","template_data"].map(key => spec[key]?.call_to_action),
    ...(Array.isArray(feed.call_to_actions) ? feed.call_to_actions : []),
  ];
  const vistos = new Set(llamadas.map(cta => normalizar(cta?.value?.app_destination)));
  // SEND_MESSAGE sin app_destination no identifica una plataforma.
  return CANALES.filter(([key]) => vistos.has(key)).map(([, label]) => label);
}
export function enlaceWhatsappInformado(url, destino) {
  // En multidestino no presentamos una URL como si representara todos los canales.
  if (destino.canales.length !== 1 || destino.canales[0] !== "WHATSAPP") return "";
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "wa.me" && /^\/\d{11,15}\/?$/.test(u.pathname)
      && !u.port && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}
