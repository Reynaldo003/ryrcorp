import { useMemo, useState } from "react";
import { LoaderCircle, Save, X } from "lucide-react";
import { commissionColumns, invoiceLabelOverrides, invoiceSectionKeys, normalizeManualValues } from "./comisionesCatalog";
import { formatCommissionCell } from "./comisionesFormat";
import { calculateVerifiedInvoice } from "./comisionesInvoiceCalculations";

const persistedFallbacks = {
  fechaLiquidacion: "fechaComisionPagadaFinal",
  comisionDigital: "comisionAsesorDigitalFinal",
  provisionListaRoja: "provisionListaRojaFinal",
};

export default function ComisionFacturaModal({ operation, row, onClose, onSave, readOnly = false }) {
  const savedManual = useMemo(() => normalizeManualValues(operation?.datos_manuales || {}), [operation?.datos_manuales]);
  const [changes, setChanges] = useState({});
  const [activeSection, setActiveSection] = useState(invoiceSectionKeys[0][0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const sections = useMemo(() => {
    const byKey = new Map(commissionColumns.map(column => [column.key, column]));
    return invoiceSectionKeys.map(([title, keys]) => [title, keys.map(key => byKey.get(key)).filter(Boolean)]);
  }, []);

  if (!operation) return null;
  const save = async () => {
    setSaving(true); setError("");
    try { await onSave(changes); }
    catch (saveError) { setError(saveError.message || "No se pudieron guardar los cambios."); }
    finally { setSaving(false); }
  };

  const manual = { ...savedManual, ...changes };
  const liveRow = { ...row, ...(operation.datos_calculados || {}), ...calculateVerifiedInvoice(row, manual) };
  const currentSection = sections.find(([title]) => title === activeSection) || sections[0];
  return <div className="cm-modal-backdrop cm-invoice-backdrop" role="presentation">
    <section className="cm-invoice-modal" role="dialog" aria-modal="true" aria-labelledby="invoice-modal-title">
      <header><div><small>{readOnly ? "Consulta · comisión validada" : "Consulta y captura"}</small><h2 id="invoice-modal-title">Factura {operation.factura || "—"}</h2><p>{operation.vin || row?.vin || "VIN sin registrar"} · {operation.modelo || row?.modelo || "Modelo sin registrar"}</p><p>{row?.vendedor || "Asesor sin registrar"} · {operation.cliente || row?.cliente || "Cliente sin registrar"}</p></div><button onClick={onClose} disabled={saving} aria-label="Cerrar información de factura"><X /></button></header>
      <div className="cm-invoice-summary"><span>Venta neta verificada<b>{formatCommissionCell(liveRow.calcTotalVentaNeta, "money")}</b></span><span>Utilidad para comisión<b>{formatCommissionCell(liveRow.calcUtilidadParaComision, "money")}</b></span><span>Comisión UB<b>{formatCommissionCell(liveRow.calcComisionUtilidadBruta, "money")}</b></span><span>Comisión financiera<b>{formatCommissionCell(liveRow.calcComsValorFinanciado, "money")}</b></span></div>
      <nav className="cm-invoice-nav">{sections.map(([title]) => <button key={title} className={title === activeSection ? "active" : ""} onClick={() => setActiveSection(title)}>{title}</button>)}</nav>
      <div className="cm-invoice-content">
        {[currentSection].map(([title, columns]) => <section key={title}><h3>{title}</h3><div className="cm-invoice-grid">{columns.map(column => {
          const editable = column.source === "manual" && !readOnly;
          const value = editable || (column.source === "manual" && readOnly) ? (manual[column.key] ?? liveRow?.[column.fallbackKey || persistedFallbacks[column.key] || column.key] ?? "") : liveRow?.[column.key];
          const empty = value === "" || value === null || value === undefined;
          return <label key={column.key} className={`${editable || (column.source === "manual" && readOnly) ? "editable" : "readonly"} ${empty ? "empty" : "filled"}`}><span>{invoiceLabelOverrides[column.key] || column.label}<em>{editable ? "Editable" : readOnly && column.source === "manual" ? "Bloqueado" : column.source === "calculated" ? "Calculado" : "Sistema"}</em></span>{editable ? <input type={column.inputType || (["money", "percent", "integer"].includes(column.format) ? "number" : "text")} step={["money", "percent"].includes(column.format) ? "0.01" : column.format === "integer" ? "1" : undefined} value={value} placeholder="Campo vacío" onChange={event => setChanges(current => ({ ...current, [column.key]: event.target.value }))} /> : <b>{formatCommissionCell(value, column.format)}</b>}</label>;
        })}</div></section>)}
      </div>
      <footer>{error && <p role="alert">{error}</p>}{readOnly && <p>Solo lectura: la comisión de esta factura ya fue validada.</p>}<div><button onClick={onClose} disabled={saving}>Cancelar</button>{!readOnly && <button className="primary" onClick={save} disabled={saving || !Object.keys(changes).length}>{saving ? <LoaderCircle className="cm-spinner" /> : <Save />} {saving ? "Guardando…" : "Guardar cambios"}</button>}</div></footer>
    </section>
  </div>;
}
