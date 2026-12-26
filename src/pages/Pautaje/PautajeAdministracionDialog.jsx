import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { http } from "../../lib/apiClient";
import { estadoLabel, enlaceAdsManager } from "./utilidades";

const btn = "rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-45";
const primary = btn + " border-[#131E5C] bg-[#131E5C] text-white";
const frases = { duplicar: "DUPLICAR EN PAUSA", eliminar: "ELIMINAR DEFINITIVAMENTE" };
const nombres = { campana: "campaña", conjunto: "conjunto", anuncio: "anuncio" };

export default function PautajeAdministracionDialog({account, item, nivel, operacion, onClose, onChanged}) {
  const [review, setReview] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [busy, setBusy] = useState(false);
  const [frase, setFrase] = useState("");
  const [terminal, setTerminal] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const copia = operacion === "duplicar";
  const requiereFrase = !copia && review?.incluye_hijos === true;
  const titulo = copia ? "Duplicar en pausa" : "Eliminar definitivamente";
  const url = `/pautaje/api/cuentas/${account.id}/administracion/${nivel}/${encodeURIComponent(item.meta_id)}/`;
  const enlace = enlaceAdsManager({...item, cuenta:account}, nivel);
  const enlaceCopia = copia && resultado?.estado==="confirmado" ? enlaceAdsManager({meta_id:resultado.meta_id,cuenta:account},nivel) : "";

  async function ejecutar(confirmar) {
    if (lock.current || terminal) return;
    if (confirmar && (!review || (requiereFrase && frase !== frases.eliminar))) return;
    if (confirmar && Date.now() >= review.vence) {
      setReview(null); setFrase(""); setError("La revisión venció. Valida de nuevo."); return;
    }
    lock.current = true;
    setBusy(true); setError(""); setResultado(null);
    if (!confirmar) { setReview(null); setFrase(""); }
    try {
      const res = await http(url + (confirmar ? "confirmar/" : "revisar/"), {
        method:"POST", headers:{"Content-Type":"application/json"}, retryWithoutAuth:false,
        body:JSON.stringify(confirmar ? {operacion, autorizacion:review.autorizacion,
          confirmacion:frases[operacion]} : {operacion}),
      });
      setResultado(res);
      if (!confirmar) {
        if (res?.estado === "revisado" && res.autorizado === true && res.operacion === operacion &&
            String(res.objeto?.id) === String(item.meta_id) && (copia ? res.incluye_hijos === false : typeof res.incluye_hijos === "boolean") &&
            res.confirmacion_requerida === frases[operacion] && typeof res.autorizacion === "string" &&
            Number.isFinite(res.vigencia) && res.vigencia > 0 &&
            (!copia || typeof res.nombre_copia === "string")) {
          setReview({...res, vence:Date.now()+res.vigencia*1000});
        } else if (res?.estado !== "bloqueado") setError("No se recibió una revisión verificable.");
        return;
      }
      setReview(null); setFrase("");
      if (res?.estado === "bloqueado") return;
      setTerminal(true);
      if (res?.estado === "confirmado" && copia && /^\d+$/.test(String(res.meta_id)) &&
          String(res.meta_id) !== String(item.meta_id) && res.objeto?.configurado === "PAUSED" &&
          String(res.objeto?.id) === String(res.meta_id)) onChanged(res);
      else if (res?.estado === "confirmado" && !copia && res.objeto?.configurado === "DELETED" &&
          String(res.registro?.meta_id) === String(item.meta_id) &&
          String(res.registro?.cuenta_id) === String(account.id)) onChanged(res);
      else if (res?.estado !== "incierto") setError("No se recibió un registro verificable. Comprueba Meta; no repitas la operación.");
    } catch {
      setReview(null); setFrase("");
      if (confirmar) setTerminal(true);
      setError(confirmar ? "Resultado sin confirmar. Comprueba Ads Manager y el historial antes de hacer otra operación." : "No se pudo completar la revisión.");
    } finally { lock.current = false; setBusy(false); }
  }

  useEffect(() => { ejecutar(false); }, []);

  return <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/65 p-4">
    <section className="flex w-full max-w-xl max-h-[90dvh] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-start justify-between gap-3 bg-[#131E5C] p-5 text-white">
        <div><h2 className="text-lg font-bold">{titulo} {nombres[nivel]}</h2><p className="text-sm">{account.nombre || account.alias} · {item.nombre}</p><p className="text-xs">ID {item.meta_id}</p></div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar"><X size={20}/></button>
      </header>
      <div className="space-y-3 overflow-auto p-5 text-sm">
        <p>{copia ? "Se copiará solo este objeto en la misma cuenta y jerarquía. La copia quedará en pausa, sin copiar hijos." : "Esta acción elimina el objeto en Meta y no se puede deshacer aquí. Puede estar activo o pausado. La eliminación de un padre afecta a su estructura en Meta. El CRM conserva su historial."}</p>
        {review && <section className="space-y-2 rounded-xl border p-3">
          <p className="font-semibold">Revisión completada</p>
          <p>Estado actual: {estadoLabel(review.objeto.configurado)}</p>
          {!copia && review.objeto.configurado === "ACTIVE" && <p className="text-amber-800">Este objeto está activo; eliminarlo interrumpirá su entrega.</p>}
          {!copia && nivel !== "anuncio" && <p className="text-amber-800">Descendientes no archivados detectados: {review.alcance_hijos?.conjunto ?? 0} conjuntos y {review.alcance_hijos?.anuncio ?? 0} anuncios. Solo se enviará la eliminación del padre; los estados de los hijos se comprobarán después de la operación y en las sincronizaciones siguientes.</p>}
          {copia ? <p>Nombre: {review.nombre_copia}</p> : requiereFrase ? <label className="block">Escribe {frases.eliminar}
            <input autoComplete="off" value={frase} disabled={busy} onChange={e=>setFrase(e.target.value)} className="mt-1 w-full rounded-lg border p-2"/>
          </label> : <p>Confirma la eliminación definitiva de este objeto.</p>}
          {review.metodo==="recrear_whatsapp" && <p className="text-emerald-800">Meta validó la creación de una copia en pausa con la configuración del original. Se conserva WhatsApp •••• {review.linea_fin}. No se copiarán anuncios.</p>}
          <p className="text-xs text-slate-500">La autorización vence en {review.vigencia} segundos.</p>
        </section>}
        {resultado && <div role="status" className={"rounded-xl p-3 "+(resultado.estado==="confirmado"?"bg-emerald-50 text-emerald-900":"bg-slate-50")}>
          {resultado.detail}
          {resultado.diagnostico?.mensaje && <p className="mt-2 text-amber-800 break-words">{resultado.diagnostico.mensaje}</p>}
          {resultado.solicitud && <p>Solicitud #{resultado.solicitud}</p>}
          {resultado.meta_id && <p>ID Meta: {resultado.meta_id}</p>}
          {resultado.estado==="confirmado" && resultado.descendientes_confirmados?.length > 0 && <p>Descendientes confirmados: {resultado.descendientes_confirmados.length}.</p>}
          {resultado.estado==="confirmado" && resultado.descendientes_pendientes > 0 && <p>Descendientes pendientes de comprobar: {resultado.descendientes_pendientes}. Usa Actualizar para conciliar sus estados.</p>}
          {resultado.estado==="confirmado" && resultado.pendiente_catalogo && <p>La copia aparecerá en el catálogo tras la sincronización. No la vuelvas a crear.</p>}
        </div>}
        {error && <p role="alert" className="text-rose-800">{error}</p>}
        {enlace && <a href={enlace} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">Ver original en Meta</a>}
        {enlaceCopia && <a href={enlaceCopia} target="_blank" rel="noopener noreferrer" className="block text-blue-700 underline">Ver copia en Meta</a>}
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t p-4">
        <button type="button" className={btn} disabled={busy} onClick={onClose}>{terminal?"Cerrar":"Cancelar"}</button>
        {!terminal && !review && <button type="button" className={primary} disabled={busy} onClick={()=>ejecutar(false)}>{busy?"Validando…":"Volver a comprobar"}</button>}
        {!terminal && review && <button type="button" className={copia?primary:btn+" bg-red-700 text-white border-red-700"} disabled={busy || (requiereFrase && frase!==frases.eliminar)} onClick={()=>ejecutar(true)}>{busy?"Procesando…":titulo}</button>}
      </footer>
    </section>
  </div>;
}
