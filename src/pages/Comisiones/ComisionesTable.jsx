import { useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Columns3, Download, Search, Sheet } from "lucide-react";
import ExcelColumnFilter from "./ExcelColumnFilter";

const money = value => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Number(value) || 0);
const formatCell = (value, format) => {
  if (value === "" || value === null || value === undefined) return "—";
  if (format === "money") return money(value);
  if (format === "percent") return `${value}%`;
  return String(value);
};

function groupColumns(columns) {
  return columns.reduce((groups, item) => {
    const last = groups.at(-1);
    if (last?.category === item.category) last.count += 1;
    else groups.push({ category: item.category, count: 1 });
    return groups;
  }, []);
}

export default function ComisionesTable({ rows, columns, selectedId, onSelect, onBack, tableState, setTableState }) {
  const [columnsOpen, setColumnsOpen] = useState(false);
  const state = tableState;
  const patch = values => setTableState(current => ({ ...current, ...values }));
  const agencies = useMemo(() => [...new Set(rows.map(row => row.agencia))].sort(), [rows]);
  const advisors = useMemo(() => [...new Set(rows.map(row => row.vendedor))].sort(), [rows]);
  const unitTypes = useMemo(() => [...new Set(rows.map(row => row.tipoUnidad))].sort(), [rows]);
  const periods = useMemo(() => [...new Set(rows.map(row => `${row.mes} ${row.anioFactura}`))], [rows]);
  const visibleColumns = columns.filter(item => state.visibleColumns.includes(item.key) || item.locked);
  const groups = groupColumns(visibleColumns);

  const filteredRows = useMemo(() => {
    const term = state.search.trim().toLowerCase();
    const result = rows.filter(row => {
      const searchable = `${row.factura} ${row.cliente} ${row.vendedor} ${row.modelo} ${row.vin}`.toLowerCase();
      const passesColumns = Object.entries(state.columnFilters || {}).every(([key, selected]) => {
        if (!selected) return true;
        const item = columns.find(columnItem => columnItem.key === key);
        return selected.includes(formatCell(row[key], item?.format));
      });
      return passesColumns && (!term || searchable.includes(term)) && (!state.agency || row.agencia === state.agency) &&
        (!state.advisor || row.vendedor === state.advisor) && (!state.unitType || row.tipoUnidad === state.unitType) &&
        (!state.period || `${row.mes} ${row.anioFactura}` === state.period);
    });
    if (!state.sortKey) return result;
    return [...result].sort((a, b) => {
      const left = a[state.sortKey] ?? "";
      const right = b[state.sortKey] ?? "";
      const comparison = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right), "es", { numeric: true });
      return state.sortDirection === "asc" ? comparison : -comparison;
    });
  }, [rows, columns, state.search, state.agency, state.advisor, state.unitType, state.period, state.columnFilters, state.sortKey, state.sortDirection]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / state.pageSize));
  const page = Math.min(state.page, totalPages);
  const pagedRows = filteredRows.slice((page - 1) * state.pageSize, page * state.pageSize);
  const toggleSort = key => patch({ sortKey: key, sortDirection: state.sortKey === key && state.sortDirection === "asc" ? "desc" : "asc", page: 1 });
  const toggleColumn = key => patch({ visibleColumns: state.visibleColumns.includes(key) ? state.visibleColumns.filter(item => item !== key) : [...state.visibleColumns, key] });

  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const exportRows = filteredRows.map(row => Object.fromEntries(visibleColumns.map(item => [item.label, row[item.key] ?? ""])));
    const sheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Comisiones");
    XLSX.writeFile(workbook, `comisiones_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return <section className="cm-full-table-view">
    <header className="cm-full-table-head">
      <div><button onClick={onBack}><ArrowLeft /> Volver a calculadora</button><button className="primary" onClick={exportExcel}><Download /> Exportar a Excel</button></div>
    </header>

    <div className="cm-table-toolbar">
      <div className="cm-search cm-global-search"><Search /><input value={state.search} onChange={event => patch({ search: event.target.value, page: 1 })} placeholder="Factura, cliente, asesor, modelo o VIN" /></div>
      <select value={state.agency} onChange={event => patch({ agency: event.target.value, page: 1 })}><option value="">Todas las agencias</option>{agencies.map(item => <option key={item}>{item}</option>)}</select>
      <select value={state.advisor} onChange={event => patch({ advisor: event.target.value, page: 1 })}><option value="">Todos los asesores</option>{advisors.map(item => <option key={item}>{item}</option>)}</select>
      <select value={state.period} onChange={event => patch({ period: event.target.value, page: 1 })}><option value="">Todos los periodos</option>{periods.map(item => <option key={item}>{item}</option>)}</select>
      <select value={state.unitType} onChange={event => patch({ unitType: event.target.value, page: 1 })}><option value="">Todos los tipos</option>{unitTypes.map(item => <option key={item}>{item}</option>)}</select>
      <div className="cm-column-selector"><button onClick={() => setColumnsOpen(open => !open)}><Columns3 /> Columnas <span>{visibleColumns.length}/{columns.length}</span><ChevronDown /></button>{columnsOpen && <div className="cm-column-menu"><header><b>Columnas visibles</b><button onClick={() => patch({ visibleColumns: columns.map(item => item.key) })}>Mostrar todas</button></header>{columns.map(item => <label key={item.key}><input type="checkbox" checked={visibleColumns.some(columnItem => columnItem.key === item.key)} disabled={item.locked} onChange={() => toggleColumn(item.key)} /><span><Check /></span><i>{item.label}<small>{item.category}</small></i></label>)}</div>}</div>
      <label className="cm-page-size">Filas <select value={state.pageSize} onChange={event => patch({ pageSize: Number(event.target.value), page: 1 })}><option>10</option><option>25</option><option>50</option><option>100</option></select></label>
    </div>

    <div className="cm-data-legend"><span className="automatic">Automático</span><span className="manual">Manual</span><span className="calculated">Calculado</span><em>{filteredRows.length} operaciones filtradas</em></div>
    <div className="cm-full-table-scroll"><table><thead><tr className="categories">{groups.map((group, index) => <th key={`${group.category}-${index}`} colSpan={group.count}>{group.category}</th>)}</tr><tr>{visibleColumns.map(item => <th key={item.key} className={`${item.key === "vendedor" ? "sticky-column" : ""} source-${item.source}`}><span><button className="cm-table-sort" onClick={() => toggleSort(item.key)}>{item.label}{state.sortKey === item.key ? state.sortDirection === "asc" ? <ArrowUp /> : <ArrowDown /> : null}</button><ExcelColumnFilter label={item.label} values={rows.map(row => formatCell(row[item.key], item.format))} selected={(state.columnFilters || {})[item.key] || null} onApply={value => patch({ columnFilters: { ...(state.columnFilters || {}), [item.key]: value }, page: 1 })} /></span></th>)}</tr></thead><tbody>{pagedRows.map(row => <tr key={row.id} className={row.id === selectedId ? "selected" : ""} onClick={() => onSelect(row)}>{visibleColumns.map(item => { const empty = row[item.key] === "" || row[item.key] === null || row[item.key] === undefined; return <td key={item.key} className={`${item.key === "vendedor" ? "sticky-column" : ""} source-${item.source} ${empty ? "empty" : ""}`}>{formatCell(row[item.key], item.format)}</td>; })}</tr>)}</tbody></table></div>
    <footer className="cm-full-table-footer"><span>Mostrando {filteredRows.length ? (page - 1) * state.pageSize + 1 : 0}–{Math.min(page * state.pageSize, filteredRows.length)} de {filteredRows.length}</span><div><button disabled={page === 1} onClick={() => patch({ page: page - 1 })}><ChevronLeft /></button><b>Página {page} de {totalPages}</b><button disabled={page === totalPages} onClick={() => patch({ page: page + 1 })}><ChevronRight /></button></div></footer>
  </section>;
}
