// src/pages/IA/CatalogoUsados.jsx
import { useEffect, useState } from "react";
import { ImagePlus, RefreshCw, Trash2, ExternalLink, Loader2, AlertCircle } from "lucide-react";
import { http } from "../../lib/apiPruebas";

const RUTA = "/digitales/catalogo/usados/imagenes/";
const FORMATOS = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 10 * 1024 * 1024;
const boton = "inline-flex items-center justify-center gap-2 rounded-xl border border-[#E4E7F0] px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

export default function CatalogoUsados({ toMediaUrl, showToast }) {
    const [imagenes, setImagenes] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [ocupado, setOcupado] = useState(null);
    const [error, setError] = useState("");
    const bloqueado = cargando || ocupado !== null;

    async function cargarImagenes() {
        setCargando(true);
        setError("");
        try {
            const res = await http(RUTA);
            setImagenes(res.items || []);
        } catch (e) {
            setError(e?.message || "No se pudo cargar el catálogo.");
        } finally {
            setCargando(false);
        }
    }

    useEffect(() => {
        cargarImagenes();
    }, []);

    async function guardarImagen(archivo, imagenId = null) {
        if (!archivo || bloqueado) return;

        if (!FORMATOS.split(",").includes(archivo.type) || archivo.size > MAX_BYTES) {
            showToast("Selecciona una imagen JPG, PNG o WEBP de máximo 10 MB.", "error");
            return;
        }

        setOcupado(imagenId ?? "nueva");
        setError("");
        try {
            const datos = new FormData();
            datos.append("imagen", archivo);

            const res = await http(imagenId ? `${RUTA}${imagenId}/` : RUTA, {
                method: imagenId ? "PATCH" : "POST",
                body: datos,
            });

            setImagenes((actuales) => imagenId
                ? actuales.map((item) => item.id === imagenId ? res.item : item)
                : [res.item, ...actuales]);

            showToast(imagenId ? "Imagen actualizada correctamente." : "Imagen agregada al catálogo.");
        } catch (e) {
            showToast(e?.message || "No se pudo guardar la imagen.", "error");
        } finally {
            setOcupado(null);
        }
    }

    async function eliminarImagen(item) {
        if (bloqueado || !window.confirm(`¿Eliminar ${item.nombre}? Dejará de estar disponible en el catálogo.`)) return;

        setOcupado(item.id);
        setError("");
        try {
            await http(`${RUTA}${item.id}/`, { method: "DELETE" });
            setImagenes((actuales) => actuales.filter((imagen) => imagen.id !== item.id));
            showToast("Imagen eliminada del catálogo.");
        } catch (e) {
            showToast(e?.message || "No se pudo eliminar la imagen.", "error");
        } finally {
            setOcupado(null);
        }
    }

    function seleccionarImagen(evento, imagenId = null) {
        const archivo = evento.target.files?.[0];
        evento.target.value = "";
        guardarImagen(archivo, imagenId);
    }

    return (
        <section className="space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-xl font-bold text-[#1A1F3C]">Inventario de seminuevos</h2>
                    <p className="mt-1 text-sm text-[#515778]">Volkswagen Córdoba · Orizaba</p>
                    <p className="mt-1 text-xs text-[#8891AD]">{imagenes.length} imágenes vigentes en el catálogo</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={cargarImagenes} disabled={bloqueado}
                        className={`${boton} bg-white text-[#515778] hover:bg-[#F7F8FC]`}>
                        <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} /> Actualizar vista
                    </button>
                    <label className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#131E5C] px-4 py-2.5 text-sm font-semibold text-white ${bloqueado ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-[#0a1340]"}`}>
                        {ocupado === "nueva" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                        Subir imagen
                        <input type="file" accept={FORMATOS} disabled={bloqueado} className="sr-only" onChange={(e) => seleccionarImagen(e)} />
                    </label>
                </div>
            </div>

            {error && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" /> {error}
                </div>
            )}

            {cargando ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E4E7F0] bg-white py-16 text-sm text-[#8891AD]">
                    <Loader2 className="h-5 w-5 animate-spin" /> Cargando catálogo…
                </div>
            ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                    {imagenes.map((item) => (
                        <article key={item.id} className="overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
                            <a href={toMediaUrl(item.imagen)} target="_blank" rel="noreferrer"
                                className="block aspect-video overflow-hidden border-b border-[#E4E7F0] bg-[#F7F8FC]">
                                <img src={toMediaUrl(item.imagen)} alt={item.nombre} className="h-full w-full object-contain" />
                            </a>
                            <div className="space-y-3 p-4">
                                <div className="min-w-0">
                                    <h3 className="truncate text-sm font-bold text-[#1A1F3C]" title={item.nombre}>{item.nombre}</h3>
                                    <p className="mt-1 text-xs text-[#8891AD]">Actualizado: {new Date(item.actualizado).toLocaleString("es-MX")}</p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <a href={toMediaUrl(item.imagen)} target="_blank" rel="noreferrer" className={`${boton} text-[#131E5C] hover:bg-[#F7F8FC]`}>
                                        <ExternalLink className="h-4 w-4" /> Ver imagen
                                    </a>
                                    <label className={`${boton} text-[#131E5C] ${bloqueado ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-[#F7F8FC]"}`}>
                                        {ocupado === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                                        Reemplazar
                                        <input type="file" accept={FORMATOS} disabled={bloqueado} className="sr-only" onChange={(e) => seleccionarImagen(e, item.id)} />
                                    </label>
                                    <button type="button" onClick={() => eliminarImagen(item)} disabled={bloqueado}
                                        className={`${boton} border-red-100 text-red-600 hover:bg-red-50`}>
                                        <Trash2 className="h-4 w-4" /> Eliminar
                                    </button>
                                </div>
                            </div>
                        </article>
                    ))}
                    {!error && (
                        <label className={`flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#C8CEDF] bg-white p-6 text-center ${bloqueado ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-[#131E5C] hover:bg-[#F7F8FC]"}`}>
                            <ImagePlus className="h-8 w-8 text-[#131E5C]" />
                            <span className="text-sm font-bold text-[#1A1F3C]">Agregar imagen al catálogo</span>
                            <span className="text-xs text-[#8891AD]">JPG, PNG o WEBP · Máximo 10 MB por imagen</span>
                            <input type="file" accept={FORMATOS} disabled={bloqueado} className="sr-only" onChange={(e) => seleccionarImagen(e)} />
                        </label>
                    )}
                </div>
            )}
        </section>
    );
}
