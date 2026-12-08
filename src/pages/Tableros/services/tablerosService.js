// src/pages/Tableros/services/tablerosService.js

import { api } from "../../../lib/apiPruebas";
import { apiTraficoPiso } from "../../../lib/apiTraficoPiso";
import { apiInventario } from "../../../lib/apiInventario";
import { apiAvaluos } from "../../../lib/apiAvaluos";
import { getVentasVNDashboard, getVentasVNFilterOptions } from "../../../lib/apiVentasVN";
import { apiCitas } from "../../../lib/apiCitas";
import { apiPruebaManejo } from "../../../lib/apiPruebaManejo";
import { apiCredito } from "../../../lib/apiCredito";
import { apiRetencion } from "../../../lib/apiRetencion";
import { apiEntregas } from "../../../lib/apiEntregas";
import {
    getRefaccionesObsolescenciaDashboard,
    getOpcionesRefaccionesObsolescencia,
} from "../../../lib/apiRefaccionesObsolescencia";
import { getCompraRefTipificada, getCompraRefOpciones } from "../../../lib/apiCompraRef";
import {
    getVentaRefFacturas,
    getVentaRefOpciones,
    getVentaRefAnalisis,
} from "../../../lib/apiVentaRef";
import { getPresupuestosDashboard, getOpcionesPresupuestos } from "../../../lib/apiPresupuestos";
import { getGotaDashboard, getGotaOpciones } from "../../../lib/apiGota";
import { getOrdenesFacturadas, getOrdenesFacturadasOpciones } from "../../../lib/apiOrdenesFacturadas";
import { obtenerEncuestasJDPower } from "../../../lib/apiJDPower";
import { obtenerEncuestasJDPowerServicio } from "../../../lib/apiJDPowerServicio";
import { obtenerResumenInvitacionesJDPower } from "../../../lib/apiJDPowerInvitaciones";
import { apiServicio } from "../../../lib/apiServicio";
import { apiEncuestas } from "../../../lib/apiEncuestas";
import { api as apiConformidad } from "../../../lib/api";
import { http, buildQuery } from "../../../lib/apiClient";
import { apiSafety } from "../../../lib/apiSafety";
import {
    Globe,
    FileText,
    CreditCard,
    Car,
    HandCoins,
    CalendarDays,
    AlertCircle,
    BadgeDollarSign,
    BadgeCheck,
    WalletCards,
    Users,
    Package,
    Boxes,
    ShoppingCart,
    Receipt,
    Percent,
    Wrench,
    Building2,
    CalendarClock,
    TrendingUp,
} from "lucide-react";

const MODELOS_COMERCIALES = ["E-CRAFTER", "CRAFTER", "AMAROK", "TRANSPORTER", "CADDY"];
const ESTATUS_EXCLUIDOS = ["V", "O", "C", "D", "P", "T"];

function normalizarTexto(texto) {
    return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").toLowerCase().trim();
}

function coincideAgencia(agenciaEntidad, agenciaSeleccionada) {
    if (!agenciaSeleccionada) return true;
    const seleccion = normalizarTexto(agenciaSeleccionada).replace(/^vw\s+/i, "");
    if (!seleccion || seleccion === "todas" || seleccion.includes("todas las agencias")) return true;
    const entidad = normalizarTexto(agenciaEntidad).replace(/^vw\s+/i, "");
    if (!entidad) return false;
    return entidad.includes(seleccion) || seleccion.includes(entidad);
}

function normalizaTelefonoMx(tel) {
    const digits = String(tel || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("521") && digits.length === 13) return `52${digits.slice(3)}`;
    if (digits.length === 10) return `52${digits}`;
    if (digits.length === 12 && digits.startsWith("52")) return digits;
    return digits;
}

function normalizaAgenciaGrupo(value) {
    const texto = normalizarTexto(value);
    if (!texto) return "";
    if (texto.includes("cordoba")) return "VW Cordoba";
    if (texto.includes("orizaba")) return "VW Orizaba";
    if (texto.includes("poza rica")) return "VW Poza Rica";
    if (texto.includes("tuxtepec")) return "VW Tuxtepec";
    if (texto.includes("tuxpan")) return "VW Tuxpan";
    return String(value || "").trim();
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

// Comparte solicitudes idénticas que se disparan al mismo tiempo desde distintos paneles.
// No conserva respuestas después de resolverlas, por lo que la recarga manual sigue consultando al backend.
const CONSULTAS_API_TABLEROS = new Map();
const CACHE_INICIO_TABLERO = new Map();
const CACHE_FUENTES_INICIO_TABLERO = new Map();
const PETICIONES_FUENTES_INICIO_TABLERO = new Map();
const TTL_CACHE_INICIO_TABLERO = 5 * 60 * 1000;
const TTL_CACHE_FUENTES_INICIO_TABLERO = 5 * 60 * 1000;

function consultarApiCompartidaTablero(fuente, params, ejecutar) {
    const clave = `${fuente}:${JSON.stringify(params || {})}`;
    const existente = CONSULTAS_API_TABLEROS.get(clave);
    if (existente) return existente;

    const solicitud = Promise.resolve()
        .then(ejecutar)
        .finally(() => {
            if (CONSULTAS_API_TABLEROS.get(clave) === solicitud) {
                CONSULTAS_API_TABLEROS.delete(clave);
            }
        });

    CONSULTAS_API_TABLEROS.set(clave, solicitud);
    return solicitud;
}

function deduplicarRegistros(items = []) {
    const mapa = new Map();
    for (const item of items) {
        const key = item?.id ?? item?.id_cliente ?? item?.cliente?.id ?? normalizaTelefonoMx(item?.telefono || item?.cliente?.telefono);
        if (key !== null && key !== undefined && key !== "") mapa.set(String(key), item);
    }
    return Array.from(mapa.values());
}

async function listarProspectosDashboard(params = {}, primeraRespuesta = null) {
    const registros = [];
    let page = 1;

    // Permite reutilizar la primera página cuando ya se consultó para obtener KPIs.
    if (primeraRespuesta) {
        registros.push(...extractArray(primeraRespuesta));
        if (Array.isArray(primeraRespuesta) || !(primeraRespuesta?.next ?? primeraRespuesta?.data?.next)) {
            return deduplicarRegistros(registros);
        }
        page = 2;
    }

    while (page <= 100) {
        const paramsPagina = { ...params, page, page_size: 1000, limit: 1000 };
        const respuesta = await consultarApiCompartidaTablero(
            "prospectos",
            paramsPagina,
            () => api.digitalesListProspectos(paramsPagina)
        );
        registros.push(...extractArray(respuesta));
        if (Array.isArray(respuesta) || !(respuesta?.next ?? respuesta?.data?.next)) break;
        page += 1;
    }

    return deduplicarRegistros(registros);
}

/* =========================
   PROSPECTOS DIGITALES
========================= */

function fechaProspecto(p) {
    return p?.creado ?? p?.cliente?.creado ?? p?.fecha_registro ?? p?.created_at ?? null;
}

function esDelRangoPD(p, anio, mesNum, esAnual) {
    const raw = fechaProspecto(p);
    if (!raw || raw === "null" || raw === "undefined") return false;

    try {
        const str = String(raw).trim();
        const d = new Date(str.includes("T") ? str : str.replace(" ", "T"));
        if (Number.isNaN(d.getTime()) || d.getFullYear() !== Number(anio)) return false;
        return esAnual || d.getMonth() + 1 === Number(mesNum);
    } catch {
        return false;
    }
}

function esProspectoDigitalValidoPD(p) {
    if (!p || p?.es_digital === false || p?.es_prospecto_digital === false) return false;

    const ad = p?.asesor_digital ?? p?.cliente?.asesor_digital;
    let nombre = "";

    if (typeof ad === "object" && ad !== null) {
        if (ad.id === null || ad.id === 0 || ad.id === "0") return false;
        nombre = String(ad.nombre || ad.first_name || ad.username || ad.name || "").trim();
    } else if (typeof ad === "string" || typeof ad === "number") {
        nombre = String(ad).trim();
    }

    if (!nombre) return false;

    const valor = nombre.toLowerCase();
    const invalidos = ["", "null", "undefined", "none", "false", "0", "s/a", "s/i", "ninguno", "sin asesor", "sin_asesor", "sin asesor asignado", "sin_asesor_asignado", "sin asignar", "sin_asignar", "sin asesor digital", "sin_asesor_digital"];

    return !(invalidos.includes(valor) || valor.includes("sin asesor") || valor.includes("sin_asesor") || valor.includes("sin asignar"));
}

function getNombreClientePD(p) {
    if (!p) return "Sin nombre";

    if (typeof p?.cliente === "object" && p.cliente !== null) {
        const nombre = p.cliente.nombre || p.cliente.first_name || "";
        const apellidos = p.cliente.apellidos || p.cliente.apellido || p.cliente.last_name || "";
        const full = `${nombre} ${apellidos}`.trim();
        if (full) return full;
        if (p.cliente.telefono) return p.cliente.telefono;
    }

    if (p?.cliente_nombre?.trim()) return p.cliente_nombre.trim();
    if (p?.nombre_completo?.trim()) return p.nombre_completo.trim();
    if (p?.nombre?.trim()) return `${p.nombre} ${p.apellidos || ""}`.trim();
    return `Cliente #${p?.id || p?.id_cliente || "s/n"}`;
}

function getTelefonoClientePD(p) {
    if (!p) return "";
    if (typeof p?.cliente === "object" && p.cliente !== null) {
        if (p.cliente.telefono) return p.cliente.telefono;
        if (p.cliente.celular) return p.cliente.celular;
    }
    return p?.telefono || p?.telefono_cliente || p?.celular || "";
}

function construirMapaCitasPD(citas = []) {
    const mapa = new Map();
    const add = (key, cita) => {
        if (!key) return;
        if (!mapa.has(key)) mapa.set(key, []);
        mapa.get(key).push(cita);
    };

    for (const cita of citas) {
        const ids = [cita?.id_prospecto, cita?.prospecto_id, cita?.id_cliente, cita?.cliente_id, cita?.cliente?.id].filter(v => v !== null && v !== undefined && v !== "");
        ids.forEach(id => add(String(id), cita));

        const tel = normalizaTelefonoMx(cita?.telefono || cita?.celular || cita?.cliente?.telefono || cita?.prospecto?.telefono);
        if (tel && tel.length >= 10) add(`tel_${tel}`, cita);

        const nombre = String(cita?.nombre_cliente || cita?.cliente_nombre || cita?.nombre || cita?.prospecto_nombre || cita?.cliente?.nombre || "").toLowerCase().trim();
        if (nombre && nombre !== "sin nombre") add(`nom_${nombre}`, cita);
    }

    return mapa;
}

function buscarCitaProspectoPD(p, citasMap) {
    if (!p || !citasMap?.size) return null;

    const ids = [p?.id, p?.id_cliente, p?.cliente?.id, p?.id_prospecto].filter(v => v !== null && v !== undefined && v !== "" && v !== "null");

    for (const id of ids) {
        const lista = citasMap.get(String(id));
        if (lista?.length) return lista[0];
    }

    const tel = normalizaTelefonoMx(getTelefonoClientePD(p));
    if (tel && tel.length >= 10) {
        const lista = citasMap.get(`tel_${tel}`);
        if (lista?.length) return lista[0];
    }

    const nombre = getNombreClientePD(p).toLowerCase().trim();
    if (nombre && nombre !== "sin nombre") {
        const lista = citasMap.get(`nom_${nombre}`);
        if (lista?.length) return lista[0];
    }

    return null;
}

function getTipoCitaPD(p) {
    if (!p) return "Sin Cita";

    if (p?._citaMatch) {
        const c = p._citaMatch;
        const tipo = c?.tipo_cita || c?.tipo_cita_nombre || c?.tipo || c?.canal_tipo || c?.canal;
        if (tipo && tipo !== "null" && tipo !== "undefined") return String(tipo).trim();
    }

    const fallback = p?.tipo_cita || p?.tipo_cita_nombre || p?.cita_tipo || (typeof p?.ultima_cita === "object" ? p.ultima_cita?.tipo_cita : null) || (typeof p?.ultima_cita_agendada === "object" ? p.ultima_cita_agendada?.tipo_cita : null) || p?.cliente?.tipo_cita;

    return fallback && fallback !== "null" && fallback !== "undefined" ? String(fallback).trim() : "Presencial / Piso";
}

function tieneCotizacionPD(p) {
    if (!p) return false;

    const idCot = String(p?.id_cotizacion || p?.cliente?.id_cotizacion || p?.cotizacion_id || p?.id_cotizacion_crm || "").trim();
    const tieneId = idCot !== "" && idCot !== "0" && idCot !== "null" && idCot !== "undefined";
    const tieneFlag = p?.con_cotizacion === true || p?.con_cotizacion === 1 || p?.tiene_cotizacion === true || p?.tiene_cotizaciones === true || Number(p?.cotizaciones || 0) > 0 || Number(p?.total_cotizaciones || 0) > 0;

    return tieneId || tieneFlag;
}

function tieneCitaPD(p) {
    if (!p) return false;

    const tipo = String(getTipoCitaPD(p)).toLowerCase().trim();
    if (tipo.includes("tradicional") || tipo.includes("piso") || tipo.includes("showroom")) return false;

    const u = p?.ultima_cita_agendada ?? p?.fecha_cita ?? p?.ultima_cita ?? p?.id_ultima_cita;
    const tieneRegistro = Boolean(p?._citaMatch || (u && u !== "null" && u !== "undefined" && u !== "0" && u !== 0 && u !== false));
    const estado = String(p?.estado || p?.estatus || "").toLowerCase();
    const tieneFlag = p?.con_cita === true || p?.con_cita === 1 || p?.tiene_cita === true || p?.tiene_cita === 1 || p?.asistencia === true || Number(p?.citas || 0) > 0 || Number(p?.total_citas || 0) > 0;

    return tieneRegistro || tieneFlag || estado.includes("cita");
}

function asistioCitaPD(p) {
    if (!p) return false;

    if (p?._citaMatch) {
        const c = p._citaMatch;
        const estado = String(c?.estatus || c?.estado || c?.estatus_asistencia || "").toLowerCase();

        if (c?.asistio === true || c?.asistio === 1 || c?.cita_efectiva === true || c?.asistencia === true || estado.includes("asisti") || estado.includes("efectiva")) return true;
    }

    const estado = String(p?.estado || p?.estatus || "").toLowerCase();

    return p?.asistio === true || p?.cita_efectiva === true || p?.asistencia === true || p?.asistio === 1 || p?.cita_efectiva === 1 || estado.includes("efectiva") || estado.includes("asisti");
}

function tieneSolicitudCreditoPD(p) {
    if (!p) return false;

    const folio = p?.folio_solicitud_credito ?? p?.cliente?.folio_solicitud_credito ?? p?.folio_credito ?? p?.folio_solicitud ?? p?.solicitud_credito_folio ?? p?.solicitud_credito_estado ?? p?.estado_credito;
    if (folio === null || folio === undefined) return false;

    const valor = String(folio).trim().toLowerCase();
    return !["", "null", "undefined", "0", "false", "s/i", "s/f"].includes(valor);
}

function esFacturadoPD(p) {
    if (!p) return false;

    const estado = String(p?.estado || p?.estatus || "").toLowerCase();

    return p?.facturado === true || p?.facturado === 1 || p?.con_factura === true || Number(p?.facturados || 0) > 0 || Number(p?.total_facturados || 0) > 0 || estado.includes("facturad");
}

function nombreAsesorPD(p) {
    const ad = p?.asesor_digital ?? p?.cliente?.asesor_digital;

    if (typeof ad === "object" && ad !== null) {
        return String(ad.nombre || ad.first_name || ad.username || ad.name || "Sin asesor").trim();
    }

    return String(ad || p?.asesor_digital_nombre || "Sin asesor").trim();
}

/* =========================
   CITAS
========================= */

function normalizarAgenciaCita(value) {
    const t = normalizarTexto(value);
    if (t.includes("cordoba")) return "VW Cordoba";
    if (t.includes("orizaba")) return "VW Orizaba";
    if (t.includes("poza rica")) return "VW Poza Rica";
    if (t.includes("tuxpan")) return "VW Tuxpan";
    if (t.includes("tuxtepec")) return "VW Tuxtepec";
    return String(value || "").trim();
}

function deduplicarCitasPorCliente(lista = []) {
    const mapa = new Map();

    for (const cita of lista) {
        const nombre = String(cita?.cliente?.nombre || cita?.nombre || "").trim();
        const key = nombre ? nombre.toLowerCase() : `id_${cita?.id}`;

        if (!mapa.has(key)) mapa.set(key, []);
        mapa.get(key).push(cita);
    }

    const resultado = [];

    mapa.forEach(registros => {
        if (registros.length === 1) {
            resultado.push(registros[0]);
            return;
        }

        const asistidas = registros.filter(r => !!r.asistencia);
        const listaElegida = asistidas.length > 0 ? asistidas : registros;

        listaElegida.sort(
            (a, b) =>
                new Date(b.fecha_hora_cita || b.created_at) -
                new Date(a.fecha_hora_cita || a.created_at)
        );

        resultado.push(listaElegida[0]);
    });

    return resultado;
}

function normalizarTraficoPisoTablero(lista = []) {
    return lista.map(item => {
        const agenciaOriginal = String(item?.agencia || item?.dealer || "").trim();
        const agencia = normalizaAgenciaGrupo(agenciaOriginal);
        const fecha = item?.creado_en || item?.fecha_hora || item?.fecha;

        return {
            ...item,
            agencia,
            fecha_hora_cita: fecha,
            nombre: item?.nombre_prospecto || item?.nombre || "—",
            asesor_ventas: item?.asesor_ventas || item?.asesor_piso || item?.asesor || "Sin asignar",
            fuente_prospeccion: item?.motivo_ingreso || item?.motivo_ingreso_piso || item?.fuente_prospeccion || item?.fuente || "Visita Espontánea",
            tipo_venta: item?.tipo_venta || (item?.deja_auto_cuenta ? "Usados" : "Nuevos"),
            modelo_interes: item?.auto_suenos || item?.modelo_interes || item?.modelo || "No especificado",
            motivo_compra: item?.motivo_compra || item?.uso_vehiculo || "Uso Personal / Familiar",
            forma_capitalizacion: item?.forma_capitalizacion || item?.forma_pago || item?.tipo_financiamiento || "Crédito Concesionario",
            perfil_profesional: item?.perfil_profesional || item?.ocupacion || item?.giro_negocio || "Empleado / Salariado",
        };
    });
}

/* =========================
   PRUEBAS DE MANEJO
========================= */

function extraerNombreModeloPM(item) {
    const val = v => {
        if (!v) return null;
        if (typeof v === "string" && v.trim()) return v.trim();
        if (typeof v === "object") return v.nombre || v.modelo || v.descripcion || v.name || v.titulo || null;
        return String(v);
    };

    return (
        val(item?.auto_interes) ||
        val(item?.auto_interes_nombre) ||
        val(item?.modelo_interes) ||
        val(item?.modelo_interes_nombre) ||
        val(item?.modelo_demostrado) ||
        val(item?.modelo_demostrado_nombre) ||
        val(item?.auto_demostrado) ||
        val(item?.auto_suenos) ||
        val(item?.auto_suenos_nombre) ||
        val(item?.vehiculo) ||
        val(item?.vehiculo_nombre) ||
        val(item?.modelo) ||
        val(item?.modelo_nombre) ||
        val(item?.auto) ||
        val(item?.auto_nombre) ||
        val(item?.unidad) ||
        val(item?.carro) ||
        val(item?.modelo_info) ||
        val(item?.vehiculo_info) ||
        val(item?.auto_info) ||
        "No especificado"
    );
}

function normalizarPruebasManejoTablero(lista = []) {
    return lista.map(item => ({
        ...item,
        agencia: normalizaAgenciaGrupo(item?.agencia || item?.dealer || ""),
        fecha_hora_cita: item?.fecha_hora_cita || item?.creado_en || item?.fecha_hora || item?.fecha,
        nombre: item?.nombre_prospecto || item?.nombre || item?.cliente || "—",
        asesor_ventas: item?.asesor_ventas || item?.asesor || item?.asesor_piso || "Sin asignar",
        fuente_prospeccion: item?.motivo_ingreso || item?.motivo_solicitud || item?.fuente_prospeccion || item?.fuente || "Prueba de Manejo",
        tipo_venta: item?.tipo_venta || (item?.deja_auto_cuenta ? "Usados" : "Nuevos"),
        modelo_interes: extraerNombreModeloPM(item),
        comentarios: item?.comentarios || item?.observaciones || "—",
    }));
}

/* =========================
   SOLICITUDES DE CRÉDITO
========================= */

function extraerTextoCredito(val) {
    if (!val) return null;
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "object") return val.nombre || val.nombre_completo || val.razon_social || val.descripcion || val.titulo || null;
    return String(val);
}

function normalizarSolicitudesCreditoTablero(lista = []) {
    return lista.map(item => ({
        ...item,
        agencia: normalizaAgenciaGrupo(item?.agencia || "") || "Sin Agencia",
        fecha_hora_cita: item?.creado || item?.fecha_respuesta || item?.fecha_hora_cita || item?.fecha,
        nombre: extraerTextoCredito(item?.cliente) || item?.cliente_nombre || item?.nombre || "—",
        asesor_ventas: item?.asesor_ventas || "Sin asignar",
        tipo_venta: item?.tipo_venta || "Nuevos",
        estatus_solicitud: item?.estado_financiamiento || "En Proceso",
        financiera: item?.producto_financiero || "VW Financial Services",
        tipo_credito: item?.plazo_meses ? `${item.plazo_meses} Meses` : "Crédito Tradicional",
        monto_credito: item?.monto_financiero || 0,
        auto_interes: item?.auto_interes || "No especificado",
        canal_origen: item?.canal_origen || "Concesionario / Piso",
        comentarios: item?.comentarios || "—",
    }));
}


function numeroFinancieroTablero(valor) {
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
    const texto = String(valor ?? "").trim();
    if (!texto) return 0;
    const limpio = texto.replace(/[^\d,.-]/g, "").replace(/,/g, "");
    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : 0;
}

async function obtenerTodosLosRegistrosFinancieros(listar, params = {}, etiqueta = "registros", pageSize = 100) {
    const acumulados = [];
    let pagina = 1;
    let totalEsperado = null;
    let haySiguiente = false;

    while (pagina <= 100) {
        const respuesta = await listar({
            ...params,
            page: pagina,
            ...(pageSize ? { page_size: pageSize } : {}),
        });
        const registrosPagina = extractArray(respuesta);
        acumulados.push(...registrosPagina);

        if (respuesta && respuesta.count !== undefined && respuesta.count !== null) {
            const total = Number(respuesta.count);
            if (Number.isFinite(total)) totalEsperado = total;
        }

        haySiguiente = Boolean(respuesta?.next);
        if (Array.isArray(respuesta) || !haySiguiente) break;
        if (!registrosPagina.length) {
            throw new Error(`La consulta de ${etiqueta} indicó más páginas, pero devolvió una página vacía.`);
        }
        pagina += 1;
    }

    if (haySiguiente && pagina > 100) {
        throw new Error(`La consulta de ${etiqueta} supera el límite de 100 páginas; no se mostrarán datos parciales.`);
    }

    const unicos = new Map();
    acumulados.forEach((item, indice) => {
        const id = item?.id ?? item?.id_expediente ?? item?.id_soli_cred ?? item?.numero_certificado;
        const clave = id !== undefined && id !== null && id !== ""
            ? String(id)
            : `registro-${indice}`;
        unicos.set(clave, item);
    });

    const resultado = Array.from(unicos.values());
    if (totalEsperado !== null && resultado.length < totalEsperado) {
        throw new Error(`La consulta de ${etiqueta} devolvió ${formatoNumeroPartes(resultado.length)} de ${formatoNumeroPartes(totalEsperado)} registros; no se mostrarán indicadores parciales.`);
    }

    return resultado;
}

function numeroProspecto(v) {
    if (v === null || v === undefined || v === "") return 0;
    const n = Number(String(v).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) && n > 0 ? n : 0;
}

function tienePerfilComercialGC(r) {
    return Boolean(
        numeroProspecto(r?.enganche_monto) ||
        numeroProspecto(r?.presupuesto_mensual) ||
        r?.buro_estado ||
        r?.forma_pago ||
        r?.tipo_cliente ||
        r?.uso_vehiculo ||
        r?.plazo_compra ||
        r?.comprobacion_ingresos
    );
}

function fechaProspectoGC(p) {
    return (
        p?.creado ||
        p?.created_at ||
        p?.fecha_creacion ||
        p?.creado_en ||
        p?.fecha_reclamacion ||
        p?.primer_mensaje_cliente ||
        p?.primer_contacto_at ||
        p?.ultimo_contacto_asesor ||
        p?.ultimo_contacto_at ||
        p?.resumen_actualizado_at ||
        null
    );
}

function normalizarProspectoGC(p) {
    return {
        ...p,
        agencia: p?.agencia || "",
        linea: p?.business || "",
        estado: p?.estado || "",
        asesor_digital: p?.asesor_digital || "",
        origen: p?.canal_contacto || "",
        cliente_interes: p?.auto_interes || "",
        creado: fechaProspectoGC(p),
        primer_contacto_at: p?.primer_contacto_at || null,
        cotizacion_pendiente: Boolean(p?.cotizacion_pendiente),
        requiere_asesor: Boolean(p?.requiere_asesor),
        enganche_monto: p?.enganche_monto || "",
        presupuesto_mensual: p?.presupuesto_mensual || "",
        buro_estado: p?.buro_estado || "",
        forma_pago: p?.forma_pago || "",
        tipo_cliente: p?.tipo_cliente || "",
        uso_vehiculo: p?.uso_vehiculo || "",
        plazo_compra: p?.plazo_compra || "",
        comprobacion_ingresos: p?.comprobacion_ingresos || "",
    };
}

/* =========================
   RENDIMIENTO DIGITAL
========================= */

function fechaISOOffset(dias = 0) {
    const d = new Date();
    d.setDate(d.getDate() - dias);
    return d.toISOString().slice(0, 10);
}

function pctRD(a, b) {
    return Number(b) > 0 ? Math.round((Number(a || 0) / Number(b)) * 1000) / 10 : 0;
}

function normalizarMetricasRD(item = {}) {
    const intentos = Number(item.intentos_contacto ?? item.mensajes ?? 0);
    const fallidos = Number(item.fallidos || 0);
    const contactosValidos = Number(item.contactos_validos ?? Math.max(intentos - fallidos, 0));
    const respuestas = Number(item.respuestas || 0);
    const positivas = Number(item.positivas ?? item.respuestas_positivas ?? 0);
    const sinRespuesta = Number(item.sin_respuesta || 0);

    return {
        ...item,
        mensajes: intentos,
        intentos_contacto: intentos,
        contactos_validos: contactosValidos,
        respuestas,
        positivas,
        sin_respuesta: sinRespuesta,
        fallidos,
        clientes: Number(item.clientes || 0),
        acciones: Number(item.acciones || 0),
        tasa_respuesta_cliente: Number(item.tasa_respuesta_cliente ?? pctRD(respuestas, contactosValidos)),
        tasa_interes_respuestas: Number(item.tasa_interes_respuestas ?? pctRD(positivas, respuestas)),
    };
}

function sumarResumenesRD(items = []) {
    const total = items.reduce((acc, item) => {
        const m = normalizarMetricasRD(item);

        acc.clientes += m.clientes;
        acc.acciones += m.acciones;
        acc.intentos_contacto += m.intentos_contacto;
        acc.contactos_validos += m.contactos_validos;
        acc.respuestas += m.respuestas;
        acc.positivas += m.positivas;
        acc.sin_respuesta += m.sin_respuesta;
        acc.fallidos += m.fallidos;

        return acc;
    }, {
        clientes: 0,
        acciones: 0,
        intentos_contacto: 0,
        contactos_validos: 0,
        respuestas: 0,
        positivas: 0,
        sin_respuesta: 0,
        fallidos: 0,
    });

    total.tasa_respuesta_cliente = pctRD(total.respuestas, total.contactos_validos);
    total.tasa_interes_respuestas = pctRD(total.positivas, total.respuestas);

    return total;
}

function sumarActividadRD(respuestas = []) {
    const map = new Map();

    respuestas.forEach(res => {
        (res?.actividad_diaria || []).forEach(item => {
            const fecha = item.fecha;
            if (!fecha) return;

            if (!map.has(fecha)) {
                map.set(fecha, { fecha, mensajes: 0, respuestas: 0, sin_respuesta: 0 });
            }

            const fila = map.get(fecha);
            fila.mensajes += Number(item.mensajes || 0);
            fila.respuestas += Number(item.respuestas || 0);
            fila.sin_respuesta += Number(item.sin_respuesta || 0);
        });
    });

    return Array.from(map.values()).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
}

async function mapearConLimite(items, limite, mapper) {
    const resultados = new Array(items.length);
    let siguiente = 0;

    const trabajadores = Array.from(
        { length: Math.min(limite, items.length) },
        async () => {
            while (siguiente < items.length) {
                const indice = siguiente++;
                resultados[indice] = await mapper(items[indice], indice);
            }
        }
    );

    await Promise.all(trabajadores);
    return resultados;
}

async function listarRegistrosPaginadosTablero(listar, params = {}, etiqueta = "registros", pageSize = 1000, fuente = null) {
    const acumulados = [];
    let haySiguiente = false;

    for (let page = 1; page <= 100; page++) {
        const paramsPagina = { ...params, page, page_size: pageSize };
        const respuesta = fuente
            ? await consultarApiCompartidaTablero(fuente, paramsPagina, () => listar(paramsPagina))
            : await listar(paramsPagina);
        const bloque = extractArray(respuesta);
        acumulados.push(...bloque);
        haySiguiente = Boolean(respuesta?.next ?? respuesta?.data?.next);

        if (Array.isArray(respuesta) || !haySiguiente) {
            return acumulados;
        }

        if (!bloque.length) {
            throw new Error(`La consulta de ${etiqueta} indicó más páginas, pero devolvió una página vacía.`);
        }
    }

    if (haySiguiente) {
        throw new Error(`La consulta de ${etiqueta} supera el límite de 100 páginas.`);
    }

    return acumulados;
}

async function listarTraficoPisoCompleto(params = {}) {
    const registros = [];
    let page = 1;

    while (page <= 100) {
        const paramsPagina = { ...params, page, page_size: 1000 };
        const res = await consultarApiCompartidaTablero(
            "trafico_piso",
            paramsPagina,
            () => apiTraficoPiso.list(paramsPagina)
        );

        if (Array.isArray(res)) {
            registros.push(...res);
            break;
        }

        const items = extractArray(res);
        registros.push(...items);

        if (!(res?.next ?? res?.data?.next) || items.length === 0) break;
        page++;
    }

    return registros;
}

/* =========================
   ENTREGAS
========================= */

function esEntregaActiva(value) {
    if (value === true || value === 1) return true;
    return ["si", "sí", "true", "1", "yes", "entregada", "reportada"]
        .includes(String(value ?? "").trim().toLowerCase());
}

function tipoVentaEntrega(value) {
    const v = String(value || "").trim().toLowerCase();

    if (["nuevo", "nuevos"].includes(v)) return "Nuevo";
    if (["usado", "usados", "seminuevo", "seminuevos"].includes(v)) return "Usado";
    if (["comercial", "comerciales"].includes(v)) return "Comercial";

    return "Sin capturar";
}

/* =========================
   CAMPAÑAS META
========================= */

const META_API_BASE = (
    import.meta.env.VITE_API_URL ||
    "https://crm.grupoautomotrizryr.com"
).replace(/\/$/, "");

const META_ENDPOINT_TABLEROS =
    `${META_API_BASE}/campanas-meta/api/campanas-meta`;

function numeroMeta(valor) {
    const n = Number(valor ?? 0);
    return Number.isFinite(n) ? n : 0;
}

function decimalMeta(valor) {
    const n = parseFloat(valor ?? 0);
    return Number.isFinite(n) ? n : 0;
}

function normalizarCanalMeta(nombreCampana) {
    const nombre = normalizarTexto(nombreCampana);

    if (/\b(comercial|comerciales)\b/.test(nombre)) return "Comerciales";
    if (/\b(seminuevo|seminuevos|semi nuevos|usado|usados)\b/.test(nombre)) return "Usados";
    if (/\b(postventa|postventas)\b/.test(nombre)) return "PostVenta";

    return "Nuevos";
}

function normalizarCampanaMeta(c = {}) {
    return {
        ...c,
        id_campana: String(c.id_campana ?? ""),
        nombre_campana: c.nombre_campana || "Sin nombre",
        sucursal: c.sucursal || "Sin dealer",
        estado_campana: c.estado_campana || "Sin estado",
        canal: normalizarCanalMeta(c.nombre_campana),
        alcance: numeroMeta(c.alcance),
        impresiones: numeroMeta(c.impresiones),
        importe_gastado: decimalMeta(c.importe_gastado),
        total_resultados: numeroMeta(c.total_resultados),
        messaging_first_reply: numeroMeta(c.messaging_first_reply),
        inicio_campana: c.inicio_campana || null,
        fin_campana: c.fin_campana || null,
        inicio_informe: c.inicio_informe || null,
        fin_informe: c.fin_informe || null,
    };
}

const GRUPOS_META = {
    "VW Córdoba": ["Cordoba", "Comerciales Cordoba", "Seminuevos Cordoba"],
    "VW Orizaba": ["Orizaba", "Comerciales Orizaba", "Seminuevos Orizaba"],
    "VW Poza Rica": ["Poza Rica"],
    "VW Tuxtepec": ["Tuxtepec", "Seminuevos Tuxtepec"],
    "VW Tuxpan": ["Tuxpan"],
};

async function cargarCampanasMetaTablero({ anio, mes, agencia }) {
    const params = new URLSearchParams();

    if (anio) params.set("anio", String(anio));
    if (mes) params.set("mes", String(mes));

    // Para grupos por ciudad cargamos todas y filtramos después,
    // igual que el módulo original.
    params.set("ordering", "-inicio_informe");

    const url =
        `${META_ENDPOINT_TABLEROS}/ligero/` +
        `${params.toString() ? `?${params.toString()}` : ""}`;

    const res = await fetch(url);

    if (!res.ok) {
        throw new Error(`Campañas Meta no disponible (${res.status})`);
    }

    const json = await res.json();

    let lista = Array.isArray(json)
        ? json
        : Array.isArray(json?.results)
            ? json.results
            : [];

    lista = lista.map(normalizarCampanaMeta);

    if (agencia) {
        const permitidas = GRUPOS_META[agencia] || [agencia];

        lista = lista.filter(c =>
            permitidas.some(nombre =>
                normalizarTexto(c.sucursal) === normalizarTexto(nombre)
            )
        );
    }

    return lista;
}

/* =========================
   PARTES: NORMALIZACIÓN Y CONSULTAS
========================= */

const CACHE_OPCIONES_AGENCIAS_PARTES = new Map();

function numeroPartes(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : 0;
}

function formatoNumeroPartes(valor, decimales = 0) {
    return numeroPartes(valor).toLocaleString("es-MX", {
        minimumFractionDigits: decimales,
        maximumFractionDigits: decimales,
    });
}

function formatoMonedaCompleta(valor) {
    return new Intl.NumberFormat("es-MX", {
        style: "currency",
        currency: "MXN",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(numeroPartes(valor));
}

function construirPeriodoPartes(filtros = {}) {
    const anio = String(filtros.anio || new Date().getFullYear());
    const meses = Array.isArray(filtros.meses) ? filtros.meses : [];
    const mesSeleccionado = Number(meses[0]);
    const esAnual = (
        meses.length === 0 ||
        meses.includes("anual") ||
        meses.length === 12 ||
        !Number.isInteger(mesSeleccionado) ||
        mesSeleccionado < 1 ||
        mesSeleccionado > 12
    );
    const pad = (valor) => String(valor).padStart(2, "0");

    if (esAnual) {
        return {
            anio,
            esAnual: true,
            fecha_desde: `${anio}-01-01`,
            fecha_hasta: `${anio}-12-31`,
        };
    }

    const ultimoDia = new Date(Number(anio), mesSeleccionado, 0).getDate();
    return {
        anio,
        esAnual: false,
        fecha_desde: `${anio}-${pad(mesSeleccionado)}-01`,
        fecha_hasta: `${anio}-${pad(mesSeleccionado)}-${pad(ultimoDia)}`,
    };
}

function claveAgenciaPartes(valor) {
    return normalizarTexto(valor).replace(/^vw\s*/i, "").trim();
}

async function obtenerOpcionesAgenciasPartes(clave, cargarOpciones) {
    if (!CACHE_OPCIONES_AGENCIAS_PARTES.has(clave)) {
        const promesa = cargarOpciones()
            .then((respuesta) => Array.isArray(respuesta?.agencias) ? respuesta.agencias : [])
            .catch((error) => {
                CACHE_OPCIONES_AGENCIAS_PARTES.delete(clave);
                console.warn(`No fue posible obtener las agencias de ${clave}:`, error);
                return [];
            });
        CACHE_OPCIONES_AGENCIAS_PARTES.set(clave, promesa);
    }

    return CACHE_OPCIONES_AGENCIAS_PARTES.get(clave);
}

async function resolverAgenciaPartes(agencia, clave, cargarOpciones) {
    if (!agencia || claveAgenciaPartes(agencia).startsWith("todas")) return "";

    const opciones = await obtenerOpcionesAgenciasPartes(clave, cargarOpciones);
    const buscada = claveAgenciaPartes(agencia);
    const coincidencia = opciones.find((opcion) => claveAgenciaPartes(opcion) === buscada);

    if (coincidencia) return coincidencia;

    const agenciasConocidas = {
        cordoba: "Vw Cordoba",
        orizaba: "Vw Orizaba",
        "poza rica": "Vw Poza Rica",
        tuxpan: "Vw Tuxpan",
        tuxtepec: "Vw Tuxtepec",
    };

    return agenciasConocidas[buscada] || String(agencia).trim();
}

async function cargarPartesObsolescencia(filtros, periodo) {
    const agencia = await resolverAgenciaPartes(
        filtros.agencia,
        "obsolescencia",
        getOpcionesRefaccionesObsolescencia,
    );

    const respuesta = await getRefaccionesObsolescenciaDashboard({
        fecha_desde: periodo.fecha_desde,
        fecha_hasta: periodo.fecha_hasta,
        ...(agencia ? { agencia } : {}),
    });

    const totales = respuesta?.totales || {};
    const graficas = respuesta?.graficas || {};

    return {
        tipo: "partes_obsolescencia",
        kpis: [
            {
                label: "Valor de Inventario",
                valor: formatoMonedaCompleta(totales.valor_inventario),
                sub: `${formatoNumeroPartes(totales.existencia)} piezas físicas`,
                icon: Package,
            },
            {
                label: "Valor Obsoleto",
                valor: formatoMonedaCompleta(totales.valor_obsoleto),
                sub: `${formatoNumeroPartes(totales.porcentaje_obsolescencia, 1)}% del inventario`,
                icon: AlertCircle,
                alert: true,
            },
            {
                label: "Valor Reservado",
                valor: formatoMonedaCompleta(totales.valor_reservado),
                sub: `${formatoNumeroPartes(totales.reservada)} piezas reservadas`,
                icon: Boxes,
            },
            {
                label: "Disponible",
                valor: formatoMonedaCompleta(totales.valor_disponible),
                sub: `${formatoNumeroPartes(totales.disponible)} piezas disponibles`,
                icon: Package,
            },
            {
                label: "Prom. sin Movimiento",
                valor: `${formatoNumeroPartes(totales.promedio_dias_movimiento, 0)} días`,
                sub: `${formatoNumeroPartes(totales.productos)} productos`,
                icon: CalendarClock,
            },
        ],
        dimensiones: {
            porCapa: (graficas.por_capa || []).map((item) => ({
                name: item.capa_obsolescencia || "Sin capa",
                valor: numeroPartes(item.valor_inventario),
                productos: numeroPartes(item.productos),
            })),
            porGrupo: (graficas.por_grupo || []).map((item) => ({
                name: item.grupo_principal || "Sin grupo",
                valor: numeroPartes(item.valor_inventario),
                productos: numeroPartes(item.productos),
            })),
            porAntiguedad: (graficas.por_antiguedad || []).map((item) => ({
                name: item.rango || "Sin dato",
                valor: numeroPartes(item.valor_inventario),
                productos: numeroPartes(item.productos),
            })),
        },
    };
}

async function cargarPartesCompra(filtros, periodo) {
    const agencia = await resolverAgenciaPartes(
        filtros.agencia,
        "compra",
        getCompraRefOpciones,
    );

    const respuesta = await getCompraRefTipificada({
        fecha_desde: periodo.fecha_desde,
        fecha_hasta: periodo.fecha_hasta,
        page: 1,
        page_size: 1,
        ...(agencia ? { agencia } : {}),
    });

    const metricas = respuesta?.metricas || {};
    const analisis = respuesta?.analisis || {};
    const total = numeroPartes(metricas.total);
    const vwMexico = analisis.vw_mexico || {};
    const autopart = analisis.autopart || {};
    const porcentaje = (valor) => total > 0
        ? `${((numeroPartes(valor) / total) * 100).toFixed(1)}% del total`
        : "0.0% del total";

    return {
        tipo: "partes_compra",
        kpis: [
            {
                label: "Facturación Total",
                valor: formatoMonedaCompleta(total),
                sub: `${formatoNumeroPartes(metricas.registros)} facturas`,
                icon: ShoppingCart,
            },
            {
                label: "Subtotal",
                valor: formatoMonedaCompleta(metricas.subtotal),
                sub: "Antes de impuestos",
                icon: Receipt,
            },
            {
                label: "Piezas Registradas",
                valor: formatoNumeroPartes(metricas.cantidad_total, 2),
                sub: "Cantidad acumulada",
                icon: Package,
            },
            {
                label: "Volkswagen de México",
                valor: formatoMonedaCompleta(vwMexico.total),
                sub: `${porcentaje(vwMexico.total)} · ${formatoNumeroPartes(vwMexico.facturas)} facturas`,
                icon: Building2,
            },
            {
                label: "Autopart (AP)",
                valor: formatoMonedaCompleta(autopart.total),
                sub: `${porcentaje(autopart.total)} · ${formatoNumeroPartes(autopart.facturas)} facturas · ${formatoNumeroPartes(autopart.cantidad, 2)} pzs.`,
                icon: Wrench,
            },
        ],
        dimensiones: {
            agencias: (analisis.agencias || []).map((item) => ({
                name: item.type || "Sin agencia",
                valor: numeroPartes(item.total),
                facturas: numeroPartes(item.facturas),
            })),
            proveedores: (analisis.proveedores || []).map((item) => ({
                name: item.nombre || "Sin proveedor",
                valor: numeroPartes(item.total),
                facturas: numeroPartes(item.facturas),
            })).slice(0, 8),
        },
    };
}

async function cargarPartesVenta(filtros, periodo) {
    const agencia = await resolverAgenciaPartes(
        filtros.agencia,
        "venta",
        getVentaRefOpciones,
    );

    const parametros = {
        fecha_desde: periodo.fecha_desde,
        fecha_hasta: periodo.fecha_hasta,
        page: 1,
        page_size: 1,
        ...(agencia ? { agencia } : {}),
    };

    const respuesta = await getVentaRefFacturas(parametros);
    const metricas = respuesta?.metricas || {};
    let analisis = { lineas: [], clientes: [] };
    let errorAnalisis = "";

    if (!periodo.esAnual) {
        try {
            analisis = await getVentaRefAnalisis(parametros);
        } catch (error) {
            errorAnalisis = error?.message || "No fue posible cargar las gráficas de ventas.";
        }
    }

    return {
        tipo: "partes_venta",
        esAnual: periodo.esAnual,
        nota: periodo.esAnual
            ? "Las gráficas de ventas están limitadas a periodos mensuales de hasta 32 días. Selecciona un mes para consultarlas."
            : errorAnalisis,
        kpis: [
            {
                label: "Subtotal (sin IVA)",
                valor: formatoMonedaCompleta(metricas.subtotal_sin_iva),
                sub: "Importe base de refacciones",
                icon: BadgeDollarSign,
            },
            {
                label: "Total (con IVA)",
                valor: formatoMonedaCompleta(metricas.total_con_iva),
                sub: "Subtotal × 1.16",
                icon: BadgeDollarSign,
            },
            {
                label: "Costo de Venta",
                valor: formatoMonedaCompleta(metricas.costo_registrado),
                sub: "Costo registrado",
                icon: Receipt,
            },
            {
                label: "Utilidad Bruta",
                valor: formatoMonedaCompleta(metricas.utilidad_bruta),
                sub: "Venta neta menos costo",
                icon: HandCoins,
            },
            {
                label: "Margen Bruto",
                valor: `${formatoNumeroPartes(metricas.margen_utilidad, 2)}%`,
                sub: "Utilidad sobre venta neta",
                icon: Percent,
            },
        ],
        dimensiones: {
            lineas: (analisis.lineas || []).map((item) => ({
                name: item.nombre || "Sin línea",
                valor: numeroPartes(item.ventas),
                piezas: numeroPartes(item.piezas),
                items: numeroPartes(item.items),
                utilidad: numeroPartes(item.utilidad_bruta),
                margen: numeroPartes(item.margen_bruto),
            })),
            clientes: (analisis.clientes || []).map((item) => ({
                name: item.nombre || "Sin cliente",
                valor: numeroPartes(item.ventas),
                piezas: numeroPartes(item.piezas),
                items: numeroPartes(item.items),
                utilidad: numeroPartes(item.utilidad_bruta),
                margen: numeroPartes(item.margen_bruto),
            })),
        },
    };
}

/* =========================
   SERVICIO: NORMALIZACIÓN Y CONSULTAS
========================= */

const CACHE_OPCIONES_AGENCIAS_SERVICIO = new Map();

function formatoNumeroServicio(valor, decimales = 0) {
    return numeroPartes(valor).toLocaleString("es-MX", {
        minimumFractionDigits: decimales,
        maximumFractionDigits: decimales,
    });
}

function claveAgenciaServicio(valor) {
    return normalizarTexto(valor).replace(/^vw\s*/i, "").trim();
}

async function resolverAgenciaServicio(agencia, clave, cargarOpciones, campo = "agencias") {
    if (!agencia || claveAgenciaServicio(agencia).startsWith("todas")) return "";

    if (!CACHE_OPCIONES_AGENCIAS_SERVICIO.has(clave)) {
        const promesa = cargarOpciones()
            .then((respuesta) => Array.isArray(respuesta?.[campo]) ? respuesta[campo] : [])
            .catch((error) => {
                CACHE_OPCIONES_AGENCIAS_SERVICIO.delete(clave);
                console.warn(`No fue posible obtener las agencias de ${clave}:`, error);
                return [];
            });
        CACHE_OPCIONES_AGENCIAS_SERVICIO.set(clave, promesa);
    }

    const opciones = await CACHE_OPCIONES_AGENCIAS_SERVICIO.get(clave);
    const buscada = claveAgenciaServicio(agencia);
    const coincidencia = opciones.find((opcion) => claveAgenciaServicio(opcion) === buscada);
    if (coincidencia) return coincidencia;

    const agenciasConocidas = {
        cordoba: "Vw Cordoba",
        orizaba: "Vw Orizaba",
        "poza rica": "Vw Poza Rica",
        tuxpan: "Vw Tuxpan",
        tuxtepec: "Vw Tuxtepec",
    };
    return agenciasConocidas[buscada] || String(agencia).trim();
}

function agruparPorEtiqueta(items = [], campoEtiqueta, campoValor, nombreValor = "valor") {
    const mapa = new Map();
    items.forEach((item) => {
        const etiqueta = String(item?.[campoEtiqueta] ?? "").trim() || "Sin clasificación";
        mapa.set(etiqueta, (mapa.get(etiqueta) || 0) + numeroPartes(item?.[campoValor]));
    });
    return [...mapa.entries()]
        .map(([name, valor]) => ({ name, [nombreValor]: valor, valor }))
        .sort((a, b) => b.valor - a.valor);
}

async function cargarServicioPresupuestos(filtros, periodo) {
    const agencia = await resolverAgenciaServicio(
        filtros.agencia,
        "presupuestos",
        getOpcionesPresupuestos,
        "agencias",
    );
    const respuesta = await getPresupuestosDashboard({
        fecha_desde: periodo.fecha_desde,
        fecha_hasta: periodo.fecha_hasta,
        ...(agencia ? { agencia } : {}),
    });
    const totales = respuesta?.totales || {};
    const refacciones = respuesta?.refacciones || {};
    const graficas = respuesta?.graficas || {};

    return {
        tipo: "servicio_presupuestos",
        kpis: [
            { label: "Presupuestos", valor: formatoNumeroServicio(totales.presupuestos), sub: `${formatoNumeroServicio(totales.registros)} registros`, icon: FileText },
            { label: "Monto total", valor: formatoMonedaCompleta(totales.monto_total), sub: "Importe presupuestado", icon: BadgeDollarSign },
            { label: "Mano de obra", valor: formatoMonedaCompleta(totales.monto_mano_obra), sub: "Importe de servicios", icon: Wrench },
            { label: "Refacciones", valor: formatoMonedaCompleta(totales.monto_productos), sub: `${formatoNumeroServicio(refacciones.cantidad_refacciones, 2)} piezas`, icon: Package },
            { label: "Con refacciones", valor: formatoNumeroServicio(refacciones.presupuestos_con_refacciones), sub: `${formatoNumeroServicio(refacciones.lineas_refaccion)} líneas`, icon: Boxes },
        ],
        dimensiones: {
            estatus: (graficas.por_estatus || []).map((item) => ({ name: item.estatus || "Sin estatus", valor: numeroPartes(item.monto_total), cantidad: numeroPartes(item.presupuestos) })),
            agencias: (graficas.por_agencia || []).map((item) => ({ name: item.agencia || "Sin agencia", valor: numeroPartes(item.monto_total), cantidad: numeroPartes(item.presupuestos) })),
            asesores: (graficas.por_asesor || []).map((item) => ({ name: item.nm_funcionario || "Sin asesor", valor: numeroPartes(item.monto_total), cantidad: numeroPartes(item.presupuestos) })),
        },
    };
}

async function cargarServicioGota(filtros, periodo) {
    const agencia = await resolverAgenciaServicio(
        filtros.agencia,
        "gota",
        getGotaOpciones,
        "agencia",
    );
    const respuesta = await getGotaDashboard({
        fecha_desde: periodo.fecha_desde,
        fecha_hasta: periodo.fecha_hasta,
        ...(agencia ? { agencia } : {}),
    });
    const totales = respuesta?.totales || {};
    const graficas = respuesta?.graficas || {};

    return {
        tipo: "servicio_gota",
        kpis: [
            { label: "Órdenes en taller", valor: formatoNumeroServicio(totales.ordenes), sub: `${formatoNumeroServicio(totales.ordenes_unicas)} OS únicas`, icon: Wrench },
            { label: "Monto total", valor: formatoMonedaCompleta(totales.monto_total), sub: "Importe registrado", icon: BadgeDollarSign },
            { label: "Días promedio", valor: formatoNumeroServicio(totales.dias_promedio, 1), sub: "Permanencia en taller", icon: CalendarDays },
            { label: "Permanencia máxima", valor: `${formatoNumeroServicio(totales.dias_maximo)} días`, sub: "Mayor antigüedad registrada", icon: CalendarClock },
            { label: "Agencias", valor: formatoNumeroServicio(totales.agencias), sub: "Con órdenes en el periodo", icon: Building2 },
        ],
        dimensiones: {
            agencias: (graficas.por_agencia || []).map((item) => ({ name: item.agencia || "Sin agencia", valor: numeroPartes(item.monto_total), cantidad: numeroPartes(item.ordenes) })),
            tipos: (graficas.por_tipo || []).map((item) => ({ name: item.tp_os || "Sin tipo", valor: numeroPartes(item.ordenes) })),
            subtipos: (graficas.por_subtipo || []).map((item) => ({ name: item.subtipo_os || "Sin subtipo", valor: numeroPartes(item.ordenes) })),
            antiguedad: agruparPorEtiqueta(graficas.por_antiguedad || [], "rango", "ordenes"),
        },
    };
}

async function cargarServicioOrdenesFacturadas(filtros, periodo) {
    const agencia = await resolverAgenciaServicio(
        filtros.agencia,
        "ordenes_facturadas",
        getOrdenesFacturadasOpciones,
        "agencias",
    );
    // El endpoint calcula métricas y gráficas sobre todo el conjunto filtrado;
    // page_size=1 evita descargar registros que el tablero no necesita.
    const respuesta = await getOrdenesFacturadas({
        fecha_desde: periodo.fecha_desde,
        fecha_hasta: periodo.fecha_hasta,
        page: 1,
        page_size: 1,
        ...(agencia ? { agencia } : {}),
    });
    const metricas = respuesta?.metricas || {};
    const graficas = respuesta?.graficas || {};

    return {
        tipo: "servicio_ordenes_facturadas",
        kpis: [
            { label: "Órdenes facturadas", valor: formatoNumeroServicio(metricas.ordenes), sub: `${formatoNumeroServicio(metricas.requisiciones)} requisiciones · ${formatoNumeroServicio(metricas.partidas)} partidas`, icon: FileText },
            { label: "Refacciones", valor: formatoMonedaCompleta(metricas.valor_productos), sub: "Importe de productos", icon: Package },
            { label: "Mano de obra", valor: formatoMonedaCompleta(metricas.mano_obra), sub: "Importe facturado", icon: Wrench },
            { label: "Refacciones + MO", valor: formatoMonedaCompleta(metricas.refacciones_mano_obra), sub: "Importe combinado", icon: BadgeDollarSign },
            { label: "Descuentos", valor: formatoMonedaCompleta(metricas.descuentos), sub: "Descuentos registrados", icon: Percent },
        ],
        dimensiones: {
            agencias: (graficas.por_agencia || []).map((item) => ({ name: item.agencia || "Sin agencia", valor: numeroPartes(item.total), cantidad: numeroPartes(item.ordenes) })),
            tipos: (graficas.por_tipo_os || []).map((item) => ({ name: item.tipo || "Sin tipo", valor: numeroPartes(item.ordenes) })),
            situaciones: (graficas.por_situacion || []).map((item) => ({ name: item.situacion || "Sin situación", valor: numeroPartes(item.ordenes) })),
            garantias: (graficas.por_garantia || []).map((item) => ({ name: item.garantia || "Sin dato", valor: numeroPartes(item.ordenes) })),
        },
    };
}

/* =========================
   AUTOS USADOS: FUENTES Y AGREGACIONES
========================= */

function numeroUsados(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    const limpio = String(valor).replace(/[$,\s]/g, "");
    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : 0;
}

function agruparUsados(registros = [], obtenerEtiqueta, limite = 10) {
    const mapa = new Map();
    for (const registro of registros) {
        const bruto = obtenerEtiqueta(registro);
        const nombre = String(bruto ?? "").trim() || "Sin dato";
        mapa.set(nombre, (mapa.get(nombre) || 0) + 1);
    }
    return Array.from(mapa.entries())
        .map(([name, valor]) => ({ name, valor }))
        .sort((a, b) => b.valor - a.valor)
        .slice(0, limite);
}

function porcentajeUsados(valor, total) {
    return total > 0 ? Number(((valor / total) * 100).toFixed(1)) : 0;
}

async function cargarRegistrosAvaluos(filtros, periodo) {
    const agencia = filtros.agencia && !["Todas", "Todas las agencias"].includes(filtros.agencia)
        ? normalizaAgenciaGrupo(filtros.agencia)
        : "";

    return apiAvaluos.listAll({
        page_size: 100,
        desde: periodo.fecha_desde,
        hasta: periodo.fecha_hasta,
        ...(agencia ? { agencia } : {}),
    });
}

async function cargarUsadosAvaluos(filtros, periodo) {
    const registros = await cargarRegistrosAvaluos(filtros, periodo);
    const total = registros.length;
    const cerrados = registros.filter((item) => /cerrad|concluid|aceptad|finaliz/i.test(String(item?.etapa_proceso || ""))).length;
    const totalOferta = registros.reduce((suma, item) => suma + numeroUsados(item?.oferta_economica), 0);
    const totalEstimado = registros.reduce((suma, item) => suma + numeroUsados(item?.costo_estimado), 0);

    return {
        tipo: "usados_avaluos",
        kpis: [
            { label: "Avalúos registrados", valor: formatoNumeroPartes(total), sub: "Registros del periodo", icon: Car },
            { label: "Cerrados", valor: formatoNumeroPartes(cerrados), sub: `${porcentajeUsados(cerrados, total)}% del total`, icon: BadgeCheck },
            { label: "Oferta económica", valor: formatoMonedaCompleta(totalOferta), sub: "Suma de ofertas registradas", icon: BadgeDollarSign },
            { label: "Costo estimado", valor: formatoMonedaCompleta(totalEstimado), sub: "Suma de costos estimados", icon: WalletCards },
        ],
        dimensiones: {
            etapas: agruparUsados(registros, (item) => item?.etapa_proceso),
            agencias: agruparUsados(registros, (item) => item?.agencia),
            asesores: agruparUsados(registros, (item) => item?.asesor_ventas),
            marcas: agruparUsados(registros, (item) => item?.marca_auto),
            tiposToma: agruparUsados(registros, (item) => item?.tipo_toma),
        },
        resumen: { total, cerrados, totalOferta, totalEstimado },
    };
}

async function cargarUsadosValuaciones(filtros, periodo) {
    const registros = await cargarRegistrosAvaluos(filtros, periodo);
    const total = registros.length;
    const cerrados = registros.filter((item) => /cerrad|concluid|aceptad|finaliz/i.test(String(item?.etapa_proceso || ""))).length;
    const diasPeriodo = periodo.esAnual
        ? (new Date(Number(periodo.anio), 1, 29).getMonth() === 1 ? 366 : 365)
        : new Date(Number(periodo.anio), Number(periodo.mes) || 1, 0).getDate();
    const promedioDiario = diasPeriodo > 0 ? total / diasPeriodo : 0;

    return {
        tipo: "usados_valuaciones",
        kpis: [
            { label: "Valuaciones", valor: formatoNumeroPartes(total), sub: periodo.esAnual ? `Acumulado ${periodo.anio}` : `Periodo ${periodo.mes}/${periodo.anio}`, icon: FileText },
            { label: "Cerradas", valor: formatoNumeroPartes(cerrados), sub: `${porcentajeUsados(cerrados, total)}% de valuaciones`, icon: BadgeCheck },
            { label: "Promedio diario", valor: formatoNumeroPartes(promedioDiario, 1), sub: "Valuaciones por día calendario", icon: CalendarDays },
            { label: "No cerradas", valor: formatoNumeroPartes(Math.max(total - cerrados, 0)), sub: "Registros sin etapa de cierre", icon: CalendarClock },
        ],
        dimensiones: {
            asesores: agruparUsados(registros, (item) => item?.asesor_ventas),
            etapas: agruparUsados(registros, (item) => item?.etapa_proceso),
            tiposToma: agruparUsados(registros, (item) => item?.tipo_toma),
            marcas: agruparUsados(registros, (item) => item?.marca_auto),
        },
        resumen: { total, cerrados, promedioDiario },
    };
}

async function cargarUsadosInventario(filtros = {}) {
    const anio = Number(filtros.anio || new Date().getFullYear());
    const meses = Array.isArray(filtros.meses) ? filtros.meses : [];
    const anual = !meses.length || meses.includes("anual") || meses.length === 12;
    const mes = anual ? null : Number(meses[0]);

    const filtrosDisponibles = await consultarApiCompartidaTablero(
        "inventario_filtros",
        {},
        () => apiInventario.getFiltros()
    );
    const agencias = Array.isArray(filtrosDisponibles?.agencias)
        ? filtrosDisponibles.agencias
        : [];
    const agenciaSeleccionada = filtros.agencia
        && !["Todas", "Todas las agencias"].includes(filtros.agencia)
        ? filtros.agencia
        : "";
    const agenciaEncontrada = agenciaSeleccionada
        ? agencias.find((item) => coincideAgencia(
            item?.nombre || item?.agenciaNombre || item?.codigo,
            agenciaSeleccionada
        ))
        : null;

    // La pantalla original de Inventario de Usados usa multimarca=1,
    // condicion=U y aplica el periodo sobre DtFaturamento en el frontend.
    const paramsInventario = {
        multimarca: 1,
        condicion: "U",
        ...(agenciaEncontrada?.codigo ? { agencia: agenciaEncontrada.codigo } : {}),
    };
    const respuesta = await consultarApiCompartidaTablero(
        "inventario_usados",
        paramsInventario,
        () => apiInventario.getInventario(paramsInventario)
    );

    const obtenerPeriodoFechaInventario = (valor) => {
        if (!valor) return null;
        if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
            return { anio: valor.getFullYear(), mes: valor.getMonth() };
        }

        const texto = String(valor).trim();
        if (!texto) return null;

        // DtFaturamento suele venir como YYYY-MM-DD. Se interpreta sin UTC,
        // igual que la pantalla original, para no desplazar el mes.
        const iso = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (iso) {
            const mesFecha = Number(iso[2]);
            if (mesFecha >= 1 && mesFecha <= 12) {
                return { anio: Number(iso[1]), mes: mesFecha - 1 };
            }
            return null;
        }

        const fechaLatina = texto.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
        if (fechaLatina) {
            const mesFecha = Number(fechaLatina[2]);
            if (mesFecha >= 1 && mesFecha <= 12) {
                return { anio: Number(fechaLatina[3]), mes: mesFecha - 1 };
            }
            return null;
        }

        const fecha = new Date(texto);
        if (Number.isNaN(fecha.getTime())) return null;
        return { anio: fecha.getFullYear(), mes: fecha.getMonth() };
    };

    const vehiculosBase = (Array.isArray(respuesta) ? respuesta : []).filter((vehiculo) => {
        if (ESTATUS_EXCLUIDOS.includes(String(vehiculo?.StEstoque || "").trim())) return false;
        if (agenciaSeleccionada && !coincideAgencia(
            vehiculo?.agenciaNombre || vehiculo?.DN_Atual,
            agenciaSeleccionada
        )) return false;
        return true;
    });
    const vehiculos = vehiculosBase.filter((vehiculo) => {
        const periodo = obtenerPeriodoFechaInventario(vehiculo?.DtFaturamento);
        if (!periodo || periodo.anio !== anio) return false;
        if (mes !== null && periodo.mes !== mes - 1) return false;
        return true;
    });

    const diasValidos = vehiculos
        .map((item) => item?.diasEnStock)
        .filter((valor) => valor !== null && valor !== undefined && valor !== "")
        .map((valor) => Number(valor))
        .filter((dias) => Number.isFinite(dias) && dias >= 0);
    const promedioDias = diasValidos.length
        ? diasValidos.reduce((suma, dias) => suma + dias, 0) / diasValidos.length
        : 0;
    const fueraGracia = vehiculos.filter((item) => {
        const dias = Number(item?.diasEnStock);
        return Number.isFinite(dias) && dias > 30;
    }).length;
    const total = vehiculos.length;
    const costoTotal = vehiculos.reduce(
        (suma, item) => suma + numeroUsados(item?.VrNF_Compra),
        0
    );
    const familias = new Set(
        vehiculos
            .map((item) => String(item?.NmFamilia || "").trim())
            .filter(Boolean)
    );

    const agruparVehiculos = (items, obtenerClave, obtenerNombre) => {
        const mapa = new Map();
        for (const item of items) {
            const clave = String(obtenerClave(item) ?? "").trim();
            const nombre = String(obtenerNombre(item) ?? "").trim() || "Sin dato";
            const actual = mapa.get(clave) || { name: nombre, valor: 0 };
            actual.valor += 1;
            mapa.set(clave, actual);
        }
        return [...mapa.values()].sort((a, b) => b.valor - a.valor);
    };

    const agenciasPorVehiculo = agruparVehiculos(
        vehiculos,
        (item) => item?.DN_Atual,
        (item) => item?.agenciaNombre || item?.DN_Atual || "Sin agencia"
    );
    const estatusPorVehiculo = agruparVehiculos(
        vehiculos,
        (item) => item?.StEstoque,
        (item) => item?.estatusNombre || item?.StEstoque || "Sin estatus"
    );

    const modelosMapa = new Map();
    for (const item of vehiculos) {
        const marca = String(item?.NmMarca || "Sin marca").trim();
        const familia = String(item?.NmFamilia || "Sin familia").trim();
        const clave = `${marca}\u0000${familia}`;
        const actual = modelosMapa.get(clave) || { name: familia || marca, valor: 0, marca, familia };
        actual.valor += 1;
        modelosMapa.set(clave, actual);
    }
    const modelos = [...modelosMapa.values()]
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 13);

    const rangos = ["0-30", "31-60", "61-90", "91-120", "+120"];
    const conteosAntiguedad = Object.fromEntries(rangos.map((rango) => [rango, 0]));
    for (const item of vehiculos) {
        if (item?.diasEnStock === null || item?.diasEnStock === undefined || item?.diasEnStock === "") continue;
        const dias = Number(item.diasEnStock);
        if (!Number.isFinite(dias) || dias < 0) continue;
        const rango = dias <= 30 ? "0-30"
            : dias <= 60 ? "31-60"
                : dias <= 90 ? "61-90"
                    : dias <= 120 ? "91-120" : "+120";
        conteosAntiguedad[rango] += 1;
    }

    const origenes = agruparVehiculos(
        vehiculos,
        (item) => String(item?.TpNacImp || "").trim().toUpperCase(),
        (item) => {
            const tipo = String(item?.TpNacImp || "").trim().toUpperCase();
            return ({ N: "Nacional", I: "Importado" }[tipo] || tipo || "Sin dato");
        }
    );

    return {
        tipo: "usados_inventario",
        nota: `Inventario de usados filtrado por fecha de facturación (${anual ? `año ${anio}` : `${mes}/${anio}`}). La antigüedad se calcula al corte actual.`,
        kpis: [
            { label: "Unidades en stock", valor: formatoNumeroPartes(total), sub: "Vehículos usados disponibles en el periodo", icon: Car },
            { label: "Valor de inventario", valor: formatoMonedaCompleta(costoTotal), sub: "Suma de VrNF_Compra", icon: BadgeDollarSign },
            { label: "Antigüedad promedio", valor: `${formatoNumeroPartes(promedioDias, 1)} días`, sub: "Días en inventario", icon: CalendarClock },
            { label: "Más de 30 días", valor: formatoNumeroPartes(fueraGracia), sub: "Fuera del periodo de gracia", icon: AlertCircle },
            { label: "Familias / modelos", valor: formatoNumeroPartes(familias.size), sub: "Familias distintas en el periodo", icon: Package },
        ],
        dimensiones: {
            agencias: agenciasPorVehiculo,
            estatus: estatusPorVehiculo,
            modelos,
            antiguedad: rangos.map((rango) => ({
                name: rango,
                valor: conteosAntiguedad[rango],
                cantidad: conteosAntiguedad[rango],
                porcentaje: porcentajeUsados(conteosAntiguedad[rango], total),
            })),
            origen: origenes,
        },
        resumen: { total, costoTotal, promedioDias, fueraGracia, familias: familias.size },
    };
}

async function cargarUsadosVentas(agenciaLimpia) {
    let agenciaAPI = "";
    if (agenciaLimpia) {
        try {
            const opciones = await getVentasVNFilterOptions({ cond_uso: "U", column: "agencia" });
            const valores = Array.isArray(opciones?.values) ? opciones.values : [];
            agenciaAPI = valores.find((valor) => coincideAgencia(valor, agenciaLimpia)) || "";
        } catch (error) {
            console.warn("No fue posible resolver la agencia de Ventas de Usados:", error);
        }
        if (!agenciaAPI) agenciaAPI = agenciaLimpia;
    }

    // Ventas de Usados conserva el alcance histórico del módulo original.
    // No enviar fecha_desde ni fecha_hasta: el filtro global de periodo no aplica.
    const respuesta = await getVentasVNDashboard({
        cond_uso: "U",
        ...(agenciaAPI ? { agencia: agenciaAPI } : {}),
    });

    const totales = respuesta?.totales || {};
    const graficas = respuesta?.graficas || {};
    const unidades = numeroUsados(totales.unidades_vendidas);
    const ingresos = numeroUsados(totales.ingresos);
    const costo = numeroUsados(totales.costo);
    const utilidad = ingresos - costo;
    const margen = ingresos > 0 ? (utilidad / ingresos) * 100 : 0;

    return {
        tipo: "usados_ventas",
        nota: "Histórico completo: incluye todas las ventas emitidas (situación E), agrupadas por fecha de emisión. Los filtros globales de año y mes no aplican; el filtro de agencia sí aplica.",
        kpis: [
            { label: "Unidades vendidas", valor: formatoNumeroPartes(unidades), sub: `${formatoNumeroPartes(totales.ventas_digitales)} ventas digitales`, icon: Car },
            { label: "Ingresos", valor: formatoMonedaCompleta(ingresos), sub: "Ingresos de ventas emitidas", icon: BadgeDollarSign },
            { label: "Costo", valor: formatoMonedaCompleta(costo), sub: "Costo registrado", icon: WalletCards },
            { label: "Utilidad estimada", valor: formatoMonedaCompleta(utilidad), sub: "Ingresos menos costo", icon: TrendingUp, alert: utilidad < 0 },
            { label: "Margen", valor: `${formatoNumeroPartes(margen, 2)}%`, sub: "Utilidad sobre ingresos", icon: Percent },
        ],
        dimensiones: {
            anios: (() => {
                const acumulado = new Map();
                (graficas.por_mes || []).forEach((item) => {
                    const periodo = String(item.periodo || "");
                    const anioDetectado = periodo.match(/(?:19|20)\d{2}/)?.[0];
                    const anio = String(item.anio || anioDetectado || "Sin año");
                    const actual = acumulado.get(anio) || { name: anio, valor: 0, cantidad: 0 };
                    actual.valor += numeroUsados(item.ingresos);
                    actual.cantidad += numeroUsados(item.unidades_vendidas);
                    acumulado.set(anio, actual);
                });
                return Array.from(acumulado.values()).sort((a, b) => {
                    if (a.name === "Sin año") return 1;
                    if (b.name === "Sin año") return -1;
                    return Number(a.name) - Number(b.name);
                });
            })(),
            asesores: (graficas.por_asesor || []).map((item) => ({ name: item.asesor || "Sin asesor", valor: numeroUsados(item.unidades_vendidas) })).sort((a, b) => b.valor - a.valor).slice(0, 10),
            familias: (graficas.por_familia || []).map((item) => ({ name: item.familia || "Sin familia", valor: numeroUsados(item.unidades_vendidas) })).sort((a, b) => b.valor - a.valor).slice(0, 10),
            condicionesPago: (graficas.por_condicion_pago || []).map((item) => ({ name: item.condicion_pago || "Sin condición", valor: numeroUsados(item.unidades_vendidas) })).sort((a, b) => b.valor - a.valor).slice(0, 10),
        },
        resumen: { unidades, ingresos, costo, utilidad, margen, ventasDigitales: numeroUsados(totales.ventas_digitales) },
    };
}

/* =========================
   RETENCIÓN
========================= */

const AGENCIAS_RETENCION_TABLERO = ["VW Cordoba", "VW Orizaba"];

function construirFiltrosRetencionTablero(filtros = {}, sinVenta = false) {
    const meses = Array.isArray(filtros.meses) ? filtros.meses : [];
    const esAnual = meses.length === 0 || meses.includes("anual") || meses.length === 12;
    const mes = !esAnual ? Number(meses[0]) : null;
    const agenciaGlobal = String(filtros.agencia || "").trim();
    const esTodas = !agenciaGlobal || normalizarTexto(agenciaGlobal).includes("todas las agencias") || normalizarTexto(agenciaGlobal) === "todas";
    const agenciaNormalizada = esTodas ? "" : normalizaAgenciaGrupo(agenciaGlobal);
    const agenciaSoportada = !agenciaNormalizada || AGENCIAS_RETENCION_TABLERO.some(
        (agencia) => normalizarTexto(agencia) === normalizarTexto(agenciaNormalizada)
    );

    if (!agenciaSoportada) {
        return {
            noDisponible: true,
            agencia: agenciaGlobal,
            anio: filtros.anio || "",
            mes,
        };
    }

    const params = {
        ...(filtros.anio ? { anio: filtros.anio } : {}),
        ...(mes && Number.isInteger(mes) && mes >= 1 && mes <= 12 ? { mes } : {}),
        ...(!sinVenta ? { marca: "VOLKSWAGEN" } : {}),
        ...(esTodas
            ? { agencias_venta: AGENCIAS_RETENCION_TABLERO.join("|") }
            : { agencias_venta: agenciaNormalizada }),
        ...(sinVenta ? { sin_venta: true, omitir_primera_os: true } : {}),
    };

    return { params, esAnual };
}

function agruparRetencion(registros = [], obtenerEtiqueta, obtenerValor = null, limite = 10) {
    const mapa = new Map();
    for (const registro of registros) {
        const etiqueta = String(obtenerEtiqueta(registro) ?? "").trim() || "Sin dato";
        const actual = mapa.get(etiqueta) || { name: etiqueta, valor: 0 };
        actual.valor += obtenerValor ? numeroPartes(obtenerValor(registro)) : 1;
        mapa.set(etiqueta, actual);
    }
    return Array.from(mapa.values())
        .sort((a, b) => b.valor - a.valor || a.name.localeCompare(b.name, "es"))
        .slice(0, limite);
}

function agruparActividadMensualRetencion(registros = []) {
    const mapa = new Map();
    const nombresMes = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

    for (const registro of registros) {
        const fecha = String(registro?.fecha_ultima_os || "");
        const match = fecha.match(/^(\d{4})-(\d{2})/);
        if (!match) continue;
        const anio = Number(match[1]);
        const mes = Number(match[2]);
        if (mes < 1 || mes > 12) continue;
        const clave = `${anio}-${String(mes).padStart(2, "0")}`;
        const actual = mapa.get(clave) || {
            name: `${nombresMes[mes - 1]} ${anio}`,
            valor: 0,
            servicio: 0,
        };
        actual.valor += 1;
        actual.servicio += numeroPartes(registro?.total_ultimo_servicio_numero ?? registro?.total_ultimo_servicio);
        mapa.set(clave, actual);
    }

    return Array.from(mapa.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, item]) => item);
}

async function cargarRetencionTablero(filtros, sinVenta = false) {
    const configuracion = construirFiltrosRetencionTablero(filtros, sinVenta);
    const tipo = sinVenta ? "retencion_no_ventas" : "retencion_ventas";

    if (configuracion.noDisponible) {
        return {
            tipo,
            nota: "El módulo original de Retención contempla actualmente VW Córdoba y VW Orizaba. La agencia seleccionada no forma parte de esas fuentes.",
            kpis: [
                { label: "Vehículos", valor: "0", sub: "Sin cobertura para esta agencia", icon: Car },
                { label: "Activos / Retenidos", valor: "0", sub: "Sin registros", icon: BadgeCheck },
                { label: "Inactivos / En riesgo", valor: "0", sub: "Sin registros", icon: AlertCircle },
                { label: "Total servicio", valor: formatoMonedaCompleta(0), sub: "Sin registros", icon: WalletCards },
                { label: "Retorno", valor: "0.00%", sub: "Sin registros", icon: TrendingUp },
            ],
            dimensiones: { estados: [], segmentos: [], agencias: [], modelos: [], actividad: [] },
            resumen: { total: 0, activos: 0, inactivos: 0, totalServicio: 0, retorno: 0 },
        };
    }

    const filtrosAPI = configuracion.params;
    const [resumen, respuestaGraficas] = await Promise.all([
        apiRetencion.resumen(filtrosAPI),
        apiRetencion.list({
            ...filtrosAPI,
            solo_graficas: true,
            ...(sinVenta ? { omitir_primera_os: true } : {}),
            ordering: "-fecha_ultima_os",
        }),
    ]);

    const registros = extractArray(respuestaGraficas);
    const totalRespuesta = Number(respuestaGraficas?.count ?? registros.length);
    if (registros.length !== totalRespuesta) {
        throw new Error(`Retención devolvió ${formatoNumeroPartes(registros.length)} de ${formatoNumeroPartes(totalRespuesta)} registros; no se mostrarán gráficas parciales.`);
    }

    const total = Number(resumen?.total_vehiculos ?? registros.length);
    const activos = Number(sinVenta ? (resumen?.retenidos ?? resumen?.activos ?? 0) : (resumen?.activos ?? 0));
    const inactivos = Number(resumen?.inactivos ?? 0);
    const totalServicio = numeroPartes(resumen?.total_servicio);
    const retorno = Number(resumen?.retorno ?? (total > 0 ? activos / total * 100 : 0));
    const nombresEstados = sinVenta
        ? ["Retenido / Activo", "En riesgo / Semiactivo", "Desertor / Perdido"]
        : ["Activo", "Inactivo"];
    const estados = sinVenta
        ? [
            { name: nombresEstados[0], valor: Number(resumen?.retenidos ?? activos) },
            { name: nombresEstados[1], valor: Number(resumen?.en_riesgo ?? 0) },
            { name: nombresEstados[2], valor: Number(resumen?.desertores ?? 0) },
        ]
        : agruparRetencion(registros, (item) => item?.estado_actividad);
    const actividadMensual = agruparActividadMensualRetencion(registros);

    return {
        tipo,
        nota: sinVenta
            ? "Vehículos sin fecha de venta de VW Córdoba y VW Orizaba. Clasificación según meses calendario completos desde la última orden de servicio: hasta 12 meses retenido, 13 a 18 meses en riesgo y más de 18 meses desertor."
            : "Retención de vehículos vendidos. El periodo se determina por la fecha de la última orden de servicio; se consideran las agencias VW Córdoba y VW Orizaba.",
        kpis: [
            { label: "Vehículos", valor: formatoNumeroPartes(total), sub: sinVenta ? "Sin fecha de venta" : "Vehículos con venta registrada", icon: Car },
            { label: sinVenta ? "Retenidos" : "Activos", valor: formatoNumeroPartes(activos), sub: `${formatoNumeroPartes(retorno, 2)}% de la base`, icon: BadgeCheck },
            { label: sinVenta ? "En riesgo + desertores" : "Inactivos", valor: formatoNumeroPartes(inactivos), sub: sinVenta ? "13 meses o más sin servicio" : "Vehículos inactivos", icon: AlertCircle },
            { label: "Total servicio", valor: formatoMonedaCompleta(totalServicio), sub: "Último servicio acumulado", icon: WalletCards },
            { label: "Retorno", valor: `${formatoNumeroPartes(retorno, 2)}%`, sub: sinVenta ? "Retenidos sobre total" : "Activos sobre total", icon: TrendingUp },
        ],
        dimensiones: {
            estados,
            segmentos: agruparRetencion(registros, (item) => item?.segmento),
            agencias: agruparRetencion(registros, (item) => item?.agencia),
            modelos: agruparRetencion(registros, (item) => item?.modelo_nombre, null, 10),
            actividad: actividadMensual,
            actividadServicio: actividadMensual.map((item) => ({ name: item.name, valor: item.servicio })),
            // Para No Ventas se usan los conteos del endpoint resumen,
            // que aplica los mismos cortes de fecha del backend.
            categorias: estados,
        },
        resumen: { total, activos, inactivos, totalServicio, retorno },
    };
}



/* ============================================================================
   GESTIÓN DE CALIDAD — lógica integrada del servicio original de tableros
   ============================================================================ */
const obtenerDatosCalidadTablero = (() => {
    const AGENCIAS_CODIGO = {
        cordoba: "2923",
        orizaba: "2924",
        "poza rica": "2927",
        tuxpan: "2929",
        tuxtepec: "1905",
    };

    const AGENCIAS_NOMBRE = {
        "2923": "VW Córdoba",
        "2924": "VW Orizaba",
        "2927": "VW Poza Rica",
        "2929": "VW Tuxpan",
        "1905": "VW Tuxtepec",
    };

    const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

    function normalizarTexto(valor) {
        return String(valor ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
    }

    function numero(valor) {
        const n = Number(valor ?? 0);
        return Number.isFinite(n) ? n : 0;
    }

    function extraerLista(respuesta) {
        if (Array.isArray(respuesta)) return respuesta;
        if (Array.isArray(respuesta?.results)) return respuesta.results;
        if (Array.isArray(respuesta?.data)) return respuesta.data;
        if (Array.isArray(respuesta?.items)) return respuesta.items;
        return [];
    }

    function obtenerCodigoAgencia(agencia) {
        const nombre = normalizarTexto(agencia).replace(/^vw\s+/, "");
        if (!nombre || nombre.includes("todas")) return "";
        return AGENCIAS_CODIGO[nombre] || "";
    }

    function obtenerPeriodo(filtros = {}) {
        const anio = String(filtros.anio || new Date().getFullYear());
        const meses = Array.isArray(filtros.meses) ? filtros.meses : [];
        const anual = meses.length === 0 || meses.includes("anual") || meses.length === 12;
        const mes = anual ? null : Number(meses[0]);
        return { anio, mes, anual };
    }

    function partesFecha(valor) {
        if (!valor) return null;
        const texto = String(valor).trim();
        const coincidencia = texto.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
        if (coincidencia) {
            const anio = Number(coincidencia[1]);
            const mes = Number(coincidencia[2]);
            if (anio && mes >= 1 && mes <= 12) return { anio, mes };
        }
        const fecha = new Date(texto);
        if (Number.isNaN(fecha.getTime())) return null;
        return { anio: fecha.getFullYear(), mes: fecha.getMonth() + 1 };
    }

    function coincidePeriodo(item, periodo) {
        const fecha = partesFecha(
            item.periodo ||
            item.fecha_encuesta ||
            item.fecha_entrega ||
            item.fecha_servicio ||
            item.fecha_completo_encuesta ||
            item.creado
        );
        if (!fecha) return false;
        if (fecha.anio !== Number(periodo.anio)) return false;
        return periodo.anual || fecha.mes === periodo.mes;
    }

    function coincideAgencia(item, agenciaSeleccionada) {
        if (!agenciaSeleccionada || normalizarTexto(agenciaSeleccionada).includes("todas")) return true;
        const objetivo = normalizarTexto(agenciaSeleccionada).replace(/^vw\s+/, "");
        const codigo = String(item.codigo_concesionaria || "").trim();
        const nombre = normalizarTexto(
            AGENCIAS_NOMBRE[codigo] ||
            item.concesionaria ||
            item.agencia ||
            ""
        ).replace(/^vw\s+/, "");
        return Boolean(nombre && (nombre.includes(objetivo) || objetivo.includes(nombre)));
    }

    function normalizarEscalaCinco(valor) {
        const n = numero(valor);
        if (!n) return 0;
        return n > 5 ? (n / 10) * 5 : n;
    }

    function promedio(items, campo) {
        const valores = items.map(item => numero(item[campo])).filter(n => n > 0);
        return valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0;
    }

    function agrupar(items, obtenerClave, limite = 10) {
        const grupos = new Map();
        for (const item of items) {
            const nombre = String(obtenerClave(item) || "Sin dato").trim() || "Sin dato";
            if (!grupos.has(nombre)) grupos.set(nombre, { name: nombre, total: 0 });
            grupos.get(nombre).total += 1;
        }
        return [...grupos.values()].sort((a, b) => b.total - a.total).slice(0, limite);
    }

    function normalizarEncuestaJDPower(item, servicio = false) {
        const fecha = item.periodo || item.fecha_encuesta || item.fecha_entrega || item.fecha_servicio || item.fecha_completo_encuesta;
        const recomendacion = servicio
            ? numero(item.q3_recomendacion)
            : numero(item.p3_recomendacion_distribuidor);
        const q1 = numero(item.q1_satisfaccion_general);
        const satisfaccion = normalizarEscalaCinco(q1);
        const estatus = normalizarTexto(item.estatus);
        const completada =
            estatus.includes("complet") ||
            estatus.includes("respond") ||
            q1 > 0;

        const comentario = [
            item.q1_1_razones_calificacion,
            item.q3_comentarios_adicionales,
            item.q4_comentarios_servicio,
            item.p1_1_comentarios_auto,
        ].some(valor => String(valor || "").trim());

        const codigoAgencia = String(item.codigo_concesionaria || "").trim();
        return {
            ...item,
            _fecha: fecha,
            _satisfaccion: satisfaccion,
            _recomendacion: recomendacion,
            _producto: numero(item.p1_satisfaccion_producto),
            _completada: completada,
            _comentario: comentario,
            _asesor: String(item.asesor_nombre || item.id_asesor || "Sin identificar").trim(),
            // El código oficial identifica la sucursal; el campo concesionaria
            // puede traer la razón social común a más de una agencia.
            _agencia: String(AGENCIAS_NOMBRE[codigoAgencia] || item.concesionaria || "Sin concesionaria").trim(),
        };
    }

    function crearDatosJDPower(items, servicio = false) {
        const datos = items.map(item => normalizarEncuestaJDPower(item, servicio));
        const completadas = datos.filter(item => item._completada);
        const calificadas = completadas.filter(item => item._satisfaccion > 0);
        const recomendadas = completadas.filter(item => item._recomendacion > 0);

        const promotores = recomendadas.filter(item => item._recomendacion >= 9).length;
        const neutrales = recomendadas.filter(item => item._recomendacion >= 7 && item._recomendacion <= 8).length;
        const detractores = recomendadas.filter(item => item._recomendacion <= 6).length;
        const totalNps = promotores + neutrales + detractores;
        const nps = totalNps ? Math.round(((promotores - detractores) / totalNps) * 100) : 0;

        const distribucion = [1, 2, 3, 4, 5].map(estrellas => ({
            name: `${estrellas} estrella${estrellas === 1 ? "" : "s"}`,
            estrellas,
            total: calificadas.filter(item => Math.round(item._satisfaccion) === estrellas).length,
        }));

        const embudo = [
            { name: "Registros recibidos", total: datos.length },
            { name: "Tamaño de muestra", total: datos.length },
            { name: "Invitaciones enviadas", total: datos.filter(item => item.canal_envio && item.canal_envio !== "Sin canal").length || datos.length },
            { name: "Encuestas completadas", total: completadas.length },
        ];

        const porMesMap = new Map();
        for (const item of datos) {
            const fecha = partesFecha(item._fecha);
            if (!fecha) continue;
            const key = `${fecha.anio}-${String(fecha.mes).padStart(2, "0")}`;
            if (!porMesMap.has(key)) porMesMap.set(key, { key, name: `${MESES[fecha.mes - 1]} ${fecha.anio}`, encuestas: 0, satisfaccionTotal: 0, satisfaccionCount: 0 });
            const grupo = porMesMap.get(key);
            grupo.encuestas++;
            if (item._satisfaccion > 0) {
                grupo.satisfaccionTotal += item._satisfaccion;
                grupo.satisfaccionCount++;
            }
        }
        const porMes = [...porMesMap.values()]
            .map(item => ({ ...item, satisfaccion: item.satisfaccionCount ? item.satisfaccionTotal / item.satisfaccionCount : 0 }))
            .sort((a, b) => a.key.localeCompare(b.key));

        const porAsesor = agrupar(datos, item => item._asesor, 10).map(grupo => {
            const registros = datos.filter(item => item._asesor === grupo.name);
            return { ...grupo, satisfaccion: promedio(registros, "_satisfaccion") };
        });

        const porAgencia = agrupar(datos, item => item._agencia, 10).map(grupo => {
            const registros = datos.filter(item => item._agencia === grupo.name);
            return { ...grupo, satisfaccion: promedio(registros, "_satisfaccion") };
        });

        const dimensionesCampos = servicio
            ? [
                ["Calidad del servicio", "q2_1_calidad_servicio"],
                ["Cita de servicio", "q2_2_cita_servicio"],
                ["Atención y valoración", "q2_3_atendido_valorado"],
                ["Explicación e información", "q2_4_explicacion_info"],
                ["Entrega", "q2_5_entrega"],
                ["Instalaciones", "q2_6_instalaciones_amenidades"],
                ["Producto", "p1_satisfaccion_producto"],
                ["Recomendación", "q3_recomendacion"],
            ]
            : [
                ["Proceso de entrega", "qr_2_1_proceso_entrega"],
                ["Atención personal", "qr_2_2_atencion_personal"],
                ["Instalaciones", "qr_2_3_instalaciones"],
                ["Documentación", "qr_2_4_documentacion"],
                ["Negociación", "qr_2_5_negociacion"],
                ["Producto", "p1_satisfaccion_producto"],
                ["Recomendación", "p3_recomendacion_distribuidor"],
            ];

        const dimensiones = dimensionesCampos.map(([name, campo]) => ({
            name,
            promedio: promedio(completadas, campo),
        }));

        return {
            tipo: "jdpower",
            modalidad: servicio ? "servicio" : "ventas",
            resumen: {
                total: datos.length,
                completadas: completadas.length,
                tasaRespuesta: datos.length ? (completadas.length / datos.length) * 100 : 0,
                satisfaccion: calificadas.length ? calificadas.reduce((s, item) => s + item._satisfaccion, 0) / calificadas.length : 0,
                recomendacion: recomendadas.length ? recomendadas.reduce((s, item) => s + item._recomendacion, 0) / recomendadas.length : 0,
                producto: promedio(completadas, "_producto"),
                comentarios: datos.filter(item => item._comentario).length,
                promotores,
                neutrales,
                detractores,
                nps,
                alertas: completadas.filter(item => item._satisfaccion > 0 && (item._satisfaccion <= 3 || (item._recomendacion > 0 && item._recomendacion <= 6))).length,
            },
            distribucion,
            embudo,
            porMes,
            porAsesor,
            porAgencia,
            dimensiones,
        };
    }

    async function cargarJDPower(servicio, filtros) {
        const periodo = obtenerPeriodo(filtros);
        const codigo = obtenerCodigoAgencia(filtros.agencia);
        const params = {
            anio: periodo.anio,
            mes: periodo.anual ? "Todos" : String(periodo.mes),
            codigo_concesionaria: codigo || "Todas",
            ordering: "-periodo",
            limit: 10000,
        };

        const respuesta = servicio
            ? await obtenerEncuestasJDPowerServicio(params)
            : await obtenerEncuestasJDPower(params);

        const lista = extraerLista(respuesta)
            .filter(item => coincidePeriodo(item, periodo))
            .filter(item => coincideAgencia(item, filtros.agencia));

        return crearDatosJDPower(lista, servicio);
    }

    async function cargarInvitaciones(servicio, filtros) {
        const codigo = obtenerCodigoAgencia(filtros.agencia);
        const params = codigo ? { codigo_concesionaria: codigo } : {};
        const respuesta = servicio
            ? await http(`/jdpower/api/invitaciones-servicio/resumen/${buildQuery(params)}`)
            : await obtenerResumenInvitacionesJDPower(params);

        return {
            tipo: "invitaciones_jdpower",
            modalidad: servicio ? "servicio" : "ventas",
            resumen: respuesta || {},
            nota: "Ventana operativa de invitaciones pendientes de 0 a 15 días. El periodo global no aplica a este indicador.",
        };
    }

    function mapearEncuestaNoConformidad(item, fuente) {
        const fechaBase =
            item.periodo ||
            item.fecha_encuesta ||
            item.fecha_entrega ||
            item.fecha_servicio ||
            item.creado ||
            "";
        const fecha = partesFecha(fechaBase);
        const interna = fuente === "Enc. Servicio" || fuente === "Enc. Entrega";
        const preguntas = fuente === "Enc. Entrega"
            ? ["atencion_asesor", "seguimiento_asesor", "tiempo_entrega_unidad", "experiencia_recepcion"]
            : fuente === "Enc. Servicio"
                ? ["satisfaccion_atencion_asesor", "percepcion_calidad_precio", "satisfaccion_servicio_ryr"]
                : [];

        const calificacionesInternas = preguntas
            .map(campo => numero(item[campo]))
            .filter(valor => valor > 0);

        const candidatos = [
            "q1_satisfaccion_general",
            "satisfaccion_general",
            "calificacion_general",
            "calificacion",
            "satisfaccion",
            "rating",
            "estrellas",
            "score",
        ];

        let satisfaccionRaw = 0;
        if (interna) {
            satisfaccionRaw = calificacionesInternas.length
                ? calificacionesInternas.reduce((a, b) => a + b, 0) / calificacionesInternas.length
                : 0;
        } else {
            for (const campo of candidatos) {
                const valor = numero(item[campo]);
                if (valor > 0) {
                    satisfaccionRaw = valor;
                    break;
                }
            }
            if (!satisfaccionRaw) {
                const campo = Object.keys(item).find(key => /satisfac/i.test(key) && numero(item[key]) > 0 && numero(item[key]) <= 10);
                if (campo) satisfaccionRaw = numero(item[campo]);
            }
        }

        const satisfaccion = normalizarEscalaCinco(satisfaccionRaw);
        const severidad = interna
            ? (calificacionesInternas.length ? Math.min(...calificacionesInternas) : 0)
            : Math.round(satisfaccion);

        const codigo = String(item.codigo_concesionaria || "").trim();
        return {
            fuente,
            fecha,
            anio: fecha?.anio || 0,
            mes: fecha?.mes || 0,
            severidad,
            satisfaccion,
            codigo_concesionaria: codigo,
            concesionaria: String(AGENCIAS_NOMBRE[codigo] || item.concesionaria || item.agencia || "Sin concesionaria"),
            asesor: String(item.id_asesor || item.asesor_atendio || item.asesor || "Sin asesor").trim(),
            modelo: String(item.modelo || "Sin modelo").trim(),
            comentario: String(
                item.comentario ||
                item.q4_comentarios_servicio ||
                item.q3_comentarios_adicionales ||
                item.q1_1_razones_calificacion ||
                item.p1_1_comentarios_auto ||
                item.comentarios ||
                item.motivo ||
                ""
            ).trim(),
        };
    }

    function agruparSeveridad(items, obtenerClave, limite = 10) {
        const grupos = new Map();
        for (const item of items) {
            const name = String(obtenerClave(item) || "Sin dato").trim() || "Sin dato";
            if (!grupos.has(name)) {
                grupos.set(name, { name, total: 0, rating1: 0, rating2: 0, rating3: 0, rating4: 0 });
            }
            const grupo = grupos.get(name);
            grupo.total++;
            if (item.severidad >= 1 && item.severidad <= 4) grupo[`rating${item.severidad}`]++;
        }
        return [...grupos.values()].sort((a, b) => b.total - a.total).slice(0, limite);
    }

    async function cargarNoConformidades(filtros) {
        const periodo = obtenerPeriodo(filtros);
        const codigo = obtenerCodigoAgencia(filtros.agencia);
        const params = {
            anio: periodo.anio,
            mes: periodo.anual ? "Todos" : String(periodo.mes),
            limit: 10000,
            ordering: "-periodo",
            codigo_concesionaria: codigo || "Todas",
        };

        const fuentes = [
            ["JD Power Ventas", () => obtenerEncuestasJDPower(params)],
            ["JD Power Servicio", () => obtenerEncuestasJDPowerServicio(params)],
            ["Enc. Servicio", () => apiServicio.list()],
            ["Enc. Entrega", () => apiEncuestas.list()],
        ];

        const resultados = await Promise.allSettled(fuentes.map(([, cargar]) => cargar()));
        const errores = [];
        const registros = [];

        resultados.forEach((resultado, indice) => {
            if (resultado.status === "rejected") {
                errores.push(fuentes[indice][0]);
                return;
            }
            const fuente = fuentes[indice][0];
            registros.push(...extraerLista(resultado.value).map(item => mapearEncuestaNoConformidad(item, fuente)));
        });

        if (!registros.length && errores.length === fuentes.length) {
            throw new Error(`No fue posible consultar las fuentes de Calidad: ${errores.join(", ")}.`);
        }

        const datos = registros
            .filter(item => item.severidad >= 1 && item.severidad <= 4)
            .filter(item => item.anio === Number(periodo.anio) && (periodo.anual || item.mes === periodo.mes))
            .filter(item => coincideAgencia(item, filtros.agencia));

        const total = datos.length;
        const critico = datos.filter(item => item.severidad === 1).length;
        const grave = datos.filter(item => item.severidad === 2).length;
        const leve = datos.filter(item => item.severidad === 3).length;
        const aceptable = datos.filter(item => item.severidad === 4).length;
        const conComentario = datos.filter(item => item.comentario).length;

        const porMesMap = new Map();
        for (const item of datos) {
            const key = `${item.anio}-${String(item.mes).padStart(2, "0")}`;
            if (!porMesMap.has(key)) porMesMap.set(key, { key, name: `${MESES[item.mes - 1]} ${item.anio}`, total: 0, rating1: 0, rating2: 0, rating3: 0, rating4: 0 });
            const grupo = porMesMap.get(key);
            grupo.total++;
            grupo[`rating${item.severidad}`]++;
        }

        return {
            tipo: "no_conformidades",
            resumen: { total, critico, grave, leve, aceptable, conComentario },
            porFuente: agruparSeveridad(datos, item => item.fuente, 10),
            porAgencia: agruparSeveridad(datos, item => item.concesionaria || AGENCIAS_NOMBRE[item.codigo_concesionaria] || item.codigo_concesionaria, 10),
            porAsesor: agruparSeveridad(datos, item => item.asesor, 10),
            porModelo: agruparSeveridad(datos, item => item.modelo, 10),
            porMes: [...porMesMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
            erroresFuentes: errores,
        };
    }

    async function obtenerDatosCalidadTableroInterno(submoduloId, filtros = {}) {
        switch (submoduloId) {
            case "calidad_jdpower_ventas":
                return cargarJDPower(false, filtros);
            case "calidad_jdpower_servicio":
                return cargarJDPower(true, filtros);
            case "calidad_invitaciones_ventas":
                return cargarInvitaciones(false, filtros);
            case "calidad_invitaciones_servicio":
                return cargarInvitaciones(true, filtros);
            case "calidad_no_conformidades":
                return cargarNoConformidades(filtros);
            default:
                throw new Error("Submódulo de Gestión de Calidad no reconocido.");
        }
    }
    return obtenerDatosCalidadTableroInterno;
})();


/* ============================================================================
   POSTVENTA / SAFETY CULTURE — lógica integrada del servicio original
   ============================================================================ */
const obtenerDatosSafetyCultureTablero = (() => {
    function normalizarTexto(valor) {
        return String(valor ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
    }

    function extraerLista(respuesta) {
        if (Array.isArray(respuesta)) return respuesta;
        if (Array.isArray(respuesta?.results)) return respuesta.results;
        if (Array.isArray(respuesta?.data)) return respuesta.data;
        return [];
    }

    function fechaMexico(valor) {
        if (!valor) return "";
        const texto = String(valor).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;

        const fecha = new Date(texto);
        if (Number.isNaN(fecha.getTime())) return "";
        const partes = new Intl.DateTimeFormat("en-CA", {
            timeZone: "America/Mexico_City",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).formatToParts(fecha);
        const valores = {};
        for (const parte of partes) if (parte.type !== "literal") valores[parte.type] = parte.value;
        return `${valores.year}-${valores.month}-${valores.day}`;
    }

    function obtenerFechaReporte(reporte) {
        return fechaMexico(reporte?.fecha_reporte || reporte?.creado);
    }

    function obtenerChecklist(reporte) {
        return Array.isArray(reporte?.checklist) ? reporte.checklist : [];
    }

    function obtenerAdjuntos(reporte) {
        return Array.isArray(reporte?.adjuntos) ? reporte.adjuntos : [];
    }

    function resumenReporte(reporte) {
        const checklist = obtenerChecklist(reporte);
        const adjuntos = obtenerAdjuntos(reporte);
        const puntosSi = checklist.filter(item => normalizarTexto(item?.estado) === "si").length;
        const puntosNo = checklist.filter(item => normalizarTexto(item?.estado) === "no").length;
        const puntosNa = checklist.filter(item => ["na", "n/a"].includes(normalizarTexto(item?.estado))).length;
        const pendientes = checklist.filter(item => !String(item?.estado ?? "").trim()).length;
        const evaluables = puntosSi + puntosNo;
        return {
            puntosSi,
            puntosNo,
            puntosNa,
            pendientes,
            evaluables,
            evidencias: adjuntos.length,
            cumplimiento: evaluables ? (puntosSi / evaluables) * 100 : 0,
            tieneHallazgos: puntosNo > 0,
        };
    }

    function coincidePeriodo(fecha, anio, mes) {
        if (!fecha) return false;
        const [year, month] = fecha.split("-").map(Number);
        return year === Number(anio) && (!mes || month === Number(mes));
    }

    function coincideAgencia(valor, seleccionada) {
        if (!seleccionada || normalizarTexto(seleccionada).includes("todas")) return true;
        const agencia = normalizarTexto(valor).replace(/^vw\s+/, "");
        const objetivo = normalizarTexto(seleccionada).replace(/^vw\s+/, "");
        return Boolean(agencia && (agencia.includes(objetivo) || objetivo.includes(agencia)));
    }

    function agruparOperativo(reportes, clave) {
        const grupos = new Map();
        for (const reporte of reportes) {
            const nombre = String(clave(reporte) || "Sin dato").trim() || "Sin dato";
            if (!grupos.has(nombre)) {
                grupos.set(nombre, {
                    nombre,
                    reportes: 0,
                    reportesConHallazgos: 0,
                    desviaciones: 0,
                    puntosSi: 0,
                    evaluables: 0,
                });
            }
            const grupo = grupos.get(nombre);
            const resumen = resumenReporte(reporte);
            grupo.reportes++;
            grupo.desviaciones += resumen.puntosNo;
            grupo.puntosSi += resumen.puntosSi;
            grupo.evaluables += resumen.evaluables;
            if (resumen.tieneHallazgos) grupo.reportesConHallazgos++;
        }
        return [...grupos.values()]
            .map(item => ({
                ...item,
                cumplimiento: item.evaluables ? (item.puntosSi / item.evaluables) * 100 : 0,
            }))
            .sort((a, b) => b.desviaciones - a.desviaciones || b.reportes - a.reportes)
            .slice(0, 12);
    }

    async function obtenerDatosSafetyCultureTableroInterno(filtros = {}) {
        const respuesta = await apiSafety.list();
        const periodoAnio = String(filtros.anio || new Date().getFullYear());
        const meses = Array.isArray(filtros.meses) ? filtros.meses : [];
        const anual = meses.length === 0 || meses.includes("anual") || meses.length === 12;
        const mes = anual ? null : Number(meses[0]);

        const reportes = extraerLista(respuesta).filter(reporte => {
            const fecha = obtenerFechaReporte(reporte);
            return coincidePeriodo(fecha, periodoAnio, mes) &&
                coincideAgencia(reporte?.agencia, filtros.agencia);
        });

        let puntosSi = 0;
        let puntosNo = 0;
        let puntosNa = 0;
        let pendientes = 0;
        let totalEvidencias = 0;
        let reportesConHallazgos = 0;
        let reportesConEvidencia = 0;

        const desviacionesMap = new Map();
        const periodosMap = new Map();

        for (const reporte of reportes) {
            const resumen = resumenReporte(reporte);
            puntosSi += resumen.puntosSi;
            puntosNo += resumen.puntosNo;
            puntosNa += resumen.puntosNa;
            pendientes += resumen.pendientes;
            totalEvidencias += resumen.evidencias;
            if (resumen.tieneHallazgos) reportesConHallazgos++;
            if (resumen.evidencias > 0) reportesConEvidencia++;

            const fecha = obtenerFechaReporte(reporte);
            const periodo = fecha ? fecha.slice(0, 7) : "";
            if (periodo) {
                if (!periodosMap.has(periodo)) {
                    periodosMap.set(periodo, {
                        periodo,
                        reportes: 0,
                        desviaciones: 0,
                        puntosSi: 0,
                        puntosNo: 0,
                        evaluables: 0,
                    });
                }
                const grupo = periodosMap.get(periodo);
                grupo.reportes++;
                grupo.desviaciones += resumen.puntosNo;
                grupo.puntosSi += resumen.puntosSi;
                grupo.puntosNo += resumen.puntosNo;
                grupo.evaluables += resumen.evaluables;
            }

            const tecnico = String(reporte?.tecnico_reparo || "Sin técnico").trim() || "Sin técnico";
            for (const punto of obtenerChecklist(reporte)) {
                if (normalizarTexto(punto?.estado) !== "no") continue;
                const nombre = String(punto?.titulo || "Punto sin título").trim() || "Punto sin título";
                if (!desviacionesMap.has(nombre)) {
                    desviacionesMap.set(nombre, { nombre, cantidad: 0, reportesSet: new Set(), tecnicosSet: new Set() });
                }
                const item = desviacionesMap.get(nombre);
                item.cantidad++;
                item.reportesSet.add(reporte.id_reporte);
                item.tecnicosSet.add(tecnico);
            }
        }

        const principalesDesviaciones = [...desviacionesMap.values()]
            .map(item => ({
                nombre: item.nombre,
                cantidad: item.cantidad,
                reportes: item.reportesSet.size,
                tecnicos: item.tecnicosSet.size,
            }))
            .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, "es"))
            .slice(0, 12);

        const periodos = [...periodosMap.values()]
            .map(item => ({
                ...item,
                cumplimiento: item.evaluables ? (item.puntosSi / item.evaluables) * 100 : 0,
            }))
            .sort((a, b) => a.periodo.localeCompare(b.periodo))
            .slice(-12);

        let acumulado = 0;
        const pareto = principalesDesviaciones.slice(0, 10).map(item => {
            acumulado += item.cantidad;
            return {
                ...item,
                acumulado: puntosNo > 0 ? (acumulado / puntosNo) * 100 : 0,
            };
        });

        const evaluables = puntosSi + puntosNo;
        const totalReportes = reportes.length;

        return {
            tipo: "safety_culture",
            resumen: {
                totalReportes,
                reportesConHallazgos,
                totalDesviaciones: puntosNo,
                totalEvidencias,
                cumplimiento: evaluables ? (puntosSi / evaluables) * 100 : 0,
                puntosSi,
                puntosNo,
                puntosNa,
                pendientes,
                reportesConEvidencia,
                promedioDesviaciones: totalReportes ? puntosNo / totalReportes : 0,
                promedioEvidencias: totalReportes ? totalEvidencias / totalReportes : 0,
                pctReportesHallazgos: totalReportes ? (reportesConHallazgos / totalReportes) * 100 : 0,
            },
            principalesDesviaciones,
            pareto,
            periodos,
            agencias: agruparOperativo(reportes, item => item?.agencia || "Sin agencia"),
            tecnicos: agruparOperativo(reportes, item => item?.tecnico_reparo || "Sin técnico"),
            validadores: agruparOperativo(reportes, item => item?.valido_control_calidad || "Sin validador"),
        };
    }
    return obtenerDatosSafetyCultureTableroInterno;
})();

async function cargarInicioTablero(submoduloId, filtros = {}) {
    const fechaActual = new Date();
    const anio = Number(filtros.anio || fechaActual.getFullYear());
    const meses = Array.isArray(filtros.meses) ? filtros.meses : [];
    const anual = !meses.length || meses.includes("anual") || meses.length === 12;
    const mes = anual ? null : Number(meses[0]);

    const desde = new Date(anio, anual ? 0 : mes - 1, 1, 0, 0, 0, 0);
    let hasta = anual
        ? new Date(anio, 11, 31, 23, 59, 59, 999)
        : new Date(anio, mes, 0, 23, 59, 59, 999);

    // Replica el rango del Inicio original: el periodo vigente llega hasta hoy.
    if (anio === fechaActual.getFullYear() && (anual || mes === fechaActual.getMonth() + 1)) {
        hasta = new Date(
            fechaActual.getFullYear(),
            fechaActual.getMonth(),
            fechaActual.getDate(),
            23, 59, 59, 999
        );
    }

    const normalizaAgenciaInicio = (value) => String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/^VW\s+/i, "")
        .toLowerCase()
        .trim();
    let agenciaFiltro = normalizaAgenciaInicio(filtros.agencia);
    if (agenciaFiltro.includes("todas")) agenciaFiltro = "";

    const tipoVista = submoduloId === "inicio_agencias"
        ? "digital"
        : submoduloId === "inicio_estados"
            ? "piso"
            : "resumen";

    const claveCacheInicio = JSON.stringify({
        submodulo: submoduloId,
        anio,
        meses: anual ? ["anual"] : [String(mes).padStart(2, "0")],
        agencia: agenciaFiltro,
    });
    const forzarActualizacion = filtros.forzarActualizacion === true;
    const cacheInicio = CACHE_INICIO_TABLERO.get(claveCacheInicio);
    if (!forzarActualizacion && cacheInicio && Date.now() - cacheInicio.guardadoEn <= TTL_CACHE_INICIO_TABLERO) {
        return cacheInicio.datos;
    }
    if (forzarActualizacion) CACHE_INICIO_TABLERO.delete(claveCacheInicio);

    // Cada submódulo carga solamente las fuentes que necesita:
    // Resumen: operación + satisfacción/casos; Digitales: prospectos/citas;
    // Piso: citas/tráfico/pruebas/entregas. Las fuentes se cachean entre submódulos.
    const paramsProspectos = { todos: 1, ligero: 1, page_size: 1000 };
    const paramsPaginados = { page_size: 1000 };
    const definicionesFuentes = {
        prospectos: {
            params: paramsProspectos,
            loader: () => api.digitalesListProspectos(paramsProspectos),
        },
        citas: {
            params: paramsPaginados,
            loader: () => apiCitas.list(paramsPaginados),
        },
        traficoPiso: {
            fuente: "trafico_piso",
            params: paramsPaginados,
            loader: () => apiTraficoPiso.list(paramsPaginados),
        },
        pruebas: {
            params: paramsPaginados,
            loader: () => apiPruebaManejo.list(paramsPaginados),
        },
        entregas: {
            params: paramsPaginados,
            loader: () => apiEntregas.list(paramsPaginados),
        },
        encuestas: {
            params: {},
            loader: () => apiEncuestas.list(),
        },
        casos: {
            params: {},
            loader: () => apiConformidad.listCasos(),
        },
    };
    const fuentesPorVista = {
        resumen: ["prospectos", "citas", "traficoPiso", "pruebas", "entregas", "encuestas", "casos"],
        digital: ["prospectos", "citas"],
        piso: ["citas", "traficoPiso", "pruebas", "entregas"],
    };

    const cargarCompletoInicio = async (nombreFuente) => {
        const definicion = definicionesFuentes[nombreFuente];
        const params = definicion.params || {};
        const fuente = definicion.fuente || nombreFuente;
        const claveFuente = `${fuente}:${JSON.stringify(params)}`;

        const cacheFuente = CACHE_FUENTES_INICIO_TABLERO.get(claveFuente);
        if (!forzarActualizacion && cacheFuente && Date.now() - cacheFuente.guardadoEn <= TTL_CACHE_FUENTES_INICIO_TABLERO) {
            return cacheFuente.datos;
        }
        if (forzarActualizacion) {
            CACHE_FUENTES_INICIO_TABLERO.delete(claveFuente);
            PETICIONES_FUENTES_INICIO_TABLERO.delete(claveFuente);
        } else if (PETICIONES_FUENTES_INICIO_TABLERO.has(claveFuente)) {
            return PETICIONES_FUENTES_INICIO_TABLERO.get(claveFuente);
        }

        const solicitud = (async () => {
            try {
                const primero = await consultarApiCompartidaTablero(
                    fuente,
                    params,
                    definicion.loader
                );
                if (Array.isArray(primero)) return primero;

                const acumulado = [...extractArray(primero)];
                let next = primero?.next ?? primero?.data?.next ?? null;
                const visitados = new Set();

                while (next && !visitados.has(String(next)) && visitados.size < 100) {
                    const siguienteOriginal = String(next);
                    const url = siguienteOriginal.replace(/^https?:\/\/[^/]+/i, "");
                    visitados.add(siguienteOriginal);
                    const pagina = await consultarApiCompartidaTablero(
                        `${fuente}:pagina:${siguienteOriginal}`,
                        {},
                        () => http(url)
                    );
                    acumulado.push(...extractArray(pagina));
                    next = pagina?.next ?? pagina?.data?.next ?? null;
                }

                return acumulado;
            } catch (error) {
                console.warn(`No se pudo cargar una fuente de Inicio (${nombreFuente}):`, error);
                return [];
            }
        })();

        PETICIONES_FUENTES_INICIO_TABLERO.set(claveFuente, solicitud);
        try {
            const datos = await solicitud;
            CACHE_FUENTES_INICIO_TABLERO.set(claveFuente, {
                datos,
                guardadoEn: Date.now(),
            });
            while (CACHE_FUENTES_INICIO_TABLERO.size > 40) {
                CACHE_FUENTES_INICIO_TABLERO.delete(CACHE_FUENTES_INICIO_TABLERO.keys().next().value);
            }
            return datos;
        } finally {
            if (PETICIONES_FUENTES_INICIO_TABLERO.get(claveFuente) === solicitud) {
                PETICIONES_FUENTES_INICIO_TABLERO.delete(claveFuente);
            }
        }
    };

    const fuentesSolicitadas = fuentesPorVista[tipoVista];
    const resultadosFuentes = await Promise.all(
        fuentesSolicitadas.map(nombre => cargarCompletoInicio(nombre))
    );
    const fuentes = Object.fromEntries(
        fuentesSolicitadas.map((nombre, index) => [nombre, resultadosFuentes[index]])
    );

    const camposFecha = {
        prospectos: ["creado", "primer_contacto_at", "ultimo_contacto_at", "actualizado"],
        citas: ["fecha_hora_cita", "creado_en", "fecha"],
        traficoPiso: ["fecha_hora_cita", "creado_en", "fecha"],
        pruebas: ["fecha_hora_cita", "creado_en", "fecha"],
        entregas: ["fecha_hora_entrega", "creado_en", "fecha"],
        encuestas: ["creado", "created_at", "creado_en", "fecha"],
        casos: ["fecha_reclamacion", "fecha_atencion", "creado_en", "creado", "fecha"],
    };
    const camposAgencia = {
        prospectos: ["agencia", "sucursal", "dealer"],
        citas: ["agencia", "sucursal", "dealer"],
        traficoPiso: ["agencia", "sucursal", "dealer"],
        pruebas: ["agencia", "sucursal", "dealer"],
        entregas: ["agencia", "sucursal", "dealer"],
        encuestas: ["agencia", "sucursal", "dealer"],
        casos: ["agencia", "sucursal", "dealer", "distribuidor"],
    };

    const fechaDeInicio = (item, modulo) => {
        for (const key of camposFecha[modulo] || []) {
            if (!item?.[key]) continue;
            const fecha = new Date(item[key]);
            if (!Number.isNaN(fecha.getTime())) return fecha;
        }
        return null;
    };
    const agenciaDeInicio = (item, modulo) => {
        for (const key of camposAgencia[modulo] || []) {
            const valor = String(item?.[key] ?? "").trim();
            if (valor) return valor;
        }
        return "Sin agencia";
    };
    const filtrarInicio = (items, modulo) => (Array.isArray(items) ? items : []).filter((item) => {
        const fecha = fechaDeInicio(item, modulo);
        if (!fecha || fecha < desde || fecha > hasta) return false;

        if (agenciaFiltro) {
            const agencia = normalizaAgenciaInicio(agenciaDeInicio(item, modulo));
            if (!agencia || !(agencia.includes(agenciaFiltro) || agenciaFiltro.includes(agencia))) {
                return false;
            }
        }
        return true;
    });

    const p = filtrarInicio(fuentes.prospectos || [], "prospectos");
    const c = filtrarInicio(fuentes.citas || [], "citas");
    const t = filtrarInicio(fuentes.traficoPiso || [], "traficoPiso");
    const pr = filtrarInicio(fuentes.pruebas || [], "pruebas");
    const e = filtrarInicio(fuentes.entregas || [], "entregas");

    const esSiInicio = (valor) => {
        if (valor === true || valor === 1) return true;
        return ["1", "true", "si", "sí", "yes", "asistio", "asistió", "entregada", "reportada"]
            .includes(String(valor ?? "").trim().toLowerCase());
    };
    const pruebasRealizadas = pr.filter((item) => esSiInicio(item?.asistencia));
    const entregasRealizadas = e.filter((item) => esSiInicio(
        item?.entrega_reportada ?? item?.entregada ?? item?.realizada
    ));
    const citasAsistidas = c.filter((item) => esSiInicio(item?.asistencia));

    let resultado;

    if (tipoVista === "digital") {
        const map = new Map();
        const obtener = (nombre) => {
            const key = String(nombre ?? "").trim() || "Sin asignar";
            if (!map.has(key)) {
                map.set(key, {
                    asesor: key,
                    prospectos: 0,
                    citas: 0,
                    asistencias: 0,
                    handoff: 0,
                    score: 0,
                });
            }
            return map.get(key);
        };

        p.forEach(item => obtener(item?.asesor_digital).prospectos++);
        c.forEach(item => {
            const asesor = obtener(item?.asesor_digital);
            asesor.citas++;
            if (esSiInicio(item?.asistencia)) asesor.asistencias++;
            if (String(item?.asesor_piso ?? item?.asesor_asignado ?? "").trim()) asesor.handoff++;
        });

        const filas = [...map.values()].filter(item => item.asesor !== "Sin asignar");
        const maxVolumen = Math.max(1, ...filas.map(item => item.prospectos));
        filas.forEach(item => {
            item.conversionCita = item.prospectos ? (item.citas / item.prospectos) * 100 : 0;
            item.asistencia = item.citas ? (item.asistencias / item.citas) * 100 : 0;
            item.tasaHandoff = item.citas ? (item.handoff / item.citas) * 100 : 0;
            item.score = Math.min(100, Math.max(0,
                item.conversionCita * 0.40 +
                item.asistencia * 0.30 +
                item.tasaHandoff * 0.20 +
                (item.prospectos / maxVolumen) * 10
            ));
        });
        filas.sort((a, b) => b.score - a.score);

        const totales = filas.reduce((acc, item) => ({
            prospectos: acc.prospectos + item.prospectos,
            citas: acc.citas + item.citas,
            asistencias: acc.asistencias + item.asistencias,
            handoff: acc.handoff + item.handoff,
        }), { prospectos: 0, citas: 0, asistencias: 0, handoff: 0 });

        resultado = {
            tipo: "inicio_tablero",
            vista: "digital",
            submodulo: submoduloId,
            asesoresDigitales: {
                resumen: {
                    ...totales,
                    conversionCita: totales.prospectos ? (totales.citas / totales.prospectos) * 100 : 0,
                    mejorIndice: filas[0]?.score || 0,
                    mejorAsesor: filas[0]?.asesor || "Sin datos",
                },
                porAsesor: filas.map(item => ({ ...item })),
            },
        };
    } else if (tipoVista === "piso") {
        const map = new Map();
        const obtener = (nombre) => {
            const key = String(nombre ?? "").trim() || "Sin asignar";
            if (!map.has(key)) {
                map.set(key, {
                    asesor: key,
                    citas: 0,
                    citasAsistidas: 0,
                    trafico: 0,
                    pruebas: 0,
                    pruebasAsistidas: 0,
                    entregas: 0,
                    score: 0,
                });
            }
            return map.get(key);
        };

        const asesorPiso = item => String(
            item?.asesor_piso ?? item?.asesor_ventas ?? item?.asesor_asignado ?? ""
        ).trim() || "Sin asignar";
        const asesorEntrega = item => String(
            item?.asesor_ventas ?? item?.asesor_piso ?? ""
        ).trim() || "Sin asignar";

        c.forEach(item => {
            const asesor = obtener(asesorPiso(item));
            asesor.citas++;
            if (esSiInicio(item?.asistencia)) asesor.citasAsistidas++;
        });
        t.forEach(item => obtener(asesorPiso(item)).trafico++);
        pr.forEach(item => {
            const asesor = obtener(asesorPiso(item));
            asesor.pruebas++;
            if (esSiInicio(item?.asistencia)) asesor.pruebasAsistidas++;
        });
        entregasRealizadas.forEach(item => obtener(asesorEntrega(item)).entregas++);

        const filas = [...map.values()].filter(item => item.asesor !== "Sin asignar");
        const maxTrafico = Math.max(1, ...filas.map(item => item.trafico));
        const maxPruebas = Math.max(1, ...filas.map(item => item.pruebasAsistidas));
        const maxEntregas = Math.max(1, ...filas.map(item => item.entregas));
        filas.forEach(item => {
            item.tasaAsistencia = item.citas ? (item.citasAsistidas / item.citas) * 100 : 0;
            item.pruebaPorTrafico = item.trafico ? (item.pruebasAsistidas / item.trafico) * 100 : 0;
            item.entregaPorTrafico = item.trafico ? (item.entregas / item.trafico) * 100 : 0;
            item.score = Math.min(100, Math.max(0,
                (item.entregas / maxEntregas) * 30 +
                (item.pruebasAsistidas / maxPruebas) * 25 +
                item.tasaAsistencia * 0.20 +
                (item.trafico / maxTrafico) * 15 +
                Math.min(100, Math.max(0, item.entregaPorTrafico)) * 0.10
            ));
        });
        filas.sort((a, b) => b.score - a.score);

        const totales = filas.reduce((acc, item) => ({
            trafico: acc.trafico + item.trafico,
            pruebas: acc.pruebas + item.pruebasAsistidas,
            entregas: acc.entregas + item.entregas,
            citas: acc.citas + item.citas,
            citasAsistidas: acc.citasAsistidas + item.citasAsistidas,
        }), { trafico: 0, pruebas: 0, entregas: 0, citas: 0, citasAsistidas: 0 });

        const dias = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
        const conteoHoras = new Map();
        t.forEach(item => {
            const fecha = fechaDeInicio(item, "traficoPiso");
            if (!fecha) return;
            const dia = (fecha.getDay() + 6) % 7;
            const hora = fecha.getHours();
            if (hora < 8 || hora > 20) return;
            const key = `${dia}-${hora}`;
            conteoHoras.set(key, (conteoHoras.get(key) || 0) + 1);
        });
        const demandaHoraria = Array.from({ length: 13 }, (_, index) => {
            const hora = index + 8;
            const fila = { hora: `${String(hora).padStart(2, "0")}:00` };
            dias.forEach((dia, diaIndex) => {
                fila[dia] = conteoHoras.get(`${diaIndex}-${hora}`) || 0;
            });
            return fila;
        });

        resultado = {
            tipo: "inicio_tablero",
            vista: "piso",
            submodulo: submoduloId,
            asesoresPiso: {
                resumen: {
                    ...totales,
                    conversionEntrega: totales.trafico ? (totales.entregas / totales.trafico) * 100 : 0,
                    mejorIndice: filas[0]?.score || 0,
                    mejorAsesor: filas[0]?.asesor || "Sin datos",
                },
                porAsesor: filas.map(item => ({ ...item })),
                demandaHoraria,
            },
        };
    } else {
        const enc = filtrarInicio(fuentes.encuestas || [], "encuestas");
        const cs = filtrarInicio(fuentes.casos || [], "casos");

        const camposSatisfaccion = [
            "atencion_asesor",
            "seguimiento_asesor",
            "tiempo_entrega_unidad",
            "experiencia_recepcion",
        ];
        const puntuaciones = enc.map((encuesta) => {
            const valores = camposSatisfaccion
                .map((key) => Number(encuesta?.[key]))
                .filter(Number.isFinite);
            return valores.length
                ? valores.reduce((total, valor) => total + valor, 0) / valores.length
                : null;
        }).filter((valor) => valor !== null);
        const satisfaccion = puntuaciones.length
            ? puntuaciones.reduce((total, valor) => total + valor, 0) / puntuaciones.length
            : 0;

        const estadosCerrados = new Set([
            "cerrado", "cerrada", "resuelto", "resuelta", "solucionado",
            "solucionada", "finalizado", "finalizada", "concluido", "concluida",
        ]);
        const casosAbiertos = cs.filter(
            (item) => !estadosCerrados.has(String(item?.estado ?? "").trim().toLowerCase())
        ).length;

        const porAgencia = new Map();
        const obtenerAgencia = (agencia) => {
            const name = String(agencia || "").trim() || "Sin agencia";
            if (!porAgencia.has(name)) {
                porAgencia.set(name, {
                    agencia: name,
                    prospectos: 0,
                    citas: 0,
                    trafico: 0,
                    pruebas: 0,
                    entregas: 0,
                });
            }
            return porAgencia.get(name);
        };

        p.forEach((item) => obtenerAgencia(agenciaDeInicio(item, "prospectos")).prospectos++);
        c.forEach((item) => obtenerAgencia(agenciaDeInicio(item, "citas")).citas++);
        t.forEach((item) => obtenerAgencia(agenciaDeInicio(item, "traficoPiso")).trafico++);
        pruebasRealizadas.forEach((item) => obtenerAgencia(agenciaDeInicio(item, "pruebas")).pruebas++);
        entregasRealizadas.forEach((item) => obtenerAgencia(agenciaDeInicio(item, "entregas")).entregas++);

        const agenciasPerf = [...porAgencia.values()]
            .filter((item) => item.agencia !== "Sin agencia")
            .sort((a, b) => b.entregas - a.entregas || b.trafico - a.trafico);

        const estados = new Map();
        for (const item of p) {
            const estado = String(item?.estado ?? "").trim() || "Sin dato";
            estados.set(estado, (estados.get(estado) || 0) + 1);
        }

        resultado = {
            tipo: "inicio_tablero",
            vista: "resumen",
            submodulo: submoduloId,
            resumen: {
                prospectos: p.length,
                citas: c.length,
                trafico: t.length,
                pruebas: pruebasRealizadas.length,
                entregas: entregasRealizadas.length,
                satisfaccion,
                encuestas: enc.length,
                casosAbiertos,
                citasAsistidas: citasAsistidas.length,
            },
            porAgencia: agenciasPerf,
            estados: [...estados.entries()]
                .map(([name, total]) => ({ name, total }))
                .sort((a, b) => b.total - a.total)
                .slice(0, 8),
        };
    }

    CACHE_INICIO_TABLERO.set(claveCacheInicio, {
        datos: resultado,
        guardadoEn: Date.now(),
    });
    while (CACHE_INICIO_TABLERO.size > 30) {
        CACHE_INICIO_TABLERO.delete(CACHE_INICIO_TABLERO.keys().next().value);
    }

    return resultado;
}

/* =========================
   SERVICIO PRINCIPAL
========================= */

export async function obtenerDatosSubmodulo(moduloId, submoduloId, filtros = {}) {
    if (moduloId === "inicio") return cargarInicioTablero(submoduloId, filtros);
    if (moduloId === "gestion_calidad") {
        return obtenerDatosCalidadTablero(submoduloId, filtros);
    }

    if (moduloId === "postventa" && submoduloId === "postventa_safety_culture") {
        return obtenerDatosSafetyCultureTablero(filtros);
    }

    const anio = filtros.anio || String(new Date().getFullYear());
    const esAnual = !filtros.meses || filtros.meses.length === 0 || filtros.meses.includes("anual") || filtros.meses.length === 12;
    const mesNum = esAnual ? null : Number(filtros.meses[0]);
    const pad = n => String(n).padStart(2, "0");

    const mesStart = esAnual ? `${anio}-01-01` : `${anio}-${pad(mesNum)}-01`;
    const mesEnd = esAnual ? `${anio}-12-31` : `${anio}-${pad(mesNum)}-${pad(new Date(Number(anio), mesNum, 0).getDate())}`;

    const esTodas = !filtros.agencia || filtros.agencia === "Todas las agencias" || filtros.agencia === "Todas";
    const agenciaSeleccionada = esTodas ? "" : filtros.agencia;
    const agenciaLimpia = agenciaSeleccionada ? agenciaSeleccionada.replace(/^VW\s+/i, "").trim() : "";

    if (moduloId === "usados") {
        const periodoUsados = {
            anio: String(anio),
            esAnual,
            mes: mesNum,
            fecha_desde: mesStart,
            fecha_hasta: mesEnd,
        };

        if (submoduloId === "usados_avaluos") {
            return cargarUsadosAvaluos(filtros, periodoUsados);
        }
        if (submoduloId === "usados_valuaciones") {
            return cargarUsadosValuaciones(filtros, periodoUsados);
        }
        if (submoduloId === "usados_inventario") {
            return cargarUsadosInventario(filtros);
        }
        if (submoduloId === "usados_ventas") {
            return cargarUsadosVentas(agenciaLimpia);
        }
    }

    if (moduloId === "retencion") {
        if (submoduloId === "retencion_ventas") {
            return cargarRetencionTablero(filtros, false);
        }
        if (submoduloId === "retencion_no_ventas") {
            return cargarRetencionTablero(filtros, true);
        }
    }

    if (moduloId === "servicio") {
        const periodoServicio = construirPeriodoPartes(filtros);

        if (submoduloId === "servicio_presupuestos") {
            return cargarServicioPresupuestos(filtros, periodoServicio);
        }
        if (submoduloId === "servicio_gota") {
            return cargarServicioGota(filtros, periodoServicio);
        }
        if (submoduloId === "servicio_ordenes_facturadas") {
            return cargarServicioOrdenesFacturadas(filtros, periodoServicio);
        }
    }

    if (moduloId === "partes") {
        const periodoPartes = construirPeriodoPartes(filtros);

        if (submoduloId === "partes_obsolescencia") {
            return cargarPartesObsolescencia(filtros, periodoPartes);
        }

        if (submoduloId === "partes_compra_refacciones") {
            return cargarPartesCompra(filtros, periodoPartes);
        }

        if (submoduloId === "partes_venta_refacciones") {
            return cargarPartesVenta(filtros, periodoPartes);
        }
    }

    /* =========================
       PROSPECTOS DIGITALES
    ========================= */

    if (
        moduloId === "gestion_negocio" &&
        submoduloId === "prospectos_digitales"
    ) {
        const filtrosProspectos = {
            anio,
            creado__gte: mesStart,
            creado__lte: `${mesEnd} 23:59:59`,
            fecha_registro_desde: mesStart,
            fecha_registro_hasta: mesEnd,
            fecha_desde: mesStart,
            fecha_hasta: mesEnd,
            created_at__gte: mesStart,
            created_at__lte: `${mesEnd} 23:59:59`,
            asesor_digital__isnull: "false",
            con_asesor_digital: 1,
            todos: 1,
            ligero: 1,
        };

        if (!esAnual) filtrosProspectos.mes = mesNum;

        if (agenciaSeleccionada) {
            filtrosProspectos.agencia = agenciaSeleccionada;
            filtrosProspectos.agencia_nombre = agenciaSeleccionada;
            filtrosProspectos.sucursal = agenciaSeleccionada;
        }

        const [prospectosRaw, citasRaw] = await Promise.all([
            listarProspectosDashboard(filtrosProspectos),
            apiCitas.list({
                fecha_desde: mesStart,
                fecha_hasta: mesEnd,
                ...(agenciaSeleccionada ? { agencia: agenciaSeleccionada } : {}),
            }),
        ]);

        const citasMap = construirMapaCitasPD(Array.isArray(citasRaw) ? citasRaw : extractArray(citasRaw));

        const prospectosCohorte = prospectosRaw
            .filter(p => esDelRangoPD(p, anio, mesNum, esAnual))
            .filter(esProspectoDigitalValidoPD)
            .filter(p => {
                const agenciaProspecto = normalizaAgenciaGrupo(p?.agencia || p?.sucursal || p?.agencia_nombre || p?.cliente?.agencia || "");
                if (!agenciaProspecto) return false;
                return !agenciaSeleccionada || agenciaProspecto === normalizaAgenciaGrupo(agenciaSeleccionada);
            })
            .map(p => ({ ...p, _citaMatch: buscarCitaProspectoPD(p, citasMap) }));

        const totalProspectos = prospectosCohorte.length;
        const cotizaciones = prospectosCohorte.filter(tieneCotizacionPD).length;
        const prospectosConCita = prospectosCohorte.filter(tieneCitaPD);
        const citas = prospectosConCita.length;
        const efectivas = prospectosConCita.filter(asistioCitaPD).length;
        const creditos = prospectosCohorte.filter(tieneSolicitudCreditoPD).length;
        const facturados = prospectosCohorte.filter(esFacturadoPD).length;
        const contactados = prospectosCohorte.filter(p => p?.sin_respuesta !== true && p?.sin_respuesta !== 1 && p?.contactado !== false).length;

        const pct = valor => totalProspectos > 0 ? Math.round((valor / totalProspectos) * 1000) / 10 : 0;
        const tasaAsistencia = citas > 0 ? Math.round((efectivas / citas) * 1000) / 10 : 0;

        const asesoresMap = new Map();

        for (const p of prospectosCohorte) {
            const name = nombreAsesorPD(p) || "Sin asesor";

            if (!asesoresMap.has(name)) {
                asesoresMap.set(name, { name, cantidad: 0, cotizaciones: 0, citas: 0, efectivas: 0, creditos: 0, facturados: 0 });
            }

            const item = asesoresMap.get(name);
            item.cantidad++;
            if (tieneCotizacionPD(p)) item.cotizaciones++;
            if (tieneCitaPD(p)) item.citas++;
            if (tieneCitaPD(p) && asistioCitaPD(p)) item.efectivas++;
            if (tieneSolicitudCreditoPD(p)) item.creditos++;
            if (esFacturadoPD(p)) item.facturados++;
        }

        const porAsesor = Array.from(asesoresMap.values())
            .filter(a => {
                const n = normalizarTexto(a.name);
                return n && !n.includes("sin asesor") && n !== "null";
            })
            .sort((a, b) => b.cotizaciones - a.cotizaciones || b.facturados - a.facturados || b.cantidad - a.cantidad)
            .slice(0, 8);

        const origenMap = new Map();

        for (const p of prospectosCohorte) {
            const name = String(p?.canal_contacto || p?.origen || p?.canal || "Sin clasificar").trim() || "Sin clasificar";
            origenMap.set(name, (origenMap.get(name) || 0) + 1);
        }

        const porOrigen = Array.from(origenMap.entries())
            .map(([name, cantidad]) => ({ name, cantidad }))
            .sort((a, b) => b.cantidad - a.cantidad)
            .slice(0, 6);

        return {
            tipo: "prospectos_digitales",

            kpis: [
                { label: "Prospectos", valor: `${totalProspectos.toLocaleString("es-MX")} uds`, sub: `${contactados.toLocaleString("es-MX")} contactados`, icon: Globe },
                { label: "Cotizados", valor: cotizaciones.toLocaleString("es-MX"), sub: `${pct(cotizaciones)}% del embudo`, icon: FileText },
                { label: "Citas Agendadas", valor: citas.toLocaleString("es-MX"), sub: `${efectivas} asistidas (${tasaAsistencia}%)`, icon: CalendarDays },
                { label: "Facturados", valor: facturados.toLocaleString("es-MX"), sub: `${pct(facturados)}% cierre`, icon: Car },
            ],

            etapas: [
                { etapa: "Prospectos Digitales", cantidad: totalProspectos, porcentaje: 100 },
                { etapa: "Cotizados", cantidad: cotizaciones, porcentaje: pct(cotizaciones) },
                { etapa: "Citas Agendadas", cantidad: citas, porcentaje: pct(citas) },
                { etapa: "Asistencias Efectivas", cantidad: efectivas, porcentaje: pct(efectivas) },
                { etapa: "Solicitudes de Crédito", cantidad: creditos, porcentaje: pct(creditos) },
                { etapa: "Facturados", cantidad: facturados, porcentaje: pct(facturados) },
            ],

            dimensiones: { porAsesor, porOrigen },
            totalInicial: totalProspectos,
            cierreFinal: facturados,
            debug: { prospectos: totalProspectos, contactados, cotizaciones, citas, efectivas, creditos, facturados },
        };
    }

    /* =========================
    CITAS
    ========================= */

    if (moduloId === "gestion_negocio" && submoduloId === "citas") {
        const citasRaw = await apiCitas.list({
            fecha_desde: `${anio}-01-01`,
            fecha_hasta: `${anio}-12-31`,
        });

        const lista = (Array.isArray(citasRaw) ? citasRaw : extractArray(citasRaw))
            .map(c => ({ ...c, agencia: normalizarAgenciaCita(c?.agencia || c?.dealer) }))
            .filter(c => {
                if (!c?.fecha_hora_cita) return false;

                const fecha = new Date(c.fecha_hora_cita);

                if (Number.isNaN(fecha.getTime())) return false;
                if (fecha.getFullYear() !== Number(anio)) return false;
                if (!esAnual && fecha.getMonth() + 1 !== mesNum) return false;

                if (agenciaSeleccionada) {
                    return normalizarAgenciaCita(c.agencia) === normalizarAgenciaCita(agenciaSeleccionada);
                }

                return true;
            });

        const citas = deduplicarCitasPorCliente(lista);

        const concertadas = citas.length;
        const asistidas = citas.filter(c => !!c.asistencia).length;
        const noShow = concertadas - asistidas;

        const digitales = citas.filter(c => String(c?.tipo_cita || "").toLowerCase().trim() === "digital");
        const tradicionales = citas.filter(c => String(c?.tipo_cita || "").toLowerCase().trim() !== "digital");

        const digitalesAsistidas = digitales.filter(c => !!c.asistencia).length;
        const tradicionalesAsistidas = tradicionales.filter(c => !!c.asistencia).length;

        const efectividad = concertadas ? Number(((asistidas / concertadas) * 100).toFixed(1)) : 0;
        const pctNoShow = concertadas ? Number(((noShow / concertadas) * 100).toFixed(1)) : 0;
        const mixDigital = concertadas ? Number(((digitales.length / concertadas) * 100).toFixed(1)) : 0;
        const mixTradicional = concertadas ? Number(((tradicionales.length / concertadas) * 100).toFixed(1)) : 0;

        const asesorMap = {};
        const origenMap = {};

        citas.forEach(c => {
            const asesor = c?.asesor_digital || c?.asesor_piso || "Sin asignar";
            const fuente = c?.fuente_prospeccion || c?.fuente || "Concesionario";

            if (!asesorMap[asesor]) asesorMap[asesor] = { name: asesor, cantidad: 0, asistidas: 0, noShow: 0 };
            asesorMap[asesor].cantidad++;
            c.asistencia ? asesorMap[asesor].asistidas++ : asesorMap[asesor].noShow++;

            if (!origenMap[fuente]) origenMap[fuente] = { name: fuente, cantidad: 0, asistidas: 0, noShow: 0 };
            origenMap[fuente].cantidad++;
            c.asistencia ? origenMap[fuente].asistidas++ : origenMap[fuente].noShow++;
        });

        return {
            tipo: "citas",

            kpis: [
                { label: "Concertadas", valor: concertadas.toLocaleString("es-MX"), sub: "Clientes únicos", icon: CalendarDays },
                { label: "Asistidas", valor: asistidas.toLocaleString("es-MX"), sub: `${efectividad}% efectividad`, icon: Users },
                { label: "No-Show", valor: noShow.toLocaleString("es-MX"), sub: `${pctNoShow}% del total`, icon: AlertCircle },
                { label: "Mix Digital", valor: `${mixDigital}%`, sub: `${digitales.length} digitales`, icon: Globe },
            ],

            dimensiones: {
                mixCanal: [
                    { name: "Digital", cantidad: digitales.length, asistidas: digitalesAsistidas, porcentaje: mixDigital },
                    { name: "Tradicional", cantidad: tradicionales.length, asistidas: tradicionalesAsistidas, porcentaje: mixTradicional },
                ],
                porAsesor: Object.values(asesorMap).sort((a, b) => b.cantidad - a.cantidad).slice(0, 8),
                porOrigen: Object.values(origenMap).sort((a, b) => b.cantidad - a.cantidad).slice(0, 8),
            },

            resumen: {
                concertadas,
                asistidas,
                noShow,
                efectividad,
                digitales: digitales.length,
                digitalesAsistidas,
                tradicionales: tradicionales.length,
                tradicionalesAsistidas,
                mixDigital,
                mixTradicional,
            },
        };
    }

    /* =========================
    INGRESOS DE PISO
    ========================= */

    if (
        (moduloId === "gestion_negocio" && submoduloId === "ingresos_piso") ||
        (moduloId === "comercial" && submoduloId === "comercial_trafico")
    ) {
        const res = await apiTraficoPiso.list({
            page_size: 10000,
            desde: `${anio}-01-01`,
            hasta: `${anio}-12-31`,
        }).catch(() => []);

        const lista = normalizarTraficoPisoTablero(Array.isArray(res) ? res : res?.results || []);

        const trafico = lista.filter(c => {
            if (!c?.fecha_hora_cita) return false;

            const dt = new Date(c.fecha_hora_cita);
            if (Number.isNaN(dt.getTime())) return false;
            if (dt.getFullYear() !== Number(anio)) return false;
            if (!esAnual && dt.getMonth() + 1 !== mesNum) return false;

            if (agenciaSeleccionada) {
                return normalizaAgenciaGrupo(c.agencia) === normalizaAgenciaGrupo(agenciaSeleccionada);
            }

            return true;
        });

        const totalVisitas = trafico.length;
        const conAutoCuenta = trafico.filter(c => !!c.deja_auto_cuenta).length;

        const diasPeriodo = esAnual
            ? (new Date(Number(anio), 1, 29).getMonth() === 1 ? 366 : 365)
            : new Date(Number(anio), mesNum, 0).getDate();

        const promedioDiario = diasPeriodo > 0 ? Number((totalVisitas / diasPeriodo).toFixed(1)) : 0;

        const asesoresMap = {};
        const motivosIngresoMap = {};
        const modelosInteresMap = {};
        const motivosCompraMap = {};
        const capitalizacionMap = {};
        const perfilesMap = {};
        const comportamientoMap = {};

        trafico.forEach(c => {
            const dt = new Date(c.fecha_hora_cita);
            const dia = dt.getDate();

            const asesor = c.asesor_ventas || "Sin asignar";
            if (!asesoresMap[asesor]) asesoresMap[asesor] = { name: asesor, cantidad: 0, autoCuenta: 0 };
            asesoresMap[asesor].cantidad++;
            if (c.deja_auto_cuenta) asesoresMap[asesor].autoCuenta++;

            motivosIngresoMap[c.fuente_prospeccion] = (motivosIngresoMap[c.fuente_prospeccion] || 0) + 1;
            modelosInteresMap[c.modelo_interes] = (modelosInteresMap[c.modelo_interes] || 0) + 1;
            motivosCompraMap[c.motivo_compra] = (motivosCompraMap[c.motivo_compra] || 0) + 1;
            capitalizacionMap[c.forma_capitalizacion] = (capitalizacionMap[c.forma_capitalizacion] || 0) + 1;
            perfilesMap[c.perfil_profesional] = (perfilesMap[c.perfil_profesional] || 0) + 1;

            const keyDia = esAnual ? `${dt.getMonth() + 1}/${dia}` : String(dia);
            comportamientoMap[keyDia] = (comportamientoMap[keyDia] || 0) + 1;
        });

        const convertir = map => Object.entries(map)
            .map(([name, cantidad]) => ({ name, cantidad }))
            .sort((a, b) => b.cantidad - a.cantidad);

        const porAsesor = convertir(
            Object.fromEntries(
                Object.entries(asesoresMap).map(([k, v]) => [k, v.cantidad])
            )
        ).slice(0, 10);

        const motivosIngreso = convertir(motivosIngresoMap);
        const modelosInteres = convertir(modelosInteresMap);
        const motivosCompra = convertir(motivosCompraMap);
        const capitalizacion = convertir(capitalizacionMap);
        const perfiles = convertir(perfilesMap);

        const comportamientoDiario = esAnual
            ? convertir(comportamientoMap)
            : Array.from({ length: diasPeriodo }, (_, i) => ({
                name: String(i + 1),
                cantidad: comportamientoMap[String(i + 1)] || 0,
            }));

        return {
            tipo: "ingresos_piso",

            kpis: [
                { label: "Visitantes", valor: totalVisitas.toLocaleString("es-MX"), sub: "Total ingresos a piso", icon: HandCoins },
                { label: "Atendidos", valor: totalVisitas.toLocaleString("es-MX"), sub: "Clientes registrados", icon: Users },
                { label: "Auto a Cuenta", valor: conAutoCuenta.toLocaleString("es-MX"), sub: `${totalVisitas ? ((conAutoCuenta / totalVisitas) * 100).toFixed(1) : 0}% del total`, icon: Car },
                { label: "Promedio Diario", valor: promedioDiario.toFixed(1), sub: "visitas por día", icon: CalendarDays },
            ],

            dimensiones: {
                porAsesor,
                comportamientoDiario,
                motivosIngreso,
                modelosInteres,
                motivosCompra,
                capitalizacion,
                perfiles,
            },

            resumen: {
                totalVisitas,
                atendidos: totalVisitas,
                conAutoCuenta,
                promedioDiario,
            },
        };
    }

    /* =========================
    PRUEBAS DE MANEJO
    ========================= */

    if (
        moduloId === "gestion_negocio" &&
        (submoduloId === "pruebas_manejo" || submoduloId === "test_drives")
    ) {
        const res = await apiPruebaManejo.listAll({
            desde: `${anio}-01-01`,
            hasta: `${anio}-12-31`,
        });

        const lista = normalizarPruebasManejoTablero(Array.isArray(res) ? res : res?.results || []);

        const pruebas = lista.filter(c => {
            if (!c?.fecha_hora_cita) return false;

            const dt = new Date(c.fecha_hora_cita);
            if (Number.isNaN(dt.getTime())) return false;
            if (dt.getFullYear() !== Number(anio)) return false;
            if (!esAnual && dt.getMonth() + 1 !== mesNum) return false;

            if (agenciaSeleccionada) {
                return normalizaAgenciaGrupo(c.agencia) === normalizaAgenciaGrupo(agenciaSeleccionada);
            }

            return true;
        });

        const totalPruebas = pruebas.length;
        const conAutoCuenta = pruebas.filter(c => !!c.deja_auto_cuenta).length;

        const diasPeriodo = esAnual
            ? (new Date(Number(anio), 1, 29).getMonth() === 1 ? 366 : 365)
            : new Date(Number(anio), mesNum, 0).getDate();

        const promedioDiario = diasPeriodo > 0 ? Number((totalPruebas / diasPeriodo).toFixed(1)) : 0;

        const asesoresMap = {};
        const modelosMap = {};
        const comportamientoMap = {};

        pruebas.forEach(c => {
            const dt = new Date(c.fecha_hora_cita);
            const dia = dt.getDate();

            const asesor = c.asesor_ventas || "Sin asignar";
            if (!asesoresMap[asesor]) asesoresMap[asesor] = { name: asesor, cantidad: 0, autoCuenta: 0 };
            asesoresMap[asesor].cantidad++;
            if (c.deja_auto_cuenta) asesoresMap[asesor].autoCuenta++;

            const modelo = c.modelo_interes || "No especificado";
            modelosMap[modelo] = (modelosMap[modelo] || 0) + 1;

            const keyDia = esAnual ? `${dt.getMonth() + 1}/${dia}` : String(dia);
            comportamientoMap[keyDia] = (comportamientoMap[keyDia] || 0) + 1;
        });

        const convertir = map =>
            Object.entries(map)
                .map(([name, cantidad]) => ({ name, cantidad }))
                .sort((a, b) => b.cantidad - a.cantidad);

        const porAsesor = Object.values(asesoresMap)
            .sort((a, b) => b.cantidad - a.cantidad)
            .slice(0, 10);

        const modelos = convertir(modelosMap);

        const comportamientoDiario = esAnual
            ? convertir(comportamientoMap)
            : Array.from({ length: diasPeriodo }, (_, i) => ({
                name: String(i + 1),
                cantidad: comportamientoMap[String(i + 1)] || 0,
            }));

        return {
            tipo: "pruebas_manejo",

            kpis: [
                { label: "Pruebas Realizadas", valor: totalPruebas.toLocaleString("es-MX"), sub: "Demostraciones registradas", icon: Car },
                { label: "Auto a Cuenta", valor: conAutoCuenta.toLocaleString("es-MX"), sub: `${totalPruebas ? ((conAutoCuenta / totalPruebas) * 100).toFixed(1) : 0}% del total`, icon: HandCoins },
                { label: "Promedio Diario", valor: promedioDiario.toFixed(1), sub: "pruebas por día", icon: CalendarDays },
                { label: "Modelos", valor: modelos.length.toLocaleString("es-MX"), sub: "modelos registrados", icon: FileText },
            ],

            dimensiones: {
                porAsesor,
                comportamientoDiario,
                modelos,
            },

            resumen: {
                totalPruebas,
                conAutoCuenta,
                promedioDiario,
                modelosRegistrados: modelos.length,
            },
        };
    }

    /* =========================
    SOLICITUDES DE CRÉDITO
    ========================= */

    if (
        (moduloId === "gestion_negocio" &&
            (submoduloId === "solicitudes_credito" || submoduloId === "credito")) ||
        (moduloId === "financieros" && submoduloId === "financieros_credito")
    ) {
        const listaCompleta = await obtenerTodosLosRegistrosFinancieros(
            (params) => apiCredito.list(params),
            {},
            "Solicitudes de Crédito",
            100
        );
        const lista = normalizarSolicitudesCreditoTablero(listaCompleta);

        const solicitudes = lista.filter(c => {
            if (!c?.fecha_hora_cita) return false;

            const dt = new Date(c.fecha_hora_cita);
            if (Number.isNaN(dt.getTime())) return false;
            if (dt.getFullYear() !== Number(anio)) return false;
            if (!esAnual && dt.getMonth() + 1 !== mesNum) return false;

            if (agenciaSeleccionada) {
                return normalizaAgenciaGrupo(c.agencia) === normalizaAgenciaGrupo(agenciaSeleccionada);
            }

            return true;
        });

        const totalSolicitudes = solicitudes.length;
        const montoSolicitado = solicitudes.reduce(
            (total, solicitud) => total + numeroFinancieroTablero(solicitud?.monto_credito),
            0
        );

        const autorizadas = solicitudes.filter(c =>
            /autoriz|ejercid|aprob|aceptad|formaliz/i.test(c.estatus_solicitud || "")
        ).length;

        const pctAutorizacion = totalSolicitudes
            ? Number(((autorizadas / totalSolicitudes) * 100).toFixed(1))
            : 0;

        const asesoresMap = {};
        const estatusMap = {};
        const financierasMap = {};
        const modelosMap = {};
        const comportamientoMap = {};

        solicitudes.forEach(c => {
            const dt = new Date(c.fecha_hora_cita);
            const dia = dt.getDate();

            const asesor = c.asesor_ventas || "Sin asignar";
            asesoresMap[asesor] = (asesoresMap[asesor] || 0) + 1;

            const estatus = c.estatus_solicitud || "En Proceso";
            estatusMap[estatus] = (estatusMap[estatus] || 0) + 1;

            const financiera = c.financiera || "VW Financial Services";
            financierasMap[financiera] = (financierasMap[financiera] || 0) + 1;

            const modelo = c.auto_interes || "No especificado";
            modelosMap[modelo] = (modelosMap[modelo] || 0) + 1;

            const keyDia = esAnual ? `${dt.getMonth() + 1}/${dia}` : String(dia);
            comportamientoMap[keyDia] = (comportamientoMap[keyDia] || 0) + 1;
        });

        const convertir = map =>
            Object.entries(map)
                .map(([name, cantidad]) => ({ name, cantidad }))
                .sort((a, b) => b.cantidad - a.cantidad);

        const diasPeriodo = esAnual
            ? (new Date(Number(anio), 1, 29).getMonth() === 1 ? 366 : 365)
            : new Date(Number(anio), mesNum, 0).getDate();

        const comportamientoDiario = esAnual
            ? convertir(comportamientoMap)
            : Array.from({ length: diasPeriodo }, (_, i) => ({
                name: String(i + 1),
                cantidad: comportamientoMap[String(i + 1)] || 0,
            }));

        const porAsesor = convertir(asesoresMap).slice(0, 10);
        const porEstatus = convertir(estatusMap);
        const porFinanciera = convertir(financierasMap);
        const porModelo = convertir(modelosMap);

        return {
            tipo: moduloId === "financieros" ? "financieros_credito" : "solicitudes_credito",

            kpis: [
                { label: "Solicitudes", valor: totalSolicitudes.toLocaleString("es-MX"), sub: "Total registradas", icon: FileText },
                { label: "Autorizadas", valor: autorizadas.toLocaleString("es-MX"), sub: "Autorizadas / ejercidas", icon: CreditCard },
                { label: "% Autorización", valor: `${pctAutorizacion}%`, sub: `${autorizadas} de ${totalSolicitudes}`, icon: BadgeDollarSign },
                { label: "Modelos", valor: porModelo.length.toLocaleString("es-MX"), sub: "Modelos solicitados", icon: Car },
                ...(moduloId === "financieros"
                    ? [{ label: "Monto solicitado", valor: formatoMonedaCompleta(montoSolicitado), sub: "Suma de monto_financiero", icon: WalletCards }]
                    : []),
            ],

            dimensiones: {
                porAsesor,
                porEstatus,
                porFinanciera,
                porModelo,
                comportamientoDiario,
            },

            resumen: {
                totalSolicitudes,
                autorizadas,
                pctAutorizacion,
            },
        };
    }

    /* =========================
       AUTOS NUEVOS
    ========================= */

    if (moduloId === "gestion_negocio" && submoduloId === "autos_nuevos") {
        try {
            const paramsVentas = { fecha_desde: mesStart, fecha_hasta: mesEnd };
            if (!esTodas && filtros.agencia) paramsVentas.agencia = filtros.agencia;

            let res = await getVentasVNDashboard(paramsVentas).catch(() => null);

            if ((!res || !res.totales || res.totales.unidades_vendidas === 0) && agenciaLimpia && !esTodas) {
                const resAlt = await getVentasVNDashboard({ ...paramsVentas, agencia: agenciaLimpia }).catch(() => null);
                if (resAlt?.totales && Number(resAlt.totales.unidades_vendidas) > 0) res = resAlt;
            }

            const unidadesVendidas = Number(res?.totales?.unidades_vendidas || 0);
            const ingresos = Number(res?.totales?.ingresos || 0);
            const costo = Number(res?.totales?.costo || 0);
            const utilidad = ingresos - costo;
            const ventasDigitales = Number(res?.totales?.ventas_digitales || 0);
            const margen = ingresos > 0 ? ((utilidad / ingresos) * 100).toFixed(1) : "0.0";

            const porAsesor = (res?.graficas?.por_asesor || [])
                .map(a => ({ name: a.asesor || "Sin asesor", cantidad: Number(a.unidades_vendidas || 0), monto: Number(a.ingresos || 0) }))
                .sort((a, b) => b.cantidad - a.cantidad)
                .slice(0, 10);

            const porFamilia = (res?.graficas?.por_familia || [])
                .map(f => ({ name: f.familia || "Otro", cantidad: Number(f.unidades_vendidas || 0), monto: Number(f.ingresos || 0) }))
                .sort((a, b) => b.cantidad - a.cantidad)
                .slice(0, 10);

            const rawCondiciones = (res?.graficas?.por_condicion_pago || [])
                .map(c => ({ name: c.condicion_pago || "Sin condición", cantidad: Number(c.unidades_vendidas || 0) }))
                .sort((a, b) => b.cantidad - a.cantidad);

            const porCondicion = rawCondiciones.length > 6
                ? [...rawCondiciones.slice(0, 5), { name: "Otras Financieras", cantidad: rawCondiciones.slice(5).reduce((acc, c) => acc + c.cantidad, 0) }]
                : rawCondiciones;

            return {
                tipo: "autos_nuevos",
                kpis: [
                    { label: "Unidades Vendidas", valor: `${unidadesVendidas.toLocaleString("es-MX")} uds`, sub: `${ventasDigitales} digitales`, icon: Car },
                    { label: "Ingresos Ventas", valor: `$${Math.round(ingresos).toLocaleString("es-MX")}`, sub: "Facturación total", icon: CreditCard },
                    { label: "Utilidad Estimada", valor: `$${Math.round(utilidad).toLocaleString("es-MX")}`, sub: `Margen: ${margen}%`, icon: BadgeDollarSign, alert: utilidad < 0 },
                    { label: "Costo Unidades", valor: `$${Math.round(costo).toLocaleString("es-MX")}`, sub: "Costo de compra", icon: HandCoins },
                ],
                dimensiones: { porAsesor, porFamilia, porCondicion },
            };
        } catch (err) {
            console.error("Error al obtener ventas de autos nuevos:", err);
            throw err;
        }
    }

    /* =========================
    GESTIÓN COMERCIAL -> PROSPECTOS
    ========================= */

    if (
        moduloId === "comercial" &&
        submoduloId === "comercial_prospectos"
    ) {
        // Este submódulo NO usa filtro de año/mes.
        // Trabaja sobre la cartera completa, igual que Gestión Comercial > Prospectos.

        const params = {
            todos: 1,
            ligero: 1,
            page: 1,
            page_size: 1000,
            limit: 1000,
            ...(agenciaSeleccionada ? { agencia: agenciaSeleccionada } : {}),
        };

        // La misma primera página aporta los KPIs y se reutiliza para construir las gráficas.
        const primeraPagina = await consultarApiCompartidaTablero(
            "prospectos",
            params,
            () => api.digitalesListProspectos(params)
        );

        const serverKpis = primeraPagina?.kpis || null;
        const totalServidor = Number(primeraPagina?.count || 0);
        const prospectosRaw = await listarProspectosDashboard(params, primeraPagina);

        const prospectos = prospectosRaw
            .map(normalizarProspectoGC)
            .filter(p => {
                if (!agenciaSeleccionada) return true;

                return (
                    normalizaAgenciaGrupo(p.agencia) ===
                    normalizaAgenciaGrupo(agenciaSeleccionada)
                );
            });

        const total = Number(
            serverKpis?.total ??
            totalServidor ??
            prospectos.length
        );

        const pendIA = Number(
            serverKpis?.pendIA ??
            prospectos.filter(
                r => r.cotizacion_pendiente || r.requiere_asesor
            ).length
        );

        const conPerfil = Number(
            serverKpis?.conPerfil ??
            prospectos.filter(tienePerfilComercialGC).length
        );

        const financiamiento = Number(
            serverKpis?.financiamiento ??
            prospectos.filter(r =>
                ["credito", "arrendamiento"].includes(
                    normalizarTexto(r.forma_pago)
                )
            ).length
        );

        const tiemposResp = prospectos
            .filter(r => r.primer_contacto_at && r.creado)
            .map(r =>
                (
                    new Date(r.primer_contacto_at).getTime() -
                    new Date(r.creado).getTime()
                ) / 60000
            )
            .filter(v => v > 0 && v < 1440);

        const avgResp =
            serverKpis?.avgResp ??
            (
                tiemposResp.length
                    ? Math.round(
                        tiemposResp.reduce((a, b) => a + b, 0) /
                        tiemposResp.length
                    )
                    : null
            );

        const pctPerfil =
            total > 0
                ? Math.round((conPerfil / total) * 100)
                : 0;

        const estadoMap = {};
        const asesorMap = {};
        const businessMap = {};
        const scoreMap = {
            "0-34 Bajo": 0,
            "35-59 Medio": 0,
            "60-79 Alto": 0,
            "80-100 Muy alto": 0,
        };

        prospectos.forEach(p => {
            const estado = p.estado || "Sin dato";
            const asesor = p.asesor_digital || "Sin asesor";
            const business = p.linea || "Sin business";

            estadoMap[estado] =
                (estadoMap[estado] || 0) + 1;

            asesorMap[asesor] =
                (asesorMap[asesor] || 0) + 1;

            businessMap[business] =
                (businessMap[business] || 0) + 1;

            const score = Number(
                p?.score ||
                p?.lead_score ||
                0
            );

            if (score >= 80) {
                scoreMap["80-100 Muy alto"]++;
            } else if (score >= 60) {
                scoreMap["60-79 Alto"]++;
            } else if (score >= 35) {
                scoreMap["35-59 Medio"]++;
            } else {
                scoreMap["0-34 Bajo"]++;
            }
        });

        const convertir = map =>
            Object.entries(map)
                .map(([name, cantidad]) => ({
                    name,
                    cantidad,
                }))
                .sort(
                    (a, b) =>
                        b.cantidad - a.cantidad
                );

        return {
            tipo: "comercial_prospectos",

            // Permitirá que la interfaz indique que este submódulo
            // ignora el filtro mensual.
            ignoraPeriodo: true,

            kpis: [
                {
                    label: "Prospectos",
                    valor: total.toLocaleString("es-MX"),
                    sub: "Prospectos activos",
                    icon: Users,
                },
                {
                    label: "Pendientes IA",
                    valor: pendIA.toLocaleString("es-MX"),
                    sub: "Requieren atención",
                    icon: AlertCircle,
                },
                {
                    label: "Perfil Comercial",
                    valor: `${pctPerfil}%`,
                    sub: `${conPerfil.toLocaleString("es-MX")} con datos de compra`,
                    icon: FileText,
                },
                {
                    label: "Crédito / Arrendamiento",
                    valor: financiamiento.toLocaleString("es-MX"),
                    sub: "Oportunidad financiera",
                    icon: HandCoins,
                },
                {
                    label: "Resp. Promedio",
                    valor:
                        avgResp === null
                            ? "—"
                            : avgResp < 60
                                ? `${avgResp}m`
                                : `${Math.floor(avgResp / 60)}h ${avgResp % 60}m`,
                    sub: "Objetivo < 4h",
                    icon: CalendarDays,
                },
            ],

            dimensiones: {
                porEstado: convertir(estadoMap).slice(0, 10),
                porAsesor: convertir(asesorMap).slice(0, 10),
                porBusiness: convertir(businessMap).slice(0, 8),
                porScore: convertir(scoreMap),
            },

            resumen: {
                total,
                pendIA,
                conPerfil,
                pctPerfil,
                financiamiento,
                avgResp,
            },
        };
    }

    /* =========================
    GESTIÓN COMERCIAL -> RENDIMIENTO DIGITAL
    ========================= */

    if (
        moduloId === "comercial" &&
        submoduloId === "comercial_rendimiento_digital"
    ) {
        const fechaDesde = fechaISOOffset(29);
        const fechaHasta = fechaISOOffset(0);

        const base = await api.digitalesAnaliticaAsesores({
            fecha_desde: fechaDesde,
            fecha_hasta: fechaHasta,
            page: 1,
            page_size: 200,
        });

        let resumen;
        let asesores;
        let actividadDiaria;

        /* TODAS LAS AGENCIAS */
        if (!agenciaSeleccionada) {
            resumen = normalizarMetricasRD(base?.resumen || {});
            asesores = (base?.asesores || [])
                .map(normalizarMetricasRD)
                .sort((a, b) =>
                    b.tasa_respuesta_cliente - a.tasa_respuesta_cliente ||
                    b.contactos_validos - a.contactos_validos
                )
                .slice(0, 10);

            actividadDiaria = base?.actividad_diaria || [];
        }

        /* AGENCIA ESPECÍFICA */
        else {
            const lineas = (base?.lineas || base?.asesores || []).filter(item =>
                normalizaAgenciaGrupo(item?.agencia) === normalizaAgenciaGrupo(agenciaSeleccionada)
            );

            const numeros = [...new Set(
                lineas
                    .map(item => item?.numero || item?.numero_asesor)
                    .filter(Boolean)
            )];

            // Evita lanzar decenas de consultas individuales al mismo tiempo.
            const respuestas = await mapearConLimite(numeros, 8, numero =>
                api.digitalesAnaliticaAsesores({
                    fecha_desde: fechaDesde,
                    fecha_hasta: fechaHasta,
                    numero_asesor: numero,
                    page: 1,
                    page_size: 200,
                }).catch(() => null)
            );

            const validas = respuestas.filter(Boolean);

            asesores = validas
                .map(res => {
                    const item = res?.asesores?.[0] || res?.resumen || {};
                    return normalizarMetricasRD(item);
                })
                .filter(item => item.numero_asesor || item.asesor_digital)
                .sort((a, b) =>
                    b.tasa_respuesta_cliente - a.tasa_respuesta_cliente ||
                    b.contactos_validos - a.contactos_validos
                )
                .slice(0, 10);

            resumen = sumarResumenesRD(
                validas.map(res => res?.resumen || {})
            );

            actividadDiaria = sumarActividadRD(validas);
        }

        return {
            tipo: "comercial_rendimiento_digital",
            ignoraPeriodo: true,
            periodoEspecial: "Últimos 30 días",

            kpis: [
                {
                    label: "Clientes con Actividad",
                    valor: Number(resumen.clientes || 0).toLocaleString("es-MX"),
                    sub: `${Number(resumen.acciones || 0).toLocaleString("es-MX")} acciones registradas`,
                    icon: Users,
                },
                {
                    label: "Intentos de Contacto",
                    valor: Number(resumen.intentos_contacto || 0).toLocaleString("es-MX"),
                    sub: `${Number(resumen.contactos_validos || 0).toLocaleString("es-MX")} enviados · ${Number(resumen.fallidos || 0).toLocaleString("es-MX")} fallidos`,
                    icon: FileText,
                },
                {
                    label: "Respuesta del Cliente",
                    valor: `${Number(resumen.tasa_respuesta_cliente || 0)}%`,
                    sub: `${Number(resumen.respuestas || 0).toLocaleString("es-MX")} respuestas`,
                    icon: Globe,
                },
                {
                    label: "Interés entre Respuestas",
                    valor: `${Number(resumen.tasa_interes_respuestas || 0)}%`,
                    sub: `${Number(resumen.positivas || 0).toLocaleString("es-MX")} con intención comercial`,
                    icon: BadgeDollarSign,
                },
            ],

            dimensiones: {
                porAsesor: asesores.map(item => ({
                    name: item.asesor_digital || item.numero_asesor || "Sin asesor",
                    agencia: item.agencia || "",
                    clientes: Number(item.clientes || 0),
                    enviados: Number(item.contactos_validos || 0),
                    respuestas: Number(item.respuestas || 0),
                    interes: Number(item.positivas || 0),
                    sinRespuesta: Number(item.sin_respuesta || 0),
                    tasa: Number(item.tasa_respuesta_cliente || 0),
                })),

                actividadDiaria: actividadDiaria.map(item => ({
                    name: String(item.fecha || "").slice(5),
                    intentos: Number(item.mensajes || 0),
                    respuestas: Number(item.respuestas || 0),
                    sinRespuesta: Number(item.sin_respuesta || 0),
                })),
            },

            resumen,
        };
    }

    /* =========================
    GESTIÓN COMERCIAL -> CITAS
    ========================= */

    if (
        moduloId === "comercial" &&
        submoduloId === "comercial_citas"
    ) {
        const params = {
            fecha_desde: mesStart,
            fecha_hasta: mesEnd,
        };

        if (agenciaSeleccionada) params.agencia = agenciaSeleccionada;

        const citas = await listarRegistrosPaginadosTablero(
            filtrosPagina => apiCitas.list(filtrosPagina),
            params,
            "citas de Gestión Comercial",
            1000,
            "citas"
        );

        const filas = citas.filter(c => {
            if (!c?.fecha_hora_cita) return false;

            const fecha = new Date(c.fecha_hora_cita);
            if (Number.isNaN(fecha.getTime())) return false;

            if (fecha.getFullYear() !== Number(anio)) return false;
            if (!esAnual && fecha.getMonth() + 1 !== mesNum) return false;

            if (
                agenciaSeleccionada &&
                normalizaAgenciaGrupo(c?.agencia || "") !==
                normalizaAgenciaGrupo(agenciaSeleccionada)
            ) {
                return false;
            }

            return true;
        });

        const total = filas.length;
        const asistieron = filas.filter(c => !!c.asistencia).length;
        const noAsistieron = total - asistieron;
        const pctAsistencia = total > 0 ? Math.round((asistieron / total) * 100) : 0;

        const tipoMap = {};
        const dealerMap = {};
        const asesorMap = {};
        const fuenteMap = {};
        const diaMap = {
            Lun: 0,
            Mar: 0,
            Mié: 0,
            Jue: 0,
            Vie: 0,
            Sáb: 0,
            Dom: 0,
        };

        const nombresDia = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

        filas.forEach(c => {
            const tipo = c?.tipo_cita || "Sin tipo";
            const dealer = c?.agencia || "Sin agencia";
            const asesor = c?.asesor_digital || "Sin asesor";
            const fuente = c?.fuente_prospeccion || "Sin fuente";

            tipoMap[tipo] = (tipoMap[tipo] || 0) + 1;
            dealerMap[dealer] = (dealerMap[dealer] || 0) + 1;
            asesorMap[asesor] = (asesorMap[asesor] || 0) + 1;
            fuenteMap[fuente] = (fuenteMap[fuente] || 0) + 1;

            if (c.fecha_hora_cita) {
                const d = new Date(c.fecha_hora_cita);
                if (!Number.isNaN(d.getTime())) {
                    const nombreDia = nombresDia[d.getDay()];
                    diaMap[nombreDia] = (diaMap[nombreDia] || 0) + 1;
                }
            }
        });

        const convertir = map =>
            Object.entries(map)
                .map(([name, cantidad]) => ({ name, cantidad }))
                .sort((a, b) => b.cantidad - a.cantidad);

        return {
            tipo: "comercial_citas",

            kpis: [
                {
                    label: "Total Citas",
                    valor: total.toLocaleString("es-MX"),
                    sub: "Citas registradas",
                    icon: CalendarDays,
                },
                {
                    label: "Asistieron",
                    valor: asistieron.toLocaleString("es-MX"),
                    sub: `${pctAsistencia}% asistencia`,
                    icon: Users,
                },
                {
                    label: "No Asistieron",
                    valor: noAsistieron.toLocaleString("es-MX"),
                    sub: `${total ? Math.round((noAsistieron / total) * 100) : 0}% del total`,
                    icon: AlertCircle,
                },
                {
                    label: "% Asistencia",
                    valor: `${pctAsistencia}%`,
                    sub: `${asistieron} de ${total}`,
                    icon: Globe,
                },
            ],

            dimensiones: {
                porTipo: convertir(tipoMap),
                porDealer: convertir(dealerMap),
                porAsesor: convertir(asesorMap).slice(0, 10),
                porFuente: convertir(fuenteMap).slice(0, 10),
                porDia: Object.entries(diaMap).map(([name, cantidad]) => ({
                    name,
                    cantidad,
                })),
            },

            resumen: {
                total,
                asistieron,
                noAsistieron,
                pctAsistencia,
            },
        };
    }

    /* =========================
    GESTIÓN COMERCIAL -> TRÁFICO PISO
    ========================= */

    if (
        moduloId === "comercial" &&
        submoduloId === "comercial_trafico_piso"
    ) {
        const params = {
            desde: mesStart,
            hasta: mesEnd,
        };

        if (agenciaSeleccionada) {
            params.agencia = agenciaSeleccionada;
        }

        const registrosRaw = await listarTraficoPisoCompleto(params);

        const registros = registrosRaw.filter(r => {
            if (!r?.creado_en) return false;

            const fecha = new Date(r.creado_en);
            if (Number.isNaN(fecha.getTime())) return false;

            if (fecha.getFullYear() !== Number(anio)) return false;
            if (!esAnual && fecha.getMonth() + 1 !== mesNum) return false;

            if (
                agenciaSeleccionada &&
                normalizaAgenciaGrupo(r?.agencia) !==
                normalizaAgenciaGrupo(agenciaSeleccionada)
            ) {
                return false;
            }

            return true;
        });

        const total = registros.length;
        const conAutoCuenta = registros.filter(r => !!r.deja_auto_cuenta).length;
        const sinAutoCuenta = total - conAutoCuenta;

        const presupuestoTotal = registros.reduce(
            (acc, r) => acc + Number(r?.presupuesto_estimado || 0),
            0
        );

        const presupuestoPromedio =
            total > 0
                ? Math.round(presupuestoTotal / total)
                : 0;

        const dealerMap = {};
        const asesorMap = {};
        const motivoMap = {};
        const personaMap = {};
        const tiempoMap = {};
        const capitalizacionMap = {};

        const diaMap = {
            Lun: 0,
            Mar: 0,
            Mié: 0,
            Jue: 0,
            Vie: 0,
            Sáb: 0,
            Dom: 0,
        };

        const dias = [
            "Dom",
            "Lun",
            "Mar",
            "Mié",
            "Jue",
            "Vie",
            "Sáb",
        ];

        registros.forEach(r => {
            const dealer = r?.agencia || "Sin agencia";
            const asesor = r?.asesor_ventas || "Sin asesor";
            const motivo = r?.motivo_ingreso || "Sin motivo";
            const persona = r?.tipo_persona || "Sin tipo";
            const tiempo = r?.tiempo_compra || "Sin tiempo";
            const capitalizacion =
                r?.forma_capitalizacion || "Sin forma";

            dealerMap[dealer] =
                (dealerMap[dealer] || 0) + 1;

            asesorMap[asesor] =
                (asesorMap[asesor] || 0) + 1;

            motivoMap[motivo] =
                (motivoMap[motivo] || 0) + 1;

            personaMap[persona] =
                (personaMap[persona] || 0) + 1;

            tiempoMap[tiempo] =
                (tiempoMap[tiempo] || 0) + 1;

            capitalizacionMap[capitalizacion] =
                (capitalizacionMap[capitalizacion] || 0) + 1;

            const fecha = new Date(r.creado_en);

            if (!Number.isNaN(fecha.getTime())) {
                const nombreDia = dias[fecha.getDay()];
                diaMap[nombreDia] =
                    (diaMap[nombreDia] || 0) + 1;
            }
        });

        const convertir = map =>
            Object.entries(map)
                .map(([name, cantidad]) => ({
                    name,
                    cantidad,
                }))
                .sort((a, b) => b.cantidad - a.cantidad);

        return {
            tipo: "comercial_trafico_piso",

            kpis: [
                {
                    label: "Total Registros",
                    valor: total.toLocaleString("es-MX"),
                    sub: "Prospectos en piso",
                    icon: Users,
                },
                {
                    label: "Auto a Cuenta",
                    valor: conAutoCuenta.toLocaleString("es-MX"),
                    sub: `${total ? Math.round((conAutoCuenta / total) * 100) : 0}% del total`,
                    icon: Car,
                },
                {
                    label: "Sin Auto a Cuenta",
                    valor: sinAutoCuenta.toLocaleString("es-MX"),
                    sub: `${total ? Math.round((sinAutoCuenta / total) * 100) : 0}% del total`,
                    icon: AlertCircle,
                },
                {
                    label: "Presupuesto Promedio",
                    valor: `$${presupuestoPromedio.toLocaleString("es-MX")}`,
                    sub: `$${Math.round(presupuestoTotal).toLocaleString("es-MX")} acumulado`,
                    icon: BadgeDollarSign,
                },
            ],

            dimensiones: {
                porDealer: convertir(dealerMap),
                porAsesor: convertir(asesorMap).slice(0, 10),
                porMotivo: convertir(motivoMap),
                porPersona: convertir(personaMap),
                porTiempo: convertir(tiempoMap),
                porCapitalizacion: convertir(capitalizacionMap),
                porDia: Object.entries(diaMap).map(
                    ([name, cantidad]) => ({
                        name,
                        cantidad,
                    })
                ),
            },

            resumen: {
                total,
                conAutoCuenta,
                sinAutoCuenta,
                presupuestoPromedio,
                presupuestoTotal,
            },
        };
    }

    /* =========================
    GESTIÓN COMERCIAL -> PRUEBAS
    ========================= */

    if (
        moduloId === "comercial" &&
        submoduloId === "comercial_pruebas"
    ) {
        // Vista en tiempo real:
        // NO usa agencia, año ni mes del tablero.
        const registros = await listarRegistrosPaginadosTablero(
            params => apiPruebaManejo.list(params),
            {},
            "pruebas de manejo",
            1000,
            "pruebas"
        );

        const total = registros.length;
        const asistencias = registros.filter(r => !!r.asistencia).length;
        const pctAsistencia = total > 0
            ? Math.round((asistencias / total) * 100)
            : 0;

        const dealersActivos = new Set(
            registros
                .map(r => String(r?.agencia || "").trim())
                .filter(Boolean)
        ).size;

        const dealerMap = {};
        const modeloMap = {};
        const asesorMap = {};
        const diasMap = {};

        registros.forEach(r => {
            const dealer = r?.agencia || "Sin dealer";
            const modelo = r?.auto_interes || "Sin modelo";
            const asesor = r?.asesor_piso || "Sin asesor";

            dealerMap[dealer] = (dealerMap[dealer] || 0) + 1;
            modeloMap[modelo] = (modeloMap[modelo] || 0) + 1;
            asesorMap[asesor] = (asesorMap[asesor] || 0) + 1;

            if (r?.fecha_hora_cita) {
                const d = new Date(r.fecha_hora_cita);

                if (!Number.isNaN(d.getTime())) {
                    const pad = n => String(n).padStart(2, "0");
                    const ymd = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                    diasMap[ymd] = (diasMap[ymd] || 0) + 1;
                }
            }
        });

        const convertir = map =>
            Object.entries(map)
                .map(([name, cantidad]) => ({ name, cantidad }))
                .sort((a, b) => b.cantidad - a.cantidad);

        // Igual que el módulo original: hoy + 13 días anteriores.
        const ultimos14Dias = [];

        for (let i = 13; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);

            const pad = n => String(n).padStart(2, "0");
            const ymd = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

            ultimos14Dias.push({
                name: `${d.getDate()}/${d.getMonth() + 1}`,
                cantidad: diasMap[ymd] || 0,
            });
        }

        return {
            tipo: "comercial_pruebas",
            ignoraPeriodo: true,
            ignoraAgencia: true,
            periodoEspecial: "Tiempo real",

            kpis: [
                {
                    label: "Total Pruebas",
                    valor: total.toLocaleString("es-MX"),
                    sub: "Registros en tiempo real",
                    icon: Car,
                },
                {
                    label: "Asistencias",
                    valor: asistencias.toLocaleString("es-MX"),
                    sub: "Pruebas con asistencia",
                    icon: Users,
                },
                {
                    label: "% Asistencia",
                    valor: `${pctAsistencia}%`,
                    sub: `${asistencias} de ${total}`,
                    icon: CalendarDays,
                },
                {
                    label: "Dealers Activos",
                    valor: dealersActivos.toLocaleString("es-MX"),
                    sub: "Con pruebas registradas",
                    icon: Globe,
                },
            ],

            dimensiones: {
                porDia: ultimos14Dias,
                porDealer: convertir(dealerMap),
                porModelo: convertir(modeloMap).slice(0, 10),
                porAsesor: convertir(asesorMap).slice(0, 10),
            },

            resumen: {
                total,
                asistencias,
                pctAsistencia,
                dealersActivos,
            },
        };
    }

    /* =========================
    GESTIÓN COMERCIAL -> ENTREGAS
    ========================= */

    if (
        moduloId === "comercial" &&
        submoduloId === "comercial_entregas"
    ) {
        // Gráficas del módulo original trabajan con todos los registros.
        const lista = await listarRegistrosPaginadosTablero(
            params => apiEntregas.list(params),
            {},
            "entregas",
            1000,
            "entregas"
        );

        const entregas = lista.filter(r => {
            if (!r?.fecha_hora_entrega) return false;

            const fecha = new Date(r.fecha_hora_entrega);
            if (Number.isNaN(fecha.getTime())) return false;

            if (fecha.getFullYear() !== Number(anio)) return false;
            if (!esAnual && fecha.getMonth() + 1 !== mesNum) return false;

            if (
                agenciaSeleccionada &&
                normalizaAgenciaGrupo(r?.agencia) !==
                normalizaAgenciaGrupo(agenciaSeleccionada)
            ) {
                return false;
            }

            return true;
        });

        const total = entregas.length;
        const entregadas = entregas.filter(r =>
            esEntregaActiva(r?.entrega_reportada)
        ).length;

        const pendientes = total - entregadas;

        const unidadesEntregadas = entregas.filter(r =>
            esEntregaActiva(r?.entrega_reportada)
        );  

        const pctEntrega = total > 0
            ? Math.round((entregadas / total) * 100)
            : 0;

        const estadoMap = {
            Entregadas: entregadas,
            Pendientes: pendientes,
        };

        const tipoMap = {};
        const modeloMap = {};
        const versionMap = {};
        const colorMap = {};
        const asesorMap = {};
        const dealerMap = {};
        const diasMap = {};

        /* Dealer puede representar todos los registros */
        entregas.forEach(r => {
            const dealer = r?.agencia || "Sin dealer";
            dealerMap[dealer] = (dealerMap[dealer] || 0) + 1;
        });

        /* Estas gráficas representan SOLO unidades entregadas */
        unidadesEntregadas.forEach(r => {
            const tipo = tipoVentaEntrega(r?.tipo_venta);
            const modelo = r?.modelo_version || "Sin modelo";
            const version = r?.version || "Sin versión";
            const color = r?.color || "Sin color";
            const asesor = r?.asesor_ventas || "Sin asesor";

            tipoMap[tipo] = (tipoMap[tipo] || 0) + 1;
            modeloMap[modelo] = (modeloMap[modelo] || 0) + 1;
            versionMap[version] = (versionMap[version] || 0) + 1;
            colorMap[color] = (colorMap[color] || 0) + 1;
            asesorMap[asesor] = (asesorMap[asesor] || 0) + 1;

            const fecha = new Date(r.fecha_hora_entrega);

            if (!Number.isNaN(fecha.getTime())) {
                const pad = n => String(n).padStart(2, "0");

                const key =
                    `${fecha.getFullYear()}-` +
                    `${pad(fecha.getMonth() + 1)}-` +
                    `${pad(fecha.getDate())}`;

                diasMap[key] = (diasMap[key] || 0) + 1;
            }
        });

        const convertir = map =>
            Object.entries(map)
                .map(([name, cantidad]) => ({ name, cantidad }))
                .sort((a, b) => b.cantidad - a.cantidad);

        const porEstado = convertir(estadoMap);
        const porTipo = convertir(tipoMap);
        const porModelo = convertir(modeloMap).slice(0, 10);
        const porVersion = convertir(versionMap).slice(0, 10);
        const porColor = convertir(colorMap).slice(0, 10);
        const porAsesor = convertir(asesorMap).slice(0, 10);
        const porDealer = convertir(dealerMap);

        const porDia = Object.entries(diasMap)
            .map(([fecha, cantidad]) => ({
                name: fecha,
                cantidad,
            }))
            .sort((a, b) => a.name.localeCompare(b.name));

        const topAsesor = porAsesor[0] || null;
        const topModelo = porModelo[0] || null;

        return {
            tipo: "comercial_entregas",

            kpis: [
                {
                    label: "Total Entregas",
                    valor: total.toLocaleString("es-MX"),
                    sub: "Registros del periodo",
                    icon: Car,
                },
                {
                    label: "Entregadas",
                    valor: entregadas.toLocaleString("es-MX"),
                    sub: `${pctEntrega}% cumplimiento`,
                    icon: Users,
                },
                {
                    label: "Pendientes",
                    valor: pendientes.toLocaleString("es-MX"),
                    sub: `${total ? Math.round((pendientes / total) * 100) : 0}% pendientes`,
                    icon: AlertCircle,
                },
                {
                    label: "% Entrega",
                    valor: `${pctEntrega}%`,
                    sub: `${entregadas} de ${total}`,
                    icon: CalendarDays,
                },
            ],

            dimensiones: {
                porEstado,
                porTipo,
                porModelo,
                porVersion,
                porColor,
                porAsesor,
                porDealer,
                porDia,
            },

            resumen: {
                total,
                entregadas,
                pendientes,
                pctEntrega,
                topAsesor,
                topModelo,
            },
        };
    }

    /* =========================
    GESTIÓN COMERCIAL -> CAMPAÑAS META
    ========================= */

    if (
        moduloId === "comercial" &&
        submoduloId === "comercial_campanas_meta"
    ) {
        try {
            const datos = await cargarCampanasMetaTablero({
                anio,
                mes: esAnual ? null : mesNum,
                agencia: agenciaSeleccionada || null,
            });

            const totalCampanas = datos.length;

            const alcanceTotal = datos.reduce(
                (s, c) => s + c.alcance,
                0
            );

            const impresionesTotal = datos.reduce(
                (s, c) => s + c.impresiones,
                0
            );

            const gastoTotal = datos.reduce(
                (s, c) => s + c.importe_gastado,
                0
            );

            const resultadosTotal = datos.reduce(
                (s, c) => s + c.total_resultados,
                0
            );

            const dealerMap = {};
            const canalMap = {};
            const estadoMap = {};
            const campanasMap = {};

            datos.forEach(c => {
                const dealer = c.sucursal || "Sin dealer";
                const canal = c.canal || "Sin canal";
                const estado = c.estado_campana || "Sin estado";
                const nombre = c.nombre_campana || "Sin nombre";

                if (!dealerMap[dealer]) {
                    dealerMap[dealer] = {
                        name: dealer,
                        gasto: 0,
                        alcance: 0,
                        resultados: 0,
                    };
                }

                dealerMap[dealer].gasto += c.importe_gastado;
                dealerMap[dealer].alcance += c.alcance;
                dealerMap[dealer].resultados += c.total_resultados;

                if (!canalMap[canal]) {
                    canalMap[canal] = {
                        name: canal,
                        gasto: 0,
                        resultados: 0,
                        alcance: 0,
                        impresiones: 0,
                        campanas: 0,
                    };
                }

                canalMap[canal].gasto += c.importe_gastado;
                canalMap[canal].resultados += c.total_resultados;
                canalMap[canal].alcance += c.alcance;
                canalMap[canal].impresiones += c.impresiones;
                canalMap[canal].campanas++;

                estadoMap[estado] =
                    (estadoMap[estado] || 0) + 1;

                campanasMap[nombre] =
                    (campanasMap[nombre] || 0) +
                    c.total_resultados;
            });

            const porDealer = Object.values(dealerMap)
                .sort((a, b) => b.gasto - a.gasto);

            const porCanal = Object.values(canalMap)
                .map(item => ({
                    ...item,
                    costoResultado:
                        item.resultados > 0
                            ? Number(
                                (
                                    item.gasto /
                                    item.resultados
                                ).toFixed(2)
                            )
                            : 0,
                }))
                .sort((a, b) => b.gasto - a.gasto);

            const porEstado = Object.entries(estadoMap)
                .map(([name, cantidad]) => ({
                    name,
                    cantidad,
                }))
                .sort((a, b) => b.cantidad - a.cantidad);

            const porCampana = Object.entries(campanasMap)
                .map(([name, cantidad]) => ({
                    name,
                    cantidad,
                }))
                .sort((a, b) => b.cantidad - a.cantidad)
                .slice(0, 10);

            return {
                tipo: "comercial_campanas_meta",

                kpis: [
                    {
                        label: "Campañas",
                        valor: totalCampanas.toLocaleString("es-MX"),
                        sub: "Campañas del periodo",
                        icon: FileText,
                    },
                    {
                        label: "Alcance Total",
                        valor: alcanceTotal.toLocaleString("es-MX"),
                        sub: "Personas únicas",
                        icon: Users,
                    },
                    {
                        label: "Impresiones",
                        valor: impresionesTotal.toLocaleString("es-MX"),
                        sub: "Visualizaciones",
                        icon: Globe,
                    },
                    {
                        label: "Inversión",
                        valor: `$${gastoTotal.toLocaleString("es-MX", {
                            maximumFractionDigits: 2,
                        })}`,
                        sub: `${resultadosTotal.toLocaleString("es-MX")} resultados`,
                        icon: BadgeDollarSign,
                    },
                ],

                dimensiones: {
                    porCampana,
                    porDealer,
                    porCanal,
                    porEstado,
                },

                resumen: {
                    totalCampanas,
                    alcanceTotal,
                    impresionesTotal,
                    gastoTotal,
                    resultadosTotal,
                },

                disponible: true,
            };
        } catch (error) {
            console.error(
                "[Tableros][Campañas Meta]",
                error
            );

            return {
                tipo: "comercial_campanas_meta",

                kpis: [
                    {
                        label: "Campañas",
                        valor: "—",
                        sub: "Servicio no disponible",
                        icon: FileText,
                    },
                    {
                        label: "Alcance Total",
                        valor: "—",
                        sub: "Servicio no disponible",
                        icon: Users,
                    },
                    {
                        label: "Impresiones",
                        valor: "—",
                        sub: "Servicio no disponible",
                        icon: Globe,
                    },
                    {
                        label: "Inversión",
                        valor: "—",
                        sub: "Servicio no disponible",
                        icon: BadgeDollarSign,
                    },
                ],

                dimensiones: {
                    porCampana: [],
                    porDealer: [],
                    porCanal: [],
                    porEstado: [],
                },

                resumen: {},

                disponible: false,
                mensaje:
                    "El servicio de Campañas Meta no está disponible actualmente.",
            };
        }
    }

    /* =========================
    INVENTARIO
    ========================= */

    if (moduloId === "gestion_negocio" && submoduloId === "inventario") {
        try {
            const filtrosInv = await apiInventario.getFiltros();
            const agenciasLista = Array.isArray(filtrosInv?.agencias) ? filtrosInv.agencias : [];

            let codigoAgencia;

            if (agenciaLimpia) {
                const encontrada = agenciasLista.find(a => coincideAgencia(a.nombre || a.agenciaNombre || a.codigo, agenciaLimpia));
                codigoAgencia = encontrada?.codigo;
            }

            const paramsAPI = {
                condicion: "N",
                agencia: codigoAgencia || undefined,
            };

            const [dataVehiculos, costoBackend] = await Promise.all([
                apiInventario.getInventario(paramsAPI),
                apiInventario.getCosto(paramsAPI),
            ]);

            if (!Array.isArray(dataVehiculos)) {
                throw new Error("El servicio de inventario no devolvió una lista válida.");
            }

            const periodoGracia = 30;
            const tasaAnual = 6.7458;

            const vehiculosActivos = dataVehiculos.filter(v => {
                const estatus = String(v?.StEstoque || "").trim();
                return !ESTATUS_EXCLUIDOS.includes(estatus);
            });

            const vehiculosCalculados = vehiculosActivos.map(v => {
                const diasEnStock = v?.diasEnStock === null || v?.diasEnStock === undefined ? null : Number(v.diasEnStock);
                const valorCompra = Number(v?.VrNF_Compra);

                if (!Number.isFinite(diasEnStock) || diasEnStock <= periodoGracia || !Number.isFinite(valorCompra)) {
                    return {
                        ...v,
                        diasFueraGracia: null,
                        costoFinancieroTotal: 0,
                    };
                }

                const diasFueraGracia = diasEnStock - periodoGracia;
                const costoFinancieroDiario = (valorCompra * (tasaAnual / 100)) / 360;
                const costoFinancieroTotal = costoFinancieroDiario * diasFueraGracia;

                return {
                    ...v,
                    diasFueraGracia,
                    costoFinancieroDiario,
                    costoFinancieroTotal,
                };
            });

            const totalActivo = vehiculosCalculados.length;

            const costoInventarioCalculado = vehiculosCalculados.reduce((total, v) => {
                const valor = Number(v?.VrNF_Compra);
                return total + (Number.isFinite(valor) ? valor : 0);
            }, 0);

            const costoInventario =
                Number.isFinite(Number(costoBackend)) && Number(costoBackend) > 0
                    ? Number(costoBackend)
                    : costoInventarioCalculado;

            const unidadesFueraGracia = vehiculosCalculados.filter(v => Number(v?.diasFueraGracia || 0) > 0).length;

            const costoFinancieroTotal = vehiculosCalculados.reduce(
                (total, v) => total + Number(v?.costoFinancieroTotal || 0),
                0
            );

            /* ANTIGÜEDAD REAL */
            const buckets = {
                "0-30": 0,
                "31-60": 0,
                "61-90": 0,
                "91-120": 0,
                "+120": 0,
            };

            vehiculosCalculados.forEach(v => {
                const dias = Number(v?.diasEnStock);

                if (!Number.isFinite(dias)) return;

                if (dias <= 30) buckets["0-30"]++;
                else if (dias <= 60) buckets["31-60"]++;
                else if (dias <= 90) buckets["61-90"]++;
                else if (dias <= 120) buckets["91-120"]++;
                else buckets["+120"]++;
            });

            const antiguedadData = [
                { name: "0-30 días", cantidad: buckets["0-30"], estado: "optimo" },
                { name: "31-60 días", cantidad: buckets["31-60"], estado: "alerta" },
                { name: "61-90 días", cantidad: buckets["61-90"], estado: "critico" },
                { name: "91-120 días", cantidad: buckets["91-120"], estado: "critico" },
                { name: ">120 días", cantidad: buckets["+120"], estado: "obsoleto" },
            ].map(item => ({
                ...item,
                porcentaje: totalActivo > 0 ? Math.round((item.cantidad / totalActivo) * 100) : 0,
            }));

            /* MODELOS REALES */
            const modelosMap = {};

            vehiculosCalculados.forEach(v => {
                const modelo = String(v?.NmFamilia || v?.EdiModelo || "").trim();
                if (!modelo) return;

                modelosMap[modelo] = (modelosMap[modelo] || 0) + 1;
            });

            const modelosData = Object.entries(modelosMap)
                .map(([name, cantidad]) => ({ name, cantidad }))
                .sort((a, b) => b.cantidad - a.cantidad)
                .slice(0, 7);

            /* COSTO FINANCIERO REAL POR AGENCIA */
            const costosAgenciaMap = {};

            vehiculosCalculados.forEach(v => {
                const familia = String(v?.NmFamilia || "").trim().toUpperCase();

                const esComercial = MODELOS_COMERCIALES.some(modelo =>
                    familia.includes(modelo.toUpperCase())
                );

                const agencia = esComercial
                    ? "Vehiculos Comerciales"
                    : String(v?.agenciaNombre || v?.agencia || "Sin agencia").trim();

                if (!costosAgenciaMap[agencia]) {
                    costosAgenciaMap[agencia] = {
                        name: agencia,
                        cantidad: 0,
                        vehiculosFuera: 0,
                    };
                }

                costosAgenciaMap[agencia].cantidad += Number(v?.costoFinancieroTotal || 0);

                if (Number(v?.diasFueraGracia || 0) > 0) {
                    costosAgenciaMap[agencia].vehiculosFuera++;
                }
            });

            let costoFinancieroChart = Object.values(costosAgenciaMap)
                .filter(item => item.cantidad > 0)
                .map(item => ({
                    ...item,
                    cantidad: Number(item.cantidad.toFixed(2)),
                }))
                .sort((a, b) => b.cantidad - a.cantidad);

            let tituloCostoChart = "Costo Financiero por Concesionaria";

            /* SI SE SELECCIONÓ UNA AGENCIA, AGRUPAR POR MODELO */
            if (agenciaLimpia) {
                tituloCostoChart = `Costo Financiero en ${filtros.agencia} por Modelo`;

                const costosModeloMap = {};

                vehiculosCalculados.forEach(v => {
                    const modelo = String(v?.NmFamilia || v?.EdiModelo || "").trim();
                    if (!modelo) return;

                    if (!costosModeloMap[modelo]) {
                        costosModeloMap[modelo] = {
                            name: modelo,
                            cantidad: 0,
                            vehiculosFuera: 0,
                        };
                    }

                    costosModeloMap[modelo].cantidad += Number(v?.costoFinancieroTotal || 0);

                    if (Number(v?.diasFueraGracia || 0) > 0) {
                        costosModeloMap[modelo].vehiculosFuera++;
                    }
                });

                costoFinancieroChart = Object.values(costosModeloMap)
                    .filter(item => item.cantidad > 0)
                    .map(item => ({ ...item, cantidad: Number(item.cantidad.toFixed(2)) }))
                    .sort((a, b) => b.cantidad - a.cantidad)
                    .slice(0, 10);
            }

            return {
                tipo: "inventario",
                agenciaSeleccionada: filtros.agencia,

                kpis: [
                    {
                        label: "Stock Activo",
                        valor: `${totalActivo.toLocaleString("es-MX")} uds`,
                        sub: "Inventario considerado",
                        icon: Car,
                    },
                    {
                        label: "Valor Compra",
                        valor: `$${Math.round(costoInventario).toLocaleString("es-MX")}`,
                        sub: "Suma valor de compra",
                        icon: CreditCard,
                    },
                    {
                        label: "Fuera de Gracia",
                        valor: `${unidadesFueraGracia.toLocaleString("es-MX")} uds`,
                        sub: `> ${periodoGracia} días`,
                        icon: AlertCircle,
                        alert: true,
                    },
                    {
                        label: "Costo Financiero",
                        valor: `$${Math.round(costoFinancieroTotal).toLocaleString("es-MX")}`,
                        sub: `Tasa ${tasaAnual.toFixed(4)}%`,
                        icon: HandCoins,
                        alert: true,
                    },
                ],

                dimensiones: {
                    antiguedad: antiguedadData,
                    modelos: modelosData,
                    costoChart: costoFinancieroChart,
                    tituloCostoChart,
                },
            };
        } catch (err) {
            console.error("Error al obtener inventario:", err);
            throw new Error("No fue posible obtener los datos reales de Inventario.");
        }
    }

    return {
        tipo: "embudo",
        kpis: [
            { label: "Registros", valor: "0", icon: CalendarDays },
            { label: "Avance", valor: "0%", icon: Car },
        ],
        etapas: [
            { etapa: "Registros Totales del Periodo", cantidad: 0, porcentaje: 100 },
            { etapa: "Operaciones en Seguimiento", cantidad: 0, porcentaje: 0 },
            { etapa: "Operaciones Concluidas", cantidad: 0, porcentaje: 0 },
        ],
        totalInicial: 0,
        cierreFinal: 0,
        nota: "Submódulo listo para enlazar sus métricas finales.",
    };
}
