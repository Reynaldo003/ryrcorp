// src/pages/SalesForce/SalesForceBI.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import {
    Activity, ArrowDownToLine, ArrowLeft, ArrowRight, BarChart3,
    CalendarDays, CalendarRange, CheckCircle2, ChevronDown, ChevronRight,
    CircleAlert, Clock3, Database, FileText, FilterX, Loader2,
    Building2, Globe2, Store, History, CalendarCheck2, CalendarClock,
    Layers3, CarFront, Car, Truck, SlidersHorizontal, RotateCcw, MonitorSmartphone, UsersRound,
    MessageSquareText, RefreshCw, Search, UserRound, Users, X,
    Phone, LayoutDashboard, AlertCircle, ClipboardCheck,
} from "lucide-react";
import {
    Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { apiSalesforceBI } from "../../lib/apiSalesforce";

const DIMENSIONES = {
    prospectos: [
        ["asesor", "Asesores"], ["estado", "Estados"], ["modelo", "Modelos"],
        ["canal", "Canales"], ["tipo_registro", "Tipos de registro"],
        ["fuente", "Fuentes"], ["agencia", "Concesionarias"],
    ],
    procesos: [
        ["asesor", "Asesores"], ["etapa", "Etapas"],
        ["tipo_registro", "Tipos de registro"], ["canal", "Canales"],
        ["agencia", "Concesionarias"],
    ],
    "procesos-detalle": [
        ["forma_pago", "Formas de pago"], ["modelo", "Modelos"],
        ["financiamiento", "Financiamiento"], ["agencia", "Concesionarias"],
    ],
    "actividades-prospectos": [
        ["asesor", "Responsables"], ["tipo", "Tipos de actividad"],
        ["estado", "Estados"], ["agencia", "Concesionarias"],
    ],
    "actividades-procesos": [
        ["asesor", "Responsables"], ["tipo", "Tipos de actividad"],
        ["estado", "Estados"], ["agencia", "Concesionarias"],
    ],
    facturas: [
        ["asesor", "Asesores"], ["marca", "Marcas"],
        ["canal", "Canales"], ["etapa", "Etapas"],
        ["agencia", "Concesionarias"],
    ],
    entregas: [
        ["asesor", "Asesores"], ["modelo", "Modelos entregados"],
        ["forma_pago", "Formas de pago"], ["estatus", "Estatus"],
        ["canal", "Canales"], ["marca", "Marcas"],
        ["agencia", "Concesionarias"],
    ],
};

const AGENCIAS = {
    "2923": "VW Córdoba", "2924": "VW Orizaba", "2927": "VW Poza Rica",
    "2929": "VW Tuxpan", "1905": "VW Tuxtepec",
};

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const CANALES = [
    { valor: "", nombre: "Todos", Icono: Layers3 },
    { valor: "Digital", nombre: "Digital", Icono: MonitorSmartphone },
    { valor: "Piso", nombre: "Piso", Icono: Store },
    { valor: "Tradicional", nombre: "Tradicional", Icono: UsersRound },
];
const TIPOS_REGISTRO = [
    { valor: "", nombre: "Todos", Icono: Layers3 },
    { valor: "nuevos", nombre: "Nuevos", Icono: CarFront },
    { valor: "usados", nombre: "Usados", Icono: Car },
    { valor: "flotilla", nombre: "Flotilla", Icono: Truck },
];
const ANIOS = Array.from({ length: 9 }, (_, indice) => new Date().getFullYear() - indice);

function BotonFiltro({ activo, children, onClick, Icono, contador, titulo }) {
    return (
        <button type="button" title={titulo} aria-pressed={activo} onClick={onClick}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-bold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0176D3]/40 ${activo
                ? "border-[#0176D3] bg-[#0176D3] text-white shadow-sm shadow-[#0176D3]/20"
                : "border-[#E4E7F0] bg-white text-[#515778] hover:border-[#0176D3]/50 hover:bg-[#F0F8FF] hover:text-[#0176D3]"}`}>
            {Icono && <Icono size={14} className="shrink-0" />}
            <span>{children}</span>
            {contador !== undefined && contador !== null && (
                <span className={`ml-0.5 rounded-md px-1.5 py-0.5 text-[10px] tabular-nums ${activo
                    ? "bg-white/20 text-white"
                    : "bg-[#F0F3F9] text-[#515778]"}`}>{typeof contador === "number" ? numero(contador) : contador}</span>
            )}
        </button>
    );
}

function GrupoFiltros({ titulo, descripcion, Icono, children, clase = "" }) {
    return (
        <div className={`min-w-0 space-y-3 p-4 sm:p-5 ${clase}`}>
            <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#EAF5FF] text-[#0176D3]">
                    <Icono size={16} />
                </span>
                <div className="min-w-0">
                    <h3 className="text-xs font-bold text-[#1A1F3C]">{titulo}</h3>
                    {descripcion && <p className="text-[10px] text-[#8891AD]">{descripcion}</p>}
                </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">{children}</div>
        </div>
    );
}

const MODULOS_CON_ACTIVIDADES = new Set([
    "prospectos", "procesos", "procesos-detalle", "facturas", "entregas",
]);

const CAMPOS_RESUMEN = {
    prospectos: ["fecha_creacion", "modelo_interes", "estado", "canal", "propietario", "telefono", "email"],
    procesos: ["fecha_creacion", "etapa", "propietario", "nombre_cuenta", "importe", "canal"],
    "procesos-detalle": ["forma_pago", "modelo_auto", "tipo_financiamiento", "monto_financiar"],
    facturas: ["fecha_facturacion", "propietario_proceso", "marca", "vin", "total"],
    entregas: ["fecha_entrega", "propietario_proceso", "modelo", "estatus", "forma_pago", "cliente_venta", "vin"],
};

function numero(valor) {
    return Number(valor || 0).toLocaleString("es-MX");
}

function moneda(valor) {
    return new Intl.NumberFormat("es-MX", {
        style: "currency", currency: "MXN", maximumFractionDigits: 0,
    }).format(Number(valor || 0));
}

function texto(valor) {
    if (valor === null || valor === undefined || valor === "") return "—";
    if (typeof valor === "boolean") return valor ? "Sí" : "No";
    if (typeof valor === "object") return JSON.stringify(valor);
    return String(valor);
}

function mensajeError(error) {
    return error?.message || error?.detail || "No fue posible consultar los datos.";
}

function nombreAgencia(valor) {
    return AGENCIAS[String(valor)] || texto(valor);
}

function mostrarValor(valor, campo) {
    if (campo === "numero_concesionaria" || campo === "proceso__numero_concesionaria") {
        return nombreAgencia(valor);
    }
    if (["importe", "total", "monto_financiar"].includes(campo)) {
        return valor == null ? "—" : moneda(valor);
    }
    return texto(valor);
}

function tituloRegistro(modulo, registro) {
    if (modulo === "prospectos") {
        return `${registro.nombre || ""} ${registro.apellido_paterno || ""}`.trim() || registro.id_prospecto;
    }
    if (modulo === "entregas") {
        return registro.cliente_venta || registro.nombre_cuenta || registro.nombre_proceso || registro.id_factura;
    }
    if (modulo === "facturas") return registro.nombre_cuenta || registro.nombre_proceso || registro.id_factura;
    if (modulo === "procesos") return registro.nombre_proceso || registro.id_proceso_comercial;
    if (modulo === "procesos-detalle") return registro.proceso__nombre_proceso || registro.proceso_id;
    return registro.asunto || registro.id_actividad || "Registro";
}

function idRegistro(registro) {
    return String(registro.id_prospecto || registro.id_proceso_comercial ||
        registro.id_factura || registro.proceso_id || registro.id_actividad || "");
}

function idParaActividades(modulo, registro) {
    if (modulo === "prospectos") return registro.id_prospecto;
    if (modulo === "procesos") return registro.id_proceso_comercial;
    if (["procesos-detalle", "facturas", "entregas"].includes(modulo)) return registro.proceso_id;
    return "";
}

function exportarCsv(respuesta, modulo, vista) {
    const columnas = respuesta?.columnas || [];
    const registros = respuesta?.registros || [];
    if (!registros.length) return;

    const escapar = (valor) => {
        let cadena = valor == null ? "" : String(valor);
        if (/^[=+\-@\t\r]/.test(cadena)) cadena = `'${cadena}`;
        return `"${cadena.replaceAll('"', '""')}"`;
    };

    const filas = [
        columnas.map((campo) => escapar(campo.etiqueta)).join(","),
        ...registros.map((registro) => columnas.map((campo) => escapar(registro[campo.clave])).join(",")),
    ];
    const archivo = new Blob(["\uFEFF", filas.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `salesforce_${modulo}_${vista}_pagina_${respuesta?.pagina || 1}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
}

function Indicador({ titulo, valor, detalle, Icono }) {
    return (
        <div className="rounded-2xl border border-[#E4E7F0] bg-white p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8891AD]">{titulo}</p>
                    <p className="mt-2 truncate font-vw-header text-2xl font-bold text-[#1A1F3C]" title={String(valor)}>{valor}</p>
                    <p className="mt-1 text-xs text-[#8891AD]">{detalle}</p>
                </div>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#131E5C]/[0.06] text-[#131E5C]">
                    <Icono size={18} />
                </span>
            </div>
        </div>
    );
}

function Paginacion({ pagina, paginas, total, cargando, cambiar }) {
    if (total === 0) return null;
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E7F0] px-4 py-3">
            <span className="text-xs text-[#8891AD]">
                {numero(total)} elementos · Página {pagina} de {paginas}
            </span>
            <div className="flex gap-2">
                <button type="button" disabled={cargando || pagina <= 1} onClick={() => cambiar(pagina - 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E4E7F0] px-3 py-2 text-xs font-semibold text-[#515778] hover:bg-[#F7F8FC] disabled:opacity-40">
                    <ArrowLeft size={13} /> Anterior
                </button>
                <button type="button" disabled={cargando || pagina >= paginas} onClick={() => cambiar(pagina + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E4E7F0] px-3 py-2 text-xs font-semibold text-[#515778] hover:bg-[#F7F8FC] disabled:opacity-40">
                    Siguiente <ArrowRight size={13} />
                </button>
            </div>
        </div>
    );
}

function TarjetaActividad({ actividad, indice = null }) {
    const comentarios = String(actividad.comentarios || "").trim();
    const comentariosCompletos = String(actividad.comentarios_completos || "").trim();
    const tieneComentarios = Boolean(comentarios || comentariosCompletos);

    return (
        <article className="relative rounded-xl border border-[#E4E7F0] bg-white p-3.5 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        {indice !== null && (
                            <span className="rounded-md bg-[#EAF5FF] px-2 py-1 text-[10px] font-bold text-[#0176D3]">
                                Actividad {indice + 1}
                            </span>
                        )}
                        <span className="text-[11px] text-[#8891AD]">{texto(actividad.fecha)}</span>
                    </div>
                    <h5 className="mt-2 break-words font-vw-header text-sm text-[#131E5C]">
                        {texto(actividad.asunto)}
                    </h5>
                </div>
                <span className="rounded-lg border border-[#E4E7F0] bg-[#F7F8FC] px-2 py-1 text-[10px] font-bold text-[#515778]">
                    {texto(actividad.estado)}
                </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#515778]">
                <span className="inline-flex items-center gap-1.5"><Activity size={12} />{texto(actividad.tipo)}</span>
                <span className="inline-flex items-center gap-1.5"><UserRound size={12} />{texto(actividad.asignado)}</span>
                {actividad.duracion_minutos != null && (
                    <span className="inline-flex items-center gap-1.5"><Clock3 size={12} />{texto(actividad.duracion_minutos)} minutos</span>
                )}
            </div>

            <div className="mt-3 rounded-lg border border-[#D8EAFB] bg-[#F5FAFF] p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#0176D3]">
                    <MessageSquareText size={13} /> Comentarios del seguimiento
                </p>
                {tieneComentarios ? (
                    <div className="mt-1.5 space-y-2 text-xs leading-relaxed text-[#1A1F3C]">
                        {comentarios && <p className="whitespace-pre-wrap break-words">{comentarios}</p>}
                        {comentariosCompletos && comentariosCompletos !== comentarios && (
                            <p className="whitespace-pre-wrap break-words">{comentariosCompletos}</p>
                        )}
                    </div>
                ) : (
                    <p className="mt-1.5 text-xs italic text-[#8891AD]">Sin comentarios registrados para esta actividad.</p>
                )}
                {actividad.resultado_llamada && (
                    <p className="mt-2 border-t border-[#D8EAFB] pt-2 text-xs text-[#515778]">
                        Resultado de llamada: <strong>{texto(actividad.resultado_llamada)}</strong>
                    </p>
                )}
            </div>
        </article>
    );
}

function AnalisisActividades({ estadisticas, filtro, cambiarFiltro }) {
    if (!estadisticas) return null;

    const total = Number(estadisticas.total || 0);
    const completadas = Number(estadisticas.completadas || 0);
    const noCompletadas = Number(estadisticas.no_completadas || 0);
    const porcentaje = total ? Math.round((completadas / total) * 100) : 0;
    const tipos = estadisticas.tipos || [];

    const estadosGrafica = [
        { nombre: "Completadas", cantidad: completadas, filtro: "completadas", color: "#0176D3" },
        { nombre: "No completadas", cantidad: noCompletadas, filtro: "no_completadas", color: "#E3A23B" },
    ];

    const botones = [
        { valor: "todas", nombre: "Todas", cantidad: total },
        { valor: "completadas", nombre: "Completadas", cantidad: completadas },
        { valor: "no_completadas", nombre: "No completadas", cantidad: noCompletadas },
    ];

    return (
        <section className="space-y-3 rounded-xl border border-[#DCE9F6] bg-white p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h5 className="flex items-center gap-2 font-vw-header text-sm text-[#131E5C]">
                        <BarChart3 size={16} className="text-[#0176D3]" /> Análisis del seguimiento
                    </h5>
                </div>
                <span className="rounded-lg bg-[#EAF5FF] px-2.5 py-1.5 text-xs font-bold text-[#0176D3]">
                    {porcentaje}% completado
                </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
                {[
                    { titulo: "Total", cantidad: total, Icono: Activity, color: "text-[#131E5C]" },
                    { titulo: "Completadas", cantidad: completadas, Icono: CheckCircle2, color: "text-[#0176D3]" },
                    { titulo: "No completadas", cantidad: noCompletadas, Icono: AlertCircle, color: "text-[#B67516]" },
                ].map(({ titulo, cantidad, Icono, color }) => (
                    <div key={titulo} className="min-w-0 rounded-lg border border-[#E4E7F0] bg-[#F9FBFE] p-2.5">
                        <span className={`flex items-center gap-1.5 text-[10px] font-semibold ${color}`}>
                            <Icono size={13} /> {titulo}
                        </span>
                        <p className="mt-1 font-vw-header text-xl text-[#131E5C]">{numero(cantidad)}</p>
                    </div>
                ))}
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
                <div className="rounded-lg border border-[#E4E7F0] p-2.5">
                    <p className="text-[11px] font-bold text-[#131E5C]">Cumplimiento de tareas</p>
                    <div className="relative h-[170px]">
                        {total > 0 ? (
                            <>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={estadosGrafica.filter((item) => item.cantidad > 0)}
                                            dataKey="cantidad"
                                            nameKey="nombre"
                                            innerRadius={48}
                                            outerRadius={67}
                                            paddingAngle={2}
                                            stroke="none"
                                            onClick={(entrada) => {
                                                const seleccionado = entrada?.payload?.filtro;
                                                if (seleccionado) cambiarFiltro(filtro === seleccionado ? "todas" : seleccionado);
                                            }}
                                            cursor="pointer"
                                        >
                                            {estadosGrafica.filter((item) => item.cantidad > 0).map((item) => (
                                                <Cell key={item.filtro} fill={item.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(valor) => [numero(valor), "Actividades"]} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                    <span className="font-vw-header text-xl text-[#131E5C]">{porcentaje}%</span>
                                    <span className="text-[9px] text-[#8891AD]">completadas</span>
                                </div>
                            </>
                        ) : (
                            <p className="flex h-full items-center justify-center text-xs text-[#8891AD]">Sin actividades</p>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 text-[10px] text-[#515778]">
                        {estadosGrafica.map((item) => (
                            <span key={item.filtro} className="inline-flex items-center gap-1">
                                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                                {item.nombre}: {numero(item.cantidad)}
                            </span>
                        ))}
                    </div>
                </div>

                <div className="rounded-lg border border-[#E4E7F0] p-2.5">
                    <p className="text-[11px] font-bold text-[#131E5C]">Actividades por tipo</p>
                    {tipos.length > 0 ? (
                        <div style={{ height: `${Math.max(170, tipos.length * 36 + 25)}px` }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={tipos}
                                    layout="vertical"
                                    margin={{ top: 6, right: 28, bottom: 6, left: 4 }}
                                >
                                    <CartesianGrid stroke="#EDF1F6" strokeDasharray="3 3" horizontal={false} />
                                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "#8891AD" }} />
                                    <YAxis dataKey="nombre" type="category" width={110} tick={{ fontSize: 10, fill: "#515778" }} />
                                    <Tooltip formatter={(valor) => [numero(valor), "Actividades"]} />
                                    <Bar dataKey="total" maxBarSize={18} radius={[0, 5, 5, 0]} fill="#0176D3" />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    ) : (
                        <p className="flex h-[170px] items-center justify-center text-xs text-[#8891AD]">Sin tipos registrados</p>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E4E7F0] pt-3">
                <span className="mr-1 text-[10px] font-bold uppercase text-[#8891AD]">Mostrar:</span>
                {botones.map((boton) => (
                    <button
                        key={boton.valor}
                        type="button"
                        disabled={total === 0}
                        onClick={() => cambiarFiltro(boton.valor)}
                        aria-pressed={filtro === boton.valor}
                        className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition disabled:opacity-50 ${filtro === boton.valor
                            ? "border-[#0176D3] bg-[#0176D3] text-white"
                            : "border-[#DDE3EE] bg-white text-[#515778] hover:border-[#0176D3] hover:text-[#0176D3]"
                            }`}
                    >
                        {boton.nombre} · {numero(boton.cantidad)}
                    </button>
                ))}
                {estadisticas.sin_estado > 0 && (
                    <span className="ml-auto text-[10px] text-[#8891AD]">
                        {numero(estadisticas.sin_estado)} sin estado (incluidas en no completadas)
                    </span>
                )}
            </div>
        </section>
    );
}

function ActividadesLead({ total, datos, idFila, idCruce, cambiarPagina }) {
    if (!idCruce) {
        return <p className="rounded-lg bg-white p-4 text-xs text-[#8891AD]">No hay un ID de Salesforce válido para relacionar este registro.</p>;
    }
    if (!total) {
        return <p className="rounded-lg bg-white p-4 text-xs text-[#8891AD]">Este registro no tiene actividades importadas.</p>;
    }
    if (!datos) {
        return <p className="flex items-center gap-2 py-6 text-xs text-[#515778]"><Loader2 size={16} className="animate-spin" /> Consultando actividades y estadísticas…</p>;
    }

    const filtro = datos.filtro_actividad || "todas";
    const cambiarFiltro = (nuevoFiltro) => cambiarPagina(idFila, idCruce, 1, nuevoFiltro);

    return (
        <div className="space-y-4">
            <AnalisisActividades
                estadisticas={datos.estadisticas_actividades}
                filtro={filtro}
                cambiarFiltro={cambiarFiltro}
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="flex items-center gap-2 font-vw-header text-xs text-[#131E5C]">
                    <ClipboardCheck size={15} className="text-[#0176D3]" /> Actividades y comentarios
                </h5>
                <span className="text-[11px] text-[#8891AD]">
                    {numero(datos.total || 0)} tareas en este filtro
                </span>
            </div>

            {datos.error && (
                <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{datos.error}</p>
            )}
            {datos.cargando ? (
                <p className="flex items-center gap-2 py-6 text-xs text-[#515778]"><Loader2 size={16} className="animate-spin" /> Consultando tareas…</p>
            ) : (
                <>
                    <ol className="relative space-y-3 border-l-2 border-[#D8EAFB] pl-5">
                        {(datos.registros || []).map((actividad, indice) => (
                            <li key={actividad.id_actividad || `${idFila}-${indice}`} className="relative">
                                <span className="absolute -left-[28px] top-4 h-3 w-3 rounded-full border-[3px] border-white bg-[#0176D3] shadow-sm" />
                                <TarjetaActividad actividad={actividad} indice={((datos.pagina || 1) - 1) * 8 + indice} />
                            </li>
                        ))}
                    </ol>
                    {!datos.registros?.length && !datos.error && (
                        <p className="rounded-lg bg-white p-3 text-xs text-[#8891AD]">Sin actividades para el estado seleccionado.</p>
                    )}
                    <div className="overflow-hidden rounded-lg border border-[#E4E7F0] bg-white">
                        <Paginacion
                            pagina={datos.pagina || 1}
                            paginas={datos.paginas || 1}
                            total={datos.total || 0}
                            cargando={datos.cargando}
                            cambiar={(pagina) => cambiarPagina(idFila, idCruce, pagina, filtro)}
                        />
                    </div>
                </>
            )}
        </div>
    );
}

function TarjetaRegistro({ modulo, registro, columnas, expandido, abrir, relacion, cargarRelacion }) {
    const id = idRegistro(registro);
    const idCruce = idParaActividades(modulo, registro);
    const tieneActividades = MODULOS_CON_ACTIVIDADES.has(modulo);
    const totalActividades = Number(registro.total_actividades || 0);

    const estadisticas = relacion?.estadisticas_actividades;

    const completadas = estadisticas
        ? Number(estadisticas.completadas || 0)
        : registro.total_completadas == null
            ? null
            : Number(registro.total_completadas);

    const totalNoRealizadas = estadisticas
        ? Number(estadisticas.no_completadas || 0)
        : completadas === null
            ? null
            : Math.max(0, totalActividades - completadas);
    const prospecto = modulo === "prospectos";
    const campos = (CAMPOS_RESUMEN[modulo] || [])
        .map((clave) => columnas.find((columna) => columna.clave === clave))
        .filter(Boolean);
    const nombre = tituloRegistro(modulo, registro);

    if (modulo.startsWith("actividades-")) return <TarjetaActividad actividad={registro} />;

    return (
        <article className={`overflow-hidden rounded-xl border bg-white transition ${expandido
            ? "border-[#0176D3]/50 shadow-[0_8px_24px_rgba(1,118,211,0.08)]"
            : "border-[#E4E7F0] hover:border-[#0176D3]/30"}`}>

            <button
                type="button"
                onClick={abrir}
                aria-expanded={expandido}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3.5 text-left sm:p-4 lg:grid-cols-[auto_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
                {/* DESPLEGAR */}
                <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${expandido
                        ? "bg-[#0176D3] text-white"
                        : "bg-[#EAF5FF] text-[#0176D3]"
                        }`}
                >
                    {expandido ? (
                        <ChevronDown size={17} />
                    ) : (
                        <ChevronRight size={17} />
                    )}
                </span>

                {/* INFORMACIÓN DEL PROSPECTO */}
                <div className="min-w-0">
                    <p
                        className="truncate font-vw-header text-sm text-[#131E5C]"
                        title={nombre}
                    >
                        {nombre}
                    </p>

                    <p className="mt-1 truncate text-[11px] text-[#8891AD]">
                        {prospecto
                            ? `${texto(registro.fecha_creacion)} · ${texto(
                                registro.numero_concesionaria &&
                                nombreAgencia(registro.numero_concesionaria)
                            )}`
                            : `${texto(
                                registro.fecha_entrega || registro.fecha_creacion
                            )} · ID ${id}`}
                    </p>

                    {prospecto && registro.telefono && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-[#515778]">
                            <Phone size={11} />
                            {texto(registro.telefono)}
                        </p>
                    )}
                </div>

                {/* MODELO DE INTERÉS */}
                <div className="hidden min-w-0 lg:block">
                    <p className="text-[10px] uppercase tracking-wide text-[#8891AD]">
                        {prospecto ? "Modelo de interés" : "Modelo / detalle"}
                    </p>

                    <p className="mt-1 truncate text-xs font-semibold text-[#515778]">
                        {texto(
                            registro.modelo_interes ||
                            registro.modelo ||
                            registro.nombre_proceso
                        )}
                    </p>
                </div>

                {/* ASESOR Y ESTADO */}
                <div className="hidden min-w-0 lg:block">
                    <p className="text-[10px] uppercase tracking-wide text-[#8891AD]">
                        {prospecto ? "Propietario / asesor" : "Estado"}
                    </p>

                    <p className="mt-1 truncate text-xs font-semibold text-[#515778]">
                        {texto(
                            prospecto
                                ? registro.propietario
                                : registro.estatus || registro.etapa || registro.estado
                        )}
                    </p>

                    {prospecto && (
                        <p className="mt-1 truncate text-[10px] text-[#8891AD]">
                            {texto(registro.estado)}
                        </p>
                    )}
                </div>

                {/* CONTADORES DE ACTIVIDADES */}
                <div className="flex shrink-0 flex-col items-end gap-1.5">

                    {/* TOTAL DE ACTIVIDADES */}
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${totalActividades
                            ? "bg-[#EAF5FF] text-[#0176D3]"
                            : "bg-[#F3F4F8] text-[#8891AD]"
                            }`}
                    >
                        <MessageSquareText size={14} />

                        {tieneActividades
                            ? `${numero(totalActividades)} actividades`
                            : "Ver detalle"}
                    </span>

                    {/* ACTIVIDADES NO REALIZADAS */}
                    {tieneActividades && totalNoRealizadas !== null && (
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-bold ${totalNoRealizadas > 0
                                ? "bg-red-50 text-red-600"
                                : "bg-slate-50 text-slate-400"
                                }`}
                        >
                            <CircleAlert size={12} />

                            {numero(totalNoRealizadas)} no realizadas
                        </span>
                    )}
                </div>
            </button>

            {expandido && (
                <div className="grid gap-4 border-t border-[#E4E7F0] bg-[#F8FAFD] p-3.5 sm:p-4 xl:grid-cols-[240px_minmax(0,1fr)]">
                    <aside className="self-start rounded-xl border border-[#E4E7F0] bg-white p-4">
                        <div className="flex items-center gap-2 text-[#131E5C]">
                            <FileText size={16} />
                            <h4 className="font-vw-header text-sm">Ficha del {prospecto ? "prospecto" : "registro"}</h4>
                        </div>
                        <dl className="mt-3 space-y-3">
                            <div>
                                <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8891AD]">ID Salesforce</dt>
                                <dd className="mt-1 break-all text-[11px] text-[#515778]">{id || "—"}</dd>
                            </div>
                            {campos.map((campo) => (
                                <div key={campo.clave}>
                                    <dt className="text-[10px] font-bold uppercase tracking-wider text-[#8891AD]">{campo.etiqueta}</dt>
                                    <dd className="mt-1 break-words text-xs font-semibold text-[#1A1F3C]">
                                        {mostrarValor(registro[campo.clave], campo.clave)}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </aside>
                    <section className="min-w-0">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h4 className="flex items-center gap-2 font-vw-header text-sm text-[#131E5C]">
                                    <Activity size={16} className="text-[#0176D3]" /> Historial de actividades
                                </h4>
                                <p className="mt-1 text-[11px] text-[#8891AD]">
                                </p>
                            </div>
                            {totalActividades > 0 && (
                                <span className="rounded-lg bg-[#EAF5FF] px-2.5 py-1.5 text-[11px] font-bold text-[#0176D3]">
                                    {numero(totalActividades)} seguimientos
                                </span>
                            )}
                        </div>
                        {tieneActividades ? (
                            <ActividadesLead
                                total={totalActividades}
                                datos={relacion}
                                idFila={id}
                                idCruce={idCruce}
                                cambiarPagina={cargarRelacion}
                            />
                        ) : <p className="text-xs text-[#8891AD]">Este módulo no contiene actividades vinculadas.</p>}
                    </section>
                </div>
            )}
        </article>
    );
}

function TarjetaGrafica({ titulo, descripcion, Icono = BarChart3, children, extra }) {
    return (
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white p-4 shadow-sm">
            <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E7F0] pb-3">
                <div className="min-w-0">
                    <h3 className="flex items-center gap-2 font-vw-header text-sm text-[#131E5C]">
                        <Icono size={16} className="text-[#0176D3]" />{titulo}
                    </h3>
                    <p className="mt-1 text-[11px] text-[#8891AD]">{descripcion}</p>
                </div>
                {extra}
            </header>
            {children}
        </section>
    );
}

function GraficasProspectos({ datos, cargando, error, seleccionarAsesor, seleccionarCanal, seleccionarTipo }) {
    const [vistaCanal, setVistaCanal] = useState("grupos");
    const total = Number(datos?.total || 0);
    const funnel = datos?.funnel || {};
    const etapas = [
        { id: "leads", nombre: "LEADS", total, color: "#001E50" },
        { id: "descalificados", nombre: "DESCALIFICADOS", total: Number(funnel.descalificados || 0), color: "#0A3478" },
        { id: "abiertos", nombre: "ABIERTOS / OTROS", total: Number(funnel.abiertos || 0), color: "#1452B0" },
        { id: "calificados", nombre: "CALIFICADOS", total: Number(funnel.calificados || 0), color: "#2574EA" },
    ];
    const canales = (vistaCanal === "grupos" ? datos?.canales?.grupos : datos?.canales?.detallado) || [];
    const asesores = datos?.asesores || [];
    const tipos = datos?.tipos_registro || [];
    const graficoVacio = !total && !cargando;

    if (error) return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">No se pudieron cargar las gráficas: {error}</div>;
    if (cargando) return <div className="flex items-center gap-2 rounded-xl border bg-white p-5 text-xs text-[#515778]"><Loader2 size={16} className="animate-spin" /> Calculando gráficas en PostgreSQL…</div>;
    if (graficoVacio) return <div className="rounded-xl border bg-white p-5 text-xs text-[#8891AD]">No existen prospectos para construir gráficas con estos filtros.</div>;

    return (
        <div className="grid gap-4 xl:grid-cols-2">

            <TarjetaGrafica
                titulo="Distribución de estados"
                Icono={LayoutDashboard}
            >
                <div className="space-y-0.5 py-2">
                    {etapas.map((etapa, indice) => {
                        const superior = indice * 6;
                        const inferior = (indice + 1) * 6;

                        const porcentaje = total
                            ? (etapa.total / total) * 100
                            : 0;

                        // Mantiene el contenido dentro de la parte más estrecha.
                        const margen = inferior + 3;

                        return (
                            <div
                                key={etapa.id}
                                className="relative mx-auto h-[76px] w-full text-white"
                            >
                                {/* Fondo trapezoidal */}
                                <div
                                    className="pointer-events-none absolute inset-0"
                                    style={{
                                        backgroundColor: etapa.color,
                                        clipPath: `polygon(
                                ${superior}% 0%,
                                ${100 - superior}% 0%,
                                ${100 - inferior}% 100%,
                                ${inferior}% 100%
                            )`,
                                    }}
                                />

                                {/* Información sin recorte */}
                                <div
                                    className="absolute inset-y-0 z-10 flex items-center justify-between gap-3"
                                    style={{
                                        left: `${margen}%`,
                                        right: `${margen}%`,
                                    }}
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="font-vw-header text-[11px] font-bold uppercase tracking-wide sm:text-xs">
                                            {etapa.nombre}
                                        </p>

                                        <p className="mt-1 hidden text-[10px] text-blue-100 sm:block">
                                            {indice === 0
                                                ? "Total de prospectos"
                                                : "Respecto al total de leads"}
                                        </p>
                                    </div>

                                    <div className="shrink-0 text-right">
                                        <strong className="block font-vw-header text-base font-bold leading-tight sm:text-lg">
                                            {numero(etapa.total)}
                                        </strong>

                                        <span className="mt-1 block text-[10px] font-medium text-sky-100">
                                            {porcentaje.toFixed(1)}%
                                        </span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </TarjetaGrafica>


            <TarjetaGrafica titulo="Prospectos por canal" Icono={Globe2} extra={
                <div className="flex rounded-lg border border-[#E4E7F0] bg-[#F7F8FC] p-0.5">
                    <button type="button" onClick={() => setVistaCanal("grupos")} className={`rounded-md px-2.5 py-1.5 text-[10px] font-bold ${vistaCanal === "grupos" ? "bg-[#0176D3] text-white" : "text-[#515778]"}`}>3 grupos</button>
                    <button type="button" onClick={() => setVistaCanal("detalle")} className={`rounded-md px-2.5 py-1.5 text-[10px] font-bold ${vistaCanal === "detalle" ? "bg-[#0176D3] text-white" : "text-[#515778]"}`}>Detalle</button>
                </div>
            }>
                <div className="h-[290px] w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={canales} layout="vertical" margin={{ top: 5, right: 25, bottom: 5, left: 5 }}>
                            <CartesianGrid stroke="#E7EAF2" strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "#8891AD" }} />
                            <YAxis dataKey="nombre" type="category" width={138} tick={{ fontSize: 10, fill: "#515778" }} tickFormatter={(n) => String(n).slice(0, 22)} />
                            <Tooltip formatter={(valor) => [numero(valor), "Prospectos"]} />
                            <Bar dataKey="total" maxBarSize={26} radius={[0, 6, 6, 0]} cursor="pointer" onClick={(entrada) => {
                                const canal = entrada?.payload?.grupo || entrada?.grupo;
                                if (canal && ["Digital", "Piso", "Tradicional"].includes(canal)) seleccionarCanal(canal);
                            }}>
                                {canales.map((canal, i) => <Cell key={`${canal.nombre}-${i}`} fill={["#001E50", "#0176D3", "#3B82F6", "#64748B"][i % 4]} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </TarjetaGrafica>

            <TarjetaGrafica titulo="Prospectos por asesor" Icono={Users}>
                {asesores.length ? (
                    <div className="max-h-[480px] overflow-y-auto">
                        <div style={{ height: Math.max(280, asesores.length * 39) }} className="min-w-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={asesores} layout="vertical" margin={{ top: 5, right: 25, bottom: 5, left: 4 }}>
                                    <CartesianGrid stroke="#E7EAF2" strokeDasharray="3 3" horizontal={false} />
                                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "#8891AD" }} />
                                    <YAxis dataKey="nombre" type="category" width={155} tick={{ fontSize: 10, fill: "#515778" }} tickFormatter={(n) => String(n).slice(0, 24)} />
                                    <Tooltip formatter={(valor) => [numero(valor), "Prospectos"]} />
                                    <Bar dataKey="total" fill="#001E50" maxBarSize={23} radius={[0, 5, 5, 0]} cursor="pointer" onClick={(entrada) => {
                                        if (entrada?.payload) seleccionarAsesor(entrada.payload);
                                    }} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                ) : <p className="py-12 text-center text-xs text-[#8891AD]">Sin asesores para este período.</p>}
            </TarjetaGrafica>

            <TarjetaGrafica titulo="Prospectos por tipo de registro" Icono={CarFront}>
                <div className="h-[280px] w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={tipos} layout="vertical" margin={{ top: 5, right: 30, bottom: 5, left: 6 }}>
                            <CartesianGrid stroke="#E7EAF2" strokeDasharray="3 3" horizontal={false} />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: "#8891AD" }} />
                            <YAxis dataKey="nombre" type="category" width={95} tick={{ fontSize: 11, fill: "#515778" }} />
                            <Tooltip formatter={(valor) => [numero(valor), "Prospectos"]} />
                            <Bar dataKey="total" maxBarSize={30} radius={[0, 6, 6, 0]} cursor="pointer" onClick={(entrada) => {
                                if (entrada?.payload?.valor) seleccionarTipo(entrada.payload.valor);
                            }}>
                                {tipos.map((tipo, i) => <Cell key={tipo.valor || i} fill={["#001E50", "#0176D3", "#0D9488"][i % 3]} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
                {!!datos?.sin_clasificar && <p className="mt-1 text-[10px] text-[#8891AD]">{numero(datos.sin_clasificar)} registros tienen un tipo diferente o sin clasificar.</p>}
            </TarjetaGrafica>
        </div>
    );
}

export default function SalesForceBI({ modulo = "prospectos", nombreModuloActivo, filtros = {}, setFiltros }) {
    const moduloActivo = modulo === "general" ? "procesos" : modulo;
    const dimensiones = DIMENSIONES[moduloActivo] || DIMENSIONES.prospectos;
    const [dimension, setDimension] = useState("asesor");
    const dimensionActiva = dimensiones.some(([clave]) => clave === dimension) ? dimension : dimensiones[0][0];
    const tieneActividades = MODULOS_CON_ACTIVIDADES.has(moduloActivo);

    const [paginaGrupos, setPaginaGrupos] = useState(1);
    const [buscarGrupo, setBuscarGrupo] = useState("");
    const [busquedaGrupo, setBusquedaGrupo] = useState("");
    const [grupoActivo, setGrupoActivo] = useState(null);
    const [resumen, setResumen] = useState(null);
    const [cargandoGrupos, setCargandoGrupos] = useState(false);
    const [errorGrupos, setErrorGrupos] = useState("");

    const [soloConActividades, setSoloConActividades] = useState(false);
    const [paginaDetalle, setPaginaDetalle] = useState(1);
    const [buscarDetalle, setBuscarDetalle] = useState("");
    const [busquedaDetalle, setBusquedaDetalle] = useState("");
    const [detalle, setDetalle] = useState(null);
    const [cargandoDetalle, setCargandoDetalle] = useState(false);
    const [errorDetalle, setErrorDetalle] = useState("");
    const [filaExpandida, setFilaExpandida] = useState("");
    const [relaciones, setRelaciones] = useState({});
    const [recarga, setRecarga] = useState(0);
    const [panoramaGeneral, setPanoramaGeneral] = useState(null);
    const [graficas, setGraficas] = useState(null);
    const [cargandoGraficas, setCargandoGraficas] = useState(false);
    const [errorGraficas, setErrorGraficas] = useState("");
    const solicitudRelacion = useRef(0);
    const solicitudesPorFila = useRef({});
    const abrirPrimero = useRef(false);

    const parametros = useMemo(() => ({
        modulo: moduloActivo,
        dimension: dimensionActiva,
        agencia: filtros.agencia || "",
        fecha_desde: filtros.fechaDesde || "",
        fecha_hasta: filtros.fechaHasta || "",
        grupo_canal: moduloActivo === "prospectos" ? filtros.grupoCanal || "" : "",
        tipo_registro: ["prospectos", "procesos"].includes(moduloActivo) ? filtros.tipoRegistro || "" : "",
        anio_referencia: filtros.anioSel || new Date().getFullYear(),
    }), [moduloActivo, dimensionActiva, filtros.agencia, filtros.fechaDesde, filtros.fechaHasta, filtros.grupoCanal, filtros.tipoRegistro, filtros.anioSel]);

    const fechasInvalidas = Boolean(parametros.fecha_desde && parametros.fecha_hasta && parametros.fecha_desde > parametros.fecha_hasta);
    const etiquetaDimension = dimensiones.find(([clave]) => clave === dimensionActiva)?.[1] || "Grupos";
    const periodo = parametros.fecha_desde || parametros.fecha_hasta
        ? `${parametros.fecha_desde || "Inicio"} — ${parametros.fecha_hasta || "Hoy"}`
        : "Histórico completo";

    function reiniciarDetalle() {
        solicitudRelacion.current += 1;
        setPaginaDetalle(1);
        setDetalle(null);
        setFilaExpandida("");
        setRelaciones({});
        setBuscarDetalle("");
        setBusquedaDetalle("");
    }

    function cambiarDimension(nuevaDimension) {
        setDimension(nuevaDimension);
        setPaginaGrupos(1);
        setGrupoActivo(null);
        setBuscarGrupo("");
        setBusquedaGrupo("");
        reiniciarDetalle();
    }

    function cambiarFiltros(cambios) {
        setFiltros?.((anterior) => ({ ...(anterior || {}), ...cambios }));
        setPaginaGrupos(1);
        setResumen(null);
        setGrupoActivo(null);
        reiniciarDetalle();
        abrirPrimero.current = false;
    }

    function seleccionarGrupo(grupo) {
        abrirPrimero.current = Boolean(grupo);
        setGrupoActivo(grupo);
        reiniciarDetalle();
    }

    function seleccionarAnio(anio) {
        cambiarFiltros({
            anioSel: anio, mesSel: null,
            fechaDesde: `${anio}-01-01`, fechaHasta: `${anio}-12-31`,
        });
    }

    function seleccionarMes(indice) {
        const anio = Number(filtros.anioSel) || new Date().getFullYear();
        const mes = String(indice + 1).padStart(2, "0");
        const fin = String(new Date(anio, indice + 1, 0).getDate()).padStart(2, "0");
        cambiarFiltros({
            anioSel: anio, mesSel: indice + 1,
            fechaDesde: `${anio}-${mes}-01`, fechaHasta: `${anio}-${mes}-${fin}`,
        });
    }

    // Las gráficas consultan el universo filtrado completo, no los 20 registros visibles.
    useEffect(() => {
        let activo = true;
        if (moduloActivo !== "prospectos" || fechasInvalidas) {
            setGraficas(null);
            setCargandoGraficas(false);
            return;
        }
        setCargandoGraficas(true);
        setErrorGraficas("");
        apiSalesforceBI.graficas(parametros)
            .then((datos) => { if (activo) setGraficas(datos); })
            .catch((error) => { if (activo) { setGraficas(null); setErrorGraficas(mensajeError(error)); } })
            .finally(() => { if (activo) setCargandoGraficas(false); });
        return () => { activo = false; };
    }, [moduloActivo, parametros, fechasInvalidas, recarga]);

    useEffect(() => {
        let activo = true;
        if (modulo !== "general" || fechasInvalidas) {
            setPanoramaGeneral(null);
            return;
        }
        apiSalesforceBI.resumen({
            modulo: "general", agencia: filtros.agencia || "",
            fecha_desde: filtros.fechaDesde || "", fecha_hasta: filtros.fechaHasta || "", ligero: "1",
        })
            .then((datos) => { if (activo) setPanoramaGeneral(datos); })
            .catch(() => { if (activo) setPanoramaGeneral(null); });
        return () => { activo = false; };
    }, [modulo, filtros.agencia, filtros.fechaDesde, filtros.fechaHasta, fechasInvalidas, recarga]);

    useEffect(() => {
        let activo = true;
        if (fechasInvalidas) {
            setResumen(null);
            setErrorGrupos("La fecha inicial debe ser anterior o igual a la fecha final.");
            setCargandoGrupos(false);
            return;
        }
        setCargandoGrupos(true);
        setErrorGrupos("");
        apiSalesforceBI.exploradorGrupos({
            ...parametros, pagina: paginaGrupos, tamano: 20, buscar_grupo: busquedaGrupo,
        })
            .then((datos) => { if (activo) setResumen(datos); })
            .catch((error) => { if (activo) { setResumen(null); setErrorGrupos(mensajeError(error)); } })
            .finally(() => { if (activo) setCargandoGrupos(false); });
        return () => { activo = false; };
    }, [parametros, paginaGrupos, busquedaGrupo, fechasInvalidas, recarga]);

    useEffect(() => {
        let activo = true;
        if (!grupoActivo || fechasInvalidas) {
            setDetalle(null);
            setCargandoDetalle(false);
            return;
        }
        setCargandoDetalle(true);
        setErrorDetalle("");
        apiSalesforceBI.exploradorRegistros({
            ...parametros,
            valor_grupo: grupoActivo.valor,
            vista: "registros",
            pagina: paginaDetalle,
            tamano: 20,
            buscar: busquedaDetalle,
            solo_con_actividades: soloConActividades ? "1" : "0",
        })
            .then((datos) => { if (activo) setDetalle(datos); })
            .catch((error) => { if (activo) { setDetalle(null); setErrorDetalle(mensajeError(error)); } })
            .finally(() => { if (activo) setCargandoDetalle(false); });
        return () => { activo = false; };
    }, [parametros, grupoActivo, paginaDetalle, busquedaDetalle, soloConActividades, fechasInvalidas, recarga]);

    useEffect(() => {
        if (!abrirPrimero.current || !detalle?.registros?.length || !tieneActividades) return;
        abrirPrimero.current = false;
        const registro = detalle.registros.find((fila) => Number(fila.total_actividades || 0) > 0);
        if (!registro) return;
        const id = idRegistro(registro);
        const idCruce = idParaActividades(moduloActivo, registro);
        if (!idCruce) return;
        setFilaExpandida(id);
        cargarRelacion(id, idCruce);
    }, [detalle, moduloActivo]);

    async function cargarRelacion(idFila, idCruce, pagina = 1, filtroEstado = "todas") {
        const version = solicitudRelacion.current;
        const idSolicitud = (solicitudesPorFila.current[idFila] || 0) + 1;
        solicitudesPorFila.current[idFila] = idSolicitud;

        setRelaciones((previo) => ({
            ...previo,
            [idFila]: {
                ...previo[idFila],
                cargando: true,
                error: "",
                filtro_actividad: filtroEstado,
            },
        }));

        try {
            const datos = await apiSalesforceBI.exploradorRegistros({
                ...parametros,
                valor_grupo: grupoActivo?.valor,
                vista: "actividades",
                id_relacion: idCruce,
                estado_actividad: filtroEstado,
                pagina,
                tamano: 8,
            });

            if (version !== solicitudRelacion.current || idSolicitud !== solicitudesPorFila.current[idFila]) return;
            setRelaciones((previo) => ({
                ...previo,
                [idFila]: { ...datos, cargando: false, filtro_actividad: filtroEstado },
            }));
        } catch (error) {
            if (version !== solicitudRelacion.current || idSolicitud !== solicitudesPorFila.current[idFila]) return;
            setRelaciones((previo) => ({
                ...previo,
                [idFila]: {
                    ...previo[idFila],
                    cargando: false,
                    error: mensajeError(error),
                },
            }));
        }
    }

    function alternarFila(registro) {
        const id = idRegistro(registro);
        if (filaExpandida === id) {
            setFilaExpandida("");
            return;
        }
        setFilaExpandida(id);
        const idCruce = idParaActividades(moduloActivo, registro);
        if (tieneActividades && idCruce && Number(registro.total_actividades || 0) > 0 && !relaciones[id]) {
            cargarRelacion(id, idCruce);
        }
    }

    function abrirAsesorDesdeGrafica(asesor) {
        // Evita filtrar por "asignado": el propietario del lead es independiente
        // del responsable que realizó la actividad.
        setDimension("asesor");
        setPaginaGrupos(1);
        setBuscarGrupo("");
        setBusquedaGrupo("");
        seleccionarGrupo({
            valor: asesor.valor,
            nombre: asesor.nombre,
            total: asesor.total,
        });
    }

    function actualizarDatos() {
        abrirPrimero.current = Boolean(grupoActivo);
        solicitudRelacion.current += 1;
        setRelaciones({});
        setFilaExpandida("");
        setRecarga((actual) => actual + 1);
    }

    const grupos = resumen?.grupos || [];
    const registros = detalle?.registros || [];
    const columnas = detalle?.columnas || [];
    const actividadesPagina = tieneActividades
        ? registros.reduce((suma, registro) => suma + Number(registro.total_actividades || 0), 0)
        : 0;
    const leadsConActividadPagina = tieneActividades
        ? registros.filter((r) => Number(r.total_actividades || 0) > 0).length
        : 0;

    const conteos = resumen?.conteos_filtros || {};
    const personalizado = filtros.mesSel === "personalizado" || filtros.mesSel === "";
    const rangoActivo = Boolean(filtros.fechaDesde || filtros.fechaHasta);
    const anioElegido = Number(filtros.anioSel) || new Date().getFullYear();

    function contarOpcion(valor) {
        if (cargandoGrupos) return "…";
        if (!resumen) return "—";
        return valor ?? 0;
    }

    function limpiarFiltros() {
        cambiarFiltros({
            agencia: "", grupoCanal: "", tipoRegistro: "",
            anioSel: new Date().getFullYear(), mesSel: null,
            fechaDesde: "", fechaHasta: "",
        });
    }

    return (
        <main className="space-y-5">
            <section className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="mt-1 font-vw-header text-xl font-bold text-[#1A1F3C] md:text-2xl">
                        {"Análisis comercial de " + nombreModuloActivo}
                    </h2>
                </div>
                <button type="button" onClick={actualizarDatos} disabled={cargandoGrupos || cargandoDetalle}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#131E5C] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0a1340] disabled:opacity-50">
                    <RefreshCw size={15} className={cargandoGrupos ? "animate-spin" : ""} /> Actualizar
                </button>
            </section>


            {/* FILTROS COMERCIALES COMPACTOS */}
            <section className="rounded-2xl border border-[#E4E7F0] bg-white px-3 py-2.5 shadow-sm sm:px-4">

                {/* FILA 1: AÑO, MESES Y FECHAS */}
                <div className="flex min-w-0 items-center gap-2">

                    {/* AÑO DESPLEGABLE */}
                    <div className="relative shrink-0">
                        <CalendarRange
                            size={14}
                            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#0176D3]"
                        />

                        <select
                            value={rangoActivo ? String(anioElegido) : "historico"}
                            onChange={(e) => {
                                if (e.target.value === "historico") {
                                    cambiarFiltros({
                                        fechaDesde: "",
                                        fechaHasta: "",
                                        mesSel: null,
                                    });
                                } else {
                                    seleccionarAnio(Number(e.target.value));
                                }
                            }}
                            className="h-9 cursor-pointer appearance-none rounded-lg border border-[#E4E7F0] bg-[#F7F8FC] pl-8 pr-7 text-[11px] font-bold text-[#131E5C] outline-none focus:border-[#0176D3]"
                        >
                            <option value="historico">Histórico</option>

                            {ANIOS.map((anio) => (
                                <option key={anio} value={anio}>
                                    {anio}
                                </option>
                            ))}
                        </select>

                        <ChevronDown
                            size={13}
                            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#515778]"
                        />
                    </div>

                    <div className="h-6 w-px shrink-0 bg-[#E4E7F0]" />

                    {/* FILTRO DE MESES */}
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto whitespace-nowrap py-0.5">

                        <BotonFiltro
                            Icono={CalendarCheck2}
                            activo={rangoActivo && !personalizado && !filtros.mesSel}
                            contador={contarOpcion(conteos.todo_anio)}
                            onClick={() => seleccionarAnio(anioElegido)}
                        >
                            Todo el año
                        </BotonFiltro>

                        {MESES.map((mes, indice) => (
                            <BotonFiltro
                                key={mes}
                                Icono={CalendarDays}
                                activo={
                                    rangoActivo &&
                                    !personalizado &&
                                    Number(filtros.mesSel) === indice + 1
                                }
                                contador={contarOpcion(conteos.meses?.[String(indice + 1)])}
                                onClick={() => seleccionarMes(indice)}
                            >
                                {mes}
                            </BotonFiltro>
                        ))}
                    </div>

                </div>

                {/* FILA 2: AGENCIA, CANAL Y TIPO */}
                <div className="mt-2 flex min-w-0 items-center gap-4 overflow-x-auto whitespace-nowrap border-t border-[#E4E7F0] pt-2">

                    {/* AGENCIAS */}
                    <div className="flex shrink-0 items-center gap-1.5">

                        <Building2 size={14} className="text-[#0176D3]" />

                        <span className="mr-1 text-[10px] font-bold uppercase text-[#8891AD]">
                            Agencia
                        </span>

                        <BotonFiltro
                            Icono={Layers3}
                            activo={!filtros.agencia}
                            contador={contarOpcion(conteos.todas_agencias)}
                            onClick={() => cambiarFiltros({ agencia: "" })}
                        >
                            Todas
                        </BotonFiltro>

                        {[
                            ...new Set([
                                "2923",
                                "2924",
                                "2927",
                                "2929",
                                "1905",
                                ...(resumen?.opciones_agencias || []),
                            ]),
                        ].map((agencia) => (
                            <BotonFiltro
                                key={agencia}
                                Icono={Store}
                                activo={String(filtros.agencia) === String(agencia)}
                                contador={contarOpcion(conteos.agencias?.[String(agencia)])}
                                onClick={() => cambiarFiltros({ agencia })}
                            >
                                {nombreAgencia(agencia)}
                            </BotonFiltro>
                        ))}
                    </div>

                    {/* RANGO DE FECHAS EN PANTALLAS GRANDES */}
                    <div className="hidden shrink-0 items-center gap-1.5 border-l border-[#E4E7F0] pl-3 2xl:flex">

                        <CalendarDays size={14} className="text-[#0176D3]" />

                        <input
                            aria-label="Fecha desde"
                            type="date"
                            value={filtros.fechaDesde || ""}
                            onChange={(e) =>
                                cambiarFiltros({
                                    fechaDesde: e.target.value,
                                    mesSel: "personalizado",
                                })
                            }
                            className="h-8 rounded-lg border border-[#E4E7F0] bg-[#F7F8FC] px-2 text-[11px] text-[#515778] outline-none focus:border-[#0176D3]"
                        />

                        <span className="text-[11px] text-[#8891AD]">a</span>

                        <input
                            aria-label="Fecha hasta"
                            type="date"
                            value={filtros.fechaHasta || ""}
                            onChange={(e) =>
                                cambiarFiltros({
                                    fechaHasta: e.target.value,
                                    mesSel: "personalizado",
                                })
                            }
                            className="h-8 rounded-lg border border-[#E4E7F0] bg-[#F7F8FC] px-2 text-[11px] text-[#515778] outline-none focus:border-[#0176D3]"
                        />
                    </div>
                </div>

                <div className="mt-2 flex min-w-0 items-center gap-4 overflow-x-auto whitespace-nowrap border-t border-[#E4E7F0] pt-2">
                    {/* CANALES */}
                    {moduloActivo === "prospectos" && (
                        <div className="flex shrink-0 items-center gap-1.5 border-l border-[#E4E7F0] pl-4">

                            <Globe2 size={14} className="text-[#0176D3]" />

                            <span className="mr-1 text-[10px] font-bold uppercase text-[#8891AD]">
                                Canal
                            </span>

                            {CANALES.map(({ valor, nombre, Icono }) => (
                                <BotonFiltro
                                    key={valor || "todos"}
                                    Icono={Icono}
                                    activo={(filtros.grupoCanal || "") === valor}
                                    contador={contarOpcion(
                                        valor
                                            ? conteos.canales?.[valor]
                                            : conteos.todos_canales
                                    )}
                                    onClick={() => cambiarFiltros({ grupoCanal: valor })}
                                >
                                    {nombre}
                                </BotonFiltro>
                            ))}
                        </div>
                    )}

                    {/* TIPO DE REGISTRO */}
                    {["prospectos", "procesos"].includes(moduloActivo) && (
                        <div className="flex shrink-0 items-center gap-1.5 border-l border-[#E4E7F0] pl-4">

                            <CarFront size={14} className="text-[#0176D3]" />

                            <span className="mr-1 text-[10px] font-bold uppercase text-[#8891AD]">
                                Registro
                            </span>

                            {TIPOS_REGISTRO.map(({ valor, nombre, Icono }) => (
                                <BotonFiltro
                                    key={valor || "todos"}
                                    Icono={Icono}
                                    activo={(filtros.tipoRegistro || "") === valor}
                                    contador={contarOpcion(
                                        valor
                                            ? conteos.tipos_registro?.[valor]
                                            : conteos.todos_tipos
                                    )}
                                    onClick={() => cambiarFiltros({ tipoRegistro: valor })}
                                >
                                    {nombre}
                                </BotonFiltro>
                            ))}
                        </div>
                    )}
                </div>

                {/* FECHAS PERSONALIZADAS EN PANTALLAS MÁS PEQUEÑAS */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7F0] pt-2 2xl:hidden">

                    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8891AD]">
                        <CalendarDays size={13} className="text-[#0176D3]" />
                        {periodo}
                    </span>

                    <div className="flex items-center gap-1.5">
                        <input
                            aria-label="Fecha desde"
                            type="date"
                            value={filtros.fechaDesde || ""}
                            onChange={(e) =>
                                cambiarFiltros({
                                    fechaDesde: e.target.value,
                                    mesSel: "personalizado",
                                })
                            }
                            className="h-8 min-w-0 rounded-lg border border-[#E4E7F0] bg-white px-2 text-[11px] outline-none focus:border-[#0176D3]"
                        />

                        <span className="text-xs text-[#8891AD]">a</span>

                        <input
                            aria-label="Fecha hasta"
                            type="date"
                            value={filtros.fechaHasta || ""}
                            onChange={(e) =>
                                cambiarFiltros({
                                    fechaHasta: e.target.value,
                                    mesSel: "personalizado",
                                })
                            }
                            className="h-8 min-w-0 rounded-lg border border-[#E4E7F0] bg-white px-2 text-[11px] outline-none focus:border-[#0176D3]"
                        />
                    </div>
                </div>
            </section>

            {errorGrupos && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                    <CircleAlert size={17} /> {errorGrupos}
                </div>
            )}

            {modulo === "general" && panoramaGeneral?.indicadores?.length > 0 && (
                <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {panoramaGeneral.indicadores.map((item) => (
                        <Indicador key={item.etiqueta} Icono={BarChart3} titulo={item.etiqueta}
                            valor={item.formato === "moneda" ? moneda(item.valor) : numero(item.valor)} detalle="Panorama comercial" />
                    ))}
                </section>
            )}

            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Indicador Icono={Database} titulo="Registros del período" valor={cargandoGrupos ? "…" : numero(resumen?.total)} detalle="Total de la selección" />
                <Indicador Icono={Users} titulo={etiquetaDimension} valor={cargandoGrupos ? "…" : numero(resumen?.cantidad_grupos)} detalle="Grupos disponibles" />
                <Indicador Icono={MessageSquareText} titulo="Actividades de página" valor={cargandoDetalle ? "…" : numero(actividadesPagina)}
                    detalle="Suma de actividades de los registros visibles" />
                <Indicador Icono={CheckCircle2} titulo="Con seguimiento · página" valor={cargandoDetalle ? "…" : numero(leadsConActividadPagina)}
                    detalle="Registros visibles con actividades" />
            </section>

            {moduloActivo === "prospectos" && !fechasInvalidas && (
                <GraficasProspectos
                    datos={graficas}
                    cargando={cargandoGraficas}
                    error={errorGraficas}
                    seleccionarAsesor={abrirAsesorDesdeGrafica}
                    seleccionarCanal={(grupoCanal) => cambiarFiltros({ grupoCanal })}
                    seleccionarTipo={(tipoRegistro) => cambiarFiltros({ tipoRegistro })}
                />
            )}

            <section className="rounded-2xl border border-[#E4E7F0] bg-white px-4 py-4">
                <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#131E5C]/[0.06] text-[#131E5C]"><BarChart3 size={17} /></span>
                    <div>
                        <h3 className="text-sm font-bold text-[#1A1F3C]">Explorar por dimensión</h3>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    {dimensiones.map(([clave, nombre]) => (
                        <button key={clave} type="button" aria-pressed={dimensionActiva === clave} onClick={() => cambiarDimension(clave)}
                            className={`rounded-lg border px-3.5 py-2 text-xs font-bold ${dimensionActiva === clave
                                ? "border-[#131E5C] bg-[#131E5C] text-white"
                                : "border-[#E4E7F0] bg-white text-[#515778] hover:border-[#131E5C]/30 hover:text-[#131E5C]"
                                }`}>{nombre}</button>
                    ))}
                </div>
            </section>

            <div className="grid items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
                <aside className="overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
                    <div className="border-b border-[#E4E7F0] px-4 py-4">
                        <h3 className="font-vw-header text-sm font-bold text-[#1A1F3C]">Listado de {etiquetaDimension.toLowerCase()}</h3>
                        <form onSubmit={(e) => { e.preventDefault(); setPaginaGrupos(1); setBusquedaGrupo(buscarGrupo.trim()); }}
                            className="mt-3 flex gap-2">
                            <div className="relative min-w-0 flex-1">
                                <Search size={14} className="pointer-events-none absolute left-3 top-2.5 text-[#8891AD]" />
                                <input value={buscarGrupo} onChange={(e) => setBuscarGrupo(e.target.value)} placeholder="Buscar asesor o grupo..."
                                    className="w-full rounded-lg border border-[#E4E7F0] py-2 pl-9 pr-2 text-xs focus:border-[#131E5C] focus:outline-none" />
                            </div>
                            <button type="submit" className="rounded-lg bg-[#131E5C] px-3 text-xs font-bold text-white">Buscar</button>
                        </form>
                    </div>
                    <div className="max-h-[640px] space-y-1 overflow-y-auto p-2">
                        {cargandoGrupos && <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#8891AD]"><Loader2 size={16} className="animate-spin" /> Consultando...</div>}
                        {!cargandoGrupos && !grupos.length && <p className="px-4 py-12 text-center text-xs text-[#8891AD]">Sin datos para estos filtros.</p>}
                        {!cargandoGrupos && grupos.map((grupo) => {
                            const seleccionado = grupoActivo?.valor === grupo.valor;
                            return (
                                <button key={String(grupo.valor)} type="button" onClick={() => seleccionarGrupo(grupo)}
                                    className={`w-full rounded-xl border px-3 py-3 text-left transition-colors ${seleccionado ? "border-[#131E5C]/30 bg-[#131E5C]/[0.05]" : "border-transparent hover:border-[#E4E7F0] hover:bg-[#F7F8FC]"
                                        }`}>
                                    <div className="flex items-start gap-2">
                                        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#F7F8FC] text-[#131E5C]">
                                            <UserRound size={14} />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="break-words text-xs font-bold text-[#1A1F3C]">
                                                {dimensionActiva === "agencia" ? nombreAgencia(grupo.nombre) : grupo.nombre}
                                            </p>
                                            <p className="mt-1 text-[11px] text-[#8891AD]">{grupo.porcentaje}% del total</p>
                                        </div>
                                        <span className={`rounded-lg px-2 py-1 text-xs font-bold ${seleccionado ? "bg-[#131E5C] text-white" : "bg-[#F7F8FC] text-[#515778]"}`}>
                                            {numero(grupo.total)}
                                        </span>
                                    </div>
                                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#E4E7F0]">
                                        <div className="h-full rounded-full bg-[#131E5C]" style={{ width: `${Math.min(100, Math.max(0, grupo.porcentaje))}%` }} />
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    <Paginacion pagina={resumen?.pagina || paginaGrupos} paginas={resumen?.paginas || 1}
                        total={resumen?.cantidad_grupos || 0} cargando={cargandoGrupos} cambiar={setPaginaGrupos} />
                </aside>

                <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E4E7F0] bg-white">
                    {!grupoActivo ? (
                        <div className="flex min-h-[430px] flex-col items-center justify-center px-6 text-center">
                            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#131E5C]/[0.06] text-[#131E5C]"><Users size={25} /></span>
                            <h3 className="mt-4 font-vw-header text-base font-bold text-[#1A1F3C]">Selecciona un asesor o categoría</h3>
                        </div>
                    ) : (
                        <>
                            <div className="border-b border-[#E4E7F0] px-4 py-4 sm:px-5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <h3 className="mt-1 font-vw-header text-lg font-bold text-[#131E5C]">
                                            {dimensionActiva === "agencia" ? nombreAgencia(grupoActivo.nombre) : grupoActivo.nombre}
                                        </h3>
                                        <p className="mt-1 text-xs text-[#8891AD]">{numero(grupoActivo.total)} registros · Seguimientos incluidos en cada ficha</p>
                                    </div>
                                    <button type="button" onClick={() => seleccionarGrupo(null)} aria-label="Cerrar detalle"
                                        className="rounded-lg border border-[#E4E7F0] p-2 text-[#8891AD] hover:bg-[#F7F8FC]"><X size={16} /></button>
                                </div>

                                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {tieneActividades && (
                                            <BotonFiltro activo={soloConActividades} onClick={() => {
                                                setSoloConActividades((valor) => !valor);
                                                abrirPrimero.current = true;
                                                setPaginaDetalle(1);
                                                setFilaExpandida("");
                                                setRelaciones({});
                                            }}>
                                                <MessageSquareText size={13} className="mr-1 inline" /> Solo con actividades
                                            </BotonFiltro>
                                        )}
                                    </div>
                                    <button type="button" onClick={() => exportarCsv(detalle, moduloActivo, "registros")}
                                        disabled={!registros.length}
                                        className="inline-flex items-center gap-2 rounded-lg border border-[#E4E7F0] px-3 py-2 text-xs font-semibold text-[#515778] hover:bg-[#F7F8FC] disabled:opacity-40">
                                        <ArrowDownToLine size={14} /> CSV de esta página
                                    </button>
                                </div>
                                <form onSubmit={(e) => {
                                    e.preventDefault();
                                    abrirPrimero.current = true;
                                    setPaginaDetalle(1);
                                    setBusquedaDetalle(buscarDetalle.trim());
                                }} className="mt-3 flex max-w-xl items-center gap-2">
                                    <div className="relative min-w-0 flex-1">
                                        <Search size={14} className="pointer-events-none absolute left-3 top-2.5 text-[#8891AD]" />
                                        <input value={buscarDetalle} onChange={(e) => setBuscarDetalle(e.target.value)}
                                            placeholder="Buscar cliente, modelo o ID de Salesforce..."
                                            className="w-full rounded-lg border border-[#E4E7F0] py-2 pl-9 pr-2 text-xs focus:border-[#131E5C] focus:outline-none" />
                                    </div>
                                    <button type="submit" className="rounded-lg bg-[#131E5C] px-3 py-2 text-xs font-semibold text-white">Buscar</button>
                                    {busquedaDetalle && (
                                        <button type="button" onClick={() => {
                                            abrirPrimero.current = true;
                                            setBuscarDetalle(""); setBusquedaDetalle(""); setPaginaDetalle(1);
                                        }} className="rounded-lg border border-[#E4E7F0] p-2 text-[#515778]" title="Limpiar búsqueda"><FilterX size={14} /></button>
                                    )}
                                </form>
                            </div>

                            {errorDetalle && <p className="border-b border-red-100 bg-red-50 px-5 py-3 text-xs font-semibold text-red-700">{errorDetalle}</p>}
                            <div className="max-h-[980px] space-y-2.5 overflow-y-auto bg-[#FAFBFD] p-3 sm:p-4">
                                {cargandoDetalle && <div className="flex justify-center gap-2 py-20 text-xs text-[#8891AD]"><Loader2 size={17} className="animate-spin" /> Cargando registros...</div>}
                                {!cargandoDetalle && registros.length === 0 && <p className="py-16 text-center text-xs text-[#8891AD]">Sin registros para esta selección.</p>}
                                {!cargandoDetalle && registros.map((registro, indice) => {
                                    const id = idRegistro(registro) || `${indice}`;
                                    if (moduloActivo.startsWith("actividades-")) {
                                        return <TarjetaActividad key={`${id}-${indice}`} actividad={registro} />;
                                    }
                                    return (
                                        <TarjetaRegistro key={`${id}-${indice}`} modulo={moduloActivo} registro={registro} columnas={columnas}
                                            expandido={filaExpandida === id} abrir={() => alternarFila(registro)}
                                            relacion={relaciones[id]} cargarRelacion={cargarRelacion} />
                                    );
                                })}
                            </div>
                            <Paginacion pagina={detalle?.pagina || paginaDetalle} paginas={detalle?.paginas || 1}
                                total={detalle?.total || 0} cargando={cargandoDetalle}
                                cambiar={(pagina) => {
                                    abrirPrimero.current = true;
                                    solicitudRelacion.current += 1;
                                    setPaginaDetalle(pagina);
                                    setFilaExpandida("");
                                    setRelaciones({});
                                }} />
                        </>
                    )}
                </section>
            </div>
        </main>
    );
}