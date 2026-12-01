import { useState } from "react";
import { BarChart3, Users, BriefcaseBusiness, ClipboardList, Receipt, Car, FileUp } from "lucide-react";
import SalesForceImportaciones from "./SalesForceImportaciones";
import SalesForceBI from "./SalesForceBI";

const MODULOS = [
    { id: "general", nombre: "Panorama general", Icono: BarChart3 },
    { id: "prospectos", nombre: "Prospectos y actividades", Icono: Users },
    { id: "procesos", nombre: "Procesos comerciales y actividades", Icono: BriefcaseBusiness },
    { id: "procesos-detalle", nombre: "Detalles (Py)", Icono: ClipboardList },
    { id: "facturas", nombre: "Facturación", Icono: Receipt },
    { id: "entregas", nombre: "Entregas", Icono: Car },
    { id: "importaciones", nombre: "Actualización de archivos", Icono: FileUp },
];

export default function SalesForce() {
    const [modulo, setModulo] = useState("prospectos");
    const [filtros, setFiltros] = useState(() => {
        const anio = new Date().getFullYear();
        return {
            agencia: "", anioSel: anio, mesSel: null,
            fechaDesde: `${anio}-01-01`, fechaHasta: `${anio}-12-31`
        };
    });
    const nombreModuloActivo = MODULOS.find((item) => item.id === modulo)?.nombre;

    return (
        <div className="mx-auto w-full max-w-[1600px] space-y-4">
            <nav aria-label="Módulos de Salesforce" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                {MODULOS.map(({ id, nombre, Icono }) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={modulo === id}
                        onClick={() => setModulo(id)}
                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${modulo === id
                            ? "bg-[#131E5C] text-white"
                            : "bg-white text-slate-600 hover:bg-slate-100"
                            }`}
                    >
                        <Icono size={17} />
                        {nombre}
                    </button>
                ))}
            </nav>
            {modulo === "importaciones" ? (
                <SalesForceImportaciones />
            ) : (
                <SalesForceBI key={modulo} modulo={modulo} nombreModuloActivo={nombreModuloActivo}
                    filtros={filtros} setFiltros={setFiltros} />
            )}
        </div>
    );
}
