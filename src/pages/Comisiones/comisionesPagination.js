export const COMMISSION_PAGE_SIZE = 50;
export const MONTH_KEYS = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

export function advisorParams(id) {
  if (Number.isSafeInteger(id) && id > 0) return { asesor: id };
  if (typeof id === "string" && /^[1-9][0-9]*$/.test(id) && Number.isSafeInteger(Number(id))) return { asesor: Number(id) };
  const separator = String(id || "").lastIndexOf("|");
  const code = Number(String(id).slice(separator + 1));
  return separator > 0 && Number.isSafeInteger(code) && code > 0
    ? { agencia_asesor: id.slice(0, separator), asesor: code } : {};
}

export function commissionPageParams({ period, agency, view, page, pageSize, search, advisor, unitType, sortKey, sortDirection }) {
  const month = MONTH_KEYS.indexOf(period) + 1;
  return {
    desde: month ? `2026-${String(month).padStart(2, "0")}-01` : "2026-01-01",
    hasta: month ? `2026-${String(month).padStart(2, "0")}-${new Date(2026, month, 0).getDate()}` : "2026-12-31",
    agencia: agency === "Todas" ? undefined : agency,
    vista: view === "workspace" ? "calculadora" : "tabla",
    page, page_size: pageSize,
    buscar: search.trim() || undefined,
    ...advisorParams(advisor),
    tipo_unidad: unitType || undefined,
    sort_key: sortKey,
    sort_dir: sortDirection,
  };
}

export function pageInfo(count, page, pageSize) {
  return {
    pages: Math.max(1, Math.ceil(count / pageSize)),
    from: count ? (page - 1) * pageSize + 1 : 0,
    to: Math.min(page * pageSize, count),
  };
}
