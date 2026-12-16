import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronLeft, ChevronRight, Eye, FileDown, Save, Search, X } from "lucide-react";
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

const conceptBlocks = {
  "Comisión base e incentivos": "base",
  Financiamiento: "financiamiento",
  Accesorios: "adicionales",
  "Seguros y garantías": "adicionales",
  "Bonos y ajustes": "ajustes",
};

function sanitizeTableNumber(value) {
  let text = String(value ?? "").replace(/[^\d.,]/g, "");
  if (text.includes(",") && text.includes(".")) text = text.replaceAll(",", "");
  else text = text.replaceAll(",", ".");
  const dot = text.indexOf(".");
  return dot >= 0 ? `${text.slice(0, dot)}.${text.slice(dot + 1).replaceAll(".", "").slice(0, 2)}` : text;
}

function formatTableInput(value, format) {
  if (value === "" || value === null || value === undefined) return "";
  if (format === "money") return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
  if (format === "percent") return `${new Intl.NumberFormat("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value) || 0)}%`;
  return String(value);
}

function EditableTableField({ value, format, disabled, onChange }) {
  const [focused, setFocused] = useState(false);
  const numeric = format === "money" || format === "percent";
  return <input value={focused || !numeric ? value : formatTableInput(value, format)} disabled={disabled} placeholder="Captura un valor" inputMode={numeric ? "decimal" : undefined} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChange={event => onChange?.(numeric ? sanitizeTableNumber(event.target.value) : event.target.value)} />;
}

export default function ComisionesTable({ rows, columns, selectedId, onSelect, onBack, tableState, setTableState, agencyCatalog = [], advisorCatalog = [], onAgencyChange, onPeriodChange, totalCount, loading, onFieldChange, onSaveCommission, saving }) {
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const tableScrollRef = useRef(null);
  const [visibleWidth, setVisibleWidth] = useState(0);
  const state = tableState;
  const defaultColumnsRef = useRef([...state.visibleColumns]);
  const patch = values => setTableState(current => ({ ...current, ...(!("columnFilters" in values) && Object.keys(values).some(key => ["search", "advisor", "agency", "period", "unitType", "page", "pageSize", "sortKey"].includes(key)) ? { columnFilters: {} } : {}), ...values }));
  const agencies = useMemo(() => [...new Set([...agencyCatalog.map(item => item.agencia), ...rows.map(row => row.agencia)])].filter(Boolean).sort(), [rows, agencyCatalog]);
  const unitTypes = useMemo(() => [...new Set([state.unitType, ...rows.map(row => row.tipoUnidad)])].filter(Boolean).sort(), [rows, state.unitType]);
  const visibleColumns = columns.filter(item => state.visibleColumns.includes(item.key) || item.locked);
  const groups = groupColumns(visibleColumns);
  const hasFilters = Boolean(state.search || state.agency || state.advisor || state.period || state.unitType || Object.values(state.columnFilters || {}).some(Boolean));

  useEffect(() => {
    const node = tableScrollRef.current;
    if (!node) return undefined;
    const updateWidth = () => setVisibleWidth(node.clientWidth);
    updateWidth();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(updateWidth) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, []);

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
    <div ref={tableScrollRef} className="cm-full-table-scroll"><table><thead><tr className="categories">{groups.map((group, index) => <th key={`${group.category}-${index}`} colSpan={group.count}>{group.category}</th>)}</tr><tr>{visibleColumns.map(item => <th key={item.key} className={`${item.key === "vendedor" ? "sticky-column" : ""} source-${item.source}`}><span><button className="cm-table-sort" disabled={loading} onClick={() => toggleSort(item.key)}>{item.label}{state.sortKey === item.key ? state.sortDirection === "asc" ? <ArrowUp /> : <ArrowDown /> : null}</button><ExcelColumnFilter label={`${item.label} (página actual)`} values={rows.map(row => formatCommissionCell(row[item.key], item.format))} selected={(state.columnFilters || {})[item.key] || null} onApply={value => patch({ columnFilters: { ...(state.columnFilters || {}), [item.key]: value } })} /></span></th>)}</tr></thead><tbody>{pagedRows.map(row => {
      const selected = row.id === selectedId;
      const detailGroups = columns.reduce((result, item) => {
        if (["vendedor", "factura", "cliente", "agencia"].includes(item.key)) return result;
        if (result.some(group => group.items.some(field => field.key === item.key))) return result;
        const last = result.at(-1);
        if (last?.category === item.category) last.items.push(item);
        else result.push({ category: item.category, items: [item] });
        return result;
      }, []);
      return <Fragment key={row.id}>
        <tr className={selected ? "selected" : ""} onClick={() => { if (!loading) onSelect(row); }}>{visibleColumns.map(item => { const empty = row[item.key] === "" || row[item.key] === null || row[item.key] === undefined; return <td key={item.key} className={`${item.key === "vendedor" ? "sticky-column" : ""} source-${item.source} ${empty ? "empty" : ""}`}>{formatCommissionCell(row[item.key], item.format)}</td>; })}</tr>
        {selected && <tr className="cm-full-detail-row"><td colSpan={visibleColumns.length}><div className="cm-full-detail-inner" style={visibleWidth ? { width: `${visibleWidth}px` } : undefined}>
          <div className="cm-full-detail-list">{detailGroups.map(group => <section key={group.category}><h4>{group.category}{conceptBlocks[group.category] && <label className="cm-full-concept-check"><input type="checkbox" checked={row._aplica?.[conceptBlocks[group.category]] !== false} disabled={saving || row.estatusLiquidacion === "Validada"} onChange={event => onFieldChange?.("_aplica", { [conceptBlocks[group.category]]: event.target.checked })} /> Aplica{conceptBlocks[group.category] === "adicionales" && <small>Productos adicionales</small>}</label>}</h4><div>{group.items.map(item => {
          const editable = item.source === "manual";
          const disabled = saving || row.estatusLiquidacion === "Validada" || row._aplica?.[conceptBlocks[group.category]] === false;
          const value = (editable ? row[item.key] : row._preview?.[item.key] ?? row[item.key]) ?? "";
          const options = item.key === "tipoFin" ? ["Crédito", "Contado"] : item.key === "seguro" ? ["Sí", "No"] : null;
          return <article key={item.key} className={`source-${item.source} ${editable ? "is-editable" : ""}`}><small>{item.label}</small>{editable && options ? <select aria-label={item.label} value={value} disabled={disabled} onChange={event => onFieldChange?.(item.key, event.target.value, item.format)}><option value="">Selecciona</option>{options.map(option => <option key={option}>{option}</option>)}</select> : editable ? <EditableTableField value={value} format={item.format} disabled={disabled} onChange={nextValue => onFieldChange?.(item.key, nextValue, item.format)} /> : <b title="Calculado automáticamente">{formatTableInput(value, item.format) || "Pendiente"}</b>}</article>;
        })}</div></section>)}</div><div className="cm-full-detail-actions"><span>Los campos manuales pueden editarse antes de guardar.</span><button type="button" disabled={saving || !onSaveCommission} onClick={onSaveCommission}><Save />{saving ? "Guardando…" : "Guardar valores"}</button></div></div></td></tr>}
      </Fragment>;
    })}</tbody></table></div>
    <footer className="cm-full-table-footer"><span>Mostrando {pagination.from}–{pagination.to} de {totalCount}</span><div><button aria-label="Página anterior de comisiones" disabled={loading || page === 1} onClick={() => patch({ page: page - 1 })}><ChevronLeft /></button><b>Página {page} de {pagination.pages}</b><button aria-label="Página siguiente de comisiones" disabled={loading || page >= pagination.pages} onClick={() => patch({ page: page + 1 })}><ChevronRight /></button></div></footer>
    <ExportReportModal isOpen={reportsOpen} onClose={() => setReportsOpen(false)} moduleName="Gestión de Comisiones" storageKey="gestion-comisiones" currentFilters={{ search: state.search, agency: state.agency, advisor: "", unitType: state.unitType }} filterDefinitions={reportFilters} currentColumns={visibleColumns} availableColumns={columns} totalRecords={filteredRows.length} formats={["excel", "pdf"]} sectionOptions={[{ key: "table", label: "Tabla de datos", description: "Detalle de comisiones con las columnas seleccionadas.", defaultSelected: true }]} chartOptions={[]} onGenerate={generateReport} />
  </section>;
}
