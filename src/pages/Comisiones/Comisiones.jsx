import { createElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Banknote, BarChart3, Building2, Calculator, CarFront, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, Coins, Database, FileCheck2, Landmark, LoaderCircle, Percent, Plus, RotateCcw, Save, Search, ShieldCheck, SlidersHorizontal, UsersRound, WalletCards, X } from "lucide-react";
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

const Status = ({ children }) => <span className={`cm-status cm-status--${String(children).toLowerCase().replaceAll(" ", "-")}`}>{children}</span>;
const Field = ({ label, value, onChange, prefix = "$", suffix, type = "number", wide = false, placeholder }) => (
  <label className={`cm-field ${wide ? "cm-field--wide" : ""}`}>
    <span>{label}</span>
    <div className="cm-input-wrap">{prefix && <b>{prefix}</b>}<input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange?.(e.target.value)} />{suffix && <em>{suffix}</em>}</div>
  </label>
);

function ConceptMeta({ enabled, onToggle, values, amount }) {
  const complete = values.filter(value => value !== "" && value !== null && value !== undefined).length;
  const pending = enabled && complete < values.length;
  return <div className="cm-concept-meta">
    <span className={`cm-completion ${pending ? "warning" : ""}`}>{enabled ? `${complete}/${values.length}` : "No aplica"}</span>
    <label className="cm-apply"><input type="checkbox" checked={enabled} onChange={event => onToggle(event.target.checked)} /><span><Check /></span> Aplica</label>
    <strong>{money(enabled ? amount : 0)}</strong>
  </div>;
}

function Kpi({ icon: Icon, label, value, detail, accent }) {
  return <div className="cm-kpi"><span className={`cm-kpi-icon ${accent || ""}`}>{createElement(Icon)}</span><div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div></div>;
}

const blankManualValues = Object.fromEntries(manualColumns.map(item => [item.key, ""]));
const initialManualValues = MODO_MOCK ? { ...blankManualValues, ...defaultManualValues } : blankManualValues;
const defaultApplies = { base: true, financiamiento: true, adicionales: true, ajustes: true };
const compactPrimaryKeys = new Set(["factura", "cliente", "modelo", "version", "vin", "fechaFactura", "valorFactura", "utilidadBruta", "margen"]);
const compactAdditionalColumns = commissionColumns.filter(item => !compactPrimaryKeys.has(item.key));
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
  const calculatorScrollRef = useRef(null);
  const pendingScrollTopRef = useRef(null);
  const operationVersionsRef = useRef(new Map());
  const pinnedOperationRef = useRef(null);
  const [asesorId, setAsesorId] = useState(1);
  const [asesorConsulta, setAsesorConsulta] = useState(null);
  const [operacionId, setOperacionId] = useState(101);
  const [selectedOperation, setSelectedOperation] = useState(null);
  const [tab, setTab] = useState("calculadora");
  const [buscaAsesor, setBuscaAsesor] = useState("");
  const [buscaOperacion, setBuscaOperacion] = useState("");
  const [operationFilters, setOperationFilters] = useState(initialOperationFilters);
  const [orden, setOrden] = useState("nombre");
  const [agencia, setAgencia] = useState("Todas");
  const [viewMode, setViewMode] = useState("workspace");
  const [advisorsCollapsed, setAdvisorsCollapsed] = useState(false);
  const [periodFilter, setPeriodFilter] = useState("NOV");
  const [toast, setToast] = useState("");
  const [toastType, setToastType] = useState("success");
  const [confirmar, setConfirmar] = useState(false);
  const [guardandoComision, setGuardandoComision] = useState(false);
  const [facturaOperacion, setFacturaOperacion] = useState(null);
  const [estado, setEstado] = useState("Borrador");
  const [versionRegistro, setVersionRegistro] = useState(null);
  const [resultadoCalculo, setResultadoCalculo] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [datosApi, setDatosApi] = useState({ agencias: [], asesores: [], operaciones: [], kpis: null, cargando: true, error: null });
  const [manualByOperation, setManualByOperation] = useState(() => ({}));
  const [appliesByOperation, setAppliesByOperation] = useState(() => ({}));
  const [tableState, setTableState] = useState({ search: "", agency: "", advisor: "", period: "11 2026", unitType: "", columnFilters: {}, visibleColumns: commissionColumns.map(item => item.key), pageSize: COMMISSION_PAGE_SIZE, page: 1, sortKey: "factura", sortDirection: "asc" });
  const [completionKey, setCompletionKey] = useState(null);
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
    setTableState(current => ({ ...current, page, columnFilters: {} }));
    setOperationFilters(initialOperationFilters);
  };
  const asesores = useMemo(() => asesoresBase.filter(a => `${a.nombre} ${a.agencia}`.toLowerCase().includes(buscaAsesor.toLowerCase()) && (agencia === "Todas" || a.agencia === agencia)).sort((a, b) => orden === "nombre" ? (a.nombre || "").localeCompare(b.nombre || "") : (b[orden] || 0) - (a[orden] || 0)), [asesoresBase, buscaAsesor, orden, agencia]);
  const tableRows = useMemo(() => operacionesBase.map(item => {
    const manual = manualByOperation[item.id] || { ...initialManualValues, ...normalizeManualValues(item.datos_manuales) };
    const enabled = appliesByOperation[item.id] || defaultApplies;
    const saved = item.datos_calculados || {};
    const calc = MODO_MOCK ? calculateCommission(item, manual, enabled) : { base: saved.calcComisionBase, accessories: saved.calcComisionAccesorios, warranties: saved.calcGarantias, gross: saved.calcComisionBruta, adjustments: saved.calcAjustes, net: saved.calcComisionNeta };
    return { id: item.id, asesorId: item.asesorId, ...item.detalle, factura: item.factura, margen: item.margen, ...manual, ...saved, calcComisionBase: calc.base, calcComisionAccesorios: calc.accessories, calcGarantias: calc.warranties, calcComisionBruta: calc.gross, calcAjustes: calc.adjustments, calcComisionNeta: calc.net };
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
  const set = (key, value) => operacion && setManualByOperation(current => ({ ...current, [operacion.id]: { ...initialManualValues, ...current[operacion.id], [key]: value } }));
  const setAplica = updater => operacion && setAppliesByOperation(current => ({ ...current, [operacion.id]: typeof updater === "function" ? updater(current[operacion.id] || defaultApplies) : updater }));
  const toggleConcept = (key, value) => {
    pendingScrollTopRef.current = calculatorScrollRef.current?.scrollTop ?? null;
    setAplica(current => ({ ...current, [key]: value }));
  };
  useLayoutEffect(() => {
    const scrollContainer = calculatorScrollRef.current;
    const previousScrollTop = pendingScrollTopRef.current;
    if (!scrollContainer || previousScrollTop === null) return;
    const maxScrollTop = Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight);
    scrollContainer.scrollTop = Math.min(previousScrollTop, maxScrollTop);
    pendingScrollTopRef.current = null;
  }, [appliesByOperation]);
  const calculation = MODO_MOCK ? calculateCommission(operacion || { detalle: {} }, form, aplica) : {
    base: resultadoCalculo?.calcComisionBase ?? null,
    accessories: resultadoCalculo?.calcComisionAccesorios ?? null,
    warranties: resultadoCalculo?.calcGarantias ?? null,
    gross: resultadoCalculo?.calcComisionBruta ?? null,
    adjustments: resultadoCalculo?.calcAjustes ?? null,
    net: resultadoCalculo?.calcComisionNeta ?? null,
  };
  const { base, accessories: accesorios, warranties: garantias, gross: bruta, adjustments: ajustes, net: neta } = calculation;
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
      setEstado(detalle.estado || "Borrador");
      setResultadoCalculo(guardado.datos_calculados || detalle.datos_calculados || null);
    }).catch((error) => notify(`No se pudo recuperar la captura: ${error.message}`, "error"));
    return () => { activo = false; };
    // La identidad de `operacion` cambia en cada render; sólo nos interesa su clave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operacion?.id]);

  const persistir = async (accion, mensaje) => {
    if (!operacion?.clave || MODO_MOCK) {
      notify("Modo demostrativo: no se escribe en la base real.");
      return;
    }
    setGuardando(true);
    try {
      const payload = construirPayload(operacion, form, aplica, versionRegistro);
      const respuesta = await accion(payload);
      setVersionRegistro(respuesta.version_registro ?? versionRegistro);
      operationVersionsRef.current.set(operacion.id, respuesta.version_registro ?? versionRegistro);
      setEstado(respuesta.operacion?.estado || estado);
      setResultadoCalculo(respuesta.datos_calculados);
      if (respuesta.operacion) {
        setDatosApi(current => ({ ...current, operaciones: current.operaciones.map(item => item.id === respuesta.operacion.id ? respuesta.operacion : item) }));
        setSelectedOperation(current => current?.id === respuesta.operacion.id ? respuesta.operacion : current);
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
    setAsesorId(id); setAsesorConsulta(id); setOperacionId(null);
    setTableState(current => ({ ...current, page: 1 }));
    setOperationFilters(initialOperationFilters);
  };
  const changeAgencia = value => {
    if (guardando) return;
    pinnedOperationRef.current = null; setOperacionId(null);
    setAgencia(value); setAsesorConsulta(null); setAsesorId(null);
    setTableState(current => ({ ...current, agency: value === "Todas" ? "" : value, advisor: "", page: 1, columnFilters: {} }));
  };
  const changePeriod = value => {
    if (guardando) return;
    pinnedOperationRef.current = null; setOperacionId(null);
    setPeriodFilter(value); setAsesorConsulta(null); setAsesorId(null);
    setTableState(current => ({ ...current, period: value === "ALL" ? "" : `${MONTH_KEYS.indexOf(value) + 1} 2026`, advisor: "", page: 1, columnFilters: {} }));
  };
  const changeOperationSearch = value => {
    pinnedOperationRef.current = null; setOperacionId(null);
    setBuscaOperacion(value);
    setTableState(current => ({ ...current, page: 1 }));
    setOperationFilters(initialOperationFilters);
  };
  const changeView = value => {
    if (guardando) return;
    if (value === "workspace" && operacion) {
      setAsesorConsulta(operacion.asesorId); setOperacionId(operacion.id);
      setSelectedOperation(operacion); pinnedOperationRef.current = operacion.id;
    }
    setViewMode(value);
    setTableState(current => ({ ...current, page: 1, columnFilters: {} }));
  };
  const nextOperation = () => {
    if (paginaCargando || guardando) return;
    const next = operaciones[operaciones.findIndex(item => item.id === operacionId) + 1];
    if (next) { pinnedOperationRef.current = null; setOperacionId(next.id); }
    else changePage(tableState.page + 1);
  };
  const selectTableOperation = row => { if (!guardando && !paginaCargando) { setAsesorId(row.asesorId); setAsesorConsulta(row.asesorId); setOperacionId(row.id); setSelectedOperation(operacionesBase.find(item => item.id === row.id)); pinnedOperationRef.current = row.id; } };
  const openInvoice = row => {
    const selected = operacionesBase.find(item => item.id === row.id) || row;
    setFacturaOperacion(selected);
  };
  const saveInvoice = async manual => {
    const operation = facturaOperacion;
    if (!operation?.clave) throw new Error("La factura no tiene una clave persistible.");
    const payload = construirPayload(operation, manual, appliesByOperation[operation.id] || operation.datos_manuales?._aplica || defaultApplies, operationVersionsRef.current.get(operation.id) ?? operation.version_registro_guardada ?? null);
    try {
      const response = await comisionesService.guardarBorrador(payload);
      const savedOperation = response.operacion || { ...operation, datos_manuales: manual };
      operationVersionsRef.current.set(operation.id, response.version_registro ?? operation.version_registro_guardada ?? null);
      setManualByOperation(current => ({ ...current, [operation.id]: { ...initialManualValues, ...normalizeManualValues(savedOperation.datos_manuales || manual) } }));
      setDatosApi(current => ({ ...current, operaciones: current.operaciones.map(item => item.id === operation.id ? savedOperation : item) }));
      setSelectedOperation(current => current?.id === operation.id ? savedOperation : current);
      setFacturaOperacion(null);
      notify("Cambios de factura guardados correctamente");
    } catch (error) {
      notify(`Error al guardar cambios: ${error.message}`, "error");
      throw error;
    }
  };
  const confirmSaveCommission = async () => {
    setGuardandoComision(true);
    const saved = await persistir(comisionesService.guardarComision, "Comisión guardada correctamente");
    setGuardandoComision(false);
    if (saved) setConfirmar(false);
  };

  const systemFields = [["Vendedor", d.vendedor], ["Cliente", d.cliente], ["Agencia", d.agencia], ["Modelo / versión", `${d.modelo} ${d.version}`], ["VIN", d.vin], ["Factura", d.numeroFactura], ["Fecha factura", d.fechaFactura], ["Valor factura", money(d.valorFactura)], ["Utilidad bruta", money(d.utilidadBruta)]];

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
        <div className="cm-table-wrap"><table><thead><tr><th><span className="cm-th-content">Factura <ExcelColumnFilter label="Factura" values={advisorOperations.map(op => `${op.factura} — ${op.cliente}`)} selected={operationFilters.operacion} onApply={value => setOperationFilters(current => ({ ...current, operacion: value }))} /></span></th><th><span className="cm-th-content">Vehículo <ExcelColumnFilter label="Vehículo" values={advisorOperations.map(op => `${op.modelo} — ${op.version}`)} selected={operationFilters.vehiculo} onApply={value => setOperationFilters(current => ({ ...current, vehiculo: value }))} /></span></th><th><span className="cm-th-content">Fecha <ExcelColumnFilter label="Fecha" values={advisorOperations.map(op => op.fecha)} selected={operationFilters.fecha} onApply={value => setOperationFilters(current => ({ ...current, fecha: value }))} /></span></th><th className="right"><span className="cm-th-content">Valor factura <ExcelColumnFilter label="Valor factura" values={advisorOperations.map(op => money(op.valor))} selected={operationFilters.valor} onApply={value => setOperationFilters(current => ({ ...current, valor: value }))} /></span></th><th className="right"><span className="cm-th-content">Utilidad / margen <ExcelColumnFilter label="Utilidad / margen" values={advisorOperations.map(op => `${money(op.utilidad)} · ${op.margen}%`)} selected={operationFilters.utilidad} onApply={value => setOperationFilters(current => ({ ...current, utilidad: value }))} /></span></th>{compactAdditionalColumns.map(item => <th key={item.key} className={`cm-expanded-column source-${item.source}`}><span className="cm-th-content">{item.label}<ExcelColumnFilter label={item.label} values={advisorOperations.map(op => formatCommissionCell(tableRowsById.get(op.id)?.[item.key], item.format))} selected={operationFilters[item.key] || null} onApply={value => setOperationFilters(current => ({ ...current, [item.key]: value }))} /></span></th>)}</tr></thead><tbody>
          {operaciones.map(op => { const row = tableRowsById.get(op.id) || {}; return <tr key={op.id} className={op.id === operacion?.id ? "selected" : ""} onClick={() => { setOperacionId(op.id); openInvoice(op); }}><td><button className="cm-invoice-link" onClick={event => { event.stopPropagation(); openInvoice(op); }}>{op.factura}</button><span>{op.cliente}</span></td><td><b>{op.modelo}</b><span>{op.version}</span><small>{op.vin}</small></td><td>{op.fecha}</td><td className="right"><b>{money(op.valor)}</b></td><td className="right"><b>{money(op.utilidad)}</b><span>{op.margen}%</span></td>{compactAdditionalColumns.map(item => { const empty = row[item.key] === "" || row[item.key] === null || row[item.key] === undefined; return <td key={item.key} className={`cm-expanded-column source-${item.source} ${empty ? "empty" : ""}`}>{formatCommissionCell(row[item.key], item.format)}</td>; })}</tr>; })}
        </tbody></table></div>
        <div className="cm-table-footer"><span>{paginaCargando ? "Cargando página…" : datosApi.partial ? `${operacionesBase.length} ya cargadas de ${datosApi.totalOperaciones} · Usa siguiente para consultar las faltantes` : `Mostrando ${pagination.from}–${pagination.to} de ${datosApi.totalOperaciones || 0} operaciones`}</span><div><button aria-label="Página anterior de operaciones" disabled={paginaCargando || guardando || tableState.page === 1} onClick={() => changePage(tableState.page - 1)}><ChevronLeft /></button><b>{tableState.page} / {pagination.pages}</b><button aria-label={datosApi.partial ? "Cargar operaciones faltantes del asesor" : "Página siguiente de operaciones"} title={datosApi.partial ? "Cargar operaciones faltantes del asesor" : "Página siguiente"} disabled={paginaCargando || guardando || (tableState.page >= pagination.pages && !datosApi.partial)} onClick={() => changePage(tableState.page + 1)}><ChevronRight /></button></div></div>
      </section>

      <aside className="cm-calculator">
        <div className="cm-calc-accent" />
        <header className="cm-calc-head"><div><p>Factura</p><h2>{operacion?.factura || "—"}</h2><span>{d.modelo} {d.version}</span>{operacion?.requiere_revision_origen && <small>Requiere revisión de origen</small>}</div><Status>{estado}</Status></header>
        <div className="cm-tabs"><button className={tab === "calculadora" ? "active" : ""} onClick={() => setTab("calculadora")}><Calculator /> Calculadora</button><button className={tab === "detalle" ? "active" : ""} onClick={() => setTab("detalle")}><FileCheck2 /> Detalle completo</button></div>

        {tab === "calculadora" ? <div ref={calculatorScrollRef} className="cm-calc-scroll">
          <section className="cm-system-card"><div className="cm-section-title"><div><Database /><span><b>Datos de la operación</b><small>Solo lectura · public.vw_ventas_comisiones_base</small></span></div><em><ShieldCheck /> Dato del sistema</em></div><div className="cm-system-grid">{systemFields.map(([label, value]) => <div key={label}><small>{label}</small><b>{value}</b></div>)}</div></section>
          <div className="cm-edit-label"><span><SlidersHorizontal /> Conceptos configurables</span><small>Los importes se recalculan automáticamente</small></div>

          <section className={`cm-concept ${!aplica.base ? "inactive" : ""}`}><header><span className="cm-concept-icon"><Percent /></span><div><h3>Comisión base e incentivos</h3><p>Calculada sobre la utilidad bruta</p></div><ConceptMeta enabled={aplica.base} onToggle={value => toggleConcept("base", value)} values={[form.base, form.incentivo]} amount={base + (+form.incentivo || 0)} /></header><div className="cm-form-grid"><Field label="Comisión base" value={form.base} onChange={v => set("base", v)} prefix="" suffix="%" /><Field label="Incentivo individual" value={form.incentivo} onChange={v => set("incentivo", v)} /><div className="cm-readout"><span>Base calculada</span><b>{money(base)}</b></div></div></section>
          <section className={`cm-concept ${!aplica.financiamiento ? "inactive" : ""}`}><header><span className="cm-concept-icon"><WalletCards /></span><div><h3>Financiamiento</h3><p>Producto y financiera de la operación</p></div><ConceptMeta enabled={aplica.financiamiento} onToggle={value => toggleConcept("financiamiento", value)} values={[form.tipoFin, form.financiera, form.incentivoFin]} amount={+form.incentivoFin || 0} /></header><div className="cm-form-grid"><label className="cm-field"><span>Tipo</span><select value={form.tipoFin} onChange={e => set("tipoFin", e.target.value)}><option>Crédito</option><option>Contado</option><option>Arrendamiento</option></select></label><label className="cm-field cm-field--wide"><span>Financiera</span><select value={form.financiera} onChange={e => set("financiera", e.target.value)}><option>Volkswagen Financial Services</option><option>Otra financiera</option><option>No aplica</option></select></label><Field label="Incentivo financiero" value={form.incentivoFin} onChange={v => set("incentivoFin", v)} /></div></section>
          <section className={`cm-concept ${!aplica.adicionales ? "inactive" : ""}`}><header><span className="cm-concept-icon"><Plus /></span><div><h3>Productos adicionales</h3><p>Accesorios, seguros y garantías</p></div><ConceptMeta enabled={aplica.adicionales} onToggle={value => toggleConcept("adicionales", value)} values={[form.accesorios, form.pctAccesorios, form.seguro, form.incentivoSeguro, form.garantia, form.longDrive, form.sap, form.adicionales]} amount={accesorios + (+form.incentivoSeguro || 0) + garantias} /></header><div className="cm-subgroup"><b>Accesorios</b><div className="cm-form-grid"><Field label="Importe" value={form.accesorios} onChange={v => set("accesorios", v)} /><Field label="Comisión" value={form.pctAccesorios} onChange={v => set("pctAccesorios", v)} prefix="" suffix="%" /><div className="cm-readout"><span>Calculada</span><b>{money(accesorios)}</b></div></div></div><div className="cm-subgroup"><b>Seguro y garantías</b><div className="cm-form-grid"><label className="cm-field"><span>Seguro contratado</span><select value={form.seguro} onChange={e => set("seguro", e.target.value)}><option>Sí</option><option>No</option></select></label><Field label="Incentivo seguro" value={form.incentivoSeguro} onChange={v => set("incentivoSeguro", v)} /><Field label="Garantía extendida" value={form.garantia} onChange={v => set("garantia", v)} /><Field label="Long Drive" value={form.longDrive} onChange={v => set("longDrive", v)} /><Field label="SAP" value={form.sap} onChange={v => set("sap", v)} /><Field label="Otros accesorios" value={form.adicionales} onChange={v => set("adicionales", v)} /></div></div></section>
          <section className={`cm-concept ${!aplica.ajustes ? "inactive" : ""}`}><header><span className="cm-concept-icon"><SlidersHorizontal /></span><div><h3>Bonos y ajustes</h3><p>Movimientos extraordinarios documentados</p></div><ConceptMeta enabled={aplica.ajustes} onToggle={value => toggleConcept("ajustes", value)} values={[form.bono, form.bonificaciones, form.positivo, form.negativo, form.provisiones]} amount={(+form.bono || 0) + ajustes} /></header><div className="cm-form-grid"><Field label="Bono comercial" value={form.bono} onChange={v => set("bono", v)} /><Field label="Bonificaciones adicionales" value={form.bonificaciones} onChange={v => set("bonificaciones", v)} /><Field label="Ajuste positivo" value={form.positivo} onChange={v => set("positivo", v)} /><Field label="Ajuste negativo" value={form.negativo} onChange={v => set("negativo", v)} /><Field label="Provisiones" value={form.provisiones} onChange={v => set("provisiones", v)} /><Field label="Observaciones" value={form.observaciones} onChange={v => set("observaciones", v)} type="text" prefix="" wide placeholder="Motivo o referencia del ajuste" /></div></section>
        </div> : <div className="cm-detail-scroll"><div className="cm-detail-intro"><Database /><div><b>Detalle completo de la operación</b><p>Información de consulta recuperada del backend. Los valores no pueden editarse aquí.</p></div></div>{detalleSecciones.map(([title, fields], index) => <details key={title} open={index < 2}><summary>{title}<span>{fields.length} campos <ChevronDown /></span></summary><div className="cm-detail-grid">{fields.map(([label, key]) => <div key={key}><small>{label}</small><b>{key === "margen" ? (operacion?.margen == null ? "—" : `${operacion.margen}%`) : moneyKeys.has(key) ? money(d[key]) : String(d[key] ?? "—")}</b></div>)}</div></details>)}</div>}

        <div className="cm-calculator-footer">
          <section className="cm-total"><div><span>Comisión bruta<b>{money(bruta)}</b></span><span>Ajustes<b className={ajustes < 0 ? "negative" : ""}>{ajustes >= 0 ? "+" : ""}{money(ajustes)}</b></span><span>Provisiones<b>−{money(aplica.ajustes ? form.provisiones : 0)}</b></span></div><footer><span>Comisión neta estimada</span><strong>{money(neta)}</strong></footer></section>
          {resultadoCalculo?._aviso && <div className="cm-readout"><span>Estado del cálculo</span><b>{resultadoCalculo._aviso}</b></div>}
          <div className="cm-actions"><button disabled={guardando || paginaCargando || !operacion} onClick={() => persistir(comisionesService.calcular, "Comisión calculada")}><Calculator /> Calcular</button><button className="primary" disabled={guardando || paginaCargando || !operacion} onClick={() => setConfirmar(true)}>{guardandoComision ? <LoaderCircle className="cm-spinner" /> : <Check />} {guardandoComision ? "Guardando…" : "Guardar comisión"}</button><button className="next" disabled={guardando || paginaCargando || (!operacion || (operaciones.at(-1)?.id === operacionId && tableState.page >= pagination.pages && !datosApi.partial))} onClick={nextOperation}>Siguiente <ArrowRight /></button></div>
        </div>
      </aside>
    </main>
    </> : <ComisionesTable rows={tableRows} columns={commissionColumns} selectedId={operacionId} onSelect={selectTableOperation} onInvoice={openInvoice} onBack={() => changeView("workspace")} tableState={tableState} setTableState={setTableState} agencyCatalog={datosApi.agencias} advisorCatalog={asesoresBase} onAgencyChange={changeAgencia} onPeriodChange={value => changePeriod(MONTH_KEYS[Number(value.split(" ")[0]) - 1] || "ALL")} totalCount={datosApi.totalOperaciones || 0} loading={paginaCargando || guardando} />}

    {toast && <div className={`cm-toast ${toastType === "error" ? "error" : ""}`}>{toastType === "error" ? <X /> : <Check />} {toast}</div>}
    {confirmar && <div className="cm-modal-backdrop" role="presentation"><div className="cm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title"><button className="cm-modal-close" disabled={guardandoComision} onClick={() => setConfirmar(false)}><X /></button><span className="cm-modal-icon"><ShieldCheck /></span><h2 id="confirm-title">Guardar comisión definitiva</h2><p>Se registrará una comisión neta de <b>{money(neta)}</b> para {d.vendedor}. Esta acción dejará la operación lista para revisión.</p><div><button disabled={guardandoComision} onClick={() => setConfirmar(false)}>Volver</button><button className="primary" disabled={guardandoComision} onClick={confirmSaveCommission}>{guardandoComision ? <LoaderCircle className="cm-spinner" /> : <Check />} {guardandoComision ? "Guardando…" : "Confirmar y guardar"}</button></div></div></div>}
    {facturaOperacion && <ComisionFacturaModal key={facturaOperacion.id} operation={{ ...facturaOperacion, datos_manuales: manualByOperation[facturaOperacion.id] || facturaOperacion.datos_manuales }} row={tableRowsById.get(facturaOperacion.id)} onClose={() => setFacturaOperacion(null)} onSave={saveInvoice} />}
  </div>;
}
