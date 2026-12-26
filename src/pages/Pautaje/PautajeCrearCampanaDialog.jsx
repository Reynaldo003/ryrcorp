import { useRef, useState } from "react";
import { LockKeyhole, X } from "lucide-react";
import { http } from "../../lib/apiClient";

const objetivos = [
  ["OUTCOME_ENGAGEMENT", "Interacción"],
  ["OUTCOME_LEADS", "Clientes potenciales"],
  ["OUTCOME_AWARENESS", "Reconocimiento"],
  ["OUTCOME_TRAFFIC", "Tráfico"],
  ["OUTCOME_SALES", "Ventas"],
  ["OUTCOME_APP_PROMOTION", "Promoción de aplicación"],
];
const campo = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm";
const boton = "rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45";
const principal = boton + " border-[#131E5C] bg-[#131E5C] text-white";
const objetivoLabel = (obj) => objetivos.find(([value]) => value === obj)?.[1] || obj;
function montoMinor(valor) {
  if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(valor)) return null;
  const [entero, decimal = ""] = valor.split(".");
  const monto = Number(entero) * 100 + Number(decimal.padEnd(2, "0"));
  return Number.isSafeInteger(monto) && monto > 0 && monto <= 1e12 ? monto : null;
}
const presupuestoLabel = (d) => d.budget_type === "none" ? "En cada conjunto de anuncios"
  : `${d.budget_type === "daily" ? "Diario" : "Total"} · ${(d.budget_minor / 100).toLocaleString("es-MX", { style: "currency", currency: "MXN" })} MXN`;

export default function PautajeCrearCampanaDialog({ account, permisos, puedeActivar, onClose, onCreated }) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState("PAUSED");
  const [objective, setObjective] = useState("OUTCOME_ENGAGEMENT");
  const [tipo, setTipo] = useState("none");
  const [monto, setMonto] = useState("");
  const [categoria, setCategoria] = useState(false);
  const [borrador, setBorrador] = useState(null);
  const [busy, setBusy] = useState("");
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [ticket, setTicket] = useState(null);
  const [terminal, setTerminal] = useState(false);
  const lock = useRef(false);
  const attempted = useRef(false);
  const confirmacion = useRef(null);
  const endpoint = `/pautaje/api/cuentas/${account.id}/campanas/`;
  const agencia = account.agencias?.join(" / ") || account.nombre || account.alias;

  function revisar(e) {
    e.preventDefault();
    if (lock.current || attempted.current) return;
    setError("");
    const amount = tipo === "none" ? null : montoMinor(monto);
    if (!name.trim() || !categoria || (tipo !== "none" && amount === null)) {
      setError("Completa el nombre, el monto si corresponde y la confirmación de categoría especial.");
      return;
    }
    const datos = { name: name.trim(), objective, budget_type: tipo, budget_minor: amount, sin_categoria_especial: true, status };
    setBorrador(datos);
    enviar(true, datos);
  }

  async function enviar(validar, datos = borrador) {
    if (lock.current || attempted.current || !datos || (validar ? !permisos?.validar : !permisos?.crear || !ticket)) return;
    if (!validar && Date.now() >= ticket.vence) {
      confirmacion.current?.close(); setTicket(null); setError("La validación venció. Valida nuevamente."); return;
    }
    if (!validar) confirmacion.current?.close();
    lock.current = true;
    if (!validar) attempted.current = true;
    setBusy(validar ? "validar" : "crear"); setError(""); setResultado(null);
    if (validar) setTicket(null);
    try {
      const res = await http(endpoint + (validar ? "validar-pausada/" : "crear-pausada/"), {
        method: "POST", retryWithoutAuth:false, headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validar ? datos : { borrador:datos, autorizacion: ticket.token }),
      });
      setResultado(res);
      if (validar && res?.estado === "validado" && typeof res.autorizacion === "string" && Number.isFinite(res.vigencia)) {
        if (res.crear_habilitado && res.vigencia > 0) setTicket({ token: res.autorizacion, vence: Date.now() + res.vigencia * 1000 });
        return;
      }
      if (!validar) {
        setTicket(null);
        if (res?.estado === "bloqueado") { attempted.current = false; return; }
        setTerminal(true);
        if (res?.estado === "creado" && res?.campana?.meta_id &&
            String(res.campana.meta_id) === String(res.meta_id) && String(res.campana.cuenta_id) === String(account.id)) {
          onCreated(res.campana);
        } else if (res?.estado === "creado") {
          setError("Meta devolvió una confirmación; falta comprobar el registro local. No repitas la creación.");
        }
      }
    } catch {
      setTicket(null);
      if (!validar) { setTerminal(true); setError("No se pudo confirmar el resultado. Revisa Ads Manager antes de crear otra campaña con este nombre."); }
      else setError("No se pudo confirmar la validación. No se solicitó creación.");
    } finally {
      lock.current = false; setBusy("");
    }
  }

  function volver() {
    if (lock.current || attempted.current) return;
    setBorrador(null); setTicket(null); setResultado(null); setError("");
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 p-3" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="pautaje-crear-campana" className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-start justify-between bg-[#131E5C] p-5 text-white">
          <div>
            <p className="text-xs font-semibold uppercase text-blue-100">Campaña / {agencia} / MXN</p>
            <h2 id="pautaje-crear-campana" className="mt-2 text-xl font-bold">Crear campaña</h2>
            <p className="mt-2 text-xs">Creación controlada</p>
          </div>
          <button type="button" onClick={onClose} disabled={!!busy} aria-label="Cerrar" className="rounded-full border border-white/30 p-2 disabled:opacity-40"><X className="h-5 w-5" /></button>
        </header>
        <div className="grid grid-cols-2 border-b border-slate-200 text-center text-sm">
          <div className={`p-3 ${!borrador ? "border-b-2 border-[#131E5C] bg-blue-50 font-semibold" : ""}`}>1. General</div>
          <div className={`p-3 ${borrador ? "border-b-2 border-[#131E5C] bg-blue-50 font-semibold" : ""}`}>2. Revisión</div>
        </div>
        <div className="overflow-y-auto bg-slate-50 p-5">
          {!permisos?.validar && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Validación de campañas deshabilitada en Django.</div>}
          {!borrador ? (
            <form id="pautaje-campana-form" onSubmit={revisar} className="space-y-5 rounded-2xl border bg-white p-5">
              <label className="block text-sm font-semibold">Nombre de la campaña<input className={campo} value={name} onChange={e => setName(e.target.value)} required maxLength={500} placeholder="Ej. VENTAS ENE TAIGUN" /></label>
              <label className="block text-sm font-semibold">Objetivo publicitario<select className={campo} value={objective} onChange={e => setObjective(e.target.value)}>
                {objetivos.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              {!["OUTCOME_ENGAGEMENT", "OUTCOME_LEADS", "OUTCOME_TRAFFIC", "OUTCOME_AWARENESS"].includes(objective) && <p className="text-xs text-amber-800">Puedes validar esta campaña; el flujo actual no admite conjuntos para este objetivo.</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold">Nivel de presupuesto<select className={campo} value={tipo} onChange={e => setTipo(e.target.value)}>
                  <option value="none">En el conjunto de anuncios</option><option value="daily">Campaña · diario</option><option value="lifetime">Campaña · total</option>
                </select></label>
                {tipo !== "none" && <label className="block text-sm font-semibold">Importe MXN<input className={campo} required inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)} placeholder="1500.00" /></label>}
              </div>
              <p className="text-xs text-slate-500">{tipo === "none" ? "Define presupuesto diario o total al crear cada conjunto." : tipo === "lifetime" ? "Presupuesto compartido durante el periodo. Define el cierre en cada conjunto; puja de mayor volumen." : "Puja: mayor volumen, sin límite de coste."}</p>
              <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input className="mt-1" type="checkbox" checked={categoria} onChange={e => setCategoria(e.target.checked)} required /><span>Confirmo que esta campaña no requiere una categoría especial de anuncios. Las campañas que la requieran no se admiten en este formulario.</span></label>
              <label className="block text-sm font-semibold text-slate-700">Estado inicial
                <select value={status} onChange={e=>setStatus(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
                  <option value="PAUSED">Pausada</option><option value="ACTIVE" disabled={!puedeActivar}>Activa</option>
                </select>
                {status === "ACTIVE" && <span className="mt-2 block rounded-lg bg-amber-50 p-2 text-xs font-normal text-amber-900">Puede iniciar entrega y generar gasto cuando todos los niveles estén activos y Meta lo apruebe. No se activarán otros niveles.</span>}
              </label>
              <p className="text-xs text-slate-600">Tipo de compra: Subasta</p>
            </form>
          ) : (
            <div className="space-y-4 rounded-2xl border bg-white p-5">
              <h3 className="font-semibold text-[#131E5C]">Revisión de campaña · Sin creación</h3>
              <dl className="divide-y divide-slate-100 text-sm">
                {[["Agencia", agencia], ["ID de cuenta", account.meta_id], ["Campaña", borrador.name], ["Objetivo", objetivoLabel(borrador.objective)], ["Compra", "Subasta"], ["Presupuesto", presupuestoLabel(borrador)], ["Categoría especial", "Ninguna · confirmada por el usuario"], ["Estado previsto", borrador.status === "ACTIVE" ? "Activa" : "Pausada"]].map(([label, value]) =>
                  <div key={label} className="grid gap-1 py-3 sm:grid-cols-[1fr_2fr]"><dt className="text-slate-500">{label}</dt><dd className="break-words">{value}</dd></div>)}
              </dl>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3"><h4 className="font-semibold text-[#131E5C]">Validación con Meta</h4>
                  <button type="button" className={principal} onClick={() => enviar(true)} disabled={!!busy || terminal || !permisos?.validar || !!ticket}>{busy === "validar" ? "Validando…" : ticket ? "Validado" : "Validar con Meta"}</button>
                </div>
                <p className="mt-2 text-xs text-slate-600">Se comprueba la cuenta, el permiso, el nombre y el borrador sin crear una campaña.</p>
                {resultado && <div role="status" className={`mt-3 rounded-lg p-3 text-sm ${["validado", "creado"].includes(resultado.estado) ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>{resultado.detail || "Resultado no confirmado."}{resultado.meta_id && <div className="mt-1">ID Meta: {resultado.meta_id}</div>}</div>}
                {ticket && !terminal && <p className="mt-2 text-xs text-emerald-800">Validación autorizada temporalmente. Se comprobará otra vez antes de crear.</p>}
                {resultado?.estado === "validado" && !ticket && <p className="mt-2 text-xs text-slate-600">La creación está deshabilitada en Django.</p>}
              </div>

            </div>
          )}
          {error && <div role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
          <div className="flex flex-col gap-2 text-xs text-slate-600">
            <span className="flex items-center gap-2"><LockKeyhole className="h-4 w-4" /> Estado inicial: {status === "ACTIVE" ? "Activa" : "Pausada"}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={boton} disabled={!!busy} onClick={onClose}>{terminal ? "Cerrar" : "Cancelar"}</button>
            {!borrador && <button form="pautaje-campana-form" type="submit" className={principal} disabled={!!busy || !permisos?.validar}>Validar con Meta</button>}
            {borrador && !terminal && <><button type="button" className={boton} onClick={volver} disabled={!!busy}>Editar borrador</button>
              <button type="button" className={principal} disabled={!!busy || !ticket || !permisos?.crear} onClick={() => confirmacion.current?.showModal()}>{busy === "crear" ? "Creando…" : status === "ACTIVE" ? "Crear campaña activa" : "Crear campaña pausada"}</button></>}
          </div>
        </footer>
      </section>
      <dialog ref={confirmacion} aria-labelledby="pautaje-confirmar-campana" className="m-auto w-[94vw] max-w-lg overflow-y-auto rounded-2xl bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-950/60">
        <header className="bg-[#131E5C] p-5 text-white"><p className="text-xs">{agencia}</p><h3 id="pautaje-confirmar-campana" className="mt-1 text-xl font-bold">Confirmar creación {borrador?.status === "ACTIVE" ? "activa" : "en pausa"}</h3></header>
        <div className="space-y-3 p-5 text-sm">
          <p className="break-words font-semibold">{borrador?.name}</p>
          {borrador && <p>Presupuesto: {presupuestoLabel(borrador)}</p>}
          <p>Se creará una campaña real en Meta con el estado elegido.</p>
          {borrador?.status === "ACTIVE" && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Los conjuntos y anuncios activos podrán generar gasto si Meta autoriza la entrega.</p>}
          <div className="flex flex-wrap justify-end gap-2 pt-2"><button autoFocus type="button" className={boton} onClick={()=>confirmacion.current?.close()}>Cancelar</button><button type="button" className={principal} disabled={!!busy || !ticket || terminal} onClick={()=>enviar(false)}>Confirmar creación</button></div>
        </div>
      </dialog>
    </div>
  );
}
