import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronLeft, ChevronRight, Eye, FileDown, Search, X } from "lucide-react";
import ExcelColumnFilter from "./ExcelColumnFilter";
import { MONTH_KEYS, pageInfo } from "./comisionesPagination";
import { formatCommissionCell } from "./comisionesFormat";
import ExportReportModal from "../../components/ExportReportModal";

function groupColumns(columns) {
  return columns.reduce((groups, item) => {
    const last = groups.at(-1);
    if (last?.category === item.category) last.count += 1;
    else groups.push({ category: item.category, count: 1 });
    return groups;
  }, []);
}

export default function ComisionesTable({ rows, columns, selectedId, onSelect, onInvoice, onBack, tableState, setTableState, agencyCatalog = [], advisorCatalog = [], onAgencyChange, onPeriodChange, totalCount, loading }) {
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const state = tableState;
  const defaultColumnsRef = useRef([...state.visibleColumns]);
  const patch = values => setTableState(current => ({ ...current, ...(!("columnFilters" in values) && Object.keys(values).some(key => ["search", "advisor", "agency", "period", "unitType", "page", "pageSize", "sortKey"].includes(key)) ? { columnFilters: {} } : {}), ...values }));
  const agencies = useMemo(() => [...new Set([...agencyCatalog.map(item => item.agencia), ...rows.map(row => row.agencia)])].filter(Boolean).sort(), [rows, agencyCatalog]);
  const unitTypes = useMemo(() => [...new Set([state.unitType, ...rows.map(row => row.tipoUnidad)])].filter(Boolean).sort(), [rows, state.unitType]);
  const visibleColumns = columns.filter(item => state.visibleColumns.includes(item.key) || item.locked);
  const groups = groupColumns(visibleColumns);
  const hasFilters = Boolean(state.search || state.agency || state.advisor || state.period || state.unitType || Object.values(state.columnFilters || {}).some(Boolean));

  const filteredRows = useMemo(() => {
    return rows.filter(row => {
      const passesColumns = Object.entries(state.columnFilters || {}).every(([key, selected]) => {
        if (!selected) return true;
        const item = columns.find(columnItem => columnItem.key === key);
        return selected.includes(formatCommissionCell(row[key], item?.format));
      });
      return passesColumns;
    });
  }, [rows, columns, state.columnFilters]);

  const pagination = pageInfo(totalCount, state.page, state.pageSize);
  const page = state.page;
  const pagedRows = filteredRows;
  const toggleSort = key => patch({ sortKey: key, sortDirection: state.sortKey === key && state.sortDirection === "asc" ? "desc" : "asc", page: 1 });
  const toggleColumn = key => patch({ visibleColumns: state.visibleColumns.includes(key) ? state.visibleColumns.filter(item => item !== key) : [...state.visibleColumns, key] });
  const clearFilters = () => {
    patch({ search: "", agency: "", advisor: "", period: "", unitType: "", columnFilters: {}, page: 1 });
    onAgencyChange?.("Todas");
    onPeriodChange?.("");
  };

  const reportFilters = useMemo(() => [
    { key: "search", label: "Búsqueda", type: "text", placeholder: "Factura, cliente, asesor, modelo o VIN" },
    { key: "agency", label: "Agencia", type: "select", options: [{ value: "", label: "Todas" }, ...agencies.map(value => ({ value, label: value }))] },
    { key: "advisor", label: "Asesor", type: "select", options: [{ value: "", label: "Todos" }, ...advisorCatalog.map(item => ({ value: item.nombre, label: `${item.nombre} · ${item.agencia}` }))] },
    { key: "unitType", label: "Tipo de unidad", type: "select", options: [{ value: "", label: "Todos" }, ...unitTypes.map(value => ({ value, label: value }))] },
  ], [agencies, advisorCatalog, unitTypes]);
  const generateReport = async (config, { onProgress }) => {
    onProgress("Preparando datos de comisiones...");
    const selected = columns.filter(column => config.columns.includes(column.key));
    const query = String(config.filters.search || "").trim().toLowerCase();
    const reportRows = filteredRows.filter(row => (!query || Object.values(row).some(value => String(value ?? "").toLowerCase().includes(query))) && (!config.filters.agency || row.agencia === config.filters.agency) && (!config.filters.advisor || row.vendedor === config.filters.advisor) && (!config.filters.unitType || row.tipoUnidad === config.filters.unitType));
    const body = reportRows.map(row => selected.map(column => formatCommissionCell(row[column.key], column.format)));
    const fileName = (config.fileName || `reporte_comisiones_${new Date().toISOString().slice(0, 10)}`).replace(/\.(xlsx|pdf)$/i, "");
    if (config.format === "pdf") {
      onProgress("Generando PDF...");
      const [{ jsPDF }, autoTableModule] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const doc = new jsPDF({ orientation: config.orientation || "landscape", unit: "mm", format: "a4" });
      doc.setFontSize(14); doc.text(config.title || "Reporte de Comisiones", 10, 10);
      autoTableModule.default(doc, { startY: 15, head: [selected.map(column => column.label)], body, styles: { fontSize: 6 }, horizontalPageBreak: true });
      doc.save(`${fileName}.pdf`);
      return;
    }
    onProgress("Generando Excel...");
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([selected.map(column => column.label), ...body]);
    const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, sheet, "Comisiones");
    XLSX.writeFile(workbook, `${fileName}.xlsx`);
  };

  return <section className="cm-full-table-view">
    <header className="cm-full-table-head">
      <div><button onClick={onBack} disabled={loading}><ArrowLeft /> Volver a calculadora</button><button className="primary" onClick={() => setReportsOpen(true)} disabled={loading || !rows.length} title="Configurar reporte Excel/PDF"><FileDown /> Reportes</button></div>
    </header>

    <div className="cm-table-summary-bar">
      <p><strong>{filteredRows.length.toLocaleString("es-MX")}</strong> visibles <span>{Number(totalCount || rows.length).toLocaleString("es-MX")}</span> totales</p>
      <div>
        <button className="cm-delete-filters" disabled={!hasFilters || loading} onClick={clearFilters}><X /> Borrar filtros</button>
        <div className="cm-column-selector"><button className="cm-column-selector-button" onClick={() => setColumnsOpen(open => !open)}><Eye /> Columnas ({visibleColumns.length}/{columns.length})</button>{columnsOpen && <div className="cm-column-menu"><header><b>Columnas visibles</b></header><div className="cm-column-menu-actions"><button className="primary" onClick={() => patch({ visibleColumns: columns.map(item => item.key) })}>Mostrar todas</button><button onClick={() => patch({ visibleColumns: defaultColumnsRef.current })}>Restablecer</button></div><div className="cm-column-list">{columns.map(item => <label key={item.key}><input type="checkbox" checked={visibleColumns.some(columnItem => columnItem.key === item.key)} disabled={item.locked} onChange={() => toggleColumn(item.key)} /><span><Check /></span><i>{item.label}</i></label>)}</div></div>}</div>
      </div>
    </div>

    <div className="cm-table-toolbar">
      <div className="cm-search cm-global-search"><Search /><input value={state.search} onChange={event => patch({ search: event.target.value, page: 1 })} placeholder="Factura, cliente, asesor, modelo o VIN" /></div>
      <select value={state.agency} onChange={event => { patch({ agency: event.target.value, page: 1 }); onAgencyChange?.(event.target.value || "Todas"); }}><option value="">Todas las agencias</option>{agencies.map(item => <option key={item}>{item}</option>)}</select>
      <select value={state.advisor} onChange={event => patch({ advisor: event.target.value, page: 1 })}><option value="">Todos los asesores</option>{advisorCatalog.map(item => <option key={item.id} value={item.id}>{item.nombre} · {item.agencia}</option>)}</select>
      <select value={state.period} onChange={event => { patch({ period: event.target.value, page: 1 }); onPeriodChange?.(event.target.value); }}><option value="">Todos los periodos</option>{MONTH_KEYS.map((month, index) => <option key={month} value={`${index + 1} 2026`}>{month} 2026</option>)}</select>
      <select value={state.unitType} onChange={event => patch({ unitType: event.target.value, page: 1 })}><option value="">Todos los tipos</option>{unitTypes.map(item => <option key={item}>{item}</option>)}</select>
      <label className="cm-page-size">Filas <select value={state.pageSize} disabled={loading} onChange={event => patch({ pageSize: Number(event.target.value), page: 1 })}><option>10</option><option>25</option><option>50</option><option>100</option><option>200</option></select></label>
    </div>

    <div className="cm-data-legend"><span className="automatic">Automático</span><span className="manual">Manual</span><span className="calculated">Calculado</span><em>{loading ? "Cargando página…" : `${rows.length} cargadas · ${filteredRows.length} visibles en esta página`}</em></div>
    <div className="cm-full-table-scroll"><table><thead><tr className="categories">{groups.map((group, index) => <th key={`${group.category}-${index}`} colSpan={group.count}>{group.category}</th>)}</tr><tr>{visibleColumns.map(item => <th key={item.key} className={`${item.key === "vendedor" ? "sticky-column" : ""} source-${item.source}`}><span><button className="cm-table-sort" disabled={loading} onClick={() => toggleSort(item.key)}>{item.label}{state.sortKey === item.key ? state.sortDirection === "asc" ? <ArrowUp /> : <ArrowDown /> : null}</button><ExcelColumnFilter label={`${item.label} (página actual)`} values={rows.map(row => formatCommissionCell(row[item.key], item.format))} selected={(state.columnFilters || {})[item.key] || null} onApply={value => patch({ columnFilters: { ...(state.columnFilters || {}), [item.key]: value } })} /></span></th>)}</tr></thead><tbody>{pagedRows.map(row => <tr key={row.id} className={row.id === selectedId ? "selected" : ""} onClick={() => { if (!loading) { onSelect(row); onInvoice?.(row); } }}>{visibleColumns.map(item => { const empty = row[item.key] === "" || row[item.key] === null || row[item.key] === undefined; return <td key={item.key} className={`${item.key === "vendedor" ? "sticky-column" : ""} source-${item.source} ${empty ? "empty" : ""}`}>{item.key === "factura" ? <button className="cm-invoice-link" onClick={event => { event.stopPropagation(); onInvoice?.(row); }}>{formatCommissionCell(row[item.key], item.format)}</button> : formatCommissionCell(row[item.key], item.format)}</td>; })}</tr>)}</tbody></table></div>
    <footer className="cm-full-table-footer"><span>Mostrando {pagination.from}–{pagination.to} de {totalCount}</span><div><button aria-label="Página anterior de comisiones" disabled={loading || page === 1} onClick={() => patch({ page: page - 1 })}><ChevronLeft /></button><b>Página {page} de {pagination.pages}</b><button aria-label="Página siguiente de comisiones" disabled={loading || page >= pagination.pages} onClick={() => patch({ page: page + 1 })}><ChevronRight /></button></div></footer>
    <ExportReportModal isOpen={reportsOpen} onClose={() => setReportsOpen(false)} moduleName="Gestión de Comisiones" storageKey="gestion-comisiones" currentFilters={{ search: state.search, agency: state.agency, advisor: "", unitType: state.unitType }} filterDefinitions={reportFilters} currentColumns={visibleColumns} availableColumns={columns} totalRecords={filteredRows.length} formats={["excel", "pdf"]} sectionOptions={[{ key: "table", label: "Tabla de datos", description: "Detalle de comisiones con las columnas seleccionadas.", defaultSelected: true }]} chartOptions={[]} onGenerate={generateReport} />
  </section>;
}
