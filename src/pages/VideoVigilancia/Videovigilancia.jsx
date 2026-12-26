//src/pages/VideoVigilancia/Videovigilancia.jsx
import { useState } from "react";
import { Camera, Grid2X2, Square, ChevronRight, ScanLine } from "lucide-react";
import vwDark from "../../assets/vw_dark.png";
import ReproductorCamara from "./ReproductorCamara";
import AnaliticaIA from "./AnaliticaIA";

const CAMARAS = [
    { id: 1, nombre: "Hostess", canal: 302, path: "hostess" },
    { id: 2, nombre: "Sala de ventas", canal: 401, path: "sala_ventas" },
    { id: 3, nombre: "Taller - Refacciones", canal: 1701, path: "taller_refacciones" },
    { id: 4, nombre: "Taller - Comerciales", canal: 1801, path: "taller_comerciales" },
];

const VISTAS = [
    { id: "individual", label: "Vista individual", icon: Square },
    { id: "cuadricula", label: "Cuadrícula", icon: Grid2X2 },
    // { id: "analitica", label: "Analítica IA", icon: ScanLine },
];

export default function Videovigilancia() {
    const [vista, setVista] = useState("cuadricula");
    const [seleccionada, setSeleccionada] = useState(1);

    const visibles = vista === "cuadricula"
        ? CAMARAS
        : CAMARAS.filter(camara => camara.id === seleccionada);

    return (
        <div className="min-h-screen bg-[#F7F8FC]">
            <header className="sticky top-0 z-40 border-b border-[#131E5C]/15 bg-white">
                <div className="flex min-h-[76px] flex-wrap items-center gap-4 px-4 md:px-6 lg:px-8">
                    <div className="flex min-w-0 items-center gap-3 md:gap-4">
                        <img
                            src={vwDark}
                            alt="Volkswagen"
                            className="h-16 w-16 shrink-0 object-contain md:h-20 md:w-20"
                        />

                        <h1 className="text-xl font-extrabold tracking-[-0.04em] text-[#131E5C] md:text-[30px]">
                            Centro de videovigilancia
                        </h1>
                    </div>

                    <div className="hidden h-[2px] min-w-[60px] flex-1 rounded-full bg-[#131E5C] lg:block" />

                    <nav className="ml-auto flex max-w-full items-center gap-2 overflow-x-auto py-2">
                        {VISTAS.map(({ id, label, icon: Icon }) => (
                            <button
                                key={id}
                                type="button"
                                aria-pressed={vista === id}
                                onClick={() => setVista(id)}
                                className={`inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#131E5C] px-4 py-2 text-sm font-bold transition
                                    ${vista === id
                                        ? "bg-[#131E5C] text-white"
                                        : "bg-white text-[#131E5C] hover:bg-[#F7F8FC]"
                                    }`}
                            >
                                <Icon className="h-4 w-4" />
                                {label}
                            </button>
                        ))}
                    </nav>
                </div>
            </header>

            <main className="mx-auto max-w-full px-4 py-6 sm:px-6 lg:px-8">
                {vista === "analitica" ? (
                    <AnaliticaIA />
                ) : (
                    <div className="grid items-start gap-5 xl:grid-cols-[250px_minmax(0,1fr)]">
                        <aside className="overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
                            <h2 className="border-b border-[#E4E7F0] px-4 py-4 text-sm font-bold text-[#1A1F3C]">
                                Cámaras disponibles
                            </h2>

                            <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-1">
                                {CAMARAS.map(camara => (
                                    <button
                                        key={camara.id}
                                        type="button"
                                        onClick={() => {
                                            setSeleccionada(camara.id);
                                            setVista("individual");
                                        }}
                                        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition
                                            ${vista === "individual" && seleccionada === camara.id
                                                ? "border-[#131E5C] bg-[#131E5C]/5"
                                                : "border-[#E4E7F0] hover:bg-[#F7F8FC]"
                                            }`}
                                    >
                                        <Camera className="h-5 w-5 shrink-0 text-[#131E5C]" />

                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-bold text-[#1A1F3C]">
                                                {camara.nombre}
                                            </p>
                                            <p className="text-xs text-[#515778]">
                                                Canal {camara.canal}
                                            </p>
                                        </div>

                                        <ChevronRight className="h-4 w-4 text-[#8891AD]" />
                                    </button>
                                ))}
                            </div>
                        </aside>

                        <section className={`grid min-w-0 gap-4 ${vista === "cuadricula"
                            ? "grid-cols-1 lg:grid-cols-2"
                            : "grid-cols-1"
                            }`}>
                            {visibles.map(camara => (
                                <ReproductorCamara
                                    key={camara.id}
                                    camara={camara}
                                />
                            ))}
                        </section>
                    </div>
                )}
            </main>
        </div>
    );
}
