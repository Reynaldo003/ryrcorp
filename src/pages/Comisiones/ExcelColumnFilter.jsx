import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Filter, Search } from "lucide-react";

export default function ExcelColumnFilter({ label, values, selected, onApply }) {
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(selected || values);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const uniqueValues = useMemo(() => [...new Set(values.map(value => String(value ?? "—")))].sort((a, b) => a.localeCompare(b, "es", { numeric: true })), [values]);
  const shownValues = uniqueValues.filter(value => value.toLowerCase().includes(query.toLowerCase()));
  const active = Array.isArray(selected);

  const show = event => {
    event.stopPropagation();
    const rect = buttonRef.current.getBoundingClientRect();
    setDraft(selected || uniqueValues);
    setQuery("");
    setPosition({ top: rect.bottom + 5, left: Math.min(rect.left, window.innerWidth - 292) });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const close = event => {
      if (!menuRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) setOpen(false);
    };
    const escape = event => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("mousedown", close); window.removeEventListener("keydown", escape); };
  }, [open]);

  const toggle = value => setDraft(current => current.includes(value) ? current.filter(item => item !== value) : [...current, value]);
  const allShownSelected = shownValues.length > 0 && shownValues.every(value => draft.includes(value));

  return <>
    <button ref={buttonRef} type="button" className={`cm-excel-filter-trigger ${active ? "active" : ""}`} onClick={show} aria-label={`Filtrar ${label}`}><Filter /></button>
    {open && createPortal(<div ref={menuRef} className="cm-excel-filter-menu" style={position} onClick={event => event.stopPropagation()}>
      <header>{label}</header>
      <div className="cm-excel-filter-search"><Search /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar..." autoFocus /></div>
      <div className="cm-excel-filter-values">
        <label><input type="checkbox" checked={allShownSelected} onChange={() => setDraft(current => allShownSelected ? current.filter(value => !shownValues.includes(value)) : [...new Set([...current, ...shownValues])])} /><span><Check /></span><b>(Seleccionar todo)</b></label>
        {shownValues.map(value => <label key={value}><input type="checkbox" checked={draft.includes(value)} onChange={() => toggle(value)} /><span><Check /></span><i>{value}</i></label>)}
      </div>
      <footer><button onClick={() => { onApply(null); setOpen(false); }}>Limpiar</button><button className="primary" onClick={() => { onApply(draft.length === uniqueValues.length ? null : draft); setOpen(false); }}>OK</button></footer>
    </div>, document.body)}
  </>;
}
