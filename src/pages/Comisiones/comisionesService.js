import { buildQuery, http, getAccessToken } from "../../lib/apiClient";
import { asesoresDemo, operacionesDemo } from "./comisionesDemo";
import { COMMISSION_PAGE_SIZE } from "./comisionesPagination";
import { createQueryCache, updateSavedOperation } from "./comisionesCache";
import { cachedCalculatorWorkspace, resolvedCalculatorParams } from "./comisionesWorkspaceCache";
import { normalizeManualValues } from "./comisionesCatalog";

const BASE = "/comisiones/api";

// VITE_COMISIONES_MOCK=true conserva el modo demostrativo para desarrollo.
export const MODO_MOCK = import.meta.env.VITE_COMISIONES_MOCK === "true";

function sessionScope() {
  const token = getAccessToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")));
    const id = payload.id_usuario ?? payload.user_id ?? payload.sub;
    if (id == null) return null;
    // La renovación del access token no debe descartar las páginas del mismo usuario.
    const user = JSON.parse(localStorage.getItem("crm.user") || "null");
    return JSON.stringify([String(id), user?.rol, user?.agencia, user?.permisos]);
  } catch {
    return null; // Sin identidad verificable no se reutilizan capturas de otra sesión.
  }
}

const queryCache = createQueryCache({ load: requestGet, scope: sessionScope });

function queryKey(path, params) {
  const sorted = Object.fromEntries(Object.entries(params || {}).sort(([a], [b]) => a.localeCompare(b)));
  return `${BASE}${path}${buildQuery(sorted)}`;
}

function get(path, params) {
  return queryCache.get(queryKey(path, params));
}

async function requestGet(url) {
  let timeout;
  try {
    return await Promise.race([
      http(url, { retryWithoutAuth: false }),
      new Promise((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error("La consulta tardó más de 60 segundos. Intenta un periodo más corto.")), 60000);
      }),
    ]);
  } finally {
    window.clearTimeout(timeout);
  }
}

async function post(path, payload) {
  const owner = sessionScope();
  const response = await http(`${BASE}${path}`, { method: "POST", data: payload, retryWithoutAuth: false });
  if (owner != null && owner === sessionScope() && response?.operacion) {
    const saved = structuredClone(response);
    queryCache.update(saved.operacion.id, data => updateSavedOperation(data, saved));
  }
  return response;
}

const mockKpis = {
  operaciones: operacionesDemo.length,
  asesores: asesoresDemo.length,
  agencias: new Set(asesoresDemo.map((a) => a.agencia)).size,
  facturado: operacionesDemo.reduce((sum, item) => sum + item.valor, 0),
  utilidad: operacionesDemo.reduce((sum, item) => sum + item.utilidad, 0),
  calculadas: operacionesDemo.filter((item) => ["Calculada", "Guardada"].includes(item.estado)).length,
  comisiones: 0,
  pendientes: operacionesDemo.filter((item) => !["Calculada", "Guardada"].includes(item.estado)).length,
  revision_origen: 0,
};

export const comisionesService = {
  usarMock: MODO_MOCK,

  async cargarWorkspace(params = {}, { completar = false } = {}) {
    if (MODO_MOCK) {
      const asesores = asesoresDemo.filter(a => !params.agencia || a.agencia === params.agencia);
      const asesor = params.asesor ?? (params.vista === "calculadora" ? asesores[0]?.id : null);
      const rows = operacionesDemo.filter(op =>
        (!params.agencia || op.detalle.agencia === params.agencia) &&
        (asesor == null || op.asesorId === Number(asesor)) &&
        (!params.tipo_unidad || op.detalle.tipoUnidad === params.tipo_unidad) &&
        (!params.buscar || `${op.factura} ${op.cliente} ${op.vin} ${op.modelo}`.toLowerCase().includes(params.buscar.toLowerCase())));
      const size = params.page_size || COMMISSION_PAGE_SIZE;
      const offset = ((params.page || 1) - 1) * size;
      return { count: rows.length, results: rows.slice(offset, offset + size), asesores, kpis: mockKpis, page: params.page || 1, page_size: size };
    }
    const normalized = { ...params, page: params.page || 1, page_size: params.page_size || COMMISSION_PAGE_SIZE };
    if (normalized.vista !== "calculadora") return get("/workspace/", normalized);

    let entries = queryCache.entries();
    let resolved = resolvedCalculatorParams(normalized, entries);
    // Primera carga compartida: los mismos 200 registros alimentan ambas vistas.
    if (resolved.asesor == null) {
      const first = await get("/workspace/", { ...normalized, vista: "tabla", page: 1, sort_key: "factura", sort_dir: "asc" });
      if (!first.results?.length || !first.asesores?.length) return { ...first, count: 0, results: [], partial: false };
      entries = queryCache.entries();
      resolved = resolvedCalculatorParams(normalized, entries);
    }
    const exact = queryCache.peek(queryKey("/workspace/", resolved));
    if (exact !== undefined) return exact;
    const loaded = cachedCalculatorWorkspace(resolved, entries);
    if (loaded && (!completar || !loaded.partial)) return loaded;
    return get("/workspace/", resolved);
  },

  async cargarAgencias(params = {}) {
    if (MODO_MOCK) {
      return {
        results: [...new Set(asesoresDemo.map((a) => a.agencia))].map((agencia) => ({
          agencia,
          asesores: asesoresDemo.filter((a) => a.agencia === agencia).length,
          operaciones: operacionesDemo.filter((op) => op.detalle.agencia === agencia).length,
        })),
      };
    }
    return get("/agencias/", params);
  },

  async cargarAsesores(params = {}) {
    if (MODO_MOCK) {
      const results = asesoresDemo.filter((a) =>
        `${a.nombre} ${a.agencia}`.toLowerCase().includes(String(params.buscar || "").toLowerCase()) &&
        (!params.agencia || params.agencia === "Todas" || a.agencia === params.agencia),
      );
      return { count: results.length, results };
    }
    return get("/asesores/", { ...params, page_size: params.page_size || COMMISSION_PAGE_SIZE });
  },

  async cargarOperaciones(params = {}) {
    if (MODO_MOCK) {
      return { count: operacionesDemo.length, results: operacionesDemo };
    }
    return get("/operaciones/", { ...params, page_size: params.page_size || COMMISSION_PAGE_SIZE });
  },

  async cargarFacturas(params = {}) {
    if (MODO_MOCK) {
      return {
        count: operacionesDemo.length,
        results: operacionesDemo.map((op) => ({
          id_factura: op.id,
          factura: op.factura,
          cliente: op.cliente,
          fecha: op.fecha,
          valor: op.valor,
          agencia: op.detalle.agencia,
        })),
      };
    }
    return get("/facturas/", params);
  },

  async cargarDetalle(operacion, { desdeListado = false } = {}) {
    if (MODO_MOCK) return operacion;
    // El listado ya incluye la captura completa del mismo snapshot SQL.
    if (desdeListado) return {
      ...operacion,
      registro_guardado: {
        datos_manuales: operacion.datos_manuales,
        datos_calculados: operacion.datos_calculados,
        version_registro: operacion.version_registro_guardada,
      },
    };
    if (!operacion?.clave) return operacion;
    const { agencia_factura, id_factura, id_registro_inventario } = operacion.clave;
    return get(
      `/operaciones/detalle/${encodeURIComponent(agencia_factura)}/${id_factura}/${id_registro_inventario}/`,
    );
  },

  async cargarGuardadas(params = {}) {
    if (MODO_MOCK) return { count: 0, results: [] };
    return get("/comisiones/", params);
  },

  async cargarKpis(params = {}) {
    if (MODO_MOCK) return mockKpis;
    return get("/kpis/", params);
  },

  guardarBorrador(payload) {
    return MODO_MOCK ? Promise.resolve({ modo: "mock", ...payload }) : post("/operaciones/borrador/", payload);
  },

  calcular(payload) {
    return MODO_MOCK ? Promise.resolve({ modo: "mock", ...payload }) : post("/operaciones/calcular/", payload);
  },

  guardarComision(payload) {
    return MODO_MOCK ? Promise.resolve({ modo: "mock", ...payload }) : post("/operaciones/guardar/", payload);
  },
};

export function construirPayload(operacion, manual, aplica, versionRegistro) {
  const clave = operacion?.clave;
  const payload = {
    agencia_factura: clave?.agencia_factura,
    id_factura: Number(clave?.id_factura),
    id_registro_inventario: Number(clave?.id_registro_inventario),
    datos_manuales: normalizeManualValues(manual),
    aplica: aplica || {},
  };
  if (versionRegistro != null) payload.version_registro = Number(versionRegistro);
  return payload;
}
