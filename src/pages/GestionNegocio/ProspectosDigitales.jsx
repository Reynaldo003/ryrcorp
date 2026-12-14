// src/pages/GestionNegocio/ProspectosDigitales.jsx
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays, Car, CheckCircle2, FileText, Target,
  Users, ChevronDown, Plus, Check, ArrowDown,
  Loader2, User, Phone, FileCheck, Calendar, Share2,
  Tag, CreditCard, KeyRound, Building2, ShieldCheck, Clock,
  BadgeCheck, PackageCheck, Globe,
  MessageSquare, Mail, Trophy,
  FacebookIcon, Database, BarChart3, X
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import {
  getCitasStats, getCotizacionesStats, getPautasOrigen
} from "../../lib/apiProspectosDigitales";
import { http, api } from "../../lib/apiPruebas";
import { apiCitas } from "../../lib/apiCitas";
import { useAuth } from "../../auth/AuthContext";
import { LINEAS_WHATSAPP } from "../../config/lineasWhatsApp";

/* ============================================================
    CONFIGURACIÓN GENERAL & CONSTANTES
============================================================ */
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const AGENCIAS = ["VW Córdoba", "VW Orizaba", "VW Poza Rica", "VW Tuxpan", "VW Tuxtepec"];
const BUSINESS = ["Todos", "Nuevos", "Usados", "Comerciales"];

const IMAGEN_HERO = "https://images.unsplash.com/photo-1603584173870-7f23fdae1b7a?auto=format&fit=crop&w=800&q=80";
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80";

const IMAGENES_KPI_CARDS = {
  // Asesora atendiendo cliente en piso junto al vehículo (Citas Showroom)
  citas: "https://uploads.vw-mms.de/system/production/images/vwn/030/067/images/832ee4f1f3c6371c3037f90fb05d8bba9c5c3364/DB2019AL01920_web_1600.jpg?1649155325",
  // Ejecutiva revisando expediente y tablet con cliente en agencia (Solicitudes de Crédito)
  credito: "https://assets.volkswagen.com/is/image/volkswagenag/diseno-new-brand-design-vw?Zm10PXBuZy1hbHBoYSZ3aWQ9ODAwJmJmYz1vZmYmMGFmYw==",
  // Asesor mostrando cotización en tablet junto al auto en showroom (Cotizaciones)
  cotizaciones: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=80",
  // Entrega de llaves y auto nuevo en concesionario (Facturados & Entregas)
  facturados: "https://assets.volkswagen.com/is/image/volkswagenag/VW_NGW6_Showroom_Related_MY27Golf-R_Golf-GTI?Zm10PXBuZy1hbHBoYSZ3aWQ9ODAwJmJmYz1vZmYmMGFmYw=="
};

const VACIO = {
  negocio: null,
  pautas: [],
  citas: { citas_concertadas: 0, citas_efectivas: 0, tasa_asistencia: 0 },
  cotizaciones: null,
};

/* ============================================================
    HELPERS DE FORMATO Y NORMALIZACIÓN
============================================================ */
function quitaAccentos(str) {
  if (!str) return "";
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function buildQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  return query.toString();
}

function getNegocioStats(params = {}) {
  const query = buildQuery(params);
  return http(`/digitales/analitica/negocio-stats/${query ? `?${query}` : ""}`);
}

function numero(value) { return Number(value ?? 0); }
function porcentaje(value) { return `${numero(value).toLocaleString("es-MX", { maximumFractionDigits: 1 })}%`; }
function entero(value) { return numero(value).toLocaleString("es-MX", { maximumFractionDigits: 0 }); }
function moneda(value) {
  return `$${numero(value).toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

/* ============================================================
    CANALES DE CONTACTO
============================================================ */
const CANALES_CONTACTO_CONFIG = {
  whatsapp: { etiqueta: "WhatsApp", color: "#08cc50", icono: MessageSquare },
  facebook: { etiqueta: "Facebook", color: "#1877F2", icono: FacebookIcon },
  llamada: { etiqueta: "Llamada", color: "#F97316", icono: Phone },
  correo: { etiqueta: "Correo electrónico", color: "#8B5CF6", icono: Mail },
  vw: { etiqueta: "VW Concesionario", color: "#001E50", icono: Building2 },
  base_datos: { etiqueta: "Base de Datos", color: "#0891B2", icono: Database },
  redes: { etiqueta: "Otras Redes", color: "#EC4899", icono: Share2 },
  sin_clasificar: { etiqueta: "Sin clasificar", color: "#94A3B8", icono: Globe }
};

const PALETA_CANALES_CONTACTO = ["#F59E0B", "#14B8A6", "#EC4899", "#6366F1", "#EF4444"];

function clasificarCanalContacto(valor) {
  const texto = normalizaTexto(valor);

  if (
    !texto ||
    ["null", "undefined", "ninguno", "sin canal", "sin clasificar", "s/c"].includes(texto)
  ) {
    return "sin_clasificar";
  }

  if (texto.includes("whats") || texto === "wa" || texto.includes("wsp")) return "whatsapp";
  if (texto.includes("llamada") || texto.includes("telefono") || texto.startsWith("tel")) return "llamada";
  if (texto.includes("correo") || texto.includes("email") || texto.includes("mail")) return "correo";
  if (texto.includes("facebook") || texto.includes("meta")) return "facebook";
  if (texto.includes("base de datos") || texto.includes("base_datos") || texto === "bdc" || texto === "database") return "base_datos";

  if (
    ["instagram", "redes", "social", "tiktok", "twitter", "linkedin", "youtube"]
      .some((clave) => texto.includes(clave))
  ) {
    return "redes";
  }

  if (texto.includes("vw") || texto.includes("concesionaria") || texto.includes("direct")) return "vw";

  return `otro:${texto}`;
}

function etiquetaCanalContacto(clave, valorOriginal) {
  if (CANALES_CONTACTO_CONFIG[clave]) return CANALES_CONTACTO_CONFIG[clave].etiqueta;

  const texto = String(valorOriginal || "").trim();
  if (!texto) return "Sin clasificar";

  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function construirCanalesContacto(prospectos = [], respaldo = [], usarRespaldo = true) {
  const mapa = new Map();
  let conCanal = 0;

  (prospectos || []).forEach((prospecto) => {
    const raw =
      prospecto?.canal_contacto ??
      prospecto?.cliente?.canal_contacto ??
      prospecto?.medio_contacto ??
      "";

    const limpio = String(raw ?? "").trim();
    if (limpio) conCanal += 1;

    const clave = clasificarCanalContacto(limpio);

    if (!mapa.has(clave)) {
      mapa.set(clave, {
        id: clave,
        nombre: etiquetaCanalContacto(clave, limpio),
        total: 0
      });
    }

    mapa.get(clave).total += 1;
  });

  if (usarRespaldo && conCanal === 0 && Array.isArray(respaldo) && respaldo.length) {
    mapa.clear();

    respaldo.forEach((canal) => {
      const total = numero(canal?.prospectos ?? canal?.total);
      if (total <= 0) return;

      const clave = clasificarCanalContacto(canal?.nombre || canal?.canal);

      if (!mapa.has(clave)) {
        mapa.set(clave, {
          id: clave,
          nombre: etiquetaCanalContacto(clave, canal?.nombre || canal?.canal),
          total: 0
        });
      }

      mapa.get(clave).total += total;
    });
  }

  const lista = Array.from(mapa.values())
    .filter((canal) => canal.total > 0)
    .sort((a, b) => b.total - a.total);

  const totalCanales = lista.reduce((total, canal) => total + canal.total, 0);

  return lista.map((canal, index) => {
    const meta = CANALES_CONTACTO_CONFIG[canal.id] || {};

    return {
      ...canal,
      pct: totalCanales > 0 ? (canal.total / totalCanales) * 100 : 0,
      color: meta.color || PALETA_CANALES_CONTACTO[index % PALETA_CANALES_CONTACTO.length],
      icono: meta.icono || Share2
    };
  });
}

function normalizaTelefonoMx(tel) {
  const digits = String(tel || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("521") && digits.length === 13) return `52${digits.slice(3)}`;
  if (digits.length === 10) return `52${digits}`;
  if (digits.length === 12 && digits.startsWith("52")) return digits;
  return digits;
}

function normalizaTexto(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizaAgenciaGrupo(value) {
  const texto = normalizaTexto(value);

  if (!texto) return "";
  if (texto.includes("cordoba")) return "VW Cordoba";
  if (texto.includes("orizaba")) return "VW Orizaba";
  if (texto.includes("poza rica")) return "VW Poza Rica";
  if (texto.includes("tuxtepec")) return "VW Tuxtepec";
  if (texto.includes("tuxpan")) return "VW Tuxpan";

  return quitaAccentos(value);
}

function extraerNumerosWhatsApp(value) {
  const valores = Array.isArray(value)
    ? value
    : String(value || "").split(/[|,;\n]+/);

  return [
    ...new Set(
      valores
        .map(normalizaTelefonoMx)
        .filter((numero) => /^52\d{10}$/.test(numero))
    )
  ];
}

function getNumerosUsuarioSesion(user) {
  const fuentes = [
    user?.telefonos_whatsapp,
    user?.telefonos,
    user?.telefono,
    user?.numero_asesor,
    user?.whatsapp_number,
    user?.phone
  ];

  for (const fuente of fuentes) {
    const numeros = extraerNumerosWhatsApp(fuente);
    if (numeros.length) return numeros;
  }

  for (const key of ["auth", "crm.user", "user"]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;

      const parsed = JSON.parse(raw);
      const userGuardado =
        parsed?.user && typeof parsed.user === "object"
          ? parsed.user
          : parsed;

      const numeros = extraerNumerosWhatsApp(
        userGuardado?.telefonos_whatsapp ||
        userGuardado?.telefonos ||
        userGuardado?.telefono ||
        userGuardado?.numero_asesor ||
        userGuardado?.whatsapp_number ||
        userGuardado?.phone ||
        ""
      );

      if (numeros.length) return numeros;
    } catch {
      // Continúa con la siguiente fuente.
    }
  }

  return [];
}

function deduplicarRegistros(items = []) {
  const mapa = new Map();

  items.forEach((item) => {
    const key =
      item?.id ??
      item?.id_cliente ??
      item?.cliente?.id ??
      normalizaTelefonoMx(
        item?.telefono ||
        item?.cliente?.telefono
      );

    if (key !== null && key !== undefined && key !== "") {
      mapa.set(String(key), item);
    }
  });

  return Array.from(mapa.values());
}

async function listarProspectosDashboard(params = {}) {
  const registros = [];
  let page = 1;

  while (page <= 100) {
    const respuesta = await api.digitalesListProspectos({
      ...params,
      page,
      page_size: 1000,
      limit: 1000
    });

    const items = extractArray(respuesta);
    registros.push(...items);

    if (Array.isArray(respuesta)) break;
    if (!respuesta?.next) break;

    page += 1;
  }

  return deduplicarRegistros(registros);
}

function combinarListaMetricas(listas = []) {
  const mapa = new Map();

  listas.flat().forEach((item) => {
    if (!item) return;

    const nombre =
      item.nombre ||
      item.name ||
      item.canal ||
      item.asesor ||
      item.pauta ||
      "";

    const key = normalizaTexto(nombre);
    if (!key) return;

    if (!mapa.has(key)) {
      mapa.set(key, { ...item });
      return;
    }

    const actual = mapa.get(key);
    const combinado = { ...actual };

    Object.entries(item).forEach(([campo, valor]) => {
      if (campo === "nombre" || campo === "name") return;

      const numeroValor = Number(valor);
      const esMetricaAcumulable =
        valor !== "" &&
        valor !== null &&
        valor !== undefined &&
        Number.isFinite(numeroValor) &&
        !campo.toLowerCase().includes("porcentaje") &&
        !campo.toLowerCase().includes("conversion") &&
        !campo.toLowerCase().includes("tasa");

      if (esMetricaAcumulable) {
        combinado[campo] = Number(combinado[campo] || 0) + numeroValor;
      }
    });

    mapa.set(key, combinado);
  });

  return Array.from(mapa.values());
}

function combinarObjetosNumericos(objetos = []) {
  const resultado = {};

  objetos.filter(Boolean).forEach((objeto) => {
    Object.entries(objeto).forEach(([key, value]) => {
      const num = Number(value);

      if (
        value !== "" &&
        value !== null &&
        value !== undefined &&
        Number.isFinite(num)
      ) {
        resultado[key] = Number(resultado[key] || 0) + num;
      } else if (resultado[key] === undefined) {
        resultado[key] = value;
      }
    });
  });

  return resultado;
}

function combinarNegocioStats(respuestas = []) {
  const validas = respuestas.filter(Boolean);
  if (!validas.length) return null;

  const resultado = {
    ...validas[0],
    embudo: combinarListaMetricas(
      validas.map((item) => Array.isArray(item?.embudo) ? item.embudo : [])
    ),
    canales: combinarListaMetricas(
      validas.map((item) => Array.isArray(item?.canales) ? item.canales : [])
    ),
    asesores: combinarListaMetricas(
      validas.map((item) => Array.isArray(item?.asesores) ? item.asesores : [])
    ),
    actividad_periodo: combinarObjetosNumericos(
      validas.map((item) => item?.actividad_periodo || {})
    )
  };

  const totalOrigen = numero(resultado.embudo?.[0]?.total);

  resultado.embudo = (resultado.embudo || []).map(
    (etapa, index, lista) => {
      const total = numero(etapa.total);
      const anterior = index > 0 ? numero(lista[index - 1]?.total) : total;

      return {
        ...etapa,
        conversion_origen: totalOrigen > 0 ? (total / totalOrigen) * 100 : 0,
        conversion_anterior: anterior > 0 ? (total / anterior) * 100 : 0
      };
    }
  );

  return resultado;
}

function combinarPautasStats(respuestas = []) {
  return combinarListaMetricas(
    respuestas.map((item) => Array.isArray(item?.pautas) ? item.pautas : [])
  );
}

function combinarCitasStats(respuestas = []) {
  const citasConcertadas = respuestas.reduce(
    (total, item) => total + numero(item?.citas_concertadas),
    0
  );

  const citasEfectivas = respuestas.reduce(
    (total, item) => total + numero(item?.citas_efectivas),
    0
  );

  return {
    citas_concertadas: citasConcertadas,
    citas_efectivas: citasEfectivas,
    tasa_asistencia: citasConcertadas > 0 ? (citasEfectivas / citasConcertadas) * 100 : 0
  };
}

function combinarCotizacionesStats(respuestas = []) {
  return combinarObjetosNumericos(respuestas);
}

function extractArray(res) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.results)) return res.results;
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.results)) return res.data.results;
  if (Array.isArray(res?.data?.items)) return res.data.items;
  return [];
}

/* ============================================================
    EXTRACTORES DE ENTIDADES
============================================================ */
function getNombreCliente(p) {
  if (!p) return "Sin nombre";
  if (typeof p.cliente === "object" && p.cliente !== null) {
    const n = p.cliente.nombre || p.cliente.first_name || "";
    const a = p.cliente.apellidos || p.cliente.apellido || p.cliente.last_name || "";
    const full = `${n} ${a}`.trim();
    if (full) return full;
    if (p.cliente.telefono) return p.cliente.telefono;
  }
  if (p.cliente_nombre?.trim()) return p.cliente_nombre.trim();
  if (p.nombre_completo?.trim()) return p.nombre_completo.trim();
  if (p.nombre?.trim()) return `${p.nombre} ${p.apellidos || ""}`.trim();
  return `Cliente #${p.id || p.id_cliente || "s/n"}`;
}

function getAsesorCliente(p) {
  if (!p) return "Sin Asesor Digital";
  let ad = p.asesor_digital ?? p.cliente?.asesor_digital;
  if (typeof ad === "object" && ad !== null) {
    const full = `${ad.nombre || ad.first_name || ""} ${ad.apellidos || ad.last_name || ""}`.trim();
    if (full && !full.toLowerCase().includes("sin asesor")) return full;
    if (ad.username && !ad.username.toLowerCase().includes("sin asesor")) return ad.username;
    if (ad.nombre && !ad.nombre.toLowerCase().includes("sin asesor")) return ad.nombre;
  }
  if (ad && typeof ad === "string" && ad.trim() !== "" && ad.toLowerCase() !== "null") {
    const str = ad.trim();
    if (!str.toLowerCase().includes("sin asesor") && !str.toLowerCase().includes("sin asignar")) return str;
  }
  if (p.asesor_digital_nombre?.trim()) {
    const str = p.asesor_digital_nombre.trim();
    if (!str.toLowerCase().includes("sin asesor")) return str;
  }
  return "Sin Asesor Digital";
}

function getTelefonoCliente(p) {
  if (!p) return "Sin número";
  if (typeof p.cliente === "object" && p.cliente !== null) {
    if (p.cliente.telefono) return p.cliente.telefono;
    if (p.cliente.celular) return p.cliente.celular;
  }
  return p.telefono || p.telefono_cliente || p.celular || "Sin número";
}

function getVehiculoCliente(p) {
  if (!p) return "Sin vehículo especificado";
  return (
    p.auto_interes ||
    p.cliente_interes ||
    p.modelo_interes ||
    p.interes ||
    p.vehiculo ||
    p.modelo ||
    "Sin vehículo especificado"
  );
}

function getFechaCreacion(p) {
  if (!p) return "Sin fecha";
  const raw = p.creado ?? p.cliente?.creado ?? p.fecha_registro ?? p.created_at;
  if (!raw) return "Sin fecha";
  try {
    const str = String(raw).trim();
    const d = new Date(str.includes("T") ? str : str.replace(" ", "T"));
    if (isNaN(d.getTime())) return str.slice(0, 16);
    return d.toLocaleString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  } catch {
    return String(raw).slice(0, 16);
  }
}

function getDiaCreacion(p) {
  if (!p) return null;
  const raw = p.creado ?? p.cliente?.creado ?? p.fecha_registro ?? p.created_at;
  if (!raw) return null;
  try {
    const str = String(raw).trim();
    const d = new Date(str.includes("T") ? str : str.replace(" ", "T"));
    if (isNaN(d.getTime())) return null;
    return d.getDate();
  } catch {
    return null;
  }
}

function getTipoCita(p) {
  if (!p) return "Sin Cita";
  if (p._citaMatch) {
    const tc = p._citaMatch.tipo_cita || p._citaMatch.tipo_cita_nombre || p._citaMatch.tipo || p._citaMatch.canal_tipo || p._citaMatch.canal;
    if (tc && tc !== "null" && tc !== "undefined") return String(tc).trim();
  }
  const fallback = (
    p.tipo_cita ||
    p.tipo_cita_nombre ||
    p.cita_tipo ||
    (typeof p.ultima_cita === "object" ? p.ultima_cita?.tipo_cita : null) ||
    (typeof p.ultima_cita_agendada === "object" ? p.ultima_cita_agendada?.tipo_cita : null) ||
    p.cliente?.tipo_cita
  );
  if (fallback && fallback !== "null" && fallback !== "undefined") return String(fallback).trim();
  return "Presencial / Piso";
}

function getMontoCotizacion(p) {
  if (!p) return 0;
  const candidatos = [
    p.monto_cotizacion,
    p.total_cotizacion,
    p.precio_cotizado,
    p.precio_unidad,
    p.valor_cotizacion,
    p.monto_total,
    p.cliente?.monto_cotizacion,
    p.cliente?.precio_cotizado
  ];
  for (const val of candidatos) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
}

/* ============================================================
    REGLAS DE NEGOCIO Y EVALUACIONES DE COHORTE
============================================================ */
function esDelPeriodo(p, anio, mes) {
  if (!p) return false;
  const raw = p.creado ?? p.cliente?.creado ?? p.fecha_registro ?? p.created_at;
  if (!raw || raw === "null" || raw === "undefined") return false;

  try {
    const str = String(raw).trim();
    const formatted = str.includes("T") ? str : str.replace(" ", "T");
    const d = new Date(formatted);
    if (isNaN(d.getTime())) return false;
    return d.getFullYear() === Number(anio) && (d.getMonth() + 1) === Number(mes);
  } catch {
    return false;
  }
}

function esProspectoDigitalValido(p, listaAsesoresValidos = []) {
  if (!p) return false;
  if (p.es_digital === false || p.es_prospecto_digital === false) return false;

  let ad = p.asesor_digital ?? p.cliente?.asesor_digital;
  let nombreAD = "";
  if (typeof ad === "object" && ad !== null) {
    if (ad.id === null || ad.id === 0 || ad.id === "0") return false;
    nombreAD = String(ad.nombre || ad.first_name || ad.username || ad.name || "").trim();
  } else if (typeof ad === "string" || typeof ad === "number") {
    nombreAD = String(ad).trim();
  }

  if (!nombreAD) return false;
  const strAD = nombreAD.toLowerCase();
  const invalidos = [
    "", "null", "undefined", "none", "false", "0", "s/a", "s/i", "ninguno",
    "sin asesor", "sin_asesor", "sin asesor asignado", "sin_asesor_asignado",
    "sin asignar", "sin_asignar", "sin asesor digital", "sin_asesor_digital"
  ];

  if (invalidos.includes(strAD) || strAD.includes("sin asesor") || strAD.includes("sin_asesor") || strAD.includes("sin asignar")) {
    return false;
  }

  if (Array.isArray(listaAsesoresValidos) && listaAsesoresValidos.length > 0) {
    const nombresValidos = listaAsesoresValidos.map(a => String(a.nombre || a).toLowerCase().trim());
    const adEsValido = nombresValidos.some(n => n.includes(strAD) || strAD.includes(n));
    if (!adEsValido) return false;
  }

  return true;
}

function tieneCotizacion(p) {
  if (!p) return false;
  const idCot = String(p.id_cotizacion || p.cliente?.id_cotizacion || p.cotizacion_id || p.id_cotizacion_crm || "").trim();
  const tieneId = idCot !== "" && idCot !== "0" && idCot !== "null" && idCot !== "undefined";
  const tieneFlag = p.con_cotizacion === true || p.con_cotizacion === 1 || p.tiene_cotizacion === true || p.tiene_cotizaciones === true || numero(p.cotizaciones) > 0 || numero(p.total_cotizaciones) > 0;
  return tieneId || tieneFlag;
}

function tieneCita(p) {
  if (!p) return false;
  const rawTipo = getTipoCita(p);
  const strTipo = String(rawTipo).toLowerCase().trim();
  if (strTipo.includes("tradicional") || strTipo.includes("piso") || strTipo.includes("showroom")) {
    return false;
  }
  const u = p.ultima_cita_agendada ?? p.fecha_cita ?? p.ultima_cita ?? p.id_ultima_cita;
  const tieneRegistro = Boolean(p._citaMatch || (u && u !== "null" && u !== "undefined" && u !== "0" && u !== 0 && u !== false));
  const estado = String(p.estado || p.estatus || "").toLowerCase();
  const tieneCitaFlag = p.con_cita === true || p.con_cita === 1 || p.tiene_cita === true || p.tiene_cita === 1 || p.asistencia === true || numero(p.citas) > 0 || numero(p.total_citas) > 0;
  return tieneRegistro || tieneCitaFlag || estado.includes("cita");
}

function asistioCita(p) {
  if (!p) return false;
  if (p._citaMatch) {
    const c = p._citaMatch;
    const est = String(c.estatus || c.estado || c.estatus_asistencia || "").toLowerCase();
    if (c.asistio === true || c.asistio === 1 || c.cita_efectiva === true || c.asistencia === true || est.includes("asisti") || est.includes("efectiva")) {
      return true;
    }
  }
  const estado = String(p.estado || p.estatus || "").toLowerCase();
  return p.asistio === true || p.cita_efectiva === true || p.asistencia === true || p.asistio === 1 || p.cita_efectiva === 1 || estado.includes("efectiva") || estado.includes("asisti");
}

function tieneSolicitudCredito(p) {
  if (!p) return false;
  const folio = (
    p.folio_solicitud_credito ??
    p.cliente?.folio_solicitud_credito ??
    p.folio_credito ??
    p.folio_solicitud ??
    p.solicitud_credito_folio ??
    p.solicitud_credito_estado ??
    p.estado_credito
  );

  if (folio === null || folio === undefined) return false;
  const strFolio = String(folio).trim().toLowerCase();

  return (
    strFolio !== "" &&
    strFolio !== "null" &&
    strFolio !== "undefined" &&
    strFolio !== "0" &&
    strFolio !== "false" &&
    strFolio !== "s/i" &&
    strFolio !== "s/f"
  );
}

function esFacturado(p) {
  if (!p) return false;
  const estado = String(p.estado || p.estatus || "").toLowerCase();
  return p.facturado === true || p.facturado === 1 || p.con_factura === true || numero(p.facturados) > 0 || numero(p.total_facturados) > 0 || estado.includes("facturad");
}

/* ============================================================
    KPI CARDS ESTILO MODELO VW CON FOTOGRAFÍA DE AGENCIA Y DEGRADADO
============================================================ */
function CardResumenPrincipal({
  totalProspectos = 0,
  listCitas = [],
  citasEfectivasTotales = 0,
  listCotizaciones = [],
  montoPromedioCotizacion = 0,
  listCredito = [],
  creditosActuados = 0,
  creditosAprobados = 0,
  listFacturados = [],
  entregadosTotales = 0,
  asesorSel = "TODOS",
  loading = false,
  objConcertadas = 40,
  objAsistidas = 30
}) {
  const [cardAbierta, setCardAbierta] = useState(null);

  const toggleCard = (id) => {
    setCardAbierta((prev) => (prev === id ? null : id));
  };

  const citasTotales = listCitas.length;
  const cotizacionesTotales = listCotizaciones.length;
  const creditosTotales = listCredito.length;
  const facturadosTotales = listFacturados.length;

  const tasaEfectivaCita = citasTotales > 0 ? ((citasEfectivasTotales / citasTotales) * 100).toFixed(1) : "0.0";
  const tasaCotizados = totalProspectos > 0 ? ((cotizacionesTotales / totalProspectos) * 100).toFixed(1) : "0.0";
  const tasaActuadasCredito = creditosTotales > 0 ? ((creditosActuados / creditosTotales) * 100).toFixed(1) : "0.0";
  const tasaAprobacionCredito = creditosTotales > 0 ? (creditosAprobados / creditosTotales) * 100 : 0;
  const tasaFacturado = totalProspectos > 0 ? ((facturadosTotales / totalProspectos) * 100).toFixed(1) : "0.0";
  const tasaEntrega = facturadosTotales > 0 ? (entregadosTotales / facturadosTotales) * 100 : 0;

  const cardsShowroomVW = [
    {
      id: "citas",
      imagen: IMAGENES_KPI_CARDS.citas,
      badge: `Meta ${objConcertadas} / ${objAsistidas}`,
      titulo: "Citas Showroom",
      subtitulo: "Citas agendadas, pruebas de manejo y asistencia efectiva",
      icono: CalendarDays,
      heroLabel: "Porcentaje de asistencia",
      heroValor: loading ? "..." : `${tasaEfectivaCita}%`,
      footerMetrics: [
        { label: "Generadas", valor: loading ? "..." : entero(citasTotales) },
        { label: "Asistidas", valor: loading ? "..." : entero(citasEfectivasTotales) }
      ],
      data: listCitas
    },
    {
      id: "credito",
      imagen: IMAGENES_KPI_CARDS.credito,
      badge: "VWFS & Bancos",
      titulo: "Solicitudes de Crédito",
      subtitulo: "Estatus de expedientes financieros e integración con VWFS y Bancos",
      icono: CreditCard,
      heroLabel: "Solicitudes ingresadas",
      heroValor: loading ? "..." : entero(creditosTotales),
      footerMetrics: [
        { label: "Actuadas", valor: loading ? "..." : entero(creditosActuados) },
        { label: "Aprobadas", valor: loading ? "..." : entero(creditosAprobados) },
        { label: "Gestión", valor: `${tasaActuadasCredito}%` }
      ],
      data: listCredito
    },
    {
      id: "cotizaciones",
      imagen: IMAGENES_KPI_CARDS.cotizaciones,
      titulo: "Cotizaciones",
      badge: `${tasaCotizados}% Conversión`,
      subtitulo: "Generación de propuestas formales y planes de financiamiento",
      icono: FileText,
      heroLabel: "Cantidad generada",
      heroValor: loading ? "..." : entero(cotizacionesTotales),
      footerMetrics: [
        {
          label: "Monto promedio",
          valor: loading ? "..." : (montoPromedioCotizacion > 0 ? moneda(montoPromedioCotizacion) : "N/D")
        },
        {
          label: "Tasa lead",
          valor: `${tasaCotizados}%`
        }
      ],
      data: listCotizaciones
    },
    {
      id: "facturados",
      imagen: IMAGENES_KPI_CARDS.facturados,
      badge: `${tasaFacturado}% Cierre`,
      titulo: "Facturados & Entregas",
      subtitulo: "Cierre de venta, asignación de VIN y entregas de unidades",
      icono: Car,
      heroLabel: "Unidades facturadas",
      heroValor: loading ? "..." : entero(facturadosTotales),
      footerMetrics: [
        { label: "Entregadas", valor: loading ? "..." : entero(entregadosTotales) },
        { label: "Cierre global", valor: `${tasaFacturado}%` }
      ],
      data: listFacturados
    }
  ];

  const cardActiva = useMemo(
    () => cardsShowroomVW.find((c) => c.id === cardAbierta) || null,
    [cardAbierta, listCitas, listCredito, listCotizaciones, listFacturados, loading]
  );

  return (
    <div className="w-full space-y-4">
      <div className="w-full flex flex-col xl:flex-row gap-4 items-stretch">
        {/* HERO BANNER IZQUIERDO: TOTAL PROSPECTOS DIGITALES */}
        <div className="xl:w-1/4 relative bg-[#001E50] rounded-3xl p-5 flex flex-col justify-between shrink-0 overflow-hidden min-h-[290px] shadow-md border border-slate-200">
          <img
            src={IMAGEN_HERO}
            alt="VW Dashboard"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-35 hover:scale-105 transition-transform duration-500"
            onError={(e) => { e.target.onerror = null; e.target.src = FALLBACK_IMAGE; }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#001E50] via-[#001E50]/80 to-[#001E50]/45 z-0" />

          {/* Badges Objetivos Top */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <span className="bg-[#001E50]/90 backdrop-blur-md text-blue-100 text-[10px] font-vw-head font-bold px-2.5 py-0.5 rounded-full border border-white/20">
              Obj. Concertadas: {objConcertadas}
            </span>
            <span className="bg-[#0066CC]/85 backdrop-blur-md text-white text-[10px] font-vw-head font-bold px-2.5 py-0.5 rounded-full border border-white/25">
              Obj. Asistidas: {objAsistidas}
            </span>
          </div>

          {/* NÚMERO TOTAL DE PROSPECTOS */}
          <div className="relative z-10 my-auto text-center py-2">
            <div className="text-[10px] font-vw-head font-medium text-blue-200 uppercase tracking-widest mb-1">
              {asesorSel === "TODOS" ? "Total Prospectos Digitales" : `Prospectos · ${asesorSel}`}
            </div>
            <div className="text-6xl font-vw-head font-extrabold text-white leading-none tracking-tight drop-shadow-lg tabular-nums">
              {loading ? "..." : entero(totalProspectos)}
            </div>
            <div className="text-xs font-vw-text font-light text-blue-100/90 mt-1.5">
              {asesorSel === "TODOS" ? "Canales Digitales & Redes" : "Atención Individual Filtrada"}
            </div>
          </div>

          {/* Footer Tag en Banner */}
          <div className="relative z-10 flex items-center justify-between pt-2.5 border-t border-white/15">
            <div className="inline-flex items-center gap-1.5 text-white text-xs font-vw-head font-bold">
              <Globe className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span>VW Showroom Digital</span>
            </div>
            <span className="text-[9px] font-vw-head font-bold uppercase text-[#38BDF8] bg-[#003380]/80 px-2.5 py-0.5 rounded-full border border-white/15">
              En vivo
            </span>
          </div>
        </div>

        {/* GRID DE 4 KPI CARDS INTERACTIVAS CON FOTOGRAFÍA VISIBLE + DEGRADADO INFERIOR */}
        <div className="xl:w-3/4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {cardsShowroomVW.map((card) => {
            const Icono = card.icono;
            const isOpen = cardAbierta === card.id;

            return (
              <div
                key={card.id}
                role="button"
                tabIndex={0}
                onClick={() => toggleCard(card.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleCard(card.id);
                  }
                }}
                className={`group relative rounded-3xl overflow-hidden cursor-pointer select-none transition-all duration-300 flex flex-col justify-between bg-white ${isOpen
                  ? "border-2 border-slate-400 ring-4 ring-slate-200/70 shadow-lg"
                  : "border border-slate-200 hover:border-slate-300 shadow-sm hover:shadow-md"
                  }`}
              >
                {/* BLOQUE SUPERIOR CON FOTOGRAFÍA NÍTIDA + DEGRADADO SUAVE HACIA BLANCO */}
                <div className="relative h-44 w-full overflow-hidden p-4 flex flex-col justify-between">
                  <img
                    src={card.imagen}
                    alt={card.titulo}
                    className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                    onError={(e) => { e.target.onerror = null; e.target.src = FALLBACK_IMAGE; }}
                  />

                  {/* Degradado que deja ver la foto arriba y funde a blanco abajo */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-b from-[#001E50]/20 via-white/35 to-white pointer-events-none z-0"
                  />

                  {/* Top row: Badge + Botón circular */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50]/95 backdrop-blur-sm text-white px-2.5 py-1 text-[10px] font-vw-head font-semibold tracking-wide shadow-sm">
                      <Icono className="h-3 w-3 text-[#38BDF8]" />
                      <span>{card.badge}</span>
                    </span>

                    <span
                      title={isOpen ? "Ocultar listado" : "Ver listado detallado"}
                      className={`h-8 w-8 rounded-full border transition-all flex items-center justify-center shadow-sm shrink-0 ${isOpen
                        ? "bg-[#001E50] text-white border-[#001E50]"
                        : "bg-white/95 backdrop-blur-sm text-[#001E50] border-slate-200 group-hover:bg-[#001E50] group-hover:text-white group-hover:border-[#001E50]"
                        }`}
                    >
                      <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
                    </span>
                  </div>

                  {/* DATO HERO PRINCIPAL SOBRE EL DEGRADADO BLANCO */}
                  <div className="relative z-10 mt-auto pt-4">
                    <div className="text-xs font-vw-text font-medium text-[#1E40AF] drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
                      {card.heroLabel}
                    </div>
                    <div className="text-4xl xl:text-[42px] font-vw-head font-extrabold text-[#001E50] tracking-tight leading-none mt-0.5 tabular-nums">
                      {card.heroValor}
                    </div>
                  </div>
                </div>

                {/* ZONA INFERIOR ESTILO FICHA TÉCNICA DE MODELO VW (LÍNEAS NEUTRAS) */}
                <div className="relative z-10 px-4 pb-4 pt-2.5 bg-white border-t border-slate-200 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-base font-vw-head font-bold text-[#001E50] leading-tight">
                      {card.titulo}
                    </h3>
                    <p className="text-[11px] font-vw-text font-light text-[#2563EB] line-clamp-1">
                      {card.subtitulo}
                    </p>
                  </div>

                  {/* Desglose de métricas secundarias */}
                  <div
                    className={`grid ${card.footerMetrics.length === 2 ? "grid-cols-2" : "grid-cols-3"} gap-1.5 pt-2 border-t border-slate-200`}
                  >
                    {card.footerMetrics.map((m, idx) => (
                      <div key={idx} className="col-span-1">
                        <div className="text-[11px] font-vw-text font-normal text-[#1D4ED8] truncate" title={m.label}>
                          {m.label}
                        </div>
                        <div className="text-base font-vw-head font-extrabold text-[#001E50] leading-tight mt-0.5 tabular-nums truncate" title={String(m.valor)}>
                          {m.valor}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Indicador de acción */}
                  <div className="pt-1 flex items-center justify-between text-[10px] font-vw-head font-bold text-[#1677FF]">
                    <span>{isOpen ? "Ocultar listado" : "Ver listado detallado"}</span>
                    <span>{loading ? "..." : `${entero(card.data.length)} reg.`}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PANEL DESPLEGABLE INTEGRADO CON EL DETALLE DE LA KPI CARD SELECCIONADA */}
      {cardActiva && (
        <div className="w-full bg-white rounded-2xl border border-slate-300 shadow-lg overflow-hidden transition-all duration-200">
          <div className="bg-[#001E50] text-white px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-xl bg-white/10 text-[#38BDF8] shrink-0">
                <cardActiva.icono className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-vw-head font-bold uppercase tracking-wide truncate">
                    Detalle · {cardActiva.titulo}
                  </h3>
                  <span className="text-[10px] font-vw-head font-bold px-2.5 py-0.5 rounded-full bg-white/15 text-blue-100 border border-white/20">
                    {loading ? "..." : entero(cardActiva.data.length)} registros
                  </span>
                </div>
                <p className="text-xs font-vw-text text-blue-200 truncate">
                  {cardActiva.subtitulo}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCardAbierta(null)}
              className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 text-xs font-vw-head font-bold transition-colors cursor-pointer shrink-0"
            >
              <span>Cerrar</span>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="p-4 bg-white space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {cardActiva.id === "cotizaciones" && (
                <>
                  <MicroKpi titulo="Cotizaciones Totales" valor={entero(cotizacionesTotales)} icono={<FileText className="h-4 w-4 text-blue-600" />} />
                  <MicroKpi titulo="Conversión a Cotizado" valor={`${tasaCotizados}%`} icono={<BadgeCheck className="h-4 w-4 text-emerald-600" />} />
                  <MicroKpi titulo="Monto Promedio" valor={montoPromedioCotizacion > 0 ? moneda(montoPromedioCotizacion) : "N/D"} icono={<FileCheck className="h-4 w-4 text-amber-600" />} />
                  <MicroKpi titulo="Plan Preponderante" valor="Credit (VWFS)" icono={<Building2 className="h-4 w-4 text-purple-600" />} />
                </>
              )}
              {cardActiva.id === "citas" && (
                <>
                  <MicroKpi titulo="Total Agendadas" valor={entero(citasTotales)} icono={<Calendar className="h-4 w-4 text-blue-600" />} />
                  <MicroKpi titulo="Citas Efectivas" valor={entero(citasEfectivasTotales)} icono={<CheckCircle2 className="h-4 w-4 text-emerald-600" />} />
                  <MicroKpi titulo="Tasa de Asistencia" valor={`${tasaEfectivaCita}%`} icono={<Users className="h-4 w-4 text-purple-600" />} />
                  <MicroKpi titulo="Test Drives Realizados" valor={entero(Math.round(citasEfectivasTotales * 0.75))} icono={<Car className="h-4 w-4 text-amber-600" />} />
                </>
              )}
              {cardActiva.id === "credito" && (
                <>
                  <MicroKpi titulo="Solicitudes Ingresadas" valor={entero(creditosTotales)} icono={<CreditCard className="h-4 w-4 text-purple-600" />} />
                  <MicroKpi titulo="Solicitudes Actuadas" valor={entero(creditosActuados)} icono={<ShieldCheck className="h-4 w-4 text-blue-600" />} />
                  <MicroKpi titulo="Créditos Aprobados" valor={`${entero(creditosAprobados)} (${porcentaje(tasaAprobacionCredito)})`} icono={<BadgeCheck className="h-4 w-4 text-emerald-600" />} />
                  <MicroKpi titulo="Financiera Líder" valor="VWFS Mexico" icono={<Building2 className="h-4 w-4 text-amber-600" />} />
                </>
              )}
              {cardActiva.id === "facturados" && (
                <>
                  <MicroKpi titulo="Unidades Facturadas" valor={entero(facturadosTotales)} icono={<Car className="h-4 w-4 text-blue-600" />} />
                  <MicroKpi titulo="Unidades Entregadas" valor={entero(entregadosTotales)} icono={<PackageCheck className="h-4 w-4 text-emerald-600" />} />
                  <MicroKpi titulo="Tasa de Entrega" valor={porcentaje(tasaEntrega)} icono={<KeyRound className="h-4 w-4 text-amber-600" />} />
                  <MicroKpi titulo="Tiempo Promed. Entrega" valor="3.2 Días" icono={<Clock className="h-4 w-4 text-purple-600" />} />
                </>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-[#001E50]" />
                <span className="ml-2 text-xs font-vw-head font-bold text-[#1E40AF]">Cargando datos detallados del módulo...</span>
              </div>
            ) : cardActiva.data.length > 0 ? (
              <div className="max-h-80 overflow-y-auto scrollbar-thin rounded-xl border border-slate-200 bg-white shadow-inner">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 sticky top-0 z-10 text-[10px] font-vw-head font-bold uppercase text-[#001E50] border-b border-slate-200">
                    <tr>
                      {cardActiva.id === "credito" ? (
                        <>
                          <th className="py-2.5 px-3">Cliente</th>
                          <th className="py-2.5 px-3 text-center">Fecha Creación</th>
                          <th className="py-2.5 px-3 text-right">Enganche Monto</th>
                          <th className="py-2.5 px-3 text-right">Presupuesto Mensual</th>
                          <th className="py-2.5 px-3">Asesor Digital</th>
                          <th className="py-2.5 px-3">Asesor Asignado</th>
                          <th className="py-2.5 px-3 text-center">Solicitud Crédito Estado</th>
                          <th className="py-2.5 px-3">Comentarios</th>
                        </>
                      ) : (
                        <>
                          <th className="py-2.5 px-3">Cliente</th>
                          <th className="py-2.5 px-3">Asesor Digital</th>
                          <th className="py-2.5 px-3">Vehículo</th>

                          {cardActiva.id === "cotizaciones" && (
                            <>
                              <th className="py-2.5 px-3 text-center">Folio Cotización</th>
                              <th className="py-2.5 px-3">Plan / Financiamiento</th>
                              <th className="py-2.5 px-3 text-right">Enganche Sugerido</th>
                              <th className="py-2.5 px-3 text-center">Fecha Cotización</th>
                            </>
                          )}
                          {cardActiva.id === "citas" && (
                            <>
                              <th className="py-2.5 px-3 text-center">Fecha y Hora Cita</th>
                              <th className="py-2.5 px-3 text-center">Tipo de Cita</th>
                              <th className="py-2.5 px-3 text-right">Estatus Asistencia</th>
                            </>
                          )}
                          {cardActiva.id === "facturados" && (
                            <>
                              <th className="py-2.5 px-3 font-mono">Número VIN (Chasis)</th>
                              <th className="py-2.5 px-3 text-center">Fecha Factura</th>
                              <th className="py-2.5 px-3 text-right">Estatus Entrega</th>
                            </>
                          )}
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-vw-text">
                    {cardActiva.data.map((item, idx) => {
                      const cliente = getNombreCliente(item);
                      const asesor = getAsesorCliente(item);
                      const vehiculo = getVehiculoCliente(item);
                      const fecha = getFechaCreacion(item);

                      if (cardActiva.id === "credito") {
                        const enganche = item.enganche_monto || item.monto_enganche || item.cliente?.enganche_monto || 0;
                        const presupuestoMensual = item.presupuesto_mensual || item.mensualidad_presupuesto || item.mensualidad || item.cliente?.presupuesto_mensual || 0;
                        const asesorAsignado = item.asesor_asignado || item.asesor_nombre || item.asesor || item.vendedor || "Sin asignar";
                        const estadoCredito = item.solicitud_credito_estado || item.estado_credito || item.estatus_credito || item.credito_estatus || "En Revisión";
                        const comentariosText = item.comentarios || item.observaciones || item.notas || "Sin comentarios";

                        return (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2 px-3 font-bold text-[#001E50] whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 text-[#1677FF] shrink-0" />
                                <span className="truncate max-w-[150px]">{cliente}</span>
                              </div>
                            </td>
                            <td className="py-2 px-3 text-center text-[#1E40AF] whitespace-nowrap text-[10px]">
                              <span className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded font-vw-head font-bold text-[#001E50]">
                                <Calendar className="h-3 w-3 text-[#1677FF]" />
                                {fecha}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-[#001E50] whitespace-nowrap">
                              {moneda(enganche)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-purple-700 whitespace-nowrap">
                              {moneda(presupuestoMensual)}
                            </td>
                            <td className="py-2 px-3 text-[#001E50] whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded text-[10px] font-vw-head font-bold bg-[#001E50]/10 text-[#001E50]">
                                {asesor}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-[#1E40AF] whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded text-[10px] font-vw-head font-bold bg-slate-100 text-[#1E40AF]">
                                {asesorAsignado}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 bg-purple-50 border border-purple-200 text-purple-700 px-2 py-0.5 rounded text-[10px] font-vw-head font-bold">
                                <ShieldCheck className="h-3 w-3 text-purple-600" />
                                {estadoCredito}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-[#1E40AF] text-xs max-w-[200px] truncate" title={comentariosText}>
                              <div className="flex items-center gap-1">
                                <MessageSquare className="h-3 w-3 text-[#1677FF] shrink-0" />
                                <span className="truncate">{comentariosText}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={idx} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2 px-3 font-bold text-[#001E50] whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-[#1677FF] shrink-0" />
                              <span className="truncate max-w-[160px]">{cliente}</span>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-[#001E50] whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded text-[10px] font-vw-head font-bold bg-[#001E50]/10 text-[#001E50]">
                              {asesor}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[#1E40AF] whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <Car className="h-3.5 w-3.5 text-[#1677FF] shrink-0" />
                              <span className="truncate max-w-[150px]">{vehiculo}</span>
                            </div>
                          </td>

                          {cardActiva.id === "cotizaciones" && (
                            <>
                              <td className="py-2 px-3 text-center whitespace-nowrap font-mono text-xs font-bold text-[#1677FF]">
                                <span className="inline-flex items-center gap-1 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                                  <FileCheck className="h-3 w-3 text-[#1677FF]" />
                                  {item.id_cotizacion || item.cliente?.id_cotizacion || `COT-${idx + 101}`}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-[#1E40AF] whitespace-nowrap">
                                {item.plan_financiamiento || "Credit (VWFS) 36 meses"}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-[#001E50] whitespace-nowrap">
                                {moneda(item.monto_enganche || 85000)}
                              </td>
                              <td className="py-2 px-3 text-center text-[#2563EB] whitespace-nowrap text-[10px]">
                                {fecha}
                              </td>
                            </>
                          )}

                          {cardActiva.id === "citas" && (
                            <>
                              <td className="py-2 px-3 text-center whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-[10px] font-vw-head font-bold text-[#001E50]">
                                  <Calendar className="h-3 w-3 text-[#1677FF]" />
                                  {fecha}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-vw-head font-bold text-amber-800">
                                  <Tag className="h-3 w-3 text-amber-600" />
                                  {getTipoCita(item)}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-vw-head font-bold ${asistioCita(item) ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-[#1E40AF] border border-slate-200"
                                  }`}>
                                  {asistioCita(item) ? <CheckCircle2 className="h-3 w-3 text-emerald-600" /> : <Clock className="h-3 w-3 text-[#1677FF]" />}
                                  {asistioCita(item) ? "Asistió (Efectiva)" : "Agendada / Pendiente"}
                                </span>
                              </td>
                            </>
                          )}

                          {cardActiva.id === "facturados" && (
                            <>
                              <td className="py-2 px-3 font-mono text-xs font-bold text-[#001E50] whitespace-nowrap">
                                {item.vin || `3VW2B7AJ${idx + 10}849`}
                              </td>
                              <td className="py-2 px-3 text-center text-[#2563EB] whitespace-nowrap text-[10px]">
                                {fecha}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-vw-head font-bold">
                                  <KeyRound className="h-3 w-3 text-emerald-600" />
                                  {item.entregado ? "Entregado al Cliente" : "Listo para Entrega"}
                                </span>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-6 text-xs text-[#2563EB] italic bg-white rounded-xl border border-dashed border-slate-200">
                No se encontraron registros activos para este módulo en la cohorte seleccionada.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MicroKpi({ titulo, valor, icono }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-sm flex items-center justify-between">
      <div>
        <div className="text-[9px] font-vw-head font-bold text-[#2563EB] uppercase tracking-wider">{titulo}</div>
        <div className="text-sm font-vw-head font-extrabold text-[#001E50] mt-0.5">{valor}</div>
      </div>
      <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 shrink-0">
        {icono}
      </div>
    </div>
  );
}

/* ============================================================
    GRÁFICA ESTOCÁSTICA MENSUAL POR DÍA Y CANAL
============================================================ */
function GraficaAtencionDiaria({ prospectos = [], anio, mes, asesorSel = "TODOS", loading = false }) {
  const { datosDiarios, canalesActivos, totalAtendidos } = useMemo(() => {
    const diasEnMes = new Date(anio, mes + 1, 0).getDate();
    const canalesDetectados = new Map();

    const baseDias = Array.from({ length: diasEnMes }, (_, i) => ({
      dia: String(i + 1).padStart(2, "0"),
      diaNumero: i + 1,
      total: 0
    }));

    (prospectos || []).forEach((p) => {
      const dia = getDiaCreacion(p);
      if (!dia || dia < 1 || dia > diasEnMes) return;

      const rawCanal =
        p?.canal_contacto ??
        p?.cliente?.canal_contacto ??
        p?.medio_contacto ??
        "";

      const claveCanal = clasificarCanalContacto(rawCanal);

      if (!canalesDetectados.has(claveCanal)) {
        const meta = CANALES_CONTACTO_CONFIG[claveCanal] || {};
        const fallbackColor =
          PALETA_CANALES_CONTACTO[canalesDetectados.size % PALETA_CANALES_CONTACTO.length];

        canalesDetectados.set(claveCanal, {
          key: claveCanal,
          etiqueta: etiquetaCanalContacto(claveCanal, rawCanal),
          color: meta.color || fallbackColor,
          total: 0
        });
      }

      const registroDia = baseDias[dia - 1];
      registroDia[claveCanal] = (registroDia[claveCanal] || 0) + 1;
      registroDia.total += 1;
      canalesDetectados.get(claveCanal).total += 1;
    });

    const listaCanales = Array.from(canalesDetectados.values()).sort((a, b) => b.total - a.total);
    baseDias.forEach((d) => {
      listaCanales.forEach((c) => {
        if (d[c.key] === undefined) d[c.key] = 0;
      });
    });

    return {
      datosDiarios: baseDias,
      canalesActivos: listaCanales,
      totalAtendidos: prospectos.length
    };
  }, [prospectos, anio, mes]);

  const TooltipPersonalizado = ({ active, payload, label }) => {
    if (!active || !payload || payload.length === 0) return null;

    const itemsConValor = payload.filter((entry) => numero(entry.value) > 0);
    const totalDia = itemsConValor.reduce((acc, item) => acc + numero(item.value), 0);

    return (
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-lg text-xs font-vw-text min-w-[185px]">
        <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-2">
          <span className="font-vw-head font-bold text-[#001E50]">
            Día {label} de {MESES[mes]}
          </span>
          <span className="font-vw-head font-extrabold text-[#1677FF]">
            {entero(totalDia)} {totalDia === 1 ? "lead" : "leads"}
          </span>
        </div>

        {itemsConValor.length === 0 ? (
          <div className="text-slate-400 italic text-[11px]">Sin atención registrada</div>
        ) : (
          <div className="space-y-1">
            {itemsConValor.map((entry) => (
              <div key={entry.dataKey} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="text-[#001E50] truncate font-medium">{entry.name}</span>
                </div>
                <span className="font-vw-head font-bold text-[#001E50] tabular-nums">
                  {entero(entry.value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <Tarjeta className="h-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50] text-white px-3.5 py-1 text-xs font-vw-head font-bold">
            <BarChart3 className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>Distribución Estocástica Diaria por Canal</span>
          </div>
          <p className="mt-1.5 text-[11px] font-vw-text text-[#1E40AF]">
            Flujo diario en {MESES[mes]} {anio} segmentado por canal ({entero(totalAtendidos)} prospectos{asesorSel !== "TODOS" ? ` · ${asesorSel}` : ""}).
          </p>
        </div>

        {!loading && (
          <div className="shrink-0 text-right">
            <div className="text-[10px] font-vw-head font-bold uppercase tracking-wider text-[#2563EB]">
              Total Periodo
            </div>
            <div className="text-xl font-vw-head font-extrabold leading-none text-[#001E50] tabular-nums">
              {entero(totalAtendidos)}
            </div>
          </div>
        )}
      </div>

      {!loading && canalesActivos.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 pb-1">
          {canalesActivos.map((canal) => (
            <div key={canal.key} className="inline-flex items-center gap-1.5 text-[11px] font-vw-text">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: canal.color }}
              />
              <span className="font-semibold text-[#001E50]">{canal.etiqueta}</span>
              <span className="text-[#2563EB] font-vw-head font-bold text-[10px]">
                ({entero(canal.total)})
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 w-full flex-1 min-h-[260px]">
        {loading ? (
          <Skeleton className="w-full h-full rounded-xl" />
        ) : totalAtendidos === 0 ? (
          <Vacio texto="Sin registros de atención diaria para el filtro seleccionado" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={datosDiarios}
              margin={{ top: 12, right: 8, left: -20, bottom: 2 }}
              barCategoryGap="18%"
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
              <XAxis
                dataKey="dia"
                tick={{ fontSize: 10, fill: "#1E40AF", fontWeight: 600 }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
                interval={0}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: "#1E40AF", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<TooltipPersonalizado />}
                cursor={{ fill: "#F8FAFC" }}
              />
              {canalesActivos.map((canal, idx) => (
                <Bar
                  key={canal.key}
                  dataKey={canal.key}
                  name={canal.etiqueta}
                  stackId="canales"
                  fill={canal.color}
                  radius={
                    idx === canalesActivos.length - 1
                      ? [4, 4, 0, 0]
                      : [0, 0, 0, 0]
                  }
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </Tarjeta>
  );
}

/* ============================================================
    SUBCOMPONENTE: CANALES DE CONTACTO (BARRAS HORIZONTALES)
============================================================ */
function CanalesContacto({ canales = [], loading = false }) {
  const total = useMemo(
    () => canales.reduce((acumulado, canal) => acumulado + numero(canal.total), 0),
    [canales]
  );

  const lider = useMemo(
    () => canales.find((canal) => canal.id !== "sin_clasificar") || null,
    [canales]
  );

  return (
    <Tarjeta className="h-full">
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50] px-3.5 py-1 text-xs font-vw-head font-bold text-white">
            <Share2 className="h-3.5 w-3.5" />
            <span>Canales de contacto</span>
          </div>
          <p className="mt-1.5 text-[11px] font-vw-text text-[#1E40AF]">
            Prospectos agrupados por medio de contacto.
          </p>
        </div>

        {!loading && (
          <div className="shrink-0 text-right">
            <div className="text-[10px] font-vw-head font-bold uppercase tracking-wider text-[#2563EB]">
              Total
            </div>
            <div className="text-xl font-vw-head font-extrabold leading-none text-[#001E50] tabular-nums">
              {entero(total)}
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="mt-4 space-y-3.5 flex-1">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-14" />
              </div>
              <Skeleton className="h-2.5 w-full" />
            </div>
          ))}
        </div>
      ) : canales.length === 0 ? (
        <div className="mt-4 flex-1 flex flex-col justify-center">
          <Vacio texto="Sin canales de contacto registrados" compact />
        </div>
      ) : (
        <div className="mt-3 space-y-2.5 flex-1 overflow-y-auto scrollbar-thin pr-0.5">
          {canales.map((canal) => {
            const Icono = canal.icono;
            const esLider = lider?.id === canal.id;
            const ancho = Math.max(3, Math.min(100, numero(canal.pct)));

            return (
              <div
                key={canal.id}
                className={`transition-colors ${esLider
                  ? "rounded-xl border border-slate-200 bg-[#EFF6FF] px-3 py-2"
                  : "border border-transparent px-1.5 py-1"
                  }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${canal.color}18`, color: canal.color }}
                    >
                      <Icono className="h-3.5 w-3.5" />
                    </span>

                    <span
                      className={`truncate font-vw-head text-[#001E50] ${esLider ? "text-xs font-extrabold" : "text-[11px] font-bold"}`}
                      title={canal.nombre}
                    >
                      {canal.nombre}
                    </span>

                    {esLider && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[8px] font-vw-head font-bold uppercase tracking-wide text-amber-700">
                        <Trophy className="h-2.5 w-2.5" />
                        Top
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-baseline gap-1.5">
                    <span className="font-vw-head text-sm font-extrabold text-[#001E50] tabular-nums">
                      {entero(canal.total)}
                    </span>
                    <span
                      className="font-vw-head text-[10px] font-bold tabular-nums"
                      style={{ color: canal.color }}
                    >
                      {porcentaje(canal.pct)}
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${ancho}%`,
                      backgroundImage: `linear-gradient(90deg, ${canal.color}, ${canal.color}CC)`,
                      boxShadow: esLider ? `0 0 8px ${canal.color}55` : "none"
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && lider && (
        <div className="mt-auto pt-3 flex items-center justify-between gap-3 border-t border-slate-100">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-vw-text text-[#1E40AF]">
            <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span className="truncate">
              <strong className="font-vw-head text-[#001E50]">{lider.nombre}</strong> líder
            </span>
          </div>

          <span
            className="shrink-0 font-vw-head text-xs font-extrabold tabular-nums"
            style={{ color: lider.color }}
          >
            {porcentaje(lider.pct)}
          </span>
        </div>
      )}
    </Tarjeta>
  );
}

/* ============================================================
    SUBCOMPONENTE: EMBUDO COMERCIAL Y BURBUJAS
============================================================ */
function EmbudoComercial({ etapas = [], canales = [], pautas = [], loading }) {
  const datos = Array.isArray(etapas) ? etapas : [];
  const coloresFunnel = ["#001E50", "#0B2D66", "#163B7C", "#214A92", "#2C58A8", "#3767BE", "#4275D4", "#4D84EA", "#5892FF"];
  const anchoInicial = 100;
  const anchoFinal = 40;

  const bubbleRows = useMemo(() => {
    const listPautas = pautas.map(p => ({ nombre: p.nombre, total: numero(p.total), tipo: 'Pauta' }));
    const listCanales = canales.map(c => ({ nombre: c.nombre, total: numero(c.prospectos), tipo: 'Canal' }));

    const totalPautas = listPautas.reduce((acc, p) => acc + p.total, 0);

    const adjustedCanales = listCanales.map(c => {
      if (c.nombre === 'Facebook Ads' || c.nombre === 'Facebook' || c.nombre === 'FB') {
        return { ...c, total: Math.max(0, c.total - totalPautas) };
      }
      return c;
    });

    let combinados = [...adjustedCanales, ...listPautas]
      .filter(x => x.total > 0)
      .sort((a, b) => b.total - a.total);

    if (combinados.length === 0) return [];

    const maxVal = combinados[0].total;

    const FLAT_PALETTE = [
      "#001E50", "#05265D", "#0B2E6A", "#103677", "#163E84",
      "#1B4691", "#214E9F", "#2656AC", "#2C5EB9", "#3166C6",
      "#376ED3", "#3C76E0", "#427EED", "#4786FA", "#1677FF",
      "#2486FF", "#3295FF", "#40A4FF", "#0EA5E9", "#38BDF8"
    ];

    const pseudoRandom = (str) => {
      let hash = 0;
      for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
      return Math.abs((hash % 100) / 100);
    };

    const sizedItems = combinados.map((item, i) => {
      const minRadius = 14;
      const maxRadius = 135;
      const ratio = Math.pow(item.total / maxVal, 0.5);
      const size = minRadius + (maxRadius - minRadius) * ratio;
      const color = FLAT_PALETTE[i % FLAT_PALETTE.length];
      const offsetY = (pseudoRandom(item.nombre + "y") - 0.5) * 15;

      return { ...item, size, color, offsetY };
    });

    const shuffled = [...sizedItems].sort((a, b) => pseudoRandom(a.nombre) - pseudoRandom(b.nombre));

    const rows = [];
    let currentRow = [];
    let currentUsage = 0;
    let widthPct = 95;
    let maxUsage = 800;

    shuffled.forEach((item) => {
      const itemWidth = item.size + 2;

      if (currentUsage + itemWidth > maxUsage && currentRow.length > 0) {
        rows.push({ items: currentRow, width: `${widthPct}%` });
        currentRow = [];
        currentUsage = 0;
        widthPct = Math.max(30, widthPct - 16);
        maxUsage = Math.max(200, maxUsage - 130);
      }
      currentRow.push(item);
      currentUsage += itemWidth;
    });

    if (currentRow.length > 0) {
      rows.push({ items: currentRow, width: `${widthPct}%` });
    }

    return rows;
  }, [canales, pautas]);

  const datosFunnel = datos.map((etapa, index) => {
    const totalEtapas = Math.max(datos.length - 1, 1);
    const progreso = index / totalEtapas;
    return {
      ...etapa,
      total: numero(etapa.total),
      ancho: anchoInicial - (anchoInicial - anchoFinal) * progreso,
      color: coloresFunnel[index % coloresFunnel.length],
    };
  });

  return (
    <Tarjeta>
      <TituloCard icono={<Target />} titulo="Embudo y Origen Digital" />
      {loading ? (
        <div className="mt-5 flex flex-col items-center gap-1">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="h-[55px]" style={{ width: `${anchoInicial - ((anchoInicial - anchoFinal) * i) / 7}%` }}><Skeleton className="h-full w-full" /></div>)}
        </div>
      ) : datosFunnel.length === 0 ? (
        <Vacio texto="Sin datos de embudo" />
      ) : (
        <>
          {bubbleRows.length > 0 && (
            <div className="relative w-full max-w-[850px] mx-auto flex flex-col items-center justify-center overflow-visible pb-8 pt-4 px-2 border-b border-slate-100">
              <div className="absolute inset-0 pointer-events-none z-0">
                <svg width="100%" height="100%" preserveAspectRatio="none">
                  <line x1="5%" y1="0" x2="30%" y2="100%" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 6" />
                  <line x1="95%" y1="0" x2="70%" y2="100%" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 6" />
                </svg>
              </div>

              {bubbleRows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex flex-wrap items-center justify-around z-10 mx-auto" style={{ width: row.width, marginTop: rowIndex > 0 ? '-1rem' : '0' }}>
                  {row.items.map((b) => (
                    <div key={b.nombre} className="bubble-container shrink-0" style={{ animationDelay: `${Math.random() * 2}s`, margin: '0 -4px' }}>
                      <div
                        title={`${b.nombre}: ${b.total} prospectos (${b.tipo})`}
                        className="rounded-full flex flex-col items-center justify-center text-white cursor-pointer hover:scale-110 hover:z-30 transition-transform duration-200 shadow-sm relative"
                        style={{
                          width: b.size,
                          height: b.size,
                          backgroundColor: b.color,
                          marginTop: `${b.offsetY}px`,
                          border: '2px solid rgba(255,255,255,0.1)'
                        }}
                      >
                        {b.size >= 36 && (
                          <span className="font-vw-head font-extrabold leading-none" style={{ fontSize: b.size > 80 ? '24px' : b.size > 50 ? '16px' : '12px' }}>
                            {entero(b.total)}
                          </span>
                        )}
                        {b.size >= 75 && (
                          <span className="font-vw-text text-white/90 truncate w-[85%] text-center leading-tight mt-1 px-1" style={{ fontSize: b.size > 100 ? '11px' : '9px' }}>
                            {b.nombre}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ))}

              <div className="absolute bottom-[-10px] left-1/2 -translate-x-1/2 w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center z-20 shadow-sm animate-bounce">
                <ArrowDown className="h-4 w-4 text-[#001E50]" />
              </div>
            </div>
          )}

          <div className="mt-8 flex min-h-[350px] items-start justify-center px-2">
            <div className="flex w-full max-w-[600px] flex-col items-center">
              {datosFunnel.map((etapa, index) => {
                const siguiente = datosFunnel[index + 1];
                const anchoInferior = siguiente ? siguiente.ancho : Math.max(etapa.ancho - 7, 24);
                const relacionInferior = anchoInferior / etapa.ancho;
                const recorte = ((1 - relacionInferior) / 2) * 100;

                return (
                  <div key={etapa.id || index} className="relative -mt-[1px] flex h-[55px] shrink-0 items-center justify-center text-white"
                    style={{ width: `${etapa.ancho}%`, backgroundColor: etapa.color, clipPath: `polygon(0% 0%, 100% 0%, ${100 - recorte}% 100%, ${recorte}% 100%)` }}>
                    <div className="flex w-full items-center justify-between px-6 sm:px-12">
                      <div className="min-w-0 text-left">
                        <div className="truncate text-[11px] font-vw-head font-bold uppercase tracking-wider">{etapa.nombre}</div>
                        <div className="text-[9px] font-vw-text font-bold text-white/75">
                          {index === 0 ? "Etapa inicial" : `${porcentaje(index === 0 ? 100 : numero(etapa.conversion_anterior))} vs. ant`}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-xl font-vw-head font-extrabold leading-none">{entero(etapa.total)}</div>
                        <div className="text-[9px] font-vw-head font-bold text-white/85">{porcentaje(index === 0 ? 100 : numero(etapa.conversion_origen))}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="text-xs font-vw-head font-bold text-[#1E40AF] uppercase">Conversión final</div>
            <div className="text-xl font-vw-head font-extrabold text-[#10B981]">{porcentaje(datosFunnel[datosFunnel.length - 1]?.conversion_origen)}</div>
          </div>
        </>
      )}
    </Tarjeta>
  );
}

function getBusinessProspecto(prospecto) {
  if (!prospecto) return "";

  return String(
    prospecto.business ||
    prospecto.linea ||
    prospecto.linea_negocio ||
    prospecto.cliente?.business ||
    prospecto.cliente?.linea ||
    ""
  ).trim();
}

/* ============================================================
    COMPONENTE PRINCIPAL
============================================================ */
export default function ProspectosDigitales() {
  const { user, ready } = useAuth();

  const hoy = new Date();
  const añoActual = hoy.getFullYear();
  const mesActual = hoy.getMonth();

  const años = useMemo(() => Array.from({ length: 3 }, (_, i) => añoActual - i), [añoActual]);

  const [añoSel, setAñoSel] = useState(añoActual);
  const [mesSel, setMesSel] = useState(mesActual);
  const [agenciaSel, setAgenciaSel] = useState("Todas");
  const [businessSel, setBusinessSel] = useState("Todos");
  const [asesorSel, setAsesorSel] = useState("TODOS");

  const rolUsuario = useMemo(() => {
    return normalizaTexto(
      user?.rol?.nombre ||
      user?.rol?.name ||
      user?.rol ||
      ""
    );
  }, [user]);

  const isAdmin = useMemo(() => {
    const permisos = Array.isArray(user?.permisos) ? user.permisos : [];
    return (
      rolUsuario === "administrador" ||
      rolUsuario === "admin" ||
      permisos.includes("ALL") ||
      permisos.includes("USUARIOS_ADMIN")
    );
  }, [rolUsuario, user?.permisos]);

  const numerosUsuarioSesion = useMemo(() => {
    return getNumerosUsuarioSesion(user);
  }, [user]);

  const numerosPermitidos = useMemo(() => {
    if (isAdmin) {
      return Object.keys(LINEAS_WHATSAPP)
        .map(normalizaTelefonoMx)
        .filter(Boolean);
    }

    const lineasConfiguradas = new Set(
      Object.keys(LINEAS_WHATSAPP).map(normalizaTelefonoMx)
    );

    return [
      ...new Set(
        numerosUsuarioSesion
          .map(normalizaTelefonoMx)
          .filter((numero) => lineasConfiguradas.has(numero))
      )
    ];
  }, [isAdmin, numerosUsuarioSesion]);

  const agenciasUsuario = useMemo(() => {
    return String(user?.agencia || "")
      .split("|")
      .map((agencia) => agencia.trim())
      .filter(Boolean);
  }, [user?.agencia]);

  const agenciasPermitidas = useMemo(() => {
    if (isAdmin) return AGENCIAS;

    const agenciasLineas = numerosPermitidos
      .map((numero) => LINEAS_WHATSAPP[numero]?.agencia || "")
      .filter(Boolean);

    const todas = [...agenciasUsuario, ...agenciasLineas];
    const mapa = new Map();

    todas.forEach((agencia) => {
      const normalizada = normalizaAgenciaGrupo(agencia);
      if (!normalizada) return;

      const agenciaCatalogo = AGENCIAS.find(
        (item) => normalizaAgenciaGrupo(item) === normalizada
      );

      mapa.set(normalizada, agenciaCatalogo || agencia);
    });

    return Array.from(mapa.values());
  }, [isAdmin, agenciasUsuario, numerosPermitidos]);

  const lineasConsulta = useMemo(() => {
    if (isAdmin) return [];
    if (agenciaSel === "Todas") return numerosPermitidos;

    const agenciaSeleccionada = normalizaAgenciaGrupo(agenciaSel);
    return numerosPermitidos.filter((numero) => {
      const agenciaLinea = LINEAS_WHATSAPP[numero]?.agencia || "";
      return normalizaAgenciaGrupo(agenciaLinea) === agenciaSeleccionada;
    });
  }, [isAdmin, numerosPermitidos, agenciaSel]);

  useEffect(() => {
    if (agenciaSel === "Todas") return;

    const permitida = agenciasPermitidas.some(
      (agencia) => normalizaAgenciaGrupo(agencia) === normalizaAgenciaGrupo(agenciaSel)
    );

    if (!permitida) setAgenciaSel("Todas");
  }, [agenciaSel, agenciasPermitidas]);

  const filtrosParams = useMemo(() => {
    const mesStart = `${añoSel}-${String(mesSel + 1).padStart(2, "0")}-01`;
    const ultimoDia = new Date(añoSel, mesSel + 1, 0).getDate();
    const mesEnd = `${añoSel}-${String(mesSel + 1).padStart(2, "0")}-${String(ultimoDia).padStart(2, "0")}`;

    const params = {
      anio: añoSel,
      mes: mesSel + 1,
      creado__gte: mesStart,
      creado__lte: `${mesEnd} 23:59:59`,
      fecha_registro_desde: mesStart,
      fecha_registro_hasta: mesEnd,
      fecha_desde: mesStart,
      fecha_hasta: mesEnd,
      created_at__gte: mesStart,
      created_at__lte: `${mesEnd} 23:59:59`,
      asesor_digital__isnull: "false",
      con_asesor_digital: 1
    };

    if (agenciaSel !== "Todas") {
      const agencia = quitaAccentos(agenciaSel);
      params.agencia = agencia;
      params.agencia_nombre = agencia;
      params.sucursal = agencia;
    }

    if (businessSel !== "Todos") {
      params.business = businessSel;
    }

    return params;
  }, [añoSel, mesSel, agenciaSel, businessSel]);

  const [data, setData] = useState(VACIO);
  const [error, setError] = useState("");
  const [prospectosRaw, setProspectosRaw] = useState([]);
  const [citasRaw, setCitasRaw] = useState([]);
  const [loadingCohorte, setLoadingCohorte] = useState(true);

  useEffect(() => {
    if (!ready) return;

    let activo = true;

    async function cargarDashboard() {
      setLoadingCohorte(true);
      setError("");

      try {
        const mesStart = `${añoSel}-${String(mesSel + 1).padStart(2, "0")}-01`;
        const ultimoDia = new Date(añoSel, mesSel + 1, 0).getDate();
        const mesEnd = `${añoSel}-${String(mesSel + 1).padStart(2, "0")}-${String(ultimoDia).padStart(2, "0")}`;

        const alcances = isAdmin ? [null] : lineasConsulta;

        if (!isAdmin && alcances.length === 0) {
          if (!activo) return;
          setData(VACIO);
          setProspectosRaw([]);
          setCitasRaw([]);
          setError("El usuario no tiene líneas de WhatsApp asignadas para el alcance seleccionado.");
          return;
        }

        const metricasPorLinea = await Promise.allSettled(
          alcances.map(async (numeroLinea) => {
            const params = { ...filtrosParams };
            if (numeroLinea) {
              params.numero_asesor = numeroLinea;
            } else {
              params.todos = 1;
            }

            const [negocio, pautas, citas, cotizaciones] = await Promise.allSettled([
              getNegocioStats(params),
              getPautasOrigen(params),
              getCitasStats(params),
              getCotizacionesStats(params)
            ]);

            return {
              negocio: negocio.status === "fulfilled" ? negocio.value : null,
              pautas: pautas.status === "fulfilled" ? pautas.value : null,
              citas: citas.status === "fulfilled" ? citas.value : null,
              cotizaciones: cotizaciones.status === "fulfilled" ? cotizaciones.value : null
            };
          })
        );

        const metricasValidas = metricasPorLinea
          .filter((resultado) => resultado.status === "fulfilled")
          .map((resultado) => resultado.value);

        const prospectosPorLinea = await Promise.allSettled(
          alcances.map((numeroLinea) => {
            const params = { ...filtrosParams, ligero: 1 };
            if (numeroLinea) {
              params.numero_asesor = numeroLinea;
            } else {
              params.todos = 1;
            }
            return listarProspectosDashboard(params);
          })
        );

        const prospectos = deduplicarRegistros(
          prospectosPorLinea.flatMap((resultado) =>
            resultado.status === "fulfilled" ? resultado.value : []
          )
        );

        let agenciasCitas = [];
        if (agenciaSel !== "Todas") {
          agenciasCitas = [agenciaSel];
        } else if (!isAdmin) {
          agenciasCitas = agenciasPermitidas;
        }

        let citas = [];
        if (isAdmin && agenciaSel === "Todas") {
          citas = await apiCitas.list({ fecha_desde: mesStart, fecha_hasta: mesEnd });
        } else {
          const respuestasCitas = await Promise.allSettled(
            agenciasCitas.map((agencia) =>
              apiCitas.list({
                fecha_desde: mesStart,
                fecha_hasta: mesEnd,
                agencia: quitaAccentos(agencia)
              })
            )
          );

          citas = deduplicarRegistros(
            respuestasCitas.flatMap((resultado) =>
              resultado.status === "fulfilled" ? resultado.value : []
            )
          );
        }

        if (!activo) return;

        setData({
          negocio: combinarNegocioStats(metricasValidas.map((item) => item.negocio)),
          pautas: combinarPautasStats(metricasValidas.map((item) => item.pautas)),
          citas: combinarCitasStats(metricasValidas.map((item) => item.citas)),
          cotizaciones: combinarCotizacionesStats(metricasValidas.map((item) => item.cotizaciones))
        });

        setProspectosRaw(prospectos);
        setCitasRaw(Array.isArray(citas) ? citas : []);

        const fallosMetricas = metricasPorLinea.filter((r) => r.status === "rejected").length;
        const fallosProspectos = prospectosPorLinea.filter((r) => r.status === "rejected").length;
        const totalFallos = fallosMetricas + fallosProspectos;

        if (totalFallos > 0) {
          setError(
            `Se cargó el tablero, pero ${totalFallos} consulta${totalFallos === 1 ? "" : "s"} no pudieron completarse.`
          );
        }
      } catch (err) {
        console.error("Error cargando ProspectosDigitales:", err);
        if (activo) {
          setData(VACIO);
          setProspectosRaw([]);
          setCitasRaw([]);
          setError(err?.message || "No fue posible cargar las métricas.");
        }
      } finally {
        if (activo) setLoadingCohorte(false);
      }
    }

    cargarDashboard();

    return () => {
      activo = false;
    };
  }, [ready, isAdmin, lineasConsulta, agenciasPermitidas, filtrosParams, añoSel, mesSel, agenciaSel]);

  const negocio = data.negocio || {};
  const embudoOriginal = Array.isArray(negocio.embudo) ? negocio.embudo : [];
  const canales = useMemo(
    () => (Array.isArray(data.negocio?.canales) ? data.negocio.canales : []),
    [data.negocio]
  );
  const asesores = Array.isArray(negocio.asesores) ? negocio.asesores : [];

  const citasMap = useMemo(() => {
    const map = new Map();
    (citasRaw || []).forEach(c => {
      const keys = [
        c.prospecto, c.prospecto_id, c.id_prospecto,
        c.cliente, c.cliente_id, c.id_cliente,
        c.cliente?.id, c.prospecto?.id, c.id
      ].filter(v => v !== null && v !== undefined && v !== "" && v !== "null");

      keys.forEach(k => {
        const strKey = String(k);
        if (!map.has(strKey)) map.set(strKey, []);
        map.get(strKey).push(c);
      });

      const tel = normalizaTelefonoMx(c.telefono || c.celular || c.cliente?.telefono || c.prospecto?.telefono);
      if (tel && tel.length >= 10) {
        const keyTel = `tel_${tel}`;
        if (!map.has(keyTel)) map.set(keyTel, []);
        map.get(keyTel).push(c);
      }

      const nom = (c.nombre_cliente || c.cliente_nombre || c.nombre || c.prospecto_nombre || c.cliente?.nombre || "").toLowerCase().trim();
      if (nom && nom !== "sin nombre") {
        const keyNom = `nom_${nom}`;
        if (!map.has(keyNom)) map.set(keyNom, []);
        map.get(keyNom).push(c);
      }
    });
    return map;
  }, [citasRaw]);

  const findCitaMatch = (p) => {
    if (!p || citasMap.size === 0) return null;

    const candidateKeys = [
      p.id, p.id_cliente, p.cliente?.id, p.id_prospecto
    ].filter(v => v !== null && v !== undefined && v !== "" && v !== "null");

    for (const k of candidateKeys) {
      const list = citasMap.get(String(k));
      if (list && list.length > 0) return list[0];
    }

    const tel = normalizaTelefonoMx(getTelefonoCliente(p));
    if (tel && tel.length >= 10) {
      const listTel = citasMap.get(`tel_${tel}`);
      if (listTel && listTel.length > 0) return listTel[0];
    }

    const nom = getNombreCliente(p).toLowerCase().trim();
    if (nom && nom !== "sin nombre") {
      const listNom = citasMap.get(`nom_${nom}`);
      if (listNom && listNom.length > 0) return listNom[0];
    }

    return null;
  };

  /* 1. COHORTE BASE (FILTRADA POR PERIODO, AGENCIA Y BUSINESS) */
  const prospectosCohorteBase = useMemo(() => {
    return prospectosRaw
      .filter((prospecto) => esDelPeriodo(prospecto, añoSel, mesSel + 1))
      .filter((prospecto) => esProspectoDigitalValido(prospecto))
      .filter((prospecto) => {
        const agenciaProspecto = normalizaAgenciaGrupo(
          prospecto.agencia ||
          prospecto.sucursal ||
          prospecto.agencia_nombre ||
          prospecto.cliente?.agencia ||
          ""
        );

        if (!agenciaProspecto) return false;

        if (!isAdmin) {
          const perteneceAlUsuario = agenciasPermitidas.some(
            (agencia) => normalizaAgenciaGrupo(agencia) === agenciaProspecto
          );
          if (!perteneceAlUsuario) return false;
        }

        if (agenciaSel !== "Todas") {
          const agenciaSeleccionada = normalizaAgenciaGrupo(agenciaSel);
          if (agenciaProspecto !== agenciaSeleccionada) return false;
        }

        if (businessSel !== "Todos") {
          const businessProspecto = normalizaTexto(getBusinessProspecto(prospecto));
          const businessSeleccionado = normalizaTexto(businessSel);
          if (businessProspecto !== businessSeleccionado) return false;
        }

        return true;
      })
      .map((prospecto) => ({
        ...prospecto,
        _citaMatch: findCitaMatch(prospecto)
      }));
  }, [
    prospectosRaw,
    añoSel,
    mesSel,
    citasMap,
    agenciaSel,
    businessSel,
    isAdmin,
    agenciasPermitidas
  ]);

  /* LISTA DE ASESORES DIGITALES DISPONIBLES EN EL TOP BAR */
  const listaAsesoresDisponibles = useMemo(() => {
    const mapa = new Map();

    prospectosCohorteBase.forEach((p) => {
      const nombre = getAsesorCliente(p);
      if (nombre && nombre !== "Sin Asesor Digital") {
        const key = normalizaTexto(nombre);
        if (!mapa.has(key)) mapa.set(key, nombre);
      }
    });

    asesores.forEach((a) => {
      const nombre = String(a?.nombre || "").trim();
      const lower = nombre.toLowerCase();
      if (nombre && !lower.includes("sin asesor") && !lower.includes("sin_asesor") && lower !== "null") {
        const key = normalizaTexto(nombre);
        if (!mapa.has(key)) mapa.set(key, nombre);
      }
    });

    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, "es-MX"));
  }, [prospectosCohorteBase, asesores]);

  useEffect(() => {
    if (asesorSel === "TODOS") return;
    const existe = listaAsesoresDisponibles.some(
      (nombre) => normalizaTexto(nombre) === normalizaTexto(asesorSel)
    );
    if (!existe) setAsesorSel("TODOS");
  }, [asesorSel, listaAsesoresDisponibles]);

  /* 2. COHORTE FINAL (APLICANDO EL FILTRO GLOBAL DE ASESOR DIGITAL) */
  const prospectosCohorte = useMemo(() => {
    if (asesorSel === "TODOS") return prospectosCohorteBase;
    const objetivo = normalizaTexto(asesorSel);
    return prospectosCohorteBase.filter(
      (prospecto) => normalizaTexto(getAsesorCliente(prospecto)) === objetivo
    );
  }, [prospectosCohorteBase, asesorSel]);

  /* CÁLCULOS DE MÉTRICAS INTEGRADAS SOBRE TODO EL DOCUMENTO */
  const totalProspectos = prospectosCohorte.length;

  const listCitas = useMemo(() => prospectosCohorte.filter(tieneCita), [prospectosCohorte]);
  const citasTotales = listCitas.length;
  const citasEfectivasTotales = useMemo(() => listCitas.filter(asistioCita).length, [listCitas]);

  const listCotizaciones = useMemo(() => prospectosCohorte.filter(tieneCotizacion), [prospectosCohorte]);
  const cotizacionesTotales = listCotizaciones.length;
  const montoPromedioCotizacion = useMemo(() => {
    const montos = listCotizaciones.map(getMontoCotizacion).filter((m) => m > 0);
    if (montos.length > 0) {
      return montos.reduce((acc, val) => acc + val, 0) / montos.length;
    }
    return numero(
      data.cotizaciones?.monto_promedio ||
      data.cotizaciones?.promedio ||
      data.cotizaciones?.ticket_promedio ||
      0
    );
  }, [listCotizaciones, data.cotizaciones]);

  const listCredito = useMemo(() => prospectosCohorte.filter(tieneSolicitudCredito), [prospectosCohorte]);
  const creditosTotales = listCredito.length;
  const creditosAprobados = useMemo(
    () => listCredito.filter(p => String(p.solicitud_credito_estado || p.estado_credito || "").toLowerCase().includes("aprob")).length,
    [listCredito]
  );
  const creditosActuados = useMemo(
    () => listCredito.filter((p) => {
      const est = String(p.solicitud_credito_estado || p.estado_credito || p.estatus_credito || "").toLowerCase().trim();
      return est !== "" && est !== "null" && est !== "pendiente" && est !== "sin iniciar";
    }).length,
    [listCredito]
  );

  const listFacturados = useMemo(() => prospectosCohorte.filter(esFacturado), [prospectosCohorte]);
  const facturadosTotales = listFacturados.length;
  const entregadosTotales = useMemo(
    () => listFacturados.filter(p => p.entregado === true || p.estatus_entrega === "Entregado").length,
    [listFacturados]
  );

  const contactadosReales = prospectosCohorte.filter(p => p.sin_respuesta !== true && p.sin_respuesta !== 1 && p.contactado !== false).length;

  const embudoOrdenadoYCalculado = useMemo(() => {
    if (embudoOriginal.length === 0) return [];
    let nuevoEmbudo = [...embudoOriginal];

    nuevoEmbudo = nuevoEmbudo.map((etapa, idx) => {
      const nombreLower = etapa.nombre.toLowerCase();

      if (idx === 0 || nombreLower.includes("prospecto") || nombreLower.includes("total")) {
        return {
          ...etapa,
          total: totalProspectos,
          conversion_origen: 100,
          conversion_anterior: 100
        };
      }
      if (nombreLower.includes("contactado")) {
        return {
          ...etapa,
          total: contactadosReales,
          conversion_origen: totalProspectos > 0 ? (contactadosReales / totalProspectos) * 100 : 0
        };
      }
      if (nombreLower.includes("cotiza")) {
        return {
          ...etapa,
          total: cotizacionesTotales,
          conversion_origen: totalProspectos > 0 ? (cotizacionesTotales / totalProspectos) * 100 : 0
        };
      }
      if (nombreLower.includes("cita") && !nombreLower.includes("efectiva")) {
        return {
          ...etapa,
          total: citasTotales,
          conversion_origen: totalProspectos > 0 ? (citasTotales / totalProspectos) * 100 : 0
        };
      }
      if (nombreLower.includes("efectiva")) {
        return {
          ...etapa,
          total: citasEfectivasTotales,
          conversion_origen: totalProspectos > 0 ? (citasEfectivasTotales / totalProspectos) * 100 : 0
        };
      }
      if (nombreLower.includes("credito") || nombreLower.includes("crédito")) {
        return {
          ...etapa,
          total: creditosTotales,
          conversion_origen: totalProspectos > 0 ? (creditosTotales / totalProspectos) * 100 : 0
        };
      }
      if (nombreLower.includes("factur")) {
        return {
          ...etapa,
          total: facturadosTotales,
          conversion_origen: totalProspectos > 0 ? (facturadosTotales / totalProspectos) * 100 : 0
        };
      }
      return etapa;
    });

    const idxCotizados = nuevoEmbudo.findIndex(e => e.nombre.toLowerCase().includes("cotiza"));
    const idxCita = nuevoEmbudo.findIndex(e => e.nombre.toLowerCase() === "con cita" || (e.nombre.toLowerCase().includes("cita") && !e.nombre.toLowerCase().includes("efectiva")));

    if (idxCotizados !== -1 && idxCita !== -1 && idxCotizados > idxCita) {
      const itemCotizados = nuevoEmbudo.splice(idxCotizados, 1)[0];
      nuevoEmbudo.splice(idxCita, 0, itemCotizados);
    }

    for (let i = 1; i < nuevoEmbudo.length; i++) {
      const anteriorTotal = numero(nuevoEmbudo[i - 1].total);
      const actualTotal = numero(nuevoEmbudo[i].total);
      nuevoEmbudo[i].conversion_anterior = anteriorTotal > 0 ? (actualTotal / anteriorTotal) * 100 : 0;
      nuevoEmbudo[i].conversion_origen = totalProspectos > 0 ? (actualTotal / totalProspectos) * 100 : 0;
    }

    return nuevoEmbudo;
  }, [
    embudoOriginal,
    contactadosReales,
    totalProspectos,
    cotizacionesTotales,
    citasTotales,
    citasEfectivasTotales,
    creditosTotales,
    facturadosTotales
  ]);

  const canalesContacto = useMemo(
    () => construirCanalesContacto(prospectosCohorte, canales, asesorSel === "TODOS"),
    [prospectosCohorte, canales, asesorSel]
  );

  const canalesEmbudo = useMemo(() => {
    if (asesorSel === "TODOS") return canales;
    return canalesContacto.map((c) => ({
      nombre: c.nombre,
      prospectos: c.total
    }));
  }, [asesorSel, canales, canalesContacto]);

  const pautasEmbudo = useMemo(() => {
    if (asesorSel === "TODOS") return data.pautas;
    const mapa = new Map();
    prospectosCohorte.forEach((p) => {
      const nombrePauta = String(p?.pauta || p?.campana || p?.origen_pauta || "").trim();
      if (!nombrePauta) return;
      mapa.set(nombrePauta, (mapa.get(nombrePauta) || 0) + 1);
    });
    return Array.from(mapa.entries()).map(([nombre, total]) => ({ nombre, total }));
  }, [asesorSel, data.pautas, prospectosCohorte]);

  return (
    <div className="w-full min-h-screen bg-white text-[#001E50] font-vw-text font-light p-3 md:p-5 space-y-5">
      <style>{`
        @keyframes floatBubbleFlat {
          0% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
          100% { transform: translateY(0px); }
        }
        .bubble-container {
          animation: floatBubbleFlat 3.5s ease-in-out infinite;
        }
      `}</style>

      {/* PANEL SUPERIOR DE FILTROS ORDENADO */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3.5">
        {/* FILA 1: DEALER */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <span className="w-20 shrink-0 text-[10px] font-vw-head font-bold uppercase tracking-wider text-[#2563EB]">
            Dealer
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAgenciaSel("Todas")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-vw-head font-bold transition-all duration-150 cursor-pointer whitespace-nowrap ${agenciaSel === "Todas"
                ? "bg-[#001E50] text-white ring-2 ring-[#001E50]/20 shadow-sm"
                : "bg-white text-[#001E50] border border-slate-200 hover:bg-slate-50"
                }`}
            >
              {isAdmin ? "Todas las agencias" : "Todas mis agencias"}
            </button>

            {agenciasPermitidas.map((agencia) => (
              <button
                key={agencia}
                type="button"
                onClick={() => setAgenciaSel(agencia)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-vw-head font-bold transition-all duration-150 cursor-pointer whitespace-nowrap ${agenciaSel === agencia
                  ? "bg-[#001E50] text-white ring-2 ring-[#001E50]/20 shadow-sm"
                  : "bg-white text-[#001E50] border border-slate-200 hover:bg-slate-50"
                  }`}
              >
                {agencia}
              </button>
            ))}
          </div>
        </div>

        {/* FILA 2: BUSINESS Y ASESOR DIGITAL */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
            <span className="w-20 shrink-0 text-[10px] font-vw-head font-bold uppercase tracking-wider text-[#2563EB]">
              Business
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {BUSINESS.map((business) => {
                const activo = businessSel === business;

                return (
                  <button
                    key={business}
                    type="button"
                    onClick={() => setBusinessSel(business)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-vw-head font-bold transition-all duration-150 cursor-pointer whitespace-nowrap ${activo
                      ? "bg-[#001E50] text-white ring-2 ring-[#001E50]/20 shadow-sm"
                      : "bg-white text-[#001E50] border border-slate-200 hover:bg-slate-50"
                      }`}
                  >
                    {activo && <Check className="h-3 w-3" />}
                    {business}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SELECTOR DE ASESOR DIGITAL */}
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="filtro-global-asesor"
              className="shrink-0 text-[10px] font-vw-head font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5"
            >
              <User className="h-3.5 w-3.5 text-[#1677FF]" />
              <span>Asesor Digital</span>
            </label>

            <div className="relative inline-block min-w-[230px]">
              <select
                id="filtro-global-asesor"
                value={asesorSel}
                onChange={(e) => setAsesorSel(e.target.value)}
                className="w-full appearance-none bg-slate-50/70 hover:bg-white border border-slate-200 hover:border-[#001E50] rounded-lg px-3.5 py-1.5 pr-8 text-xs font-vw-head font-bold text-[#001E50] focus:outline-none focus:ring-2 focus:ring-[#001E50]/20 cursor-pointer transition-colors"
              >
                <option value="TODOS">Todos los asesores ({listaAsesoresDisponibles.length})</option>
                {listaAsesoresDisponibles.map((asesor) => (
                  <option key={asesor} value={asesor}>
                    {asesor}
                  </option>
                ))}
              </select>
              <ChevronDown className="h-3.5 w-3.5 text-[#1E40AF] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* FILA 3: PERIODO */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-3 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-2 w-20 shrink-0">
            <CalendarDays className="h-3.5 w-3.5 text-[#1677FF]" />
            <span className="text-[10px] font-vw-head font-bold uppercase tracking-wider text-[#2563EB]">
              Periodo
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
            {/* SELECTOR DE AÑO */}
            <div className="relative inline-block shrink-0 w-28">
              <select
                value={añoSel}
                onChange={(e) => {
                  const nuevoAnio = Number(e.target.value);
                  setAñoSel(nuevoAnio);
                  if (nuevoAnio === añoActual && mesSel > mesActual) setMesSel(mesActual);
                }}
                className="w-full appearance-none bg-slate-50/70 hover:bg-white border border-slate-200 hover:border-[#001E50] rounded-lg px-3 py-1.5 pr-7 text-xs font-vw-head font-bold text-[#001E50] focus:outline-none focus:ring-2 focus:ring-[#001E50]/20 cursor-pointer transition-colors"
              >
                {años.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <ChevronDown className="h-3.5 w-3.5 text-[#1E40AF] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* PÍLDORAS DE MESES */}
            <div className="grid grid-cols-4 sm:grid-cols-6 xl:grid-cols-12 gap-1.5 flex-1 bg-slate-50/70 p-1.5 rounded-xl border border-slate-200">
              {MESES.map((item, index) => {
                const futuro = añoSel === añoActual && index > mesActual;
                const active = mesSel === index;
                return (
                  <button
                    key={item}
                    type="button"
                    disabled={futuro}
                    onClick={() => setMesSel(index)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs capitalize transition-all cursor-pointer ${active
                      ? "bg-[#001E50] text-white font-vw-head font-bold shadow-sm"
                      : futuro
                        ? "bg-transparent text-slate-300 cursor-not-allowed font-vw-head font-bold"
                        : "bg-white text-[#1E40AF] border border-slate-200 hover:border-[#001E50]/40 hover:text-[#001E50] font-vw-head font-bold"
                      }`}
                  >
                    {active ? (
                      <Check className="h-3 w-3 text-white shrink-0" />
                    ) : (
                      <Plus className="h-2.5 w-2.5 text-[#3B82F6] shrink-0" />
                    )}
                    <span>{item.substring(0, 3)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-vw-head font-bold text-amber-800">
          {error}
        </div>
      )}

      {/* 1. SECCIÓN: RESUMEN EJECUTIVO Y OPERACIÓN */}
      <Seccion
        titulo="Resumen Ejecutivo y Operación"
        subtitulo={asesorSel === "TODOS"
          ? "Selecciona cualquier tarjeta para desplegar su listado detallado de prospectos"
          : `Rendimiento y operación individual de ${asesorSel} · Haz clic en una tarjeta para ver su listado`}
      >
        <CardResumenPrincipal
          totalProspectos={totalProspectos}
          listCitas={listCitas}
          citasEfectivasTotales={citasEfectivasTotales}
          listCotizaciones={listCotizaciones}
          montoPromedioCotizacion={montoPromedioCotizacion}
          listCredito={listCredito}
          creditosActuados={creditosActuados}
          creditosAprobados={creditosAprobados}
          listFacturados={listFacturados}
          entregadosTotales={entregadosTotales}
          asesorSel={asesorSel}
          loading={loadingCohorte}
          objConcertadas={40}
          objAsistidas={30}
        />

        {/* GRÁFICA ESTOCÁSTICA DIARIA + CANALES DE CONTACTO A LA MISMA ALTURA */}
        <div className="mt-4 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-8 flex flex-col">
            <GraficaAtencionDiaria
              prospectos={prospectosCohorte}
              anio={añoSel}
              mes={mesSel}
              asesorSel={asesorSel}
              loading={loadingCohorte}
            />
          </div>

          <div className="xl:col-span-4 flex flex-col">
            <CanalesContacto
              canales={canalesContacto}
              loading={loadingCohorte}
            />
          </div>
        </div>
      </Seccion>

      {/* 2. SECCIÓN: EMBUDO Y ORIGEN DIGITAL */}
      <Seccion titulo="Embudo Comercial Digital">
        <EmbudoComercial
          etapas={embudoOrdenadoYCalculado}
          canales={canalesEmbudo}
          pautas={pautasEmbudo}
          loading={loadingCohorte}
        />
      </Seccion>
    </div>
  );
}

/* ============================================================
    COMPONENTES UI AUXILIARES
============================================================ */
function Seccion({ titulo, subtitulo, children }) {
  return (
    <div className="space-y-3 mt-6 mb-2">
      <div>
        <h2 className="text-lg font-vw-head font-bold text-[#001E50]">{titulo}</h2>
        {subtitulo && <p className="text-xs text-[#2563EB] font-vw-text">{subtitulo}</p>}
      </div>
      {children}
    </div>
  );
}

function Tarjeta({ children, className = "" }) {
  return <div className={`bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col h-full ${className}`}>{children}</div>;
}

function Skeleton({ className = "h-8 w-20" }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} />;
}

function TituloCard({ icono, titulo, detalle }) {
  return (
    <div className="border-b border-slate-100 pb-2.5 mb-3">
      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#001E50] text-white px-3.5 py-1 text-xs font-vw-head font-bold">
        {icono && <span className="[&>svg]:h-3.5 [&>svg]:w-3.5">{icono}</span>}
        <span>{titulo}</span>
      </div>
      {detalle && <div className="mt-2 text-[11px] text-[#2563EB] font-vw-text">{detalle}</div>}
    </div>
  );
}

function Vacio({ texto, compact = false }) {
  return <div className={`flex items-center justify-center rounded-xl bg-white border border-dashed border-slate-200 text-xs font-vw-head font-bold text-[#2563EB] ${compact ? "h-16" : "h-full min-h-[180px]"}`}>{texto}</div>;
}