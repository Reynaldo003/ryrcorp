
import { useState } from "react";
import { Camera, Grid2X2, Square, ChevronRight } from "lucide-react";
import vwDark from "../../assets/vw_dark.png";
import ReproductorCamara from "./ReproductorCamara";

const CAMARAS = [
    { id: 1, nombre: "Hostess", canal: 301, path: "hostess" },
    { id: 2, nombre: "Sala de ventas", canal: 401, path: "sala_ventas" },
    { id: 3, nombre: "Taller - Refacciones", canal: 1701, path: "taller_refacciones" },
    { id: 4, nombre: "Taller - Comerciales", canal: 1801, path: "taller_comerciales" },
];

const VISTAS = [
    { id: "individual", label: "Vista individual", icon: Square },
    { id: "cuadricula", label: "Cuadrícula", icon: Grid2X2 },
];

export default function Videovigilancia() {
    const [vista, setVista] = useState("cuadricula");
    const [seleccionada, setSeleccionada] = useState(1);

    const visibles = vista === "cuadricula"
        ? CAMARAS
        : CAMARAS.filter(camara => camara.id === seleccionada);

    function seleccionarCamara(id) {
        setSeleccionada(id);
        setVista("individual");
    }

    return (
        <div className="min-h-screen bg-white]">
            {/* Encabezado corporativo */}
            <header className="sticky top-0 z-40 w-full border-b border-[#131E5C]/15 bg-white">
                <div className="flex min-h-[76px] flex-wrap items-center gap-x-4 gap-y-1 px-4 md:px-6 lg:px-8">
                    <div className="flex min-w-0 items-center gap-3 md:gap-4">
                        <img
                            src={vwDark}
                            alt="Volkswagen"
                            className="h-16 w-16 shrink-0 object-contain md:h-20 md:w-20"
                        />
                        <h1 className="min-w-0 text-xl font-extrabold tracking-[-0.04em] text-[#131E5C] md:text-[30px]">
                            Veladuerme IA
                        </h1>
                    </div>

                    <div className="hidden h-[2px] min-w-[60px] flex-1 rounded-full bg-[#131E5C] lg:block" />

                    <nav
                        aria-label="Distribución de cámaras"
                        className="ml-auto flex max-w-full items-center gap-2 overflow-x-auto py-2"
                    >
                        {VISTAS.map(({ id, label, icon: Icon }) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={vista === id}
                                title={label}
                                onClick={() => setVista(id)}
                                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-[#131E5C] px-4 py-2 text-sm font-bold transition
                                    ${vista === id
                                        ? "bg-[#131E5C] text-white"
                                        : "bg-white text-[#131E5C] hover:bg-[#F7F8FC]"
                                    }`}
                            >
                                <Icon className="h-4 w-4" />
                                <span>{label}</span>
                            </button>
                        ))}
                    </nav>
                </div>
            </header>

            {/* Contenido */}
            <main className="mx-auto max-w-full px-4 py-6 sm:px-6 lg:px-8">
                <div className="grid items-start gap-5 xl:grid-cols-[250px_minmax(0,1fr)]">
                    {/* Listado de cámaras */}
                    <aside className="min-w-0 overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
                        <div className="flex items-center justify-between border-b border-[#E4E7F0] px-4 py-4">
                            <div className="flex items-center gap-2">
                                <Camera className="h-4 w-4 text-[#131E5C]" />
                                <h2 className="text-sm font-bold text-[#1A1F3C]">
                                    Cámaras disponibles
                                </h2>
                            </div>
                            <span className="text-xs font-semibold text-[#515778]">
                                {CAMARAS.length}
                            </span>
                        </div>

                        <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-1">
                            {CAMARAS.map(camara => {
                                const activa = vista === "individual"
                                    && seleccionada === camara.id;

                                return (
                                    <button
                                        key={camara.id}
                                        type="button"
                                        aria-pressed={activa}
                                        onClick={() => seleccionarCamara(camara.id)}
                                        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition
                                            ${activa
                                                ? "border-[#131E5C] bg-[#131E5C]/5"
                                                : "border-[#E4E7F0] bg-white hover:border-[#C8CEDF] hover:bg-[#F7F8FC]"
                                            }`}
                                    >
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#131E5C]/5 text-[#131E5C]">
                                            <Camera className="h-4 w-4" />
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-bold text-[#1A1F3C]">
                                                {camara.nombre}
                                            </p>
                                            <p className="mt-0.5 text-xs text-[#515778]">
                                                Canal {camara.canal}
                                            </p>
                                        </div>

                                        <ChevronRight className="h-4 w-4 shrink-0 text-[#8891AD]" />
                                    </button>
                                );
                            })}
                        </div>
                    </aside>

                    {/* Visualización de cámaras */}
                    <section className="min-w-0 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-base font-bold text-[#1A1F3C]">
                                Vista en directo
                            </h2>

                            <span className="text-xs font-medium text-[#515778]">
                                {visibles.length} {visibles.length === 1 ? "cámara visible" : "cámaras visibles"}
                            </span>
                        </div>

                        <div className={`grid min-w-0 gap-4
                            ${vista === "cuadricula"
                                ? "grid-cols-1 lg:grid-cols-2"
                                : "grid-cols-1"
                            }`}
                        >
                            {visibles.map(camara => (
                                <ReproductorCamara
                                    key={camara.id}
                                    camara={camara}
                                />
                            ))}
                        </div>
                    </section>
                </div>
            </main>
        </div>
    );
}
