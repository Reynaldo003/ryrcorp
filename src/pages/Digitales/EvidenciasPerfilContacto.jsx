import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, Paperclip, RefreshCw, Save, UploadCloud, Trash2, Image as ImageIcon, ExternalLink } from "lucide-react";
import { api } from "../../lib/apiPruebas";

const TIPOS = [
  { value: "otro", label: "Sin clasificar / Otro" },
  { value: "ine", label: "Identificación oficial (INE)" },
  { value: "domicilio", label: "Comprobante de domicilio" },
  { value: "ingresos", label: "Comprobante de ingresos" },
];

const ESTADOS = [
  { value: "recibido", label: "Recibido (sin validar)" },
  { value: "validado", label: "Validado" },
  { value: "rechazado", label: "Rechazado" },
];

function valoresDe(evidencia) {
  return {
    tipo_documento: evidencia.tipo_documento || "otro",
    estado_revision: evidencia.estado_revision || "recibido",
  };
}

function MiniaturaDocumento({ prospectoId, numeroAsesor, evidencia }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const tipo = (evidencia.mime_type || "").toLowerCase();
  const imagen = tipo.startsWith("image/") || /\.(png|jpe?g)$/i.test(evidencia.nombre_original || "");
  useEffect(() => {
    let vivo = true;
    let local = "";
    setUrl("");
    setError("");
    api.digitalesArchivoEvidencia(prospectoId, evidencia.id, numeroAsesor)
      .then(({ blob }) => {
        if (!vivo) return;
        local = URL.createObjectURL(blob);
        setUrl(local);
      })
      .catch(() => vivo && setError("No se pudo cargar la vista previa."));
    return () => { vivo = false; if (local) URL.revokeObjectURL(local); };
  }, [prospectoId, numeroAsesor, evidencia.id]);
  if (error) return <p className="text-xs text-amber-700">{error}</p>;
  if (!url) return <p className="text-xs text-slate-500">Cargando vista previa...</p>;
  return (
    <div className="space-y-2">
      <div className="relative h-44 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        {imagen ? <img src={url} alt={`Vista previa de ${evidencia.nombre_original || "documento"}`} className="h-full w-full object-contain" /> :
          <iframe title={`Vista previa de ${evidencia.nombre_original || "PDF"}`} src={`${url}#page=1&toolbar=0&navpanes=0&view=FitH`} className="pointer-events-none h-full w-full" />}
      </div>
      <button type="button" onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
        className="inline-flex items-center gap-1 text-xs font-bold text-[#1746D1] hover:underline">
        <ExternalLink size={13}/> Ver documento completo
      </button>
    </div>
  );
}

/** Evidencias compartidas con Prospectos; clasificación manual por asesor. */
export default function EvidenciasPerfilContacto({ prospectoId, numeroAsesor = "" }) {
  const [evidencias, setEvidencias] = useState([]);
  const [borradores, setBorradores] = useState({});
  const [cargando, setCargando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [guardandoId, setGuardandoId] = useState(null);
  const [eliminandoId, setEliminandoId] = useState(null);
  const [error, setError] = useState("");
  const [erroresPorId, setErroresPorId] = useState({});
  const [confirmadoId, setConfirmadoId] = useState(null);
  const archivoRef = useRef(null);
  const solicitudRef = useRef(0);

  async function cargarEvidencias() {
    const solicitud = ++solicitudRef.current;
    if (!prospectoId) {
      setEvidencias([]);
      setBorradores({});
      return;
    }
    setCargando(true);
    setError("");
    try {
      const datos = await api.digitalesListEvidencias(prospectoId, {
        numero_asesor: numeroAsesor,
      });
      if (solicitud !== solicitudRef.current) return;
      const lista = Array.isArray(datos) ? datos : Array.isArray(datos?.results) ? datos.results : [];
      setEvidencias(lista);
      setBorradores(Object.fromEntries(lista.map((e) => [e.id, valoresDe(e)])));
      setErroresPorId({});
    } catch (err) {
      if (solicitud === solicitudRef.current) {
        setError(err?.message || "No fue posible cargar las evidencias.");
      }
    } finally {
      if (solicitud === solicitudRef.current) setCargando(false);
    }
  }

  useEffect(() => {
    let vigente = true;
    const solicitud = ++solicitudRef.current;
    setConfirmadoId(null);
    setErroresPorId({});
    setBorradores({});
    if (!prospectoId) {
      setEvidencias([]);
      setCargando(false);
      return () => { vigente = false; };
    }
    setCargando(true);
    setError("");
    api.digitalesListEvidencias(prospectoId, { numero_asesor: numeroAsesor })
      .then((datos) => {
        if (!vigente || solicitud !== solicitudRef.current) return;
        const lista = Array.isArray(datos) ? datos : Array.isArray(datos?.results) ? datos.results : [];
        setEvidencias(lista);
        setBorradores(Object.fromEntries(lista.map((e) => [e.id, valoresDe(e)])));
      })
      .catch((err) => {
        if (vigente && solicitud === solicitudRef.current) {
          setError(err?.message || "No fue posible cargar las evidencias.");
        }
      })
      .finally(() => {
        if (vigente && solicitud === solicitudRef.current) setCargando(false);
      });
    return () => { vigente = false; };
  }, [prospectoId, numeroAsesor]);

  async function subirArchivos(event) {
    const archivos = Array.from(event.target.files || []);
    event.target.value = "";
    if (!archivos.length || !prospectoId || subiendo) return;
    if (archivos.some((archivo) => !["application/pdf", "image/jpeg", "image/png"].includes(archivo.type))) {
      setError("Selecciona archivos PDF, JPG o PNG.");
      return;
    }
    if (archivos.some((archivo) => archivo.size > 10 * 1024 * 1024)) {
      setError("Cada archivo debe pesar como máximo 10 MB.");
      return;
    }
    const formulario = new FormData();
    archivos.forEach((archivo) => formulario.append("archivos", archivo));
    setSubiendo(true);
    setError("");
    try {
      await api.digitalesUploadEvidencias(prospectoId, formulario, numeroAsesor);
      await cargarEvidencias();
    } catch (err) {
      setError(err?.message || "No fue posible subir los archivos.");
    } finally {
      setSubiendo(false);
    }
  }

  async function eliminarEvidencia(evidencia) {
    if (!prospectoId || eliminandoId !== null) return;
    if (!window.confirm(`¿Eliminar definitivamente ${evidencia.nombre_original || "esta evidencia"}?`)) return;
    setEliminandoId(evidencia.id);
    setError("");
    try {
      await api.digitalesDeleteEvidencia(prospectoId, evidencia.id, { numero_asesor: numeroAsesor });
      await cargarEvidencias();
    } catch (err) {
      setError(err?.message || "No fue posible eliminar la evidencia.");
    } finally {
      setEliminandoId(null);
    }
  }

  function actualizarBorrador(id, campo, valor) {
    setBorradores((actual) => ({
      ...actual,
      [id]: { ...(actual[id] || {}), [campo]: valor },
    }));
    setErroresPorId((actual) => ({ ...actual, [id]: "" }));
    setConfirmadoId(null);
  }

  async function guardarRevision(evidencia) {
    if (!prospectoId || guardandoId !== null) return;
    const actual = valoresDe(evidencia);
    const borrador = borradores[evidencia.id] || actual;
    const cambios = {};
    if (borrador.tipo_documento !== actual.tipo_documento) cambios.tipo_documento = borrador.tipo_documento;
    if (borrador.estado_revision !== actual.estado_revision) cambios.estado_revision = borrador.estado_revision;
    if (!Object.keys(cambios).length) return;

    // Un PDF debe clasificarse antes de poderse validar.
    if (borrador.estado_revision === "validado" && borrador.tipo_documento === "otro") {
      setErroresPorId((previo) => ({ ...previo, [evidencia.id]: "Clasifica el documento antes de validarlo." }));
      return;
    }
    // Cambiar el tipo de un documento validado requiere una nueva revisión.
    if (cambios.tipo_documento && actual.estado_revision === "validado" && !cambios.estado_revision) {
      cambios.estado_revision = "recibido";
    }

    setGuardandoId(evidencia.id);
    setErroresPorId((previo) => ({ ...previo, [evidencia.id]: "" }));
    setConfirmadoId(null);
    try {
      const resultado = await api.digitalesRevisarEvidencia(
        prospectoId, evidencia.id, cambios, numeroAsesor,
      );
      setEvidencias((lista) => lista.map((item) => item.id === evidencia.id ? resultado : item));
      setBorradores((previo) => ({ ...previo, [evidencia.id]: valoresDe(resultado) }));
      setConfirmadoId(evidencia.id);
    } catch (err) {
      setErroresPorId((previo) => ({
        ...previo,
        [evidencia.id]: err?.message || "No fue posible guardar la revisión.",
      }));
    } finally {
      setGuardandoId(null);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#131E5C]/10 bg-white shadow-sm">
      <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Paperclip size={17} className="text-[#1746D1]" />
          <div>
            <h3 className="text-sm font-black text-[#131E5C]">Evidencias del prospecto</h3>
            <p className="text-[11px] text-slate-500">INE, domicilio e ingresos · PDF o imágenes</p>
          </div>
        </div>
        <button type="button" onClick={cargarEvidencias} disabled={cargando || guardandoId !== null || !prospectoId}
          title="Actualizar evidencias" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50">
          <RefreshCw size={15} className={cargando ? "animate-spin" : ""} />
        </button>
      </header>
      <div className="space-y-3 p-4">
        <p className="text-xs text-slate-600">
          Los archivos se guardan en el mismo expediente que aparece en <strong>Prospectos → Evidencias</strong>.
          La clasificación y la validación son realizadas por el asesor.
        </p>
        <input ref={archivoRef} type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" multiple className="hidden"
          onChange={subirArchivos} />
        <button type="button" disabled={!prospectoId || subiendo || cargando} onClick={() => archivoRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#1746D1]/40 bg-blue-50 px-3 py-3 text-xs font-bold text-[#131E5C] hover:bg-blue-100 disabled:opacity-50">
          <UploadCloud size={17} /> {subiendo ? "Subiendo archivos..." : "Agregar documentos o fotos"}
        </button>
        {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
        {cargando ? <p className="text-xs text-slate-500">Cargando evidencias...</p> : null}
        {!cargando && evidencias.length === 0 ? <p className="text-xs text-slate-500">Todavía no hay documentos adjuntos.</p> : null}
        {evidencias.map((evidencia) => {
          const valores = borradores[evidencia.id] || valoresDe(evidencia);
          const originales = valoresDe(evidencia);
          const modificado = valores.tipo_documento !== originales.tipo_documento || valores.estado_revision !== originales.estado_revision;
          const guardando = guardandoId === evidencia.id;
          return (
            <div key={evidencia.id} className="space-y-3 rounded-xl border border-slate-200 p-3">
              <div className="flex items-center gap-2">
                <FileText size={17} className="shrink-0 text-[#1746D1]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#131E5C]">
                    {evidencia.nombre_original || `Documento ${evidencia.id}`}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {evidencia.creado ? new Date(evidencia.creado).toLocaleDateString("es-MX") : "Documento adjunto"}
                    {evidencia.revisado_por ? ` · Revisado por ${evidencia.revisado_por}` : ""}
                  </p>
                </div>

              </div>
              <MiniaturaDocumento prospectoId={prospectoId} numeroAsesor={numeroAsesor} evidencia={evidencia} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                  <span>Tipo de documento</span>
                  <select value={valores.tipo_documento}
                    onChange={(e) => actualizarBorrador(evidencia.id, "tipo_documento", e.target.value)}
                    disabled={guardando || cargando}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-[#131E5C]">
                    {TIPOS.map((tipo) => <option key={tipo.value} value={tipo.value}>{tipo.label}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] font-semibold text-slate-600">
                  <span>Estado de revisión</span>
                  <select value={valores.estado_revision}
                    onChange={(e) => actualizarBorrador(evidencia.id, "estado_revision", e.target.value)}
                    disabled={guardando || cargando}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-[#131E5C]">
                    {ESTADOS.map((estado) => <option key={estado.value} value={estado.value}>{estado.label}</option>)}
                  </select>
                </label>
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={() => eliminarEvidencia(evidencia)}
                  disabled={eliminandoId !== null || guardandoId !== null}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40">
                  <Trash2 size={13} /> {eliminandoId === evidencia.id ? "Eliminando..." : "Eliminar evidencia"}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  {confirmadoId === evidencia.id ? (
                    <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 size={13} /> Cambios guardados</span>
                  ) : modificado ? "Cambios sin guardar" : "Sin cambios pendientes"}
                </span>
                <button type="button" onClick={() => guardarRevision(evidencia)}
                  disabled={!modificado || cargando || guardandoId !== null}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1746D1] px-3 py-2 text-xs font-bold text-white hover:bg-[#1038B0] disabled:cursor-not-allowed disabled:opacity-40">
                  <Save size={13} /> {guardando ? "Guardando..." : "Guardar revisión"}
                </button>
              </div>
              {erroresPorId[evidencia.id] ? <p role="alert" className="text-xs text-red-700">{erroresPorId[evidencia.id]}</p> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
