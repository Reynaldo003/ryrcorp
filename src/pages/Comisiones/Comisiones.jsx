import { createElement, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Banknote, BarChart3, Building2, Calculator, CarFront, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, Coins, Database, FileCheck2, Filter, Landmark, MoreHorizontal, Percent, Plus, RotateCcw, Save, Search, ShieldCheck, SlidersHorizontal, UsersRound, WalletCards, X } from "lucide-react";
import { asesoresDemo, detalleSecciones, operacionesDemo } from "./comisionesDemo";
import { commissionColumns, defaultManualValues, manualColumns } from "./comisionesCatalog";
import ComisionesTable from "./ComisionesTable";
import ExcelColumnFilter from "./ExcelColumnFilter";
import "./comisiones.css";

const money = (value = 0) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Number(value) || 0);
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
const defaultApplies = { base: true, financiamiento: true, adicionales: true, ajustes: true };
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
  const [asesorId, setAsesorId] = useState(1);
  const [operacionId, setOperacionId] = useState(101);
  const [tab, setTab] = useState("calculadora");
  const [buscaAsesor, setBuscaAsesor] = useState("");
  const [buscaOperacion, setBuscaOperacion] = useState("");
  const [operationFilters, setOperationFilters] = useState({ operacion: null, vehiculo: null, fecha: null, valor: null, utilidad: null, estado: null });
  const [orden, setOrden] = useState("nombre");
  const [agencia, setAgencia] = useState("Todas");
  const [viewMode, setViewMode] = useState("workspace");
  const [advisorsCollapsed, setAdvisorsCollapsed] = useState(false);
  const [periodFilter, setPeriodFilter] = useState("NOV");
  const [toast, setToast] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [estado, setEstado] = useState("Borrador");
  const [manualByOperation, setManualByOperation] = useState(() => Object.fromEntries(operacionesDemo.map(item => [item.id, { ...blankManualValues, ...defaultManualValues }])));
  const [appliesByOperation, setAppliesByOperation] = useState(() => Object.fromEntries(operacionesDemo.map(item => [item.id, { ...defaultApplies }])));
  const [tableState, setTableState] = useState({ search: "", agency: "", advisor: "", period: "", unitType: "", columnFilters: {}, visibleColumns: commissionColumns.map(item => item.key), pageSize: 25, page: 1, sortKey: "factura", sortDirection: "asc" });

  const asesor = asesoresDemo.find((item) => item.id === asesorId) || asesoresDemo[0];
  const asesores = useMemo(() => asesoresDemo.filter(a => `${a.nombre} ${a.agencia}`.toLowerCase().includes(buscaAsesor.toLowerCase()) && (agencia === "Todas" || a.agencia === agencia)).sort((a, b) => orden === "nombre" ? a.nombre.localeCompare(b.nombre) : b[orden] - a[orden]), [buscaAsesor, orden, agencia]);
  const advisorOperations = operacionesDemo.filter(op => op.asesorId === asesorId);
  const matchesColumn = (selected, value) => !selected || selected.includes(String(value ?? "—"));
  const operaciones = advisorOperations.filter(op => `${op.factura} ${op.cliente} ${op.vin} ${op.modelo}`.toLowerCase().includes(buscaOperacion.toLowerCase()) &&
    matchesColumn(operationFilters.operacion, `${op.factura} — ${op.cliente}`) &&
    matchesColumn(operationFilters.vehiculo, `${op.modelo} — ${op.version}`) && matchesColumn(operationFilters.fecha, op.fecha) &&
    matchesColumn(operationFilters.valor, money(op.valor)) && matchesColumn(operationFilters.utilidad, `${money(op.utilidad)} · ${op.margen}%`) &&
    matchesColumn(operationFilters.estado, op.estado));
  const operacion = operacionesDemo.find((item) => item.id === operacionId) || operaciones[0] || operacionesDemo[0];
  const d = operacion.detalle;
  const form = manualByOperation[operacion.id] || { ...blankManualValues, ...defaultManualValues };
  const aplica = appliesByOperation[operacion.id] || defaultApplies;
  const set = (key, value) => setManualByOperation(current => ({ ...current, [operacion.id]: { ...current[operacion.id], [key]: value } }));
  const setAplica = updater => setAppliesByOperation(current => ({ ...current, [operacion.id]: typeof updater === "function" ? updater(current[operacion.id] || defaultApplies) : updater }));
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
  const calculation = calculateCommission(operacion, form, aplica);
  const { base, accessories: accesorios, warranties: garantias, gross: bruta, adjustments: ajustes, net: neta } = calculation;
  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const selectAsesor = (id) => { setAsesorId(id); const first = operacionesDemo.find(op => op.asesorId === id); if (first) setOperacionId(first.id); };
  const changeAgencia = (value) => { setAgencia(value); const first = asesoresDemo.find(item => value === "Todas" || item.agencia === value); if (first) selectAsesor(first.id); };
  const tableRows = useMemo(() => operacionesDemo.map(item => {
    const manual = manualByOperation[item.id] || { ...blankManualValues, ...defaultManualValues };
    const enabled = appliesByOperation[item.id] || defaultApplies;
    const calc = calculateCommission(item, manual, enabled);
    return { id: item.id, asesorId: item.asesorId, ...item.detalle, factura: item.factura, margen: item.margen, ...manual, calcComisionBase: calc.base, calcComisionAccesorios: calc.accessories, calcGarantias: calc.warranties, calcComisionBruta: calc.gross, calcAjustes: calc.adjustments, calcComisionNeta: calc.net };
  }), [manualByOperation, appliesByOperation]);
  const selectTableOperation = row => { setAsesorId(row.asesorId); setOperacionId(row.id); };

  const systemFields = [["Vendedor", d.vendedor], ["Cliente", d.cliente], ["Agencia", d.agencia], ["Modelo / versión", `${d.modelo} ${d.version}`], ["VIN", d.vin], ["Factura", d.numeroFactura], ["Fecha factura", d.fechaFactura], ["Valor factura", money(d.valorFactura)], ["Utilidad bruta", money(d.utilidadBruta)]];

  return <div className="cm-page">
    <section className="cm-overview">
      <header className="cm-header">
        <div><div className="cm-overview-kicker">Volkswagen Grupo R&amp;R · Control comercial y financiero</div><div className="cm-title-line"><h1>Gestión de comisiones</h1><span className="cm-demo">Datos demostrativos</span></div><p>Administración, cálculo y revisión de comisiones por asesor y operación</p></div>
        <div className="cm-period"><span>Periodo de trabajo</span><button>{periodLabels[periodFilter]} <ChevronDown /></button></div>
      </header>

      <div className="cm-kpis" aria-label="Indicadores generales">
        <Kpi icon={UsersRound} label="Total de asesores" value="24" detail="3 agencias" />
        <Kpi icon={CarFront} label="Total de operaciones" value="128" detail="+8 vs. octubre" />
        <Kpi icon={Banknote} label="Total facturado" value="$72.4 M" detail="Periodo actual" />
        <Kpi icon={Landmark} label="Utilidad bruta acumulada" value="$8.16 M" detail="Margen 11.3%" />
        <Kpi icon={CircleDollarSign} label="Comisiones calculadas" value="$986,420" detail="103 operaciones" accent="green" />
        <Kpi icon={FileCheck2} label="Operaciones pendientes" value="25" detail="19.5% del periodo" accent="amber" />
      </div>

      <footer className="cm-overview-filters"><b>Agencias:</b><button className="active">Todas las agencias</button><button>Volkswagen Morelia</button><button>Volkswagen Uruapan</button><button>Volkswagen Zitácuaro</button></footer>
    </section>
    <nav className="cm-period-strip" aria-label="Filtro rápido por periodo">
      <button className="cm-year-selector">2026 <ChevronDown /></button>
      <span className="cm-period-divider" />
      <button className={periodFilter === "ALL" ? "active" : ""} onClick={() => setPeriodFilter("ALL")}>Todo el año</button>
      {['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'].map(month => <button key={month} className={periodFilter === month ? "active" : ""} onClick={() => setPeriodFilter(month)}>{month}</button>)}
      <button className="cm-period-reset" onClick={() => setPeriodFilter("NOV")}><RotateCcw /> Restablecer</button>
    </nav>
    {viewMode === "workspace" ? <>

    <main className={`cm-workspace ${advisorsCollapsed ? "advisors-collapsed" : ""}`}>
      <aside className={`cm-advisors ${advisorsCollapsed ? "collapsed" : ""}`}>
        <header className="cm-advisors-head"><div><h2>Asesores</h2><span>{asesores.length} de 24 registrados</span></div><span className="cm-advisor-head-actions"><button className="cm-view-table-button" onClick={() => setViewMode("table")}><BarChart3 /> Ver tabla <ChevronRight /></button><button className="cm-collapse-advisors" onClick={() => setAdvisorsCollapsed(value => !value)} aria-label={advisorsCollapsed ? "Expandir asesores" : "Contraer asesores"}>{advisorsCollapsed ? <ChevronRight /> : <ChevronLeft />}</button></span></header>
        <div className="cm-advisor-filters">
          <div className="cm-search"><Search /><input value={buscaAsesor} onChange={e => setBuscaAsesor(e.target.value)} placeholder="Buscar asesor..." /></div>
          <label><Building2 /><select value={agencia} onChange={e => changeAgencia(e.target.value)}><option value="Todas">Todas las agencias</option><option value="Volkswagen Morelia">Morelia</option><option value="Volkswagen Uruapan">Uruapan</option><option value="Volkswagen Zitácuaro">Zitácuaro</option></select></label>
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
        <div className="cm-pagination"><span>Mostrando 1 a {asesores.length} de 24 asesores</span><div><button disabled><ChevronLeft /></button><b>1</b><button>2</button><button>3</button><button>4</button><button>5</button><button>6</button><button><ChevronRight /></button></div></div>
      </aside>

      <section className="cm-operations">
        <header className="cm-operations-head"><div><div><h2>{asesor.nombre}</h2><p>{asesor.agencia}</p></div></div><div className="cm-advisor-summary"><span><small>Operaciones</small><b>{asesor.operaciones}</b></span><span><small>Facturado</small><b>{money(asesor.ventas)}</b></span><span><small>Utilidad</small><b>{money(asesor.utilidad)}</b></span></div></header>
        <div className="cm-table-tools"><div className="cm-search"><Search /><input value={buscaOperacion} onChange={e => setBuscaOperacion(e.target.value)} placeholder="Factura, cliente o VIN" /></div><button className="cm-filter-button"><Filter /> Filtros <span>{Object.values(operationFilters).filter(Boolean).length}</span></button><button className="cm-clear-operation-filters" disabled={!Object.values(operationFilters).some(Boolean)} onClick={() => setOperationFilters({ operacion: null, vehiculo: null, fecha: null, valor: null, utilidad: null, estado: null })}>Limpiar filtros</button></div>
        <div className="cm-table-wrap"><table><thead><tr><th><span className="cm-th-content">Operación <ExcelColumnFilter label="Operación" values={advisorOperations.map(op => `${op.factura} — ${op.cliente}`)} selected={operationFilters.operacion} onApply={value => setOperationFilters(current => ({ ...current, operacion: value }))} /></span></th><th><span className="cm-th-content">Vehículo <ExcelColumnFilter label="Vehículo" values={advisorOperations.map(op => `${op.modelo} — ${op.version}`)} selected={operationFilters.vehiculo} onApply={value => setOperationFilters(current => ({ ...current, vehiculo: value }))} /></span></th><th><span className="cm-th-content">Fecha <ExcelColumnFilter label="Fecha" values={advisorOperations.map(op => op.fecha)} selected={operationFilters.fecha} onApply={value => setOperationFilters(current => ({ ...current, fecha: value }))} /></span></th><th className="right"><span className="cm-th-content">Valor factura <ExcelColumnFilter label="Valor factura" values={advisorOperations.map(op => money(op.valor))} selected={operationFilters.valor} onApply={value => setOperationFilters(current => ({ ...current, valor: value }))} /></span></th><th className="right"><span className="cm-th-content">Utilidad / margen <ExcelColumnFilter label="Utilidad / margen" values={advisorOperations.map(op => `${money(op.utilidad)} · ${op.margen}%`)} selected={operationFilters.utilidad} onApply={value => setOperationFilters(current => ({ ...current, utilidad: value }))} /></span></th><th><span className="cm-th-content">Estado <ExcelColumnFilter label="Estado" values={advisorOperations.map(op => op.estado)} selected={operationFilters.estado} onApply={value => setOperationFilters(current => ({ ...current, estado: value }))} /></span></th><th></th></tr></thead><tbody>
          {operaciones.map(op => <tr key={op.id} className={op.id === operacion.id ? "selected" : ""} onClick={() => setOperacionId(op.id)}><td><b>{op.factura}</b><span>{op.cliente}</span></td><td><b>{op.modelo}</b><span>{op.version}</span><small>{op.vin}</small></td><td>{op.fecha}</td><td className="right"><b>{money(op.valor)}</b></td><td className="right"><b>{money(op.utilidad)}</b><span>{op.margen}%</span></td><td><Status>{op.estado}</Status></td><td><button className="cm-row-action"><MoreHorizontal /></button></td></tr>)}
        </tbody></table></div>
        <div className="cm-table-footer"><span>Mostrando {operaciones.length} de {asesor.operaciones} operaciones</span><div><button disabled><ChevronLeft /></button><b>1</b><button><ChevronRight /></button></div></div>
      </section>

      <aside className="cm-calculator">
        <div className="cm-calc-accent" />
        <header className="cm-calc-head"><div><p>Operación activa</p><h2>{operacion.factura}</h2><span>{d.modelo} {d.version}</span></div><Status>{estado}</Status></header>
        <div className="cm-tabs"><button className={tab === "calculadora" ? "active" : ""} onClick={() => setTab("calculadora")}><Calculator /> Calculadora</button><button className={tab === "detalle" ? "active" : ""} onClick={() => setTab("detalle")}><FileCheck2 /> Detalle completo</button></div>

        {tab === "calculadora" ? <div ref={calculatorScrollRef} className="cm-calc-scroll">
          <section className="cm-system-card"><div className="cm-section-title"><div><Database /><span><b>Datos de la operación</b><small>Solo lectura · public.vw_ventas_comisiones_base</small></span></div><em><ShieldCheck /> Dato del sistema</em></div><div className="cm-system-grid">{systemFields.map(([label, value]) => <div key={label}><small>{label}</small><b>{value}</b></div>)}</div></section>
          <div className="cm-edit-label"><span><SlidersHorizontal /> Conceptos configurables</span><small>Los importes se recalculan automáticamente</small></div>

          <section className={`cm-concept ${!aplica.base ? "inactive" : ""}`}><header><span className="cm-concept-icon"><Percent /></span><div><h3>Comisión base e incentivos</h3><p>Calculada sobre la utilidad bruta</p></div><ConceptMeta enabled={aplica.base} onToggle={value => toggleConcept("base", value)} values={[form.base, form.incentivo]} amount={base + (+form.incentivo || 0)} /></header><div className="cm-form-grid"><Field label="Comisión base" value={form.base} onChange={v => set("base", v)} prefix="" suffix="%" /><Field label="Incentivo individual" value={form.incentivo} onChange={v => set("incentivo", v)} /><div className="cm-readout"><span>Base calculada</span><b>{money(base)}</b></div></div></section>
          <section className={`cm-concept ${!aplica.financiamiento ? "inactive" : ""}`}><header><span className="cm-concept-icon"><WalletCards /></span><div><h3>Financiamiento</h3><p>Producto y financiera de la operación</p></div><ConceptMeta enabled={aplica.financiamiento} onToggle={value => toggleConcept("financiamiento", value)} values={[form.tipoFin, form.financiera, form.incentivoFin]} amount={+form.incentivoFin || 0} /></header><div className="cm-form-grid"><label className="cm-field"><span>Tipo</span><select value={form.tipoFin} onChange={e => set("tipoFin", e.target.value)}><option>Crédito</option><option>Contado</option><option>Arrendamiento</option></select></label><label className="cm-field cm-field--wide"><span>Financiera</span><select value={form.financiera} onChange={e => set("financiera", e.target.value)}><option>Volkswagen Financial Services</option><option>Otra financiera</option><option>No aplica</option></select></label><Field label="Incentivo financiero" value={form.incentivoFin} onChange={v => set("incentivoFin", v)} /></div></section>
          <section className={`cm-concept ${!aplica.adicionales ? "inactive" : ""}`}><header><span className="cm-concept-icon"><Plus /></span><div><h3>Productos adicionales</h3><p>Accesorios, seguros y garantías</p></div><ConceptMeta enabled={aplica.adicionales} onToggle={value => toggleConcept("adicionales", value)} values={[form.accesorios, form.pctAccesorios, form.seguro, form.incentivoSeguro, form.garantia, form.longDrive, form.sap, form.adicionales]} amount={accesorios + (+form.incentivoSeguro || 0) + garantias} /></header><div className="cm-subgroup"><b>Accesorios</b><div className="cm-form-grid"><Field label="Importe" value={form.accesorios} onChange={v => set("accesorios", v)} /><Field label="Comisión" value={form.pctAccesorios} onChange={v => set("pctAccesorios", v)} prefix="" suffix="%" /><div className="cm-readout"><span>Calculada</span><b>{money(accesorios)}</b></div></div></div><div className="cm-subgroup"><b>Seguro y garantías</b><div className="cm-form-grid"><label className="cm-field"><span>Seguro contratado</span><select value={form.seguro} onChange={e => set("seguro", e.target.value)}><option>Sí</option><option>No</option></select></label><Field label="Incentivo seguro" value={form.incentivoSeguro} onChange={v => set("incentivoSeguro", v)} /><Field label="Garantía extendida" value={form.garantia} onChange={v => set("garantia", v)} /><Field label="Long Drive" value={form.longDrive} onChange={v => set("longDrive", v)} /><Field label="SAP" value={form.sap} onChange={v => set("sap", v)} /><Field label="Otros accesorios" value={form.adicionales} onChange={v => set("adicionales", v)} /></div></div></section>
          <section className={`cm-concept ${!aplica.ajustes ? "inactive" : ""}`}><header><span className="cm-concept-icon"><SlidersHorizontal /></span><div><h3>Bonos y ajustes</h3><p>Movimientos extraordinarios documentados</p></div><ConceptMeta enabled={aplica.ajustes} onToggle={value => toggleConcept("ajustes", value)} values={[form.bono, form.bonificaciones, form.positivo, form.negativo, form.provisiones]} amount={(+form.bono || 0) + ajustes} /></header><div className="cm-form-grid"><Field label="Bono comercial" value={form.bono} onChange={v => set("bono", v)} /><Field label="Bonificaciones adicionales" value={form.bonificaciones} onChange={v => set("bonificaciones", v)} /><Field label="Ajuste positivo" value={form.positivo} onChange={v => set("positivo", v)} /><Field label="Ajuste negativo" value={form.negativo} onChange={v => set("negativo", v)} /><Field label="Provisiones" value={form.provisiones} onChange={v => set("provisiones", v)} /><Field label="Observaciones" value={form.observaciones} onChange={v => set("observaciones", v)} type="text" prefix="" wide placeholder="Motivo o referencia del ajuste" /></div></section>
        </div> : <div className="cm-detail-scroll"><div className="cm-detail-intro"><Database /><div><b>Detalle completo de la operación</b><p>Información de consulta recuperada del backend. Los valores no pueden editarse aquí.</p></div></div>{detalleSecciones.map(([title, fields], index) => <details key={title} open={index < 2}><summary>{title}<span>{fields.length} campos <ChevronDown /></span></summary><div className="cm-detail-grid">{fields.map(([label, key]) => <div key={key}><small>{label}</small><b>{key === "margen" ? `${operacion.margen}%` : moneyKeys.has(key) ? money(d[key]) : String(d[key] ?? "—")}</b></div>)}</div></details>)}</div>}

        <section className="cm-total"><div><span>Comisión bruta<b>{money(bruta)}</b></span><span>Ajustes<b className={ajustes < 0 ? "negative" : ""}>{ajustes >= 0 ? "+" : ""}{money(ajustes)}</b></span><span>Provisiones<b>−{money(aplica.ajustes ? form.provisiones : 0)}</b></span></div><footer><span>Comisión neta estimada<small>Actualizada en tiempo real</small></span><strong>{money(neta)}</strong></footer></section>
        <div className="cm-actions"><button onClick={() => { setEstado("Borrador"); notify("Borrador guardado"); }}><Save /> Guardar borrador</button><button onClick={() => { setEstado("Calculada"); notify("Comisión calculada"); }}><Calculator /> Calcular</button><button className="primary" onClick={() => setConfirmar(true)}><Check /> Guardar comisión</button><button className="next" onClick={() => notify("Siguiente operación seleccionada")}>Siguiente <ArrowRight /></button></div>
      </aside>
    </main>
    </> : <ComisionesTable rows={tableRows} columns={commissionColumns} selectedId={operacionId} onSelect={selectTableOperation} onBack={() => setViewMode("workspace")} tableState={tableState} setTableState={setTableState} />}

    {toast && <div className="cm-toast"><Check /> {toast}</div>}
    {confirmar && <div className="cm-modal-backdrop" role="presentation"><div className="cm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title"><button className="cm-modal-close" onClick={() => setConfirmar(false)}><X /></button><span className="cm-modal-icon"><ShieldCheck /></span><h2 id="confirm-title">Guardar comisión definitiva</h2><p>Se registrará una comisión neta de <b>{money(neta)}</b> para {d.vendedor}. Esta acción dejará la operación lista para revisión.</p><div><button onClick={() => setConfirmar(false)}>Volver</button><button className="primary" onClick={() => { setConfirmar(false); setEstado("Guardada"); notify("Comisión guardada correctamente"); }}>Confirmar y guardar</button></div></div></div>}
  </div>;
}
