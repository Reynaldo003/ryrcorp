// src/pages/Tableros/config/catalogoModulos.js
import {
    Banknote,
    ArchiveX,
    Wrench,
    Car,
    HandCoins,
    TrendingUp,
    UserCheck,
    LayoutDashboard,
    ShieldCheck,
    ClipboardCheck,
} from "lucide-react";

export const AGENCIAS = [
    "Todas las agencias",
    "VW Córdoba",
    "VW Orizaba",
    "VW Poza Rica",
    "VW Tuxpan",
    "VW Tuxtepec",
];

export const MESES = [
    { key: "01", label: "Ene", num: 1 },
    { key: "02", label: "Feb", num: 2 },
    { key: "03", label: "Mar", num: 3 },
    { key: "04", label: "Abr", num: 4 },
    { key: "05", label: "May", num: 5 },
    { key: "06", label: "Jun", num: 6 },
    { key: "07", label: "Jul", num: 7 },
    { key: "08", label: "Ago", num: 8 },
    { key: "09", label: "Sep", num: 9 },
    { key: "10", label: "Oct", num: 10 },
    { key: "11", label: "Nov", num: 11 },
    { key: "12", label: "Dic", num: 12 },
];

// Orden solicitado para los módulos que ya forman parte del tablero.
// Los módulos futuros no incluidos aquí se conservan al final, en su orden original.
export const ORDEN_MODULOS_TABLEROS = [
    "gestion_negocio",
    "partes",
    "servicio",
    "usados",
    "inicio",
    "gestion_calidad",
    "comercial",
    "postventa",
    "retencion",
    "financieros",
];

export const ORDEN_SECCIONES_TABLEROS = [
    "Negocio",
    "Comercial",
    "Gestión de Calidad",
    "Postventa",
    "Retención",
    "Financiero",
];

export function ordenarModulosTableros(modulos = []) {
    const prioridades = new Map(
        ORDEN_MODULOS_TABLEROS.map((id, indice) => [id, indice])
    );

    return [...modulos].sort((a, b) => {
        const prioridadA = prioridades.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const prioridadB = prioridades.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        return prioridadA - prioridadB;
    });
}

// Paleta corporativa sobria inspirada en Volkswagen.
// El azul marino sigue siendo el color institucional; cada módulo usa
// un tono secundario distinto para facilitar su identificación.
export const PALETA_AZULES = [
    "#001E50", // Azul marino VW
    "#173D68", // Azul petróleo
    "#315B86", // Azul acero
    "#4E7394", // Azul pizarra
    "#6889A5", // Azul grisáceo
    "#286B7A", // Turquesa profundo
    "#4A8790", // Turquesa grisáceo
    "#8AA0B2", // Azul glaciar
];

export const COLOR_CONFIG = {
    blue: {
        headerBg: "#001E50",
        barBg: "#315B86",
        accent: "#315B86",
    },
    teal: {
        headerBg: "#0B6674",
        barBg: "#438A93",
        accent: "#438A93",
    },
    amber: {
        headerBg: "#87502B",
        barBg: "#B77B4B",
        accent: "#B77B4B",
    },
    cyan: {
        headerBg: "#286B7A",
        barBg: "#55919C",
        accent: "#55919C",
    },
    indigo: {
        headerBg: "#414B78",
        barBg: "#737FA8",
        accent: "#737FA8",
    },
    emerald: {
        headerBg: "#80683D",
        barBg: "#B0925A",
        accent: "#B0925A",
    },
    violet: {
        headerBg: "#665783",
        barBg: "#8B7CA6",
        accent: "#8B7CA6",
    },
    rose: {
        headerBg: "#865866",
        barBg: "#B17D8A",
        accent: "#B17D8A",
    },
    steel: {
        headerBg: "#315675",
        barBg: "#6689A7",
        accent: "#6689A7",
    },
    slate: {
        headerBg: "#53677D",
        barBg: "#8295A8",
        accent: "#8295A8",
    },
    forest: {
        headerBg: "#416B59",
        barBg: "#719581",
        accent: "#719581",
    },
};

export const CATALOGO_CRM = [
    {
        seccion: "Negocio",
        modulos: [
            {
                id: "gestion_negocio",
                nombre: "Gestión de Negocio",
                icon: Banknote,
                color: "blue",
                disponible: true,
                submodulos: [
                    { id: "inventario", nombre: "Inventario" },
                    { id: "autos_nuevos", nombre: "Autos Nuevos" },
                    { id: "prospectos_digitales", nombre: "Prospectos Digitales" },
                    { id: "citas", nombre: "Citas" },
                    { id: "ingresos_piso", nombre: "Ingresos de Piso" },
                    { id: "pruebas_manejo", nombre: "Pruebas de Manejo" },
                    { id: "solicitudes_credito", nombre: "Solicitudes de Crédito" },
                ],
            },
            {
                id: "partes",
                nombre: "Partes",
                icon: ArchiveX,
                color: "amber",
                disponible: true,
                submodulos: [
                    { id: "partes_obsolescencia", nombre: "Obsolescencia de Refacciones" },
                    { id: "partes_compra_refacciones", nombre: "Compra de Refacciones" },
                    { id: "partes_venta_refacciones", nombre: "Venta de Refacciones" },
                ],
            },
            {
                id: "servicio",
                nombre: "Servicio",
                icon: Wrench,
                color: "cyan",
                disponible: true,
                submodulos: [
                    { id: "servicio_presupuestos", nombre: "Presupuestos de Servicio" },
                    { id: "servicio_gota", nombre: "GOTA - Órdenes de Taller" },
                    { id: "servicio_ordenes_facturadas", nombre: "Órdenes Facturadas" },
                ],
            },
            {
                id: "usados",
                nombre: "Autos Usados",
                icon: Car,
                color: "indigo",
                disponible: true,
                submodulos: [
                    { id: "usados_avaluos", nombre: "Avalúos" },
                    { id: "usados_valuaciones", nombre: "Valuaciones" },
                    { id: "usados_inventario", nombre: "Inventario de Usados" },
                    { id: "usados_ventas", nombre: "Ventas de Usados" },
                ],
            },
        ],
    },
    {
        seccion: "Comercial",
        modulos: [
            {
                id: "inicio",
                nombre: "Inicio",
                icon: LayoutDashboard,
                color: "steel",
                disponible: true,
                submodulos: [
                    { id: "inicio_resumen", nombre: "Resumen ejecutivo" },
                    { id: "inicio_agencias", nombre: "Asesores digitales" },
                    { id: "inicio_estados", nombre: "Asesores de piso" },
                ],
            },
            {
                id: "comercial",
                nombre: "Gestión Comercial",
                icon: HandCoins,
                color: "teal",
                disponible: true,
                submodulos: [
                    {
                        id: "comercial_prospectos",
                        nombre: "Prospectos",
                    },
                    {
                        id: "comercial_rendimiento_digital",
                        nombre: "Rendimiento Digital",
                    },
                    {
                        id: "comercial_citas",
                        nombre: "Citas",
                    },
                    {
                        id: "comercial_trafico_piso",
                        nombre: "Tráfico Piso",
                    },
                    {
                        id: "comercial_pruebas",
                        nombre: "Pruebas",
                    },
                    {
                        id: "comercial_entregas",
                        nombre: "Entregas",
                    },
                    {
                        id: "comercial_campanas_meta",
                        nombre: "Campañas Meta",
                    },
                ],
            },
        ],
    },
    {
        seccion: "Financiero",
        modulos: [
            {
                id: "financieros",
                nombre: "Servicios Financieros",
                icon: TrendingUp,
                color: "emerald",
                disponible: true,
                submodulos: [
                    { id: "financieros_credito", nombre: "Solicitudes de Crédito" },
                ],
            },
        ],
    },
    {
        seccion: "Retención",
        modulos: [
            {
                id: "retencion",
                nombre: "Retención",
                icon: UserCheck,
                color: "violet",
                disponible: true,
                submodulos: [
                    { id: "retencion_ventas", nombre: "Retención de Ventas" },
                    { id: "retencion_no_ventas", nombre: "Retención No Ventas" },
                ],
            },
        ],
    },
    {
        seccion: "Gestión de Calidad",
        modulos: [
            {
                id: "gestion_calidad",
                nombre: "Gestión de Calidad",
                icon: ShieldCheck,
                color: "slate",
                disponible: true,
                submodulos: [
                    { id: "calidad_jdpower_ventas", nombre: "JD Power Ventas" },
                    { id: "calidad_jdpower_servicio", nombre: "JD Power Servicio" },
                    { id: "calidad_invitaciones_ventas", nombre: "JD Power Invitaciones Ventas" },
                    { id: "calidad_invitaciones_servicio", nombre: "JD Power Invitaciones Servicio" },
                    { id: "calidad_no_conformidades", nombre: "No Conformidades" },
                ],
            },
        ],
    },
    {
        seccion: "Postventa",
        modulos: [
            {
                id: "postventa",
                nombre: "Postventa",
                icon: ClipboardCheck,
                color: "forest",
                disponible: true,
                submodulos: [
                    { id: "postventa_safety_culture", nombre: "Safety Culture" },
                ],
            },
        ],
    },
];