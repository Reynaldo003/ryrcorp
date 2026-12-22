import { useRef, useState } from "react";
import { LockKeyhole, X, ExternalLink, Clock3 } from "lucide-react";
import { http } from "../../lib/apiClient";
import { estadoConfigurado, estadoLabel, enlaceAdsManager } from "./utilidades";

const boton = "rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45";
const principal = boton + " border-[#131E5C] bg-[#131E5C] text-white";
const nivelLabel = { campana: "Campaña", conjunto: "Conjunto de anuncios", anuncio: "Anuncio" };
const fraseGasto = "ACEPTO POSIBLE GASTO";
const dinero = centavos => Number.isSafeInteger(centavos) ? (centavos / 100).toLocaleString("es-MX", {style:"currency", currency:"MXN"}) + " MXN" : "No informado";
const fecha = value => value ? new Date(value).toLocaleString("es-MX") : "No informado";
const labelPresupuesto = p => !p ? "No requerido para pausa" : p.tipo === "por_conjunto" ? "Definido por cada conjunto" : `${dinero(p.centavos)} · ${p.tipo === "diario" ? "Diario" : "Total"} · ${nivelLabel[p.nivel] || p.nivel}`;

export default function PautajeEstadoDialog({ item, nivel, account, permisos, modo = "operativo", onClose, onChanged }) {
  const [destino, setDestino] = useState(estadoConfigurado(item) === "PAUSED" && permisos?.activar ? "ACTIVE" : "PAUSED");
  const [resultado, setResultado] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [confirmado, setConfirmado] = useState(false);
  const [frase, setFrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [terminal, setTerminal] = useState(false);
  const [error, setError] = useState("");
  const [historial, setHistorial] = useState(null);
  const [historialBusy, setHistorialBusy] = useState(false);
  const [historialError, setHistorialError] = useState("");
  const lock = useRef(false);
  const intentado = useRef(false);
  const endpoint = `/pautaje/api/cuentas/${account.id}/estados-operativos/${nivel}/${item.meta_id}/`;
  const enlace = enlaceAdsManager({ ...item, cuenta: account }, nivel);
  const escribe = (destino === "ACTIVE" ? permisos?.activar : permisos?.pausar);
  const gasto = (destino === "ACTIVE");

  function elegir(value) {
    if (lock.current || terminal) return;
    setDestino(value); setResultado(null); setTicket(null); setConfirmado(false); setFrase(""); setError("");
  }

  async function cargarHistorial() {
    if (historialBusy || busy) return;
    setHistorialBusy(true); setHistorialError("");
    try {
      const data = await http(`/pautaje/api/cuentas/${account.id}/estados/historial/`);
      if (!Array.isArray(data?.registros)) throw new Error("Historial no disponible.");
      setHistorial(data.registros);
    } catch (err) { setHistorialError(err?.message || "No se pudo consultar el historial."); }
    finally { setHistorialBusy(false); }
  }

  async function ejecutar(escritura) {
    if (lock.current || terminal || intentado.current || !permisos?.revisar) return;
    if (escritura && (!ticket || !confirmado || !escribe || (gasto && frase !== fraseGasto))) return;
    if (escritura && Date.now() >= ticket.vence) {
      setTicket(null); setConfirmado(false); setFrase(""); setError("La revisión venció. Repite la comprobación."); return;
    }
    lock.current = true; setBusy(true); setError("");
    if (escritura) intentado.current = true;
    else { setTicket(null); setResultado(null); setConfirmado(false); setFrase(""); }
    try {
      const res = await http(endpoint + (escritura ? "confirmar/" : "revisar/"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(escritura ? { destino, autorizacion: ticket.token,
          confirmacion: destino === "ACTIVE" ? ((frase)) : "PAUSAR" } : { destino }),
      });
      setResultado(res);
      if (!escritura && res?.estado === "revisado" && res.autorizado && res.modo === modo &&
          res.destino === destino && String(res.objeto?.id) === String(item.meta_id) &&
          typeof res.autorizacion === "string" && Number.isFinite(res.vigencia)) {
        setTicket({ token: res.autorizacion, vence: Date.now() + res.vigencia * 1000 });
      }
      if (escritura) {
        setTicket(null); setConfirmado(false); setFrase(""); setHistorial(null);
        if (res?.estado === "bloqueado") { intentado.current = false; return; }
        setTerminal(true);
        if (res?.estado === "confirmado" && res.modo === modo && String(res.registro?.meta_id) === String(item.meta_id) &&
            String(res.registro?.cuenta_id) === String(account.id) && res.objeto?.configurado === destino) {
          onChanged(res.registro);
        } else if (res?.estado !== "incierto") {
          setError("Respuesta sin confirmación verificable. Abre Meta y no repitas el cambio.");
        }
      }
    } catch (err) {
      if (escritura) {
        setTerminal(true); setTicket(null); setConfirmado(false); setFrase("");
        setError("No se confirmó el resultado. Comprueba Meta ahora; si hubiera entrega no deseada, pausa allí. No repitas el cambio.");
      } else setError(err?.message || "No se pudo comprobar Meta.");
    } finally {
      setBusy(false); lock.current = false;
    }
  }

  const revisado = resultado?.estado === "revisado";
  const exito = resultado?.estado === "confirmado";
  const obj = resultado?.objeto;
  const presupuesto = resultado?.presupuesto;
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-label="Control de estado">
    <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-4 bg-[#131E5C] p-5 text-white">
        <div><div className="text-xs font-semibold uppercase text-blue-100">{nivelLabel[nivel]} / {account.nombre || account.alias}</div>
          <h2 className="mt-1 text-xl font-bold">Control de estado · {("Operativo")}</h2>
          <p className="mt-1 text-sm">{item.nombre}</p><p className="text-xs text-blue-100">ID {item.meta_id}</p></div>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Cerrar"
          className="rounded-full border border-white/30 p-2 disabled:opacity-40"><X className="h-5 w-5" /></button>
      </header>
      <div className="space-y-4 overflow-y-auto p-5 text-sm text-slate-800">
        {(<div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <strong>Operación real en Meta.</strong> Solo modifica este objeto. Activar un anuncio con sus padres activos puede iniciar entrega y generar gastos; activar padres exige que sus hijos estén pausados. No se modifica el presupuesto.
        </div>)}
        <label className="block font-semibold">Estado solicitado
          <select value={destino} disabled={busy || terminal} onChange={e => elegir(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-normal">
            <option value="PAUSED">Pausar</option>
            <option value="ACTIVE" disabled={!permisos?.activar}>{("Activar (operación real)")}</option>
          </select>
        </label>
        {(!escribe) && <p className="text-amber-800">Solo revisión para esta acción: la escritura no está habilitada en la cuenta.</p>}
        {destino === "PAUSED" && nivel !== "anuncio" && <p className="text-slate-500">Pausar un padre puede detener la entrega heredada, sin cambiar el estado configurado de sus hijos.</p>}
        <button type="button" className={boton} disabled={busy || terminal || !permisos?.revisar} onClick={() => ejecutar(false)}>Comprobar estado en Meta</button>
        {obj && <dl className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-3">
          <dt>Configuración en Meta</dt><dd className="font-semibold">{estadoLabel(obj.configurado)} · {obj.configurado}</dd>
          <dt>Entrega informada por Meta</dt><dd>{estadoLabel(obj.efectivo)} · {obj.efectivo}</dd>
          {revisado && destino === "ACTIVE" && <>
            <dt>Padres comprobados {("activos")}</dt><dd>{resultado.padres?.length ?? 0}</dd>
            <dt>Hijos comprobados en pausa</dt><dd>{resultado.cantidad_hijos}</dd>
          </>}
        </dl>}
        {(revisado) && destino === "ACTIVE" && <div className="space-y-2 rounded-xl border border-amber-200 p-3">
          <p className="font-semibold">Presupuesto vigente informado por Meta</p>
          <p className="text-lg font-bold">{labelPresupuesto(presupuesto)}</p>
          {presupuesto?.compartido_campana && <p>Presupuesto compartido por la campaña, no exclusivo de este anuncio.</p>}
          {presupuesto?.tipo === "por_conjunto" && <p>Los importes se comprobarán al activar cada conjunto y anuncio; no se habilitan sus hijos.</p>}
          <dl className="grid grid-cols-2 gap-1 text-xs">
            <dt>Inicio (hora del navegador)</dt><dd>{fecha(resultado.inicio)}</dd>
            <dt>Fin (hora del navegador)</dt><dd>{fecha(resultado.fin)}</dd>
            <dt>Tope de autorización diario</dt><dd>{dinero(resultado.limites?.tope_diario_centavos)}</dd>
            <dt>Tope de autorización total</dt><dd>{dinero(resultado.limites?.tope_total_centavos)}</dd>
          </dl>
          <p className="text-amber-900 font-semibold">{resultado.posible_entrega ? "Este cambio puede generar gasto real." : "Los hijos permanecen pausados; no se activarán automáticamente."}</p>
          <p className="text-xs text-slate-600">Los topes comparan el presupuesto configurado; no son límites de facturación ni una garantía de gasto. Meta determina la entrega.</p>
        </div>}
        {resultado?.detail && <div role="status" className={`rounded-xl border p-3 ${exito || revisado ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{resultado.detail}
          {revisado && !resultado.autorizado && <p className="mt-1">Solo consulta: el servidor no autorizó la escritura. Revisa permisos y, si es una activación, el tope de presupuesto.</p>}
          {resultado.solicitud && <p className="mt-1 text-xs">Solicitud CRM: {resultado.solicitud}</p>}
        </div>}
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">{error}</p>}
        {ticket && !terminal && <div className="space-y-2 rounded-xl border p-3">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={confirmado} disabled={busy} onChange={e => setConfirmado(e.target.checked)} className="mt-1" />
            <span>Confirmo {destino === "ACTIVE" ? (("activar solamente este objeto en Meta y aceptar el riesgo de gasto")) : "pausar este objeto en Meta"}. No modificaré la jerarquía simultáneamente desde Ads Manager. La revisión vence en 3 minutos.</span>
          </label>
          {gasto && <label className="block font-semibold">Escribe {fraseGasto} para confirmar
            <input value={frase} onChange={e => setFrase(e.target.value)} disabled={busy} autoComplete="off"
              className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"/>
          </label>}
        </div>}
        <div className="flex flex-wrap items-center gap-4">
          {enlace && <a href={enlace} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700"><ExternalLink className="h-4 w-4" /> Ver en Meta</a>}
          <button type="button" disabled={busy || historialBusy} onClick={cargarHistorial} className="inline-flex items-center gap-1 font-semibold text-[#131E5C] disabled:opacity-50"><Clock3 className="h-4 w-4" /> {historialBusy ? "Consultando…" : "Historial de la cuenta"}</button>
        </div>
        {historialError && <p role="alert" className="text-rose-700">{historialError}</p>}
        {historial && <section className="rounded-xl border border-slate-200 p-3">
          <h3 className="font-bold">Últimas 50 operaciones de estado y edición</h3>
          {!historial.length && <p className="mt-2 text-slate-500">Sin solicitudes registradas.</p>}
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
            {historial.map(r => <li key={r.solicitud} className="border-b border-slate-100 pb-2">
              <p className="font-semibold">#{r.solicitud} · {r.nombre || r.meta_id} · {r.modo === "edicion" ? "Edición en pausa" : r.modo === "operativo" ? "Operativo" : "Prueba"}</p>
              <p>{r.modo==="edicion" ? (r.campos_editados?.join(", ") || "Revisión") : estadoLabel(r.origen)+" → "+estadoLabel(r.destino)} · {r.estado}</p>
              <p className="text-xs text-slate-500">Administrador ID {r.usuario} · {fecha(r.creada_en)}{r.presupuesto ? " · " + labelPresupuesto(r.presupuesto) : ""}</p>
            </li>)}
          </ul>
        </section>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-4">
        <span className="flex items-center gap-1 text-xs text-slate-500"><LockKeyhole className="h-4 w-4" /> Revisión y confirmación separadas</span>
        <div className="flex gap-2">
          <button type="button" className={boton} disabled={busy} onClick={onClose}>{terminal ? "Cerrar" : "Cancelar"}</button>
          {!terminal && <button type="button" className={principal} disabled={busy || !ticket || !confirmado || !escribe || (gasto && frase !== fraseGasto)} onClick={() => ejecutar(true)}>{busy ? "Comprobando…" : destino === "ACTIVE" ? (("Confirmar activación real")) : "Confirmar pausa"}</button>}
        </div>
      </footer>
    </div>
  </div>;
}
