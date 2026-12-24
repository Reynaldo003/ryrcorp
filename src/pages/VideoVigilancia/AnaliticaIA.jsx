//src/pages/VideoVigilancia/AnaliticaIA.jsx
import { useEffect, useState } from "react";
import { Users, ScanLine, WifiOff } from "lucide-react";

const API_URL = "http://127.0.0.1:8000";
const ENDPOINT = "/api/videovigilancia/ia/sala_ventas/";

export default function AnaliticaIA() {
    const [datos, setDatos] = useState(null);
    const [estado, setEstado] = useState("conectando");

    useEffect(() => {
        let activo = true;
        let temporizador;

        async function cargarAnalitica() {
            let intervalo = 750;
            let reintentar = true;

            try {
                const token = sessionStorage.getItem("videovigilancia.access");

                if (!token) {
                    reintentar = false;
                    throw new Error("No existe un token para el backend local.");
                }

                const respuesta = await fetch(`${API_URL}${ENDPOINT}`, {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${token}`,
                        "Accept": "application/json"
                    },
                    credentials: "omit",
                    cache: "no-store"
                });

                if (respuesta.status === 401 || respuesta.status === 403) {
                    reintentar = false;
                    throw new Error(`Acceso local rechazado: HTTP ${respuesta.status}`);
                }

                if (!respuesta.ok) {
                    throw new Error(`Error HTTP ${respuesta.status}`);
                }

                const resultado = await respuesta.json();

                if (!activo) return;

                if (!resultado?.imagen) {
                    throw new Error("Imagen no disponible");
                }

                setDatos(resultado);
                setEstado("en_vivo");

            } catch (error) {
                if (activo) {
                    console.error("Error de inteligencia artificial:", error.message);

                    setDatos(null);
                    setEstado("error");
                    intervalo = 3000;
                }

            } finally {
                if (activo && reintentar) {
                    temporizador = setTimeout(cargarAnalitica, intervalo);
                }
            }
        }

        cargarAnalitica();

        return () => {
            activo = false;
            clearTimeout(temporizador);
        };
    }, []);
    const permanenciaTotal = datos?.zonas?.reduce(
        (total, zona) => total + zona.permanencia_minutos, 0
    ) ?? 0;

    const estados = {
        conectando: {
            texto: "Conectando",
            estilo: "bg-amber-50 text-amber-700"
        },
        en_vivo: {
            texto: "En análisis",
            estilo: "bg-emerald-50 text-emerald-700"
        },
        error: {
            texto: "Servicio no disponible",
            estilo: "bg-red-50 text-red-700"
        }
    };

    const estadoActual = estados[estado];

    return (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
            {/* Visualización de la cámara */}
            <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
                <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div className="flex items-center gap-3">
                        <ScanLine className="h-5 w-5 text-[#131E5C]" />

                        <div>
                            <h2 className="font-bold text-[#1A1F3C]">
                                Sala de ventas
                            </h2>

                            <p className="text-xs text-[#515778]">
                                Detección de personas y mapa de calor
                            </p>
                        </div>
                    </div>

                    <span
                        role="status"
                        className={`rounded-full px-3 py-1 text-xs font-bold ${estadoActual.estilo}`}
                    >
                        {estadoActual.texto}
                    </span>
                </header>

                <div className="relative aspect-video overflow-hidden bg-black">
                    {datos?.imagen ? (
                        <img
                            src={`data:image/jpeg;base64,${datos.imagen}`}
                            alt="Análisis visual de sala de ventas"
                            className="h-full w-full object-contain"
                        />
                    ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-white">
                            <WifiOff className="h-8 w-8 text-white/50" />

                            <p className="text-sm font-medium">
                                {estado === "conectando"
                                    ? "Esperando resultados de IA"
                                    : "No se puede consultar el servicio de IA"}
                            </p>

                            {estado === "error" && (
                                <p className="text-xs text-white/50">
                                    Intentando reconectar...
                                </p>
                            )}
                        </div>
                    )}
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <span className="text-xs text-[#515778]">
                        Analítica de la sesión actual
                    </span>

                    <div className="flex items-center gap-2 text-xs text-[#515778]">
                        Menor

                        <div className="h-2 w-24 rounded-full bg-gradient-to-r from-blue-600 via-green-400 via-yellow-400 to-red-600" />

                        Mayor
                    </div>
                </footer>
            </section>

            {/* Indicadores de inteligencia artificial */}
            <aside className="space-y-4">
                <div className="rounded-2xl border border-[#E4E7F0] bg-white p-5">
                    <div className="flex items-center gap-2 text-[#515778]">
                        <Users className="h-4 w-4" />

                        <span className="text-sm font-semibold">
                            Personas visibles
                        </span>
                    </div>

                    <p className="mt-2 text-3xl font-extrabold text-[#131E5C]">
                        {datos?.personas ?? "—"}
                    </p>

                    <p className="mt-1 text-xs text-[#515778]">
                        {datos?.zonas?.length ?? "—"} zonas configuradas
                    </p>
                </div>

                {/* Ocupación por zona */}
                <div className="overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
                    <div className="border-b border-[#E4E7F0] p-4">
                        <h3 className="text-sm font-bold text-[#1A1F3C]">
                            Ocupación por zona
                        </h3>
                    </div>

                    {!datos?.zonas?.length ? (
                        <div className="p-5 text-center text-xs text-[#515778]">
                            Sin información de las zonas
                        </div>
                    ) : (
                        <div className="divide-y divide-[#E4E7F0]">
                            {datos.zonas.map(zona => (
                                <div
                                    key={zona.nombre}
                                    className="space-y-2 p-4"
                                >
                                    <div className="flex justify-between gap-3">
                                        <span className="text-sm font-bold text-[#1A1F3C]">
                                            {zona.nombre}
                                        </span>

                                        <span className="rounded-md bg-[#131E5C]/5 px-2 py-1 text-xs font-bold text-[#131E5C]">
                                            {zona.personas} pers.
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-2 text-xs text-[#515778]">
                                        <span>Permanencia acumulada</span>

                                        <span className="font-semibold">
                                            {zona.permanencia_minutos.toFixed(1)} pers-min
                                        </span>
                                    </div>

                                    <div className="h-2 overflow-hidden rounded-full bg-[#F7F8FC]">
                                        <div
                                            className="h-full rounded-full bg-[#131E5C] transition-all duration-500"
                                            style={{
                                                width: `${permanenciaTotal
                                                    ? zona.permanencia_minutos / permanenciaTotal * 100
                                                    : 0}%`
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </aside>
        </div>
    );
}