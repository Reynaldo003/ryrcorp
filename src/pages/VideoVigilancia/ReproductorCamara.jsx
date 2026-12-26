import { useEffect, useRef, useState } from "react";
import { Camera, Maximize, RefreshCw, WifiOff } from "lucide-react";
import Hls from "hls.js";

import { ensureFreshAccessToken } from "../../lib/apiPruebas";

const API_URL = (
    import.meta.env.VITE_API_URL ||
    "https://crm.grupoautomotrizryr.com"
).replace(/\/+$/, "");

const VIDEO_URL = `${API_URL}/api/videovigilancia/hls`;
const ESTADOS = {
    conectando: {
        texto: "Conectando",
        color: "bg-amber-400 animate-pulse",
        estilo: "text-amber-700 bg-amber-50",
    },
    en_vivo: {
        texto: "En vivo",
        color: "bg-emerald-500",
        estilo: "text-emerald-700 bg-emerald-50",
    },
    error: {
        texto: "Sin señal",
        color: "bg-red-500",
        estilo: "text-red-700 bg-red-50",
    },
};

export default function ReproductorCamara({ camara }) {
    const videoRef = useRef(null);
    const contenedorRef = useRef(null);

    const [estado, setEstado] = useState("conectando");
    const [intento, setIntento] = useState(0);

    const estadoActual = ESTADOS[estado];

    useEffect(() => {
        const video = videoRef.current;
        const url = `${VIDEO_URL}/${camara.path}/index.m3u8`;

        let hls;
        let fallo = false;

        setEstado("conectando");

        function reproduciendo() {
            if (!fallo) setEstado("en_vivo");
        }

        function esperando() {
            if (!fallo) setEstado("conectando");
        }

        function error() {
            fallo = true;
            setEstado("error");
        }

        video.addEventListener("playing", reproduciendo);
        video.addEventListener("waiting", esperando);
        video.addEventListener("error", error);

        if (Hls.isSupported()) {
            hls = new Hls({
                enableWorker: true,
                maxBufferLength: 10,
                backBufferLength: 5,

                xhrSetup: async (xhr, solicitudUrl) => {
                    if (!solicitudUrl.startsWith(`${VIDEO_URL}/`)) {
                        throw new Error("URL de video no permitida.");
                    }

                    const token = await ensureFreshAccessToken();

                    if (!token) {
                        throw new Error("Sesión no disponible.");
                    }

                    if (xhr.readyState === 0) {
                        xhr.open("GET", solicitudUrl, true);
                    }

                    xhr.setRequestHeader(
                        "Authorization",
                        `Bearer ${token}`
                    );
                }
            });

            hls.on(Hls.Events.ERROR, (_, data) => {
                if (data.fatal) {
                    console.error("Error de transmisión:", data.details);

                    error();
                    hls?.destroy();
                    hls = null;
                }
            });

            hls.loadSource(url);
            hls.attachMedia(video);
        } else {
            error();
        }

        return () => {
            video.removeEventListener("playing", reproduciendo);
            video.removeEventListener("waiting", esperando);
            video.removeEventListener("error", error);

            hls?.destroy();

            video.pause();
            video.removeAttribute("src");
            video.load();
        };
    }, [camara.path, intento]);

    function reconectar() {
        setIntento(anterior => anterior + 1);
    }

    async function pantallaCompleta() {
        try {
            if (document.fullscreenElement === contenedorRef.current) {
                await document.exitFullscreen();
            } else {
                await contenedorRef.current?.requestFullscreen();
            }
        } catch {
            console.warn("No se pudo activar la pantalla completa.");
        }
    }

    return (
        <article
            ref={contenedorRef}
            className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white"
        >
            {/* Encabezado */}
            <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#131E5C]/5 text-[#131E5C]">
                        <Camera className="h-4 w-4" />
                    </div>

                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#1A1F3C]">
                            {camara.nombre}
                        </h3>
                        <p className="text-xs text-[#515778]">
                            Canal {camara.canal}
                        </p>
                    </div>
                </div>

                <span
                    role="status"
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold ${estadoActual.estilo}`}
                >
                    <span className={`h-2 w-2 rounded-full ${estadoActual.color}`} />
                    {estadoActual.texto}
                </span>
            </header>

            {/* Transmisión */}
            <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
                <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    controls
                    className="aspect-video w-full object-contain fullscreen:aspect-auto"
                />

                {estado === "error" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0A1340] p-4 text-center text-white">
                        <WifiOff className="h-8 w-8 text-white/60" />

                        <p className="text-sm font-semibold">
                            Transmisión no disponible
                        </p>

                        <button
                            type="button"
                            onClick={reconectar}
                            className="inline-flex items-center gap-2 rounded-lg border border-white/30 px-4 py-2 text-xs font-bold hover:bg-white/10"
                        >
                            <RefreshCw className="h-4 w-4" />
                            Reconectar
                        </button>
                    </div>
                )}
            </div>

            {/* Controles */}
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E4E7F0] px-3 py-2">
                <button
                    type="button"
                    onClick={reconectar}
                    className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-[#515778] transition hover:bg-[#F7F8FC] hover:text-[#131E5C]"
                >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reconectar
                </button>

                <button
                    type="button"
                    onClick={pantallaCompleta}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#131E5C] px-3 py-2 text-xs font-bold text-[#131E5C] transition hover:bg-[#131E5C] hover:text-white"
                >
                    <Maximize className="h-3.5 w-3.5" />
                    Pantalla completa
                </button>
            </footer>
        </article>
    );
}
