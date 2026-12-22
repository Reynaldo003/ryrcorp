import { createElement, Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Banknote, BarChart3, Building2, CarFront, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleDollarSign, Clock3, Coins, Database, FileCheck2, FilePenLine, Landmark, LoaderCircle, Percent, Plus, RefreshCw, RotateCcw, Save, Search, Settings, ShieldCheck, SlidersHorizontal, StickyNote, UsersRound, WalletCards, X } from "lucide-react";
import { asesoresDemo, detalleSecciones, operacionesDemo } from "./comisionesDemo";
import { commissionColumns, defaultManualValues, manualColumns, normalizeManualValues } from "./comisionesCatalog";
import { formatCommissionCell } from "./comisionesFormat";
import { comisionesService, construirPayload, MODO_MOCK } from "./comisionesService";
import { COMMISSION_PAGE_SIZE, MONTH_KEYS, commissionPageParams, pageInfo } from "./comisionesPagination";
import ComisionesTable from "./ComisionesTable";
import ComisionFacturaModal from "./ComisionFacturaModal";
import ExcelColumnFilter from "./ExcelColumnFilter";
import "./comisiones.css";

const money = (value) => value === null || value === undefined || value === "" ? "—" : new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Number(value));
const moneyKeys = new Set(["pvei", "iva", "isan", "valorNeto", "valorFactura", "pagos", "saldoPendiente", "precioBase", "costo", "totalVentaNeta", "notasCredito", "descuento", "subvencion", "utilidadBruta"]);
const MOCK_STORAGE_KEY = "crm.comisiones.mock.v1";

const Status = ({ children }) => <span className={`cm-status cm-status--${String(children).toLowerCase().replaceAll(" ", "-")}`}>{children}</span>;

function readMockStore() {
  if (typeof window === "undefined") return {};
  try {
    const stored = JSON.parse(window.localStorage.getItem(MOCK_STORAGE_KEY) || "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

function sanitizeDecimal(raw) {
  let text = String(raw ?? "").replace(/[\s$]/g, "");
  if (text.includes(",") && text.includes(".")) text = text.replaceAll(",", "");
  else text = text.replaceAll(",", ".");
  text = text.replace(/[^\d.]/g, "");
  const dot = text.indexOf(".");
  if (dot >= 0) text = `${text.slice(0, dot)}.${text.slice(dot + 1).replaceAll(".", "").slice(0, 2)}`;
  return text;
}

function formatInputNumber(value, { currency = false } = {}) {
  if (value === "" || value === null || value === undefined) return "";
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return new Intl.NumberFormat("es-MX", {
    minimumFractionDigits: currency ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(number);
}

function formatLastUpdated(value) {
  if (!value) return "Sin guardar aún";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin guardar aún";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date).replaceAll(".", "");
}

function signedMoney(value) {
  if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return "—";
  const number = Number(value);
  if (number === 0) return money(0);
  return `${number > 0 ? "+" : "−"}${money(Math.abs(number))}`;
}

function ConceptMeta({ enabled, onToggle, values, amount, locked }) {
  const complete = values.filter(value => value !== "" && value !== null && value !== undefined).length;
  const pending = enabled && complete < values.length;
  return <div className="cm-concept-meta">
    <span className={`cm-completion ${pending ? "warning" : ""}`}>{enabled ? `${complete}/${values.length}` : "No aplica"}</span>
    <label className="cm-apply"><input type="checkbox" checked={enabled} disabled={locked} onChange={event => onToggle(event.target.checked)} /><span><Check /></span> Aplica</label>
    <strong>{money(enabled ? amount : 0)}</strong>
  </div>;
}

function ConceptInput({ value, onChange, disabled, prefix = "$", suffix, type = "money", placeholder, multiline = false }) {
  const [focused, setFocused] = useState(false);
  if (multiline) return <div className={`cm-input-wrap cm-input-wrap--area ${disabled ? "is-disabled" : ""}`}>
    <textarea value={value ?? ""} placeholder={placeholder} disabled={disabled} maxLength={500} onChange={event => onChange?.(event.target.value)} />
  </div>;
  if (type === "text") return <div className={`cm-input-wrap ${disabled ? "is-disabled" : ""}`}>
    {prefix && <b>{prefix}</b>}
    <input type="text" value={value ?? ""} placeholder={placeholder} disabled={disabled} maxLength={500} onChange={event => onChange?.(event.target.value)} />
  </div>;
  const raw = value ?? "";
  const display = focused ? raw : formatInputNumber(raw, { currency: type === "money" });
  return <div className={`cm-input-wrap ${disabled ? "is-disabled" : ""}`}>
    {prefix && <b>{prefix}</b>}
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={display}
      placeholder={placeholder ?? (type === "money" ? "0.00" : "0")}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={event => onChange?.(sanitizeDecimal(event.target.value))}
    />
    {suffix && <em>{suffix}</em>}
  </div>;
}

const ConceptSelect = ({ value, onChange, disabled, options }) => (
  <select className="cm-bd-select" value={value ?? ""} disabled={disabled} onChange={event => onChange?.(event.target.value)}>
    {options.map(option => <option key={option} value={option}>{option}</option>)}
  </select>
);

const ConceptCombo = ({ value, onChange, disabled, options, listId }) => (
  <span className="cm-bd-combo">
    <input className="cm-bd-select" type="text" list={listId} value={value ?? ""} disabled={disabled} placeholder="Selecciona o escribe" onChange={event => onChange?.(event.target.value)} />
    <datalist id={listId}>
      {[...new Set([value, ...options].filter(Boolean))].map(option => <option key={option} value={option} />)}
    </datalist>
  </span>
);

const ConceptRow = ({ label, hint, base, rule, amount }) => (
  <tr className="cm-bd-concept">
    <td><b>{label}</b>{hint && <small>{hint}</small>}</td>
    <td>{base}</td>
    <td>{rule}</td>
    <td className="right"><b className="cm-bd-result">{amount}</b></td>
  </tr>
);

const ConceptFieldRow = ({ label, hint, children }) => (
  <tr className="cm-bd-concept cm-bd-field-row">
    <td><b>{label}</b>{hint && <small>{hint}</small>}</td>
    <td colSpan={3}>{children}</td>
  </tr>
);

const ConceptValueRow = ({ label, hint, rule, value, onChange, disabled, amount, deduction = false }) => (
  <tr className="cm-bd-concept">
    <td><b>{label}</b>{hint && <small>{hint}</small>}</td>
    <td><ConceptInput value={value} onChange={onChange} disabled={disabled} /></td>
    <td><span className="cm-bd-rule-text">{rule}</span></td>
    <td className="right"><b className={`cm-bd-result${deduction ? " is-deduction" : ""}`}>{amount}</b></td>
  </tr>
);

const ConceptAutomaticRow = ({ label, hint, rule, amount, deduction = false, emphasis = false }) => (
  <tr className={`cm-bd-concept cm-bd-automatic-row ${emphasis ? "is-emphasis" : ""}`}>
    <td><b>{label}</b>{hint && <small>{hint}</small>}</td>
    <td><span className="cm-bd-auto-value">Automático</span></td>
    <td><span className="cm-bd-rule-text">{rule}</span></td>
    <td className="right"><b className={`cm-bd-result${deduction ? " is-deduction" : ""}`}>{amount}</b></td>
  </tr>
);

const ConceptSubgroup = ({ children }) => (
  <tr className="cm-bd-subgroup"><td colSpan={4}>{children}</td></tr>
);

const ConceptGroup = ({ icon, title, description, enabled, onToggle, values, amount, locked, showMeta = true, children }) => <>
  <tr className={`cm-bd-group ${enabled ? "" : "inactive"}`}>
    <td colSpan={2}>
      <span className="cm-bd-group-title">
        <span className="cm-bd-group-icon">{createElement(icon)}</span>
        <span><b>{title}</b><small>{description}</small></span>
      </span>
    </td>
    {showMeta ? <td colSpan={2}>
      <div className="cm-bd-group-meta"><ConceptMeta enabled={enabled} onToggle={onToggle} values={values} amount={amount} locked={locked} /></div>
    </td> : <td colSpan={2} />}
  </tr>
  {children}
</>;

function Kpi({ icon: Icon, label, value, detail, accent }) {
  return <div className="cm-kpi"><span className={`cm-kpi-icon ${accent || ""}`}>{createElement(Icon)}</span><div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div></div>;
}

const blankManualValues = Object.fromEntries(manualColumns.map(item => [item.key, ""]));
const initialManualValues = MODO_MOCK ? { ...blankManualValues, ...defaultManualValues } : blankManualValues;
const defaultApplies = { base: true, financiamiento: true, adicionales: true, ajustes: true };
const compactPrimaryKeys = new Set(["factura", "cliente", "modelo", "version", "vin", "fechaFactura", "valorFactura", "utilidadBruta", "margen"]);
const compactAdditionalColumns = commissionColumns.filter(item => !compactPrimaryKeys.has(item.key));
const breakdownTableKeys = [
  ["vendedor", "Asesor", "Datos de la operación"], ["factura", "Factura", "Datos de la operación"], ["cliente", "Cliente", "Datos de la operación"], ["agencia", "Agencia", "Datos de la operación"],
  ["base", "Comisión base (%)", "Comisión base e incentivos", "percent"], ["incentivo", "Incentivo individual ($)", "Comisión base e incentivos", "money"],
  ["calcComisionBase", "Base calculada", "Comisión base e incentivos", "money"],
  ["tipoFin", "Tipo de operación", "Financiamiento"], ["financiera", "Financiera", "Financiamiento"], ["incentivoFin", "Incentivo financiero ($)", "Financiamiento", "money"],
  ["accesorios", "Importe de accesorios ($)", "Accesorios", "money"], ["pctAccesorios", "Comisión de accesorios (%)", "Accesorios", "percent"], ["calcComisionAccesorios", "Comisión calculada de accesorios", "Accesorios", "money"],
  ["seguro", "Seguro contratado", "Seguros y garantías"], ["incentivoSeguro", "Incentivo por seguro ($)", "Seguros y garantías", "money"], ["garantia", "Garantía extendida ($)", "Seguros y garantías", "money"],
  ["longDrive", "Long Drive ($)", "Seguros y garantías", "money"], ["sap", "SAP ($)", "Seguros y garantías", "money"], ["adicionales", "Otros accesorios ($)", "Seguros y garantías", "money"],
  ["bono", "Bono comercial ($)", "Bonos y ajustes", "money"], ["bonificaciones", "Bonificaciones adicionales ($)", "Bonos y ajustes", "money"], ["positivo", "Ajuste positivo ($)", "Bonos y ajustes", "money"],
  ["negativo", "Ajuste negativo ($)", "Bonos y ajustes", "money"], ["provisiones", "Provisiones ($)", "Bonos y ajustes", "money"],
  ["resultadoComisionBase", "Comisión base calculada", "Resultados automáticos", "money"], ["calcComisionAccesorios", "Comisión por accesorios", "Resultados automáticos", "money"],
  ["calcComisionFinanciamiento", "Comisión por financiamiento", "Resultados automáticos", "money"], ["calcComisionSegurosGarantias", "Comisión por seguros y garantías", "Resultados automáticos", "money"],
  ["calcBonos", "Total de bonos", "Resultados automáticos", "money"], ["calcAjustesDeducciones", "Total de ajustes y deducciones", "Resultados automáticos", "money"],
  ["calcComisionBruta", "Subtotal de comisiones", "Resultados automáticos", "money"], ["calcComisionNeta", "Comisión neta", "Resultados automáticos", "money"],
].map(([key, label, category, format]) => ({ key, label, category, source: category === "Resultados automáticos" || key.startsWith("calc") ? "calculated" : category === "Datos de la operación" ? "automatic" : "manual", format }));
const breakdownTableColumns = breakdownTableKeys;
const initialOperationFilters = { operacion: null, vehiculo: null, fecha: null, valor: null, utilidad: null };
const periodLabels = {
  ALL: "01 ene–31 dic 2026", ENE: "01–31 ene 2026", FEB: "01–28 feb 2026", MAR: "01–31 mar 2026",
  ABR: "01–30 abr 2026", MAY: "01–31 may 2026", JUN: "01–30 jun 2026", JUL: "01–31 jul 2026",
  AGO: "01–31 ago 2026", SEP: "01–30 sep 2026", OCT: "01–31 oct 2026", NOV: "01–30 nov 2026", DIC: "01–31 dic 2026",
};

function calculateCommission(operation, values, enabled) {
  const base = enabled.base ? operation.detalle.utilidadBruta * (+values.base || 0) / 100 : 0;
  const accessories = enabled.adicionales ? (+values.accesorios || 0) * (+values.pctAccesorios || 0) / 100 : 0;
  const warranties = enabled.adicionales ? (+values.garantia || 0) + (+values.longDrive || 0) + (+values.sap || 0) + (+values.adicionales || 0) : 0;
  const gross = base + (enabled.base ? (+values.incentivo || 0) : 0) + (enabled.financiamiento ? (+values.incentivoFin || 0) : 0) + accessories + (enabled.adicionales ? (+values.incentivoSeguro || 0) : 0) + warranties + (enabled.ajustes ? (+values.bono || 0) + (+values.bonificaciones || 0) : 0);
  const adjustments = enabled.ajustes ? (+values.positivo || 0) - (+values.negativo || 0) : 0;
  return { base, accessories, warranties, gross, adjustments, net: gross + adjustments - (enabled.ajustes ? (+values.provisiones || 0) : 0) };
}

export default function Comisiones() {
  const operationVersionsRef = useRef(new Map());
  const pinnedOperationRef = useRef(null);
  const tableWrapRef = useRef(null);
  const tableHeadRef = useRef(null);
  const [tableHeadHeight, setTableHeadHeight] = useState(34);
  const [mockInitial] = useState(() => (MODO_MOCK ? readMockStore() : {}));
  const mockStoreRef = useRef(mockInitial);
  const [tableWidth, setTableWidth] = useState(0);
  const [asesorId, setAsesorId] = useState(1);
  const [asesorConsulta, setAsesorConsulta] = useState(null);
  const [operacionId, setOperacionId] = useState(101);
  const [expandedId, setExpandedId] = useState(null);
  const [selectedOperation, setSelectedOperation] = useState(null);
  const [conceptsOpen, setConceptsOpen] = useState(true);
  const [buscaAsesor, setBuscaAsesor] = useState("");
  const [buscaOperacion, setBuscaOperacion] = useState("");
  const [operationFilters, setOperationFilters] = useState(initialOperationFilters);
  const [orden, setOrden] = useState("nombre");
  const [agencia, setAgencia] = useState("Todas");
  const [viewMode, setViewMode] = useState("table");
  const [advisorsCollapsed, setAdvisorsCollapsed] = useState(false);
  const [periodFilter, setPeriodFilter] = useState("NOV");
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState("success");
  const [confirmar, setConfirmar] = useState(false);
  const [guardandoComision, setGuardandoComision] = useState(false);
  const [facturaOperacion, setFacturaOperacion] = useState(null);
  const [versionRegistro, setVersionRegistro] = useState(null);
  const [resultadoCalculo, setResultadoCalculo] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [datosApi, setDatosApi] = useState({ agencias: [], asesores: [], operaciones: [], kpis: null, cargando: true, error: null });
  const [manualByOperation, setManualByOperation] = useState(() => Object.fromEntries(
    Object.entries(mockInitial).map(([id, entry]) => [id, { ...initialManualValues, ...normalizeManualValues(entry.manual || {}) }]),
  ));
  const [appliesByOperation, setAppliesByOperation] = useState(() => Object.fromEntries(
    Object.entries(mockInitial).map(([id, entry]) => [id, { ...defaultApplies, ...(entry.aplica || {}) }]),
  ));
  const [savedMetaByOperation, setSavedMetaByOperation] = useState(() => Object.fromEntries(
    Object.entries(mockInitial).map(([id, entry]) => [id, { updatedAt: entry.updatedAt || null, validatedAt: entry.validatedAt || null, saved: entry.saved !== false }]),
  ));
  const [dirtyByOperation, setDirtyByOperation] = useState({});
  const [tableState, setTableState] = useState({ search: "", agency: "", advisor: "", period: "11 2026", unitType: "", columnFilters: {}, visibleColumns: commissionColumns.map(item => item.key), pageSize: COMMISSION_PAGE_SIZE, page: 1, sortKey: "factura", sortDirection: "asc" });
  const [completionKey, setCompletionKey] = useState(null);

  useEffect(() => {
    const node = tableWrapRef.current;
    if (!node) return undefined;
    const updateWidth = () => setTableWidth(node.clientWidth);
    updateWidth();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(updateWidth) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [viewMode]);

  useEffect(() => {
    const node = tableHeadRef.current;
    if (!node) return undefined;
    const updateHeight = () => setTableHeadHeight(Math.ceil(node.getBoundingClientRect().height));
    updateHeight();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(updateHeight) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [viewMode, datosApi.cargando]);
  const baseRequestKey = JSON.stringify(commissionPageParams({
    period: periodFilter, agency: agencia, view: viewMode,
    page: tableState.page, pageSize: tableState.pageSize,
    search: viewMode === "workspace" ? buscaOperacion : tableState.search,
    advisor: viewMode === "workspace" ? asesorConsulta : tableState.advisor,
    unitType: viewMode === "workspace" ? "" : tableState.unitType,
    sortKey: viewMode === "workspace" ? "fechaFactura" : tableState.sortKey,
    sortDirection: viewMode === "workspace" ? "desc" : tableState.sortDirection,
  }));
  const requestKey = JSON.stringify({ ...JSON.parse(baseRequestKey), _complete: completionKey === baseRequestKey });

  useEffect(() => {
    let activo = true;
    const { _complete: completar, ...params } = JSON.parse(requestKey);
    const fail = error => { if (activo) setDatosApi(current => ({ ...current, error: error.message })); };
    const timer = window.setTimeout(() => {
      setDatosApi(current => ({ ...current, operaciones: [], cargando: true, error: null }));
      comisionesService.cargarWorkspace(params, { completar }).then(operaciones => {
        if (!activo) return;
        setDatosApi(current => ({ ...current, operaciones: operaciones.results || [], asesores: operaciones.asesores || [], kpis: operaciones.kpis, totalOperaciones: operaciones.count, partial: Boolean(operaciones.partial), cargando: false, requestKey }));
        if (operaciones.partial && !completar) setCompletionKey(baseRequestKey);
        const primera = (operaciones.results || [])[0];
        if (params.vista === "calculadora") {
          setAsesorId(params.asesor ? (MODO_MOCK ? params.asesor : `${params.agencia_asesor}|${params.asesor}`) : primera?.asesorId ?? null);
        }
        setOperacionId(current => operaciones.results?.some(item => item.id === current) || (params.vista === "calculadora" && pinnedOperationRef.current === current) ? current : primera?.id ?? null);
        setExpandedId(current => (current !== null && operaciones.results?.some(item => item.id === current)) ? current : null);
        const lastPage = pageInfo(operaciones.count, params.page, params.page_size).pages;
        if (params.page > lastPage) {
          setTableState(current => ({ ...current, page: lastPage }));
        }
      }).catch(error => { fail(error); if (activo) setDatosApi(current => ({ ...current, operaciones: [], totalOperaciones: 0, partial: false, cargando: false, requestKey })); });
    }, params.buscar ? 300 : 0);
    return () => { activo = false; window.clearTimeout(timer); };
  }, [requestKey, baseRequestKey]);

  useEffect(() => {
    let activo = true;
    comisionesService.cargarAgencias().then(data => {
      if (activo) setDatosApi(current => ({ ...current, agencias: data.results || [] }));
    }).catch(error => {
      if (activo) setDatosApi(current => ({ ...current, error: error.message }));
    });
    return () => { activo = false; };
  }, []);

  const asesoresBase = useMemo(() => datosApi.asesores.length ? datosApi.asesores : (MODO_MOCK ? asesoresDemo : []), [datosApi.asesores]);
  const operacionesBase = useMemo(() => datosApi.operaciones.length ? datosApi.operaciones : (MODO_MOCK ? operacionesDemo : []), [datosApi.operaciones]);
  const asesor = asesoresBase.find((item) => item.id === asesorId) || {};
  const paginaCargando = datosApi.cargando || datosApi.requestKey !== requestKey;
  const k = paginaCargando ? null : datosApi.kpis;
  const modoDemo = MODO_MOCK;
  const pagination = pageInfo(datosApi.totalOperaciones || 0, tableState.page, tableState.pageSize);
  const changePage = page => {
    if (paginaCargando || guardando || page < 1) return;
    if (datosApi.partial && page === tableState.page + 1) {
      setCompletionKey(baseRequestKey);
      return;
    }
    if (page > pagination.pages) return;
    pinnedOperationRef.current = null;
    setOperacionId(null);
    setExpandedId(null);
    setTableState(current => ({ ...current, page, columnFilters: {} }));
    setOperationFilters(initialOperationFilters);
  };
  const asesores = useMemo(() => asesoresBase.filter(a => `${a.nombre} ${a.agencia}`.toLowerCase().includes(buscaAsesor.toLowerCase()) && (agencia === "Todas" || a.agencia === agencia)).sort((a, b) => orden === "nombre" ? (a.nombre || "").localeCompare(b.nombre || "") : (b[orden] || 0) - (a[orden] || 0)), [asesoresBase, buscaAsesor, orden, agencia]);
  const tableRows = useMemo(() => operacionesBase.map(item => {
    const manual = manualByOperation[item.id] || { ...initialManualValues, ...normalizeManualValues(item.datos_manuales) };
    const enabled = appliesByOperation[item.id] || { ...defaultApplies, ...manual._aplica };
    const saved = item.datos_calculados || {};
    const preview = calculateCommission(item, manual, enabled);
    const calc = MODO_MOCK ? preview : { base: saved.calcComisionBase, accessories: saved.calcComisionAccesorios, warranties: saved.calcGarantias, gross: saved.calcComisionBruta, adjustments: saved.calcAjustes, net: saved.calcComisionNeta };
     const financing = enabled.financiamiento ? (+manual.incentivoFin || 0) : 0;
     const insuranceGuarantees = enabled.adicionales ? (+manual.incentivoSeguro || 0) + calc.warranties : 0;
     const bonuses = enabled.ajustes ? (+manual.bono || 0) + (+manual.bonificaciones || 0) : 0;
     const deductions = enabled.ajustes ? calc.adjustments - (+manual.provisiones || 0) : 0;
     return { id: item.id, asesorId: item.asesorId, ...item.detalle, factura: item.factura, margen: item.margen, ...manual, ...saved, _aplica: enabled, _estimated: !MODO_MOCK,
       _preview: { calcComisionBase: preview.base, resultadoComisionBase: preview.base, calcComisionAccesorios: preview.accessories, calcComisionFinanciamiento: financing, calcComisionSegurosGarantias: (enabled.adicionales ? (+manual.incentivoSeguro || 0) : 0) + preview.warranties, calcBonos: bonuses, calcAjustesDeducciones: preview.net - preview.gross, calcComisionBruta: preview.gross, calcComisionNeta: preview.net },
       calcComisionBase: calc.base, resultadoComisionBase: calc.base, calcComisionAccesorios: calc.accessories, calcGarantias: calc.warranties, calcComisionFinanciamiento: financing, calcComisionSegurosGarantias: insuranceGuarantees, calcBonos: bonuses, calcAjustesDeducciones: deductions, calcComisionBruta: calc.gross, calcAjustes: calc.adjustments, calcComisionNeta: calc.net };
  }), [operacionesBase, manualByOperation, appliesByOperation]);
  const tableRowsById = useMemo(() => new Map(tableRows.map(row => [row.id, row])), [tableRows]);
  const advisorOperations = operacionesBase.filter(op => op.asesorId === asesorId);
  const matchesColumn = (selected, value) => !selected || selected.includes(String(value ?? "—"));
  const operaciones = advisorOperations.filter(op => matchesColumn(operationFilters.operacion, `${op.factura} — ${op.cliente}`) &&
    matchesColumn(operationFilters.vehiculo, `${op.modelo} — ${op.version}`) && matchesColumn(operationFilters.fecha, op.fecha) &&
    matchesColumn(operationFilters.valor, money(op.valor)) && matchesColumn(operationFilters.utilidad, `${money(op.utilidad)} · ${op.margen}%`) &&
    compactAdditionalColumns.every(item => matchesColumn(operationFilters[item.key], formatCommissionCell(tableRowsById.get(op.id)?.[item.key], item.format))));
  const operacion = operacionesBase.find((item) => item.id === operacionId) || (viewMode === "workspace" && selectedOperation?.id === operacionId ? selectedOperation : null) || operaciones[0] || operacionesBase[0] || null;
  const d = operacion?.detalle || {};
  const form = (operacion && manualByOperation[operacion.id]) || { ...initialManualValues, ...normalizeManualValues(operacion?.datos_manuales) };
  const aplica = (operacion && appliesByOperation[operacion.id]) || defaultApplies;
  const validated = form.estatusLiquidacion === "Validada";
  const dirty = Boolean(operacion && dirtyByOperation[operacion.id]);
  const savedMeta = operacion ? savedMetaByOperation[operacion.id] : null;
  const lastUpdated = savedMeta?.updatedAt || operacion?.fecha_actualizacion || operacion?.calculado_en || null;
  const validationTimestamp = savedMeta?.validatedAt || (validated ? lastUpdated : null);
  const hasSavedRecord = Boolean(
    savedMeta?.saved ||
    operacion?.fecha_actualizacion ||
    operacion?.calculado_en ||
    operacion?.version_registro_guardada != null ||
    ["Borrador", "Calculada", "Guardada", "Validada"].includes(operacion?.estado) ||
    (operacion?.datos_manuales && Object.keys(operacion.datos_manuales).length > 0),
  );
  const commissionStatus = validated ? "Validada" : (dirty || !hasSavedRecord ? "Pendiente" : "Borrador");
  const statusKey = commissionStatus.toLowerCase();
  const StatusIcon = validated ? ShieldCheck : commissionStatus === "Pendiente" ? CircleAlert : FilePenLine;
  const set = (key, value) => {
    if (!operacion || validated) return;
    setManualByOperation(current => ({ ...current, [operacion.id]: { ...initialManualValues, ...form, ...current[operacion.id], [key]: value } }));
    setDirtyByOperation(current => ({ ...current, [operacion.id]: true }));
  };
  const setAplica = updater => {
    if (!operacion || validated) return;
    setAppliesByOperation(current => ({ ...current, [operacion.id]: typeof updater === "function" ? updater(current[operacion.id] || aplica) : updater }));
    setDirtyByOperation(current => ({ ...current, [operacion.id]: true }));
  };
  const updateTableField = (key, value, format) => {
    if (key === "_aplica") {
      setAplica(current => ({ ...current, ...value }));
      return;
    }
    const nextValue = format === "money" || format === "percent" ? sanitizeDecimal(value) : value;
    set(key, nextValue);
  };
  const toggleConcept = (key, value) => setAplica(current => ({ ...current, [key]: value }));
  const calculation = MODO_MOCK ? calculateCommission(operacion || { detalle: {} }, form, aplica) : {
    base: resultadoCalculo?.calcComisionBase ?? null,
    accessories: resultadoCalculo?.calcComisionAccesorios ?? null,
    warranties: resultadoCalculo?.calcGarantias ?? null,
    gross: resultadoCalculo?.calcComisionBruta ?? null,
    adjustments: resultadoCalculo?.calcAjustes ?? null,
    net: resultadoCalculo?.calcComisionNeta ?? null,
  };
  const { base, accessories: accesorios, warranties: garantias, gross: bruta, adjustments: ajustes, net: neta } = calculation;
  const subtotalComisiones = bruta === null || bruta === undefined || bruta === "" ? null : Number(bruta);
  const ajustesYDeducciones = subtotalComisiones === null || neta === null || neta === undefined || neta === "" ? null : Number(neta) - subtotalComisiones;
  const notify = (message, type = "success") => { setToastType(type); setToast(message); window.setTimeout(() => setToast(""), 2600); };

  useEffect(() => {
    // No reutilizar una versión ni resultados de otra operación durante la consulta.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVersionRegistro(null);
    setResultadoCalculo(null);
    if (!operacion?.clave || MODO_MOCK) return undefined;
    let activo = true;
    comisionesService.cargarDetalle(operacion, { desdeListado: true }).then((detalle) => {
      if (!activo) return;
      const guardado = detalle.registro_guardado || {};
      const manualGuardado = normalizeManualValues(guardado.datos_manuales || detalle.datos_manuales || {});
      setManualByOperation(current => ({
        ...current,
        [operacion.id]: current[operacion.id] || {
          ...initialManualValues,
          ...Object.fromEntries(Object.entries(manualGuardado).map(([key, value]) => [key, value ?? ""])),
        },
      }));
      setAppliesByOperation(current => ({ ...current, [operacion.id]: current[operacion.id] || { ...defaultApplies, ...(manualGuardado._aplica || {}) } }));
      if (!operationVersionsRef.current.has(operacion.id)) operationVersionsRef.current.set(operacion.id, guardado.version_registro ?? null);
      setVersionRegistro(operationVersionsRef.current.get(operacion.id));
      const savedAt = guardado.fecha_actualizacion || detalle.fecha_actualizacion || null;
      if (savedAt) {
        setSavedMetaByOperation(current => ({
          ...current,
          [operacion.id]: {
            ...(current[operacion.id] || {}),
            updatedAt: savedAt,
            validatedAt: manualGuardado.estatusLiquidacion === "Validada" ? savedAt : (current[operacion.id]?.validatedAt ?? null),
            saved: true,
          },
        }));
      }
      setResultadoCalculo(guardado.datos_calculados || detalle.datos_calculados || null);
    }).catch((error) => notify(`No se pudo recuperar la captura: ${error.message}`, "error"));
    return () => { activo = false; };
    // La identidad de `operacion` cambia en cada render; sólo nos interesa su clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operacion?.id]);

  const persistir = async (accion, mensaje, { validar = false } = {}) => {
    if (!operacion) return false;
    const esValidacion = validar || accion === comisionesService.guardarComision;
    if (validated && !esValidacion) return false;
    if (!MODO_MOCK && !operacion?.clave) {
      notify("La factura no tiene una clave persistible.", "error");
      return false;
    }
    setGuardando(true);
    try {
      if (MODO_MOCK) {
        const updatedAt = new Date().toISOString();
        const nextManual = {
          ...initialManualValues,
          ...form,
          estatusLiquidacion: esValidacion ? "Validada" : (form.estatusLiquidacion === "Validada" ? "Validada" : ""),
        };
        const nextAplica = { ...defaultApplies, ...aplica };
        const nextMeta = {
          updatedAt,
          validatedAt: esValidacion ? updatedAt : (savedMetaByOperation[operacion.id]?.validatedAt ?? null),
          saved: true,
        };
        setManualByOperation(current => ({ ...current, [operacion.id]: nextManual }));
        setAppliesByOperation(current => ({ ...current, [operacion.id]: nextAplica }));
        setDirtyByOperation(current => ({ ...current, [operacion.id]: false }));
        setSavedMetaByOperation(current => ({ ...current, [operacion.id]: nextMeta }));
        mockStoreRef.current = {
          ...mockStoreRef.current,
          [operacion.id]: { manual: nextManual, aplica: nextAplica, ...nextMeta },
        };
        try {
          window.localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(mockStoreRef.current));
        } catch {
          // El guardado en memoria sigue disponible aunque el navegador bloquee localStorage.
        }
        notify(mensaje);
        return true;
      }
      const manualToSend = esValidacion ? { ...form, estatusLiquidacion: "Validada" } : form;
      const payload = construirPayload(operacion, manualToSend, aplica, versionRegistro);
      const respuesta = await accion(payload);
      const updatedAt = respuesta.fecha_actualizacion || respuesta.operacion?.fecha_actualizacion || respuesta.calculado_en || new Date().toISOString();
      const savedRaw = respuesta.datos_manuales || respuesta.operacion?.datos_manuales || manualToSend;
      const savedManual = {
        ...initialManualValues,
        ...Object.fromEntries(Object.entries(normalizeManualValues(savedRaw)).map(([key, value]) => [key, value ?? ""])),
      };
      const savedApplies = { ...defaultApplies, ...(savedRaw?._aplica || respuesta.operacion?._aplica || aplica) };
      setVersionRegistro(respuesta.version_registro ?? versionRegistro);
      operationVersionsRef.current.set(operacion.id, respuesta.version_registro ?? versionRegistro);
      setResultadoCalculo(respuesta.datos_calculados || null);
      setManualByOperation(current => ({ ...current, [operacion.id]: savedManual }));
      setAppliesByOperation(current => ({ ...current, [operacion.id]: savedApplies }));
      setDirtyByOperation(current => ({ ...current, [operacion.id]: false }));
      setSavedMetaByOperation(current => ({
        ...current,
        [operacion.id]: {
          updatedAt,
          validatedAt: esValidacion ? updatedAt : (current[operacion.id]?.validatedAt ?? null),
          saved: true,
        },
      }));
      if (respuesta.operacion) {
        const savedOperation = { ...respuesta.operacion, fecha_actualizacion: respuesta.operacion.fecha_actualizacion || updatedAt };
        setDatosApi(current => ({ ...current, operaciones: current.operaciones.map(item => item.id === savedOperation.id ? savedOperation : item) }));
        setSelectedOperation(current => current?.id === savedOperation.id ? savedOperation : current);
      }
      notify(`${mensaje}${respuesta.calculo?.aviso ? ` · ${respuesta.calculo.aviso}` : ""}`);
      return true;
    } catch (error) {
      notify(`Error al guardar: ${error.message}`, "error");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const selectAsesor = id => {
    if (guardando) return;
    pinnedOperationRef.current = null;
    setAsesorId(id); setAsesorConsulta(id); setOperacionId(null); setExpandedId(null);
    setTableState(current => ({ ...current, page: 1 }));
    setOperationFilters(initialOperationFilters);
  };
  const changeAgencia = value => {
    if (guardando) return;
    pinnedOperationRef.current = null; setOperacionId(null); setExpandedId(null);
    setAgencia(value); setAsesorConsulta(null); setAsesorId(null);
    setTableState(current => ({ ...current, agency: value === "Todas" ? "" : value, advisor: "", page: 1, columnFilters: {} }));
  };
  const changePeriod = value => {
    if (guardando) return;
    pinnedOperationRef.current = null; setOperacionId(null); setExpandedId(null);
    setPeriodFilter(value); setAsesorConsulta(null); setAsesorId(null);
    setTableState(current => ({ ...current, period: value === "ALL" ? "" : `${MONTH_KEYS.indexOf(value) + 1} 2026`, advisor: "", page: 1, columnFilters: {} }));
  };
  const changeOperationSearch = value => {
    pinnedOperationRef.current = null; setOperacionId(null); setExpandedId(null);
    setBuscaOperacion(value);
    setTableState(current => ({ ...current, page: 1 }));
    setOperationFilters(initialOperationFilters);
  };
  const changeView = value => {
    if (guardando) return;
    if (value === "workspace" && operacion) {
      setAsesorConsulta(operacion.asesorId); setOperacionId(operacion.id); setExpandedId(operacion.id);
      setSelectedOperation(operacion); pinnedOperationRef.current = operacion.id;
    }
    setViewMode(value);
    setTableState(current => ({ ...current, page: 1, columnFilters: {} }));
  };
  const nextOperation = () => {
    if (paginaCargando || guardando) return;
    const next = operaciones[operaciones.findIndex(item => item.id === operacionId) + 1];
    if (next) { pinnedOperationRef.current = null; setOperacionId(next.id); setExpandedId(current => (current === null ? null : next.id)); }
    else changePage(tableState.page + 1);
  };
  const toggleOperationRow = id => {
    if (guardando) return;
    if (expandedId === id) { setExpandedId(null); return; }
    setOperacionId(id);
    setExpandedId(id);
  };
  const selectTableOperation = row => {
    if (!guardando && !paginaCargando) {
      setAsesorId(row.asesorId);
      setAsesorConsulta(row.asesorId);
      setOperacionId(row.id);
      setExpandedId(current => current === row.id ? null : row.id);
      setSelectedOperation(operacionesBase.find(item => item.id === row.id));
      pinnedOperationRef.current = row.id;
    }
  };
  const openInvoice = row => {
    const selected = operacionesBase.find(item => item.id === row.id) || row;
    setFacturaOperacion(selected);
  };
  const saveInvoice = async manual => {
    const operation = facturaOperacion;
    if (!operation?.clave && !MODO_MOCK) throw new Error("La factura no tiene una clave persistible.");
    const currentManual = manualByOperation[operation.id] || operation.datos_manuales || {};
    if (normalizeManualValues(currentManual).estatusLiquidacion === "Validada") {
      const lockedError = new Error("La comisión ya está validada y no admite modificaciones.");
      notify(lockedError.message, "error");
      throw lockedError;
    }
    const mergedManual = { ...initialManualValues, ...normalizeManualValues(currentManual), ...manual };
    const nextAplica = { ...defaultApplies, ...(appliesByOperation[operation.id] || {}) };
    const payload = construirPayload(operation, mergedManual, nextAplica, operationVersionsRef.current.get(operation.id) ?? operation.version_registro_guardada ?? null);
    try {
      const response = await comisionesService.guardarBorrador(payload);
      const updatedAt = response.fecha_actualizacion || response.operacion?.fecha_actualizacion || new Date().toISOString();
      const savedOperation = {
        ...(response.operacion || { ...operation, datos_manuales: mergedManual }),
        fecha_actualizacion: response.operacion?.fecha_actualizacion || response.fecha_actualizacion || operation.fecha_actualizacion,
      };
      const savedManual = { ...initialManualValues, ...normalizeManualValues(savedOperation.datos_manuales || mergedManual) };
      const savedMeta = { ...(savedMetaByOperation[operation.id] || {}), updatedAt, saved: true };
      operationVersionsRef.current.set(operation.id, response.version_registro ?? operation.version_registro_guardada ?? null);
      setManualByOperation(current => ({ ...current, [operation.id]: savedManual }));
      setDirtyByOperation(current => ({ ...current, [operation.id]: false }));
      setSavedMetaByOperation(current => ({ ...current, [operation.id]: { ...(current[operation.id] || {}), ...savedMeta } }));
      if (MODO_MOCK) {
        mockStoreRef.current = {
          ...mockStoreRef.current,
          [operation.id]: { manual: savedManual, aplica: nextAplica, ...savedMeta },
        };
        try {
          window.localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(mockStoreRef.current));
        } catch {
          // El guardado en memoria sigue disponible aunque el navegador bloquee localStorage.
        }
      }
      setDatosApi(current => ({ ...current, operaciones: current.operaciones.map(item => item.id === operation.id ? savedOperation : item) }));
      setSelectedOperation(current => current?.id === operation.id ? savedOperation : current);
      setFacturaOperacion(null);
      notify("Cambios de factura guardados correctamente");
    } catch (error) {
      notify(`Error al guardar cambios: ${error.message}`, "error");
      throw error;
    }
  };
  const requestValidation = () => {
    if (!operacion || validated || guardando || guardandoComision) return;
    if (!MODO_MOCK && (neta === null || neta === undefined || neta === "")) {
      notify("Recalcula la comisión antes de validarla.", "error");
      return;
    }
    setConfirmar(true);
  };
  const confirmSaveCommission = async () => {
    setGuardandoComision(true);
    const saved = await persistir(comisionesService.guardarComision, "Comisión validada correctamente", { validar: true });
    setGuardandoComision(false);
    if (saved) setConfirmar(false);
  };

  const systemFields = [["Vendedor", d.vendedor], ["Cliente", d.cliente], ["Agencia", d.agencia], ["Modelo / versión", `${d.modelo} ${d.version}`], ["VIN", d.vin], ["Factura", d.numeroFactura], ["Fecha factura", d.fechaFactura], ["Valor factura", money(d.valorFactura)], ["Utilidad bruta", money(d.utilidadBruta)]];
  const facturaValidada = Boolean(facturaOperacion && (manualByOperation[facturaOperacion.id] || facturaOperacion.datos_manuales || {}).estatusLiquidacion === "Validada");

  const breakdown = operacion ? <section className={`cm-bd ${validated ? "is-validated" : ""}`.trim()}>
    <header className="cm-bd-head">
      <div>
        <span className="cm-bd-kicker">Desglose de comisiones</span>
        <h3>Factura {operacion.factura || "—"}</h3>
        <p>{d.modelo} {d.version} · {d.cliente} · VIN {d.vin}</p>
        {operacion.requiere_revision_origen && <small className="cm-bd-warning">Requiere revisión de origen</small>}
      </div>
      <div className="cm-bd-head-side">
        <div className={`cm-bd-state cm-bd-state--${statusKey}`}>
          <span className="cm-bd-state-status">
            <small>Estado de comisión</small>
            <Status><StatusIcon className="cm-bd-state-icon" /> {commissionStatus}</Status>
            {validated && validationTimestamp && <small className="cm-bd-validated-at">Validada el {formatLastUpdated(validationTimestamp)}</small>}
          </span>
          <span className="cm-bd-updated">
            <Clock3 />
            <span><small>Última actualización</small><b>{formatLastUpdated(lastUpdated)}</b></span>
          </span>
        </div>
        <div className="cm-bd-summary">
          <span><small>Valor factura</small><b>{money(d.valorFactura)}</b></span>
          <span><small>Utilidad bruta</small><b>{money(d.utilidadBruta)}</b></span>
          <span><small>Comisión neta</small><b>{money(neta)}</b></span>
        </div>
      </div>
    </header>
    <button type="button" className="cm-bd-toggle" aria-expanded={conceptsOpen} onClick={() => setConceptsOpen(value => !value)}>
      <span><Settings /> Conceptos configurables <em>Los importes se recalculan automáticamente</em></span>
      <span className="cm-bd-toggle-amount">{money(neta)} <ChevronDown className={conceptsOpen ? "open" : ""} /></span>
    </button>
    {conceptsOpen && <div className="cm-bd-body">
      <div className="cm-bd-layout">
        <div className="cm-bd-main">
          <table className="cm-bd-table">
            <thead><tr><th>Concepto</th><th>Base / Valor</th><th>% / Regla</th><th className="right">Importe</th></tr></thead>
            <tbody>
              <ConceptGroup icon={Percent} title="Comisión base e incentivos" description="Calculada sobre la utilidad bruta" enabled={aplica.base} onToggle={value => toggleConcept("base", value)} values={[form.base, form.incentivo]} amount={base + (+form.incentivo || 0)} locked={validated}>
                <tr className="cm-bd-concept cm-bd-base-row">
                  <td colSpan={4}>
                    <div className="cm-bd-inline-fields">
                      <label className="cm-bd-inline-field">
                        <span>Comisión base</span>
                        <ConceptInput value={form.base} onChange={value => set("base", value)} disabled={validated || !aplica.base} prefix="" suffix="%" />
                      </label>
                      <label className="cm-bd-inline-field">
                        <span>Incentivo individual</span>
                        <ConceptInput value={form.incentivo} onChange={value => set("incentivo", value)} disabled={validated || !aplica.base} />
                      </label>
                      <div className="cm-bd-inline-field">
                        <span>Base calculada</span>
                        <div className="cm-bd-calc-box">{money(aplica.base ? base : 0)}</div>
                      </div>
                    </div>
                  </td>
                </tr>
              </ConceptGroup>
              <ConceptGroup icon={WalletCards} title="Financiamiento" description="Producto y financiera de la operación" enabled={aplica.financiamiento} onToggle={value => toggleConcept("financiamiento", value)} values={[form.tipoFin, form.financiera, form.incentivoFin]} amount={+form.incentivoFin || 0} locked={validated}>
                <ConceptFieldRow label="Tipo" hint="Forma de financiamiento de la operación">
                  <ConceptSelect value={form.tipoFin} onChange={value => set("tipoFin", value)} disabled={validated || !aplica.financiamiento} options={["Crédito", "Contado"]} />
                </ConceptFieldRow>
                <ConceptFieldRow label="Financiera" hint="Institución que otorga el financiamiento">
                  <ConceptCombo value={form.financiera} onChange={value => set("financiera", value)} disabled={validated || !aplica.financiamiento} options={["Volkswagen Financial Services", "Otra financiera", "No aplica"]} listId="cm-bd-financieras" />
                </ConceptFieldRow>
                <ConceptValueRow label="Incentivo financiero" hint="Incentivo de la financiera" rule="Se suma al subtotal" value={form.incentivoFin} onChange={value => set("incentivoFin", value)} disabled={validated || !aplica.financiamiento} amount={money(aplica.financiamiento ? (+form.incentivoFin || 0) : 0)} />
              </ConceptGroup>
              <ConceptGroup icon={Plus} title="Productos adicionales" description="Accesorios, seguros y garantías" enabled={aplica.adicionales} onToggle={value => toggleConcept("adicionales", value)} values={[form.accesorios, form.pctAccesorios, form.seguro, form.incentivoSeguro, form.garantia, form.longDrive, form.sap, form.adicionales]} amount={accesorios + (+form.incentivoSeguro || 0) + garantias} locked={validated}>
                <ConceptSubgroup>Accesorios</ConceptSubgroup>
                <ConceptRow label="Accesorios" hint="Importe y porcentaje de comisión" base={<ConceptInput value={form.accesorios} onChange={value => set("accesorios", value)} disabled={validated || !aplica.adicionales} />} rule={<ConceptInput value={form.pctAccesorios} onChange={value => set("pctAccesorios", value)} disabled={validated || !aplica.adicionales} prefix="" suffix="%" />} amount={money(aplica.adicionales ? accesorios : 0)} />
                <ConceptSubgroup>Seguros y garantías</ConceptSubgroup>
                <ConceptFieldRow label="Seguro contratado" hint="Indica si la operación incluye seguro">
                  <ConceptSelect value={form.seguro} onChange={value => set("seguro", value)} disabled={validated || !aplica.adicionales} options={["Sí", "No"]} />
                </ConceptFieldRow>
                <ConceptValueRow label="Incentivo seguro" hint="Comisión por seguro" rule="Se suma al subtotal" value={form.incentivoSeguro} onChange={value => set("incentivoSeguro", value)} disabled={validated || !aplica.adicionales} amount={money(aplica.adicionales ? (+form.incentivoSeguro || 0) : 0)} />
                <ConceptValueRow label="Garantía extendida" hint="Importe por garantía" rule="Se suma al subtotal" value={form.garantia} onChange={value => set("garantia", value)} disabled={validated || !aplica.adicionales} amount={money(aplica.adicionales ? (+form.garantia || 0) : 0)} />
                <ConceptValueRow label="Long Drive" hint="Importe Long Drive" rule="Se suma al subtotal" value={form.longDrive} onChange={value => set("longDrive", value)} disabled={validated || !aplica.adicionales} amount={money(aplica.adicionales ? (+form.longDrive || 0) : 0)} />
                <ConceptValueRow label="SAP" hint="Importe SAP" rule="Se suma al subtotal" value={form.sap} onChange={value => set("sap", value)} disabled={validated || !aplica.adicionales} amount={money(aplica.adicionales ? (+form.sap || 0) : 0)} />
                <ConceptValueRow label="Otros accesorios" hint="Accesorios adicionales" rule="Se suma al subtotal" value={form.adicionales} onChange={value => set("adicionales", value)} disabled={validated || !aplica.adicionales} amount={money(aplica.adicionales ? (+form.adicionales || 0) : 0)} />
              </ConceptGroup>
              <ConceptGroup icon={SlidersHorizontal} title="Bonos y ajustes" description="Movimientos extraordinarios documentados" enabled={aplica.ajustes} onToggle={value => toggleConcept("ajustes", value)} values={[form.bono, form.bonificaciones, form.positivo, form.negativo, form.provisiones]} amount={(+form.bono || 0) + ajustes} locked={validated}>
                <ConceptValueRow label="Bono comercial" hint="Bono de la operación" rule="Se suma al subtotal" value={form.bono} onChange={value => set("bono", value)} disabled={validated || !aplica.ajustes} amount={money(aplica.ajustes ? (+form.bono || 0) : 0)} />
                <ConceptValueRow label="Bonificaciones adicionales" hint="Bonificación extra" rule="Se suma al subtotal" value={form.bonificaciones} onChange={value => set("bonificaciones", value)} disabled={validated || !aplica.ajustes} amount={money(aplica.ajustes ? (+form.bonificaciones || 0) : 0)} />
                <ConceptValueRow label="Ajuste positivo" hint="Ajuste que suma" rule="Suma a ajustes" value={form.positivo} onChange={value => set("positivo", value)} disabled={validated || !aplica.ajustes} amount={money(aplica.ajustes ? (+form.positivo || 0) : 0)} />
                <ConceptValueRow label="Ajuste negativo" hint="Ajuste que resta" rule="Resta de ajustes" value={form.negativo} onChange={value => set("negativo", value)} disabled={validated || !aplica.ajustes} amount={signedMoney(aplica.ajustes ? -(+(form.negativo || 0)) : 0)} deduction />
                <ConceptValueRow label="Provisiones" hint="Reserva estimada" rule="Deducción de comisión neta" value={form.provisiones} onChange={value => set("provisiones", value)} disabled={validated || !aplica.ajustes} amount={signedMoney(aplica.ajustes ? -(+(form.provisiones || 0)) : 0)} deduction />
                <ConceptFieldRow label="Observaciones" hint="Motivo o referencia del ajuste">
                  <ConceptInput type="text" value={form.observaciones} onChange={value => set("observaciones", value)} disabled={validated || !aplica.ajustes} prefix="" placeholder="Escribe el motivo o referencia" />
                </ConceptFieldRow>
              </ConceptGroup>
              <ConceptGroup icon={BarChart3} title="Resultados automáticos" description="Valores calculados por el sistema" enabled={true} onToggle={() => {}} values={[]} amount={neta} locked showMeta={false}>
                <ConceptAutomaticRow label="Comisión base calculada" rule="Utilidad bruta × porcentaje base" amount={money(base)} />
                <ConceptAutomaticRow label="Comisión por accesorios" rule="Accesorios × porcentaje de comisión" amount={money(accesorios)} />
                <ConceptAutomaticRow label="Comisión por financiamiento" rule="Incentivo financiero" amount={money(aplica.financiamiento ? (+form.incentivoFin || 0) : 0)} />
                <ConceptAutomaticRow label="Comisión por seguros y garantías" rule="Seguro + garantías + productos adicionales" amount={money((aplica.adicionales ? (+form.incentivoSeguro || 0) : 0) + garantias)} />
                <ConceptAutomaticRow label="Total de bonos" rule="Bono comercial + bonificaciones adicionales" amount={money(aplica.ajustes ? (+form.bono || 0) + (+form.bonificaciones || 0) : 0)} />
                <ConceptAutomaticRow label="Total de ajustes y deducciones" rule="Ajustes positivos − negativos − provisiones" amount={signedMoney(aplica.ajustes ? ajustes - (+form.provisiones || 0) : 0)} deduction />
                <ConceptAutomaticRow label="Subtotal de comisiones" rule="Comisión bruta antes de ajustes y provisiones" amount={money(subtotalComisiones)} emphasis />
                <ConceptAutomaticRow label="Comisión neta" rule="Subtotal + ajustes y deducciones" amount={money(neta)} emphasis />
              </ConceptGroup>
            </tbody>
          </table>
        </div>
        <aside className="cm-bd-side">
          <section className="cm-bd-card cm-bd-resumen">
            <header>
              <span className="cm-bd-card-icon"><Coins /></span>
              <div><h4>Resumen de comisión</h4><small>Actualizado automáticamente</small></div>
            </header>
            <dl>
              <div><dt>Subtotal comisiones</dt><dd>{money(subtotalComisiones)}</dd></div>
              <div><dt>Ajustes y deducciones</dt><dd className={ajustesYDeducciones < 0 ? "negative" : ""}>{signedMoney(ajustesYDeducciones)}</dd></div>
            </dl>
            <footer><span>Comisión neta</span><strong>{money(neta)}</strong></footer>
          </section>
          <section className="cm-bd-card cm-bd-notes">
            <header>
              <span className="cm-bd-card-icon"><StickyNote /></span>
              <div><h4>Notas (contabilidad)</h4><small>{validated ? "Solo lectura · comisión validada" : "Se guardan con el borrador de esta factura"}</small></div>
            </header>
            <textarea aria-label="Notas de contabilidad" value={form.comentarios ?? ""} disabled={validated} maxLength={500} placeholder="Comisión calculada conforme a política vigente. Sin ajustes" onChange={event => set("comentarios", event.target.value)} />
          </section>
        </aside>
      </div>
    </div>}
    {resultadoCalculo?._aviso && <div className="cm-bd-notice"><span>Estado del cálculo</span><b>{resultadoCalculo._aviso}</b></div>}
    <section className="cm-total">
      <div><span>Comisión bruta<b>{money(bruta)}</b></span><span>Ajustes<b className={ajustes < 0 ? "negative" : ""}>{ajustes >= 0 ? "+" : ""}{money(ajustes)}</b></span><span>Provisiones<b>−{money(aplica.ajustes ? form.provisiones : 0)}</b></span></div>
      <footer><span>Comisión neta estimada</span><strong>{money(neta)}</strong></footer>
    </section>
    <div className="cm-actions">
      <button disabled={validated || guardando || paginaCargando || (!operacion?.clave && !MODO_MOCK)} onClick={() => persistir(comisionesService.guardarBorrador, "Borrador guardado correctamente")}><Save /> Guardar borrador</button>
      <button disabled={validated || guardando || paginaCargando || !operacion} onClick={() => persistir(comisionesService.calcular, "Comisión recalculada correctamente")}><RefreshCw /> Recalcular</button>
      <button className="primary" disabled={validated || guardando || guardandoComision || paginaCargando || !operacion} onClick={requestValidation}>{guardandoComision ? <LoaderCircle className="cm-spinner" /> : <ShieldCheck />} {guardandoComision ? "Validando…" : validated ? "Comisión validada" : "Validar comisión"}</button>
      <button className="next" disabled={guardando || paginaCargando || (!operacion || (operaciones.at(-1)?.id === operacionId && tableState.page >= pagination.pages && !datosApi.partial))} onClick={nextOperation}>Siguiente <ArrowRight /></button>
    </div>
    <details className="cm-bd-detail">
      <summary><span><Database /> Datos de la operación y detalle completo</span><small>Lectura · public.vw_ventas_comisiones_base <ChevronDown /></small></summary>
      <div className="cm-system-grid">{systemFields.map(([label, value]) => <div key={label}><small>{label}</small><b>{value}</b></div>)}</div>
      {detalleSecciones.map(([title, fields]) => <details key={title} className="cm-bd-detail-section"><summary>{title}<span>{fields.length} campos <ChevronDown /></span></summary><div className="cm-detail-grid">{fields.map(([label, key]) => <div key={key}><small>{label}</small><b>{key === "margen" ? (operacion?.margen == null ? "—" : `${operacion.margen}%`) : moneyKeys.has(key) ? money(d[key]) : String(d[key] ?? "—")}</b></div>)}</div></details>)}
    </details>
  </section> : null;

  return <div className="cm-page">
    <section className="cm-overview">
      <header className="cm-header">
        <div><div className="cm-overview-kicker">Volkswagen Grupo R&amp;R · Control comercial y financiero</div><div className="cm-title-line"><h1>Gestión de comisiones</h1><span className="cm-demo">{modoDemo ? "Datos demostrativos" : "Datos reales · PostgreSQL"}</span></div><p role="status">{datosApi.error ? `Error de API: ${datosApi.error}` : paginaCargando ? "Cargando página de operaciones…" : `${operacionesBase.length} de ${datosApi.totalOperaciones ?? operacionesBase.length} operaciones ${viewMode === "workspace" ? "del asesor" : "del periodo"} · Página ${tableState.page} de ${pagination.pages}`}</p></div>
        <div className="cm-period"><span>Periodo de trabajo</span><button>{periodLabels[periodFilter]} <ChevronDown /></button></div>
      </header>

      <div className="cm-kpis" aria-label="Indicadores generales">
        <Kpi icon={UsersRound} label="Total de asesores" value={k ? k.asesores : "—"} detail={k ? `${k.agencias} agencias` : "Sin datos"} />
        <Kpi icon={CarFront} label="Total de operaciones" value={k ? Number(k.operaciones).toLocaleString("es-MX") : "—"} detail="Operaciones únicas" />
        <Kpi icon={Banknote} label="Total facturado" value={k ? money(k.facturado) : "—"} detail="Periodo actual" />
        <Kpi icon={Landmark} label="Utilidad bruta acumulada" value={k ? money(k.utilidad) : "—"} detail={k && k.facturado ? `Margen ${(k.utilidad / k.facturado * 100).toFixed(1)}%` : "—"} />
        <Kpi icon={CircleDollarSign} label="TOTAL EN COMISIONES" value={k ? money(k.comisiones) : "—"} detail={k ? `${k.calculadas} operaciones calculadas` : "—"} accent="green" />
        <Kpi icon={FileCheck2} label="Operaciones pendientes" value={k ? k.pendientes : "—"} detail={k ? `${k.revision_origen} requieren revisión de origen` : "—"} accent="amber" />
      </div>

      <footer className="cm-overview-filters"><b>Agencias:</b><button className={agencia === "Todas" ? "active" : ""} onClick={() => changeAgencia("Todas")}>Todas las agencias</button>{(datosApi.agencias.length ? datosApi.agencias : []).map(item => <button key={item.agencia} className={agencia === item.agencia ? "active" : ""} onClick={() => changeAgencia(item.agencia)}>{item.agencia}</button>)}</footer>
    </section>
    <nav className="cm-period-strip" aria-label="Filtro rápido por periodo">
      <button className="cm-year-selector">2026 <ChevronDown /></button>
      <span className="cm-period-divider" />
      <button className={periodFilter === "ALL" ? "active" : ""} onClick={() => changePeriod("ALL")}>Todo el año</button>
      {MONTH_KEYS.map(month => <button key={month} className={periodFilter === month ? "active" : ""} onClick={() => changePeriod(month)}>{month}</button>)}
      <button className="cm-period-reset" onClick={() => changePeriod("NOV")}><RotateCcw /> Restablecer</button>
    </nav>
     {viewMode === "workspace" ? <>

    <main className={`cm-workspace ${advisorsCollapsed ? "advisors-collapsed" : ""}`}>
      <aside className={`cm-advisors ${advisorsCollapsed ? "collapsed" : ""}`}>
        <header className="cm-advisors-head"><div><h2>Asesores</h2><span>{asesores.length} de {asesoresBase.length} registrados</span></div><span className="cm-advisor-head-actions"><button className="cm-view-table-button" onClick={() => changeView("table")}><BarChart3 /> Ver tabla <ChevronRight /></button><button className="cm-collapse-advisors" onClick={() => setAdvisorsCollapsed(value => !value)} aria-label={advisorsCollapsed ? "Expandir asesores" : "Contraer asesores"}>{advisorsCollapsed ? <ChevronRight /> : <ChevronLeft />}</button></span></header>
        <div className="cm-advisor-filters">
          <div className="cm-search"><Search /><input value={buscaAsesor} onChange={e => setBuscaAsesor(e.target.value)} placeholder="Buscar asesor..." /></div>
          <label><Building2 /><select value={agencia} onChange={e => changeAgencia(e.target.value)}><option value="Todas">Todas las agencias</option>{(datosApi.agencias.length ? datosApi.agencias : []).map(item => <option key={item.agencia} value={item.agencia}>{item.agencia}</option>)}</select></label>
          <label><SlidersHorizontal /><select value={orden} onChange={e => setOrden(e.target.value)}><option value="nombre">A–Z</option><option value="ventas">Ventas</option><option value="utilidad">Utilidad</option><option value="comision">Comisión</option></select></label>
        </div>
        <div className="cm-advisor-list">
          {asesores.map(a => <button key={a.id} className={`cm-advisor ${a.id === asesorId ? "active" : ""}`} onClick={() => selectAsesor(a.id)}>
            <span className="cm-advisor-main"><strong>{a.nombre}</strong><small>{a.agencia}</small></span><ChevronRight className="cm-advisor-arrow" />
            <span className="cm-advisor-metrics">
              <span className="cm-metric-operations"><CarFront /><span><small>Operaciones</small><b>{a.operaciones}</b></span></span>
              <span><Coins /><small>Ventas</small><b>{money(a.ventas)}</b></span>
              <span><BarChart3 /><small>Utilidad</small><b>{money(a.utilidad)}</b></span>
              <span><Percent /><small>Comisión</small><b>{money(a.comision)}</b></span>
            </span>
          </button>)}
        </div>
        <div className="cm-pagination"><span>{asesores.length} asesores del periodo</span></div>
      </aside>

      <section className="cm-operations">
        <header className="cm-operations-head"><div><div><h2>{asesor.nombre}</h2><p>{asesor.agencia}</p></div></div><div className="cm-advisor-summary"><span><small>Operaciones</small><b>{asesor.operaciones}</b></span><span><small>Facturado</small><b>{money(asesor.ventas)}</b></span><span><small>Utilidad</small><b>{money(asesor.utilidad)}</b></span></div></header>
        <div className="cm-table-tools"><div className="cm-search"><Search /><input value={buscaOperacion} onChange={e => changeOperationSearch(e.target.value)} placeholder="Factura, cliente o VIN" /></div></div>
        <div ref={tableWrapRef} className="cm-table-wrap" style={{ "--cm-table-head-h": `${tableHeadHeight}px` }}><table><thead ref={tableHeadRef}><tr><th><span className="cm-th-content">Factura <ExcelColumnFilter label="Factura" values={advisorOperations.map(op => `${op.factura} — ${op.cliente}`)} selected={operationFilters.operacion} onApply={value => setOperationFilters(current => ({ ...current, operacion: value }))} /></span></th><th><span className="cm-th-content">Vehículo <ExcelColumnFilter label="Vehículo" values={advisorOperations.map(op => `${op.modelo} — ${op.version}`)} selected={operationFilters.vehiculo} onApply={value => setOperationFilters(current => ({ ...current, vehiculo: value }))} /></span></th><th><span className="cm-th-content">Fecha <ExcelColumnFilter label="Fecha" values={advisorOperations.map(op => op.fecha)} selected={operationFilters.fecha} onApply={value => setOperationFilters(current => ({ ...current, fecha: value }))} /></span></th><th className="right"><span className="cm-th-content">Valor factura <ExcelColumnFilter label="Valor factura" values={advisorOperations.map(op => money(op.valor))} selected={operationFilters.valor} onApply={value => setOperationFilters(current => ({ ...current, valor: value }))} /></span></th><th className="right"><span className="cm-th-content">Utilidad / margen <ExcelColumnFilter label="Utilidad / margen" values={advisorOperations.map(op => `${money(op.utilidad)} · ${op.margen}%`)} selected={operationFilters.utilidad} onApply={value => setOperationFilters(current => ({ ...current, utilidad: value }))} /></span></th>{compactAdditionalColumns.map(item => <th key={item.key} className={`cm-expanded-column source-${item.source}`}><span className="cm-th-content">{item.label}<ExcelColumnFilter label={item.label} values={advisorOperations.map(op => formatCommissionCell(tableRowsById.get(op.id)?.[item.key], item.format))} selected={operationFilters[item.key] || null} onApply={value => setOperationFilters(current => ({ ...current, [item.key]: value }))} /></span></th>)}</tr></thead><tbody>
          {operaciones.map(op => { const row = tableRowsById.get(op.id) || {}; const expanded = expandedId === op.id && op.id === operacion?.id; return <Fragment key={op.id}><tr className={`${op.id === operacion?.id ? "selected" : ""} ${expanded ? "expanded" : ""}`.trim()} onClick={() => toggleOperationRow(op.id)} aria-expanded={expanded}><td><button className="cm-invoice-link" onClick={event => { event.stopPropagation(); openInvoice(op); }}>{op.factura}</button><span>{op.cliente}</span></td><td><b>{op.modelo}</b><span>{op.version}</span><small>{op.vin}</small></td><td>{op.fecha}</td><td className="right"><b>{money(op.valor)}</b></td><td className="right"><b>{money(op.utilidad)}</b><span>{op.margen}%</span></td>{compactAdditionalColumns.map(item => { const empty = row[item.key] === "" || row[item.key] === null || row[item.key] === undefined; return <td key={item.key} className={`cm-expanded-column source-${item.source} ${empty ? "empty" : ""}`}>{formatCommissionCell(row[item.key], item.format)}</td>; })}</tr>{expanded && <tr className="cm-bd-row"><td className="cm-bd-cell" colSpan={5 + compactAdditionalColumns.length}><div className="cm-bd-row-inner" style={tableWidth ? { width: `${tableWidth}px` } : undefined}>{breakdown}</div></td></tr>}</Fragment>; })}
        </tbody></table></div>
        <div className="cm-table-footer"><span>{paginaCargando ? "Cargando página…" : datosApi.partial ? `${operacionesBase.length} ya cargadas de ${datosApi.totalOperaciones} · Usa siguiente para consultar las faltantes` : `Mostrando ${pagination.from}–${pagination.to} de ${datosApi.totalOperaciones || 0} operaciones`}</span><div><button aria-label="Página anterior de operaciones" disabled={paginaCargando || guardando || tableState.page === 1} onClick={() => changePage(tableState.page - 1)}><ChevronLeft /></button><b>{tableState.page} / {pagination.pages}</b><button aria-label={datosApi.partial ? "Cargar operaciones faltantes del asesor" : "Página siguiente de operaciones"} title={datosApi.partial ? "Cargar operaciones faltantes del asesor" : "Página siguiente"} disabled={paginaCargando || guardando || (tableState.page >= pagination.pages && !datosApi.partial)} onClick={() => changePage(tableState.page + 1)}><ChevronRight /></button></div></div>
      </section>


     </main>
     </> : <ComisionesTable rows={tableRows} columns={breakdownTableColumns} selectedId={expandedId} onSelect={selectTableOperation} onBack={() => changeView("workspace")} tableState={tableState} setTableState={setTableState} agencyCatalog={datosApi.agencias} advisorCatalog={asesoresBase} onAgencyChange={changeAgencia} onPeriodChange={value => changePeriod(MONTH_KEYS[Number(value.split(" ")[0]) - 1] || "ALL")} totalCount={datosApi.totalOperaciones || 0} loading={paginaCargando || guardando} onFieldChange={updateTableField} onSaveCommission={() => persistir(comisionesService.guardarBorrador, "Comisión guardada correctamente")} saving={guardando} />}

    {toast && <div className={`cm-toast ${toastType === "error" ? "error" : ""}`}>{toastType === "error" ? <X /> : <Check />} {toast}</div>}
    {confirmar && <div className="cm-modal-backdrop" role="presentation"><div className="cm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title"><button className="cm-modal-close" disabled={guardandoComision} onClick={() => setConfirmar(false)} aria-label="Cerrar confirmación"><X /></button><span className="cm-modal-icon"><ShieldCheck /></span><h2 id="confirm-title">Validar comisión</h2><p>Se validará una comisión neta de <b>{money(neta)}</b> para {d.vendedor}. Al validar, la comisión quedará bloqueada y no admitirá cambios posteriores.</p><div><button disabled={guardandoComision} onClick={() => setConfirmar(false)}>Volver</button><button className="primary" disabled={guardandoComision} onClick={confirmSaveCommission}>{guardandoComision ? <LoaderCircle className="cm-spinner" /> : <ShieldCheck />} {guardandoComision ? "Validando…" : "Confirmar validación"}</button></div></div></div>}
    {facturaOperacion && <ComisionFacturaModal key={facturaOperacion.id} readOnly={facturaValidada} operation={{ ...facturaOperacion, datos_manuales: manualByOperation[facturaOperacion.id] || facturaOperacion.datos_manuales }} row={tableRowsById.get(facturaOperacion.id)} onClose={() => setFacturaOperacion(null)} onSave={saveInvoice} />}
  </div>;
}
