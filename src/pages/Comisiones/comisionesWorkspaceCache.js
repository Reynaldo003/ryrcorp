import { advisorParams, COMMISSION_PAGE_SIZE } from "./comisionesPagination.js";

const paginationKeys = new Set(["vista", "page", "page_size", "asesor", "agencia_asesor", "sort_key", "sort_dir", "orden"]);
function scopeKey(params) {
  return JSON.stringify(Object.entries(params).filter(([key, value]) => !paginationKeys.has(key) && value != null && value !== "" && !["Todas", "Todos"].includes(value)).sort(([a], [b]) => a.localeCompare(b)));
}

function sameScope(url, params) {
  const parsed = new URL(url, "http://cache.local");
  return parsed.pathname.endsWith("/workspace/") && scopeKey(Object.fromEntries(parsed.searchParams)) === scopeKey(params);
}

// Orden de la calculadora: fecha DESC, factura DESC, agencia, inventario.
function compareOperations(a, b) {
  return String(b.detalle?.fechaFactura || "").localeCompare(String(a.detalle?.fechaFactura || "")) ||
    Number(b.clave.id_factura) - Number(a.clave.id_factura) ||
    a.clave.agencia_factura.localeCompare(b.clave.agencia_factura) ||
    Number(a.clave.id_registro_inventario) - Number(b.clave.id_registro_inventario);
}

export function cachedCalculatorWorkspace(params, entries) {
  if (params.vista !== "calculadora" || (params.sort_key && params.sort_key !== "fechaFactura") || (params.sort_dir && params.sort_dir !== "desc")) return undefined;
  const matching = entries.filter(([url, data]) => sameScope(url, params) && Array.isArray(data?.asesores) && Array.isArray(data?.results));
  const source = matching.find(([url]) => new URL(url, "http://cache.local").searchParams.get("vista") === "tabla")?.[1] || matching[0]?.[1];
  if (!source) return undefined;
  const selected = params.asesor != null ? `${params.agencia_asesor}|${params.asesor}` : source.results[0]?.asesorId || source.asesores[0]?.id;
  const advisor = source.asesores.find(item => item.id === selected);
  if (!advisor || !Number.isSafeInteger(advisor.operaciones) || advisor.operaciones < 0) return undefined;
  const pool = new Map();
  for (const [, data] of matching) {
    for (const row of data.results) {
      if (row.asesorId !== selected || !row.clave) continue;
      const previous = pool.get(row.id);
      if (!previous || (row.version_registro_guardada || 0) > (previous.version_registro_guardada || 0)) pool.set(row.id, row);
    }
  }
  const rows = [...pool.values()].sort(compareOperations);
  const complete = rows.length === advisor.operaciones;
  const page = Number(params.page || 1), size = Number(params.page_size || COMMISSION_PAGE_SIZE);
  if (rows.length > advisor.operaciones || (!rows.length && advisor.operaciones > 0) || (!complete && page > 1)) return undefined;
  return {
    count: advisor.operaciones,
    results: rows.slice((page - 1) * size, page * size),
    asesores: source.asesores, kpis: source.kpis, page, page_size: size,
    partial: !complete,
  };
}

export function resolvedCalculatorParams(params, entries) {
  if (params.asesor != null) return params;
  for (const [url, data] of entries) {
    if (!sameScope(url, params)) continue;
    const id = data.results?.[0]?.asesorId;
    if (id) return { ...params, ...advisorParams(id) };
  }
  return params;
}
