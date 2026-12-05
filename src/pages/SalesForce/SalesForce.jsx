
import { useState } from "react";
import {
    Activity,
    BarChart3,
    BriefcaseBusiness,
    CarFront,
    ClipboardList,
    FileUp,
    Receipt,
    Users,
} from "lucide-react";

import vwDark from "../../assets/vw_dark.png";
import SalesForceBI from "./SalesForceBI";
import SalesForceImportaciones from "./SalesForceImportaciones";

const BRAND_BLUE = "#131E5C";

const MODULOS = [
    { id: "general", nombre: "Panorama", Icono: BarChart3 },
    { id: "prospectos", nombre: "Prospectos", Icono: Users },
    { id: "procesos", nombre: "Procesos", Icono: BriefcaseBusiness },
    { id: "procesos-detalle", nombre: "Detalle comercial", Icono: ClipboardList },
    { id: "actividades-prospectos", nombre: "Act. prospectos", Icono: Activity },
    { id: "actividades-procesos", nombre: "Act. procesos", Icono: Activity },
    { id: "facturas", nombre: "Facturación", Icono: Receipt },
    { id: "entregas", nombre: "Entregas", Icono: CarFront },
    { id: "importaciones", nombre: "Importaciones", Icono: FileUp },
];

const ANIO_ACTUAL = new Date().getFullYear();

export default function SalesForce() {
    const [modulo, setModulo] = useState("prospectos");

    const [filtros, setFiltros] = useState({
        agencia: "",
        grupoCanal: "",
        tipoRegistro: "",
        anioSel: ANIO_ACTUAL,
        mesSel: null,
        fechaDesde: `${ANIO_ACTUAL}-01-01`,
        fechaHasta: `${ANIO_ACTUAL}-12-31`,
    });

    const moduloActual = MODULOS.find((item) => item.id === modulo);

    function seleccionarModulo(nuevoModulo) {
        setModulo(nuevoModulo);

        setFiltros((actual) => ({
            ...actual,
            tipoRegistro: "",
            grupoCanal: "",
        }));
    }

    return (
        <div className="min-h-screen bg-[#F7F8FC] font-vw text-[#1A1F3C]">

            {/* ENCABEZADO PRINCIPAL */}
            <header className="sticky top-0 z-40 w-full border-b border-[#131E5C]/15 bg-white">

                <div className="flex min-h-[76px] w-full items-center gap-4 px-4 md:px-6 lg:px-8">

                    {/* LOGO VOLKSWAGEN Y TÍTULO */}
                    <div className="flex shrink-0 items-center gap-3 md:gap-4">

                        <img
                            src={vwDark}
                            alt="Volkswagen"
                            className="h-16 w-16 object-contain md:h-20 md:w-20"
                            loading="lazy"
                        />

                        <div className="flex flex-col justify-center">
                            <h1
                                className="whitespace-nowrap font-vw-header text-[24px] font-bold tracking-[-0.04em] md:text-[30px]"
                                style={{ color: BRAND_BLUE }}
                            >
                                Inteligencia Comercial
                            </h1>
                        </div>
                    </div>

                    {/* LÍNEA AZUL */}
                    <div
                        className="hidden h-[2px] min-w-[40px] flex-1 rounded-full lg:block"
                        style={{ backgroundColor: BRAND_BLUE }}
                    />

                    {/* NAVEGACIÓN HORIZONTAL */}
                    <nav
                        aria-label="Módulos de Salesforce"
                        className="ml-auto flex min-w-0 max-w-full shrink items-center gap-2 overflow-x-auto whitespace-nowrap py-2"
                    >
                        {MODULOS.map(({ id, nombre, Icono }) => {
                            const activo = modulo === id;

                            return (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={activo}
                                    onClick={() => seleccionarModulo(id)}
                                    className={[
                                        "inline-flex shrink-0 items-center justify-center gap-2",
                                        "rounded-lg border px-4 py-2",
                                        "text-sm font-bold transition-colors",
                                        activo
                                            ? "bg-[#131E5C] text-white"
                                            : "bg-white text-[#131E5C] hover:bg-[#F0F2FA]",
                                    ].join(" ")}
                                    style={{
                                        borderColor: BRAND_BLUE,
                                    }}
                                >
                                    <Icono className="h-4 w-4 shrink-0" />

                                    <span className="hidden sm:inline">
                                        {nombre}
                                    </span>
                                </button>
                            );
                        })}
                    </nav>

                    {/* LOGO SALESFORCE */}
                    <div className="flex shrink-0 items-center justify-center border-l border-[#E4E7F0] pl-4">

                        <img
                            src={`${import.meta.env.BASE_URL}salesforce.svg`}
                            alt="Salesforce"
                            className="h-10 w-12 object-contain md:h-12 md:w-14"
                            loading="lazy"
                        />

                    </div>

                </div>
            </header>

            {/* CONTENIDO DEL MÓDULO */}
            <div className="mx-auto w-full max-w-[1800px] px-3 py-5 sm:px-5 lg:px-7">

                {modulo === "importaciones" ? (
                    <SalesForceImportaciones />
                ) : (
                    <SalesForceBI
                        key={modulo}
                        modulo={modulo}
                        nombreModuloActivo={moduloActual?.nombre}
                        filtros={filtros}
                        setFiltros={setFiltros}
                    />
                )}

            </div>
        </div>
    );
}
