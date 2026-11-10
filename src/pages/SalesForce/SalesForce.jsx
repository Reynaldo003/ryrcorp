import { useState } from "react";
import { BarChart3, FileUp } from "lucide-react";
import SalesForceImportaciones from "./SalesForceImportaciones";
import SalesForceBI from "./SalesForceBI";

export default function SalesForce() {
    const [vista, setVista] = useState("bi");

    return (
        <div className="mx-auto w-full max-w-[1600px] space-y-4">
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
                <button
                    type="button"
                    onClick={() => setVista("bi")}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${vista === "bi"
                            ? "bg-[#131E5C] text-white"
                            : "bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                >
                    <BarChart3 size={17} />
                    Inteligencia de negocio
                </button>

                <button
                    type="button"
                    onClick={() => setVista("importaciones")}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${vista === "importaciones"
                            ? "bg-[#131E5C] text-white"
                            : "bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                >
                    <FileUp size={17} />
                    Actualización de archivos
                </button>
            </div>

            {vista === "bi" ? (
                <SalesForceBI />
            ) : (
                <SalesForceImportaciones />
            )}
        </div>
    );
}