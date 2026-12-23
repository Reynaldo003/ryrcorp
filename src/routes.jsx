// src/routes.jsx
import React from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import EncuestasWhats from "./pages/EncuestasWhats/EncuestasWhats";

import CatalogoPreciosLayout from "./pages/CatalogoPrecios/CatalogoPreciosLayout";
import CatalogoPreciosIndex from "./pages/CatalogoPrecios/CatalogoPreciosIndex";

import TimeForActionLayout from "./pages/TimeForAction/TimeForActionLayout";
import TimeForAction from "./pages/TimeForAction/TimeForAction";

import ProtectedLayout from "./auth/ProtectedLayout";
import RequirePermission from "./auth/RequirePermission";
import { useAuth } from "./auth/AuthContext";
import { INTERFACES, interfazActivada, registrarInterfacesDeRutas, submodulosDeInterfaz } from "./config/interfaces";

import AppShell from "./app/AppShell";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import Login from "./pages/LoginRegistro/LoginRegistro";

import Settings from "./pages/Settings";
import QR from "./pages/QR/GeneradorQR";

import CrmLayout from "./pages/crm/CrmLayout";
import CrmOverview from "./pages/crm/CrmOverview";
import CrmCases from "./pages/crm/CrmCases";

import DigitalesLayout from "./pages/Digitales/DigitalesLayout";
import DigitalesOverView from "./pages/Digitales/DigitalesOverView";
import DigitalesProspectos from "./pages/Digitales/DigitalesProspectos";
import DigitalesContacto from "./pages/Digitales/DigitalesContacto";
import DigitalesBandeja from "./pages/Digitales/DigitalesBandeja";
import DigitalesPlantillas from "./pages/Plantillas/Plantillas";

import { Cog, ShoppingCart, DollarSign, LayoutList, Wrench, ReceiptText, Loader2 } from "lucide-react";

const CitasLayout = React.lazy(() => import("./pages/Citas/CitasLayout"));
const CitasOverView = React.lazy(() => import("./pages/Citas/CitasOverView"));
const RegistroCitas = React.lazy(() => import("./pages/Citas/RegistroCitas"));
const LogsUsuario = React.lazy(() => import("./pages/LogsUsuario/LogsUsuario"));
const Pautaje = React.lazy(() => import("./pages/Pautaje/Pautaje"));

import CitasPisoLayout from "./pages/CitasPiso/CitasPisoLayout";
import CitasPisoOverView from "./pages/CitasPiso/CitasPisoOverView";
import RegistroCitasPiso from "./pages/CitasPiso/RegistroCitasPiso";

import TraficoPiso from "./pages/TraficoPiso/TraficoPiso";

import PruebaManejoLayout from "./pages/PruebasManejo/PruebaManejoLayout";
import RegistroPruebaManejo from "./pages/PruebasManejo/RegistroPruebaManejo";

import EntregasLayout from "./pages/Entregas/EntregasLayout";
import RegistroEntregas from "./pages/Entregas/RegistroEntregas";

import CalidadLayout from "./pages/Calidad/CalidadLayout";
import CalidadIndex from "./pages/Calidad/CalidadIndex";
import EncuestasVoz from "./pages/Calidad/EncuestasVoz";

import ComercialLayout from "./pages/Comercial/ComercialLayout";
import ComercialIndex from "./pages/Comercial/ComercialIndex";
import GestionLayout from "./pages/GestionNegocio/GestionLayout";
import GestionPartesLayout from "./pages/Partes/GestionPartesLayout";
import GestionServicioLayout from "./pages/Servicio/GestionServicioLayout";

import UsadosIndex from "./pages/Usados/UsadosIndex";
import UsadosLayout from "./pages/Usados/UsadosLayout";

import FinancierosLayout from "./pages/Financieros/FinancierosLayout";
import FinancierosIndex from "./pages/Financieros/FinanierosIndex";

import AvaluosLayout from "./pages/Avaluos/AvaluosLayout";
import RegistroAvaluos from "./pages/Avaluos/RegistroAvaluos";

import PostVentaLayout from "./pages/PostVenta/PostVentaLayout";
import PostVentaIndex from "./pages/PostVenta/PostVentaIndex";
import SalesForce from "./pages/SalesForce/SalesForce";

import AdministrativosIndex from "./pages/Administrativos/AdministrativosIndex";
import AdministrativosLayout from "./pages/Administrativos/AdministrativosLayout";

import CreditoLayout from "./pages/Credito/CreditoLayout";
import RegistroCredito from "./pages/Credito/RegistroCredito";

import LongDriveLayout from "./pages/LongDrive/LongLayout";
import RegistroLongDrive from "./pages/LongDrive/RegistroLong";

import Documentacion from "./pages/Documentacion/Documentacion";

import RegistroSatisfaccion from "./pages/Satisfaccion/RegistroSatisfaccion";
import RegistroServicio from "./pages/Servicio/RegistroServicio";

import RegistroPiezas from "./pages/PedidoPiezas/RegistroPiezas";
import HojaIngresos from "./pages/HojaIngresos/HojaIngresos";
import Taller from "./pages/Taller/Taller";

import Safety from "./pages/SafetyCulture/Safety";

import Reclutamiento from "./pages/Reclutamiento/Reclutamiento";
import Puestos from "./pages/puestos/Puestos";
import AltaPersonal from "./pages/AltaPersonal/AltaPersonal";
import AmbienteLaboral from "./pages/AmbienteLaboral/AmbienteLaboral";

import CampanasMeta from "./pages/CampanasMeta/CampanasMeta";
import Retencion from "./pages/Retencion/Retencion";
import RetencionNoVentas from "./pages/Retencion/RetencionNoVentas";
import JDPower from "./pages/JDPower/JDPower";
import JDPowerInvitaciones from "./pages/JDPower/JDPowerInvitaciones";
import JDPowerInvitacionesServicio from "./pages/JDPower/JDPowerInvitacionesServicio";
import JDPowerServicio from "./pages/encuestaJDpowerservicio/JDPowerServicio";

import WhatsLayout from "./pages/EnvioWhats/EnvioLayout";
import WhatsIndex from "./pages/EnvioWhats/EnvioIndex";

import EncPiso from "./pages/Calidad/EncPiso";
import ConfigIA from "./pages/IA/ConfigIA";
import FlujoProcesos from "./pages/FlujoProcesos/FlujoProcesos";

import InventarioLayout from "./pages/Inventario/InventarioLayout";
import InventarioIndex from "./pages/Inventario/InventarioIndex";
import UsadosInventario from "./pages/Inventario/UsadosInventario";
import BitacoraMantenimiento from "./pages/Inventario/BitacoraMantenimiento";
import NoConformidad from "./pages/Calidad/NoConformidad";
import DigitalesRendimiento from "./pages/Digitales/DigitalesRendimiento";
import DirectorioWeb from "./pages/DirectorioWeb/DirectorioWeb";
import AnalisisFacturas from "./pages/AnalisisFacturas/AnalisisFacturas";
import Tableros from "./pages/Tableros/Tableros";
import AdministracionAsesores from "./pages/AdministracionAsesores/AdministracionAsesores";
import GestorActividades from "./pages/GestorActividades/GestorActividades";
import BusinessPlan from "./pages/BusinessPlan/BusinessPlan";
import GestorActividadesLayout from "./pages/GestorActividades/GestorActividadesLayout";
import VentasVN from "./pages/VentasVN/VentasVN";
import VentasUsados from "./pages/VentasVN/VentasUsados";
import ProductosEstoque from "./pages/GestionNegocio/ProductosEstoque";
import Piezas from "./pages/GestionNegocio/Piezas";

import ProspectosDigitales from "./pages/GestionNegocio/ProspectosDigitales";
import ReporteAsesores from "./pages/GestionNegocio/ReporteAsesores";
import Citas from "./pages/GestionNegocio/Citas";
import IngresosPiso from "./pages/GestionNegocio/IngresosPiso";
import PruebasManejo from "./pages/GestionNegocio/PruebasManejo";
import SolicitudesCredito from "./pages/GestionNegocio/SolicitudesCredito";
import Valuaciones from "./pages/GestionNegocio/Valuaciones";

import CompraRefacciones from "./pages/Partes/CompraRefacciones";
import VentaRefacciones from "./pages/Partes/VentaRefacciones";
import RefaccionesObsolescencia from "./pages/RefaccionesObsolescencia/RefaccionesObsolescencia";
import Presupuestos from "./pages/Presupuestos/Presupuestos";
import Gota from "./pages/Servicio/Gota";
import OrdenesFacturadas from "./pages/Servicio/OrdenesFacturadas";
import Comisiones from "./pages/Comisiones/Comisiones";

import CAPI from "./pages/ConversionesMeta/ConversionesMeta";
import DVR from "./pages/VideoVigilancia/Videovigilancia";

const basename = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";

function tienePermiso(permisos = [], permisosPermitidos = []) {
    if (permisos.includes("ALL")) return true;
    return permisosPermitidos.some((permiso) => permisos.includes(permiso));
}

function obtenerRutaInicialPorUsuario(user) {
    // Administradores: siempre Inicio.
    if ((user?.permisos || []).includes("ALL")) {
        return "/";
    }

    const interfaces = user?.interfaces;

    // Usuarios con interfaces manuales: la ruta inicial es la primera
    // interfaz habilitada (en el orden del menú), o "/" (Inicio).
    if (Array.isArray(interfaces)) {
        for (const item of INTERFACES) {
            if (item.alwaysOn) continue;

            if (interfaces.includes(item.key)) {
                return item.to;
            }
        }

        return "/";
    }

    const permisos = user?.permisos || [];

    if (
        tienePermiso(permisos, [
            "ALL",
            "USUARIOS_ADMIN",
            "CRM_CALIDAD",
            "CRM_RECLAMACIONES",
        ])
    ) {
        return "/";
    }

    if (permisos.includes("CRM_CALL_CENTER")) {
        return "/comercial/entregas";
    }

    if (permisos.includes("CRM_POSTVENTA")) {
        return "/postventa";
    }

    if (
        permisos.includes("CRM_DIGITALES") ||
        permisos.includes("CRM_VENTAS") ||
        permisos.includes("CRM_COORDINADOR_DIGITAL")
    ) {
        return "/comercial";
    }

    if (permisos.includes("CRM_FINANCIEROS")) {
        return "/financieros";
    }

    if (permisos.includes("CRM_RRHH")) {
        return "/administrativos";
    }

    return "/";
}

function InicioPorPermisos() {
    const { user, ready } = useAuth();

    if (ready === false) {
        return null;
    }

    // Usuarios con interfaces manuales: "Inicio" abre la página de inicio
    // (no redirigir a su primera sección, que impide volver al menú).
    if (Array.isArray(user?.interfaces)) {
        return <Home />;
    }

    const rutaInicial = obtenerRutaInicialPorUsuario(user);

    if (rutaInicial === "/") {
        return <Home />;
    }

    return <Navigate to={rutaInicial} replace />;
}

function ComercialIndexPorPermisos() {
    const { user, ready } = useAuth();

    if (ready === false) {
        return null;
    }

    // Usuarios con interfaces manuales: aterrizar en la primera pestaña del módulo.
    if (Array.isArray(user?.interfaces)) {
        const submodulos = submodulosDeInterfaz("comercial");
        const soloConsulta = !user.interfaces.includes("comercial") && !submodulos.some(
            sub => !sub.asignacionExplicita && user.interfaces.includes(`comercial:${sub.key}`)
        );
        const consulta = soloConsulta && submodulos.find(
            sub => sub.asignacionExplicita && user.interfaces.includes(`comercial:${sub.key}`)
        );
        if (consulta) return <Navigate to={consulta.to} replace />;
        return <Navigate to="/comercial/prospectos" replace />;
    }

    const permisos = user?.permisos || [];

    const puedeVerIndexComercial = tienePermiso(permisos, [
        "ALL",
        "CRM_RECLAMACIONES",
        "CRM_DIGITALES",
        "CRM_VENTAS",
        "USUARIOS_ADMIN",
        "CRM_CALIDAD",
        "CRM_COORDINADOR_DIGITAL"
    ]);

    if (!puedeVerIndexComercial && permisos.includes("CRM_CALL_CENTER")) {
        return <Navigate to="/comercial/entregas" replace />;
    }

    return <ComercialIndex />;
}

function PostVentaIndexPorPermisos() {
    const { user, ready } = useAuth();

    if (ready === false) {
        return null;
    }

    // Usuarios con interfaces manuales: aterrizar en la primera pestaña del módulo.
    if (Array.isArray(user?.interfaces)) {
        return <Navigate to="/postventa/pedidos_piezas" replace />;
    }

    const permisos = user?.permisos || [];

    const puedeVerIndexPostVenta = tienePermiso(permisos, [
        "ALL",
        "USUARIOS_ADMIN",
        "CRM_POSTVENTA",
        "CRM_CALIDAD",
    ]);

    if (!puedeVerIndexPostVenta && permisos.includes("CRM_CALL_CENTER")) {
        return <Navigate to="/postventa/hoja_ingresos" replace />;
    }

    return <PostVentaIndex />;
}

function GestionNegocioIndexPorPermisos() {
    const { user, ready } = useAuth();

    if (ready === false) return null;

    // Usuarios con interfaces manuales: aterrizar en la primera pestaña del módulo.
    if (Array.isArray(user?.interfaces)) {
        return <Navigate to="/gestion_negocio/autos_nuevos" replace />;
    }

    const permisos = user?.permisos || [];
    const rolNorm = String(user?.rol || "").trim().toLowerCase();

    // Asesor Digital / Asesor General: su única pestaña disponible es Prospectos Digitales.
    if (["asesor digital", "asesor general"].includes(rolNorm)) {
        return <Navigate to="/gestion_negocio/prospectos_digitales" replace />;
    }

    // Administradores: Partes es su primera pestaña disponible.
    if (tienePermiso(permisos, ["USUARIOS_ADMIN"])) {
        return <Navigate to="/gestion_negocio/inventario" replace />;
    }

    // Coordinador Digital: su primera pestaña disponible es Autos Nuevos.
    if (tienePermiso(permisos, ["CRM_COORDINADOR_DIGITAL"])) {
        return <Navigate to="/gestion_negocio/autos_nuevos" replace />;
    }

    // Seguridad adicional por si alguien entra sin permisos válidos.
    return <Navigate to="/" replace />;
}

function primeraPestanaAsignada(user, interfazKey) {
    const submodulo = submodulosDeInterfaz(interfazKey).find(({ key }) =>
        user.interfaces.includes(interfazKey) || user.interfaces.includes(`${interfazKey}:${key}`)
    );
    return submodulo?.to || "/";
}

function GestionPartesIndexPorPermisos() {
    const { user, ready } = useAuth();

    if (ready === false) return null;

    // Usuarios con interfaces manuales: aterrizar en la primera pestaña del módulo.
    if (Array.isArray(user?.interfaces)) {
        return <Navigate to={primeraPestanaAsignada(user, "partes")} replace />;
    }

    const permisos = user?.permisos || [];

    // Administradores: Partes es su primera pestaña disponible.
    if (tienePermiso(permisos, ["USUARIOS_ADMIN"])) {
        return <Navigate to="/partes/refacciones_obsolescencia" replace />;
    }

    // Coordinador Digital: su primera pestaña disponible es Autos Nuevos.
    if (tienePermiso(permisos, ["CRM_COORDINADOR_DIGITAL"])) {
        return <Navigate to="/partes/compra_refacciones" replace />;
    }

    // Seguridad adicional por si alguien entra sin permisos válidos.
    return <Navigate to="/" replace />;
}

function GestionServicioIndexPorPermisos() {
    const { user, ready } = useAuth();

    if (ready === false) return null;

    // Usuarios con interfaces manuales: aterrizar en la primera pestaña del módulo.
    if (Array.isArray(user?.interfaces)) {
        return <Navigate to={primeraPestanaAsignada(user, "servicio")} replace />;
    }

    const permisos = user?.permisos || [];

    // Administradores: Partes es su primera pestaña disponible.
    if (tienePermiso(permisos, ["USUARIOS_ADMIN"])) {
        return <Navigate to="/servicio/presupuestos" replace />;
    }

    // Coordinador Digital: su primera pestaña disponible es Autos Nuevos.
    if (tienePermiso(permisos, ["CRM_COORDINADOR_DIGITAL"])) {
        return <Navigate to="/servicio/presupuestos" replace />;
    }

    // Seguridad adicional por si alguien entra sin permisos válidos.
    return <Navigate to="/" replace />;
}
function GestionUsadosIndexPorPermisos() {
    const { user, ready } = useAuth();

    if (ready === false) return null;

    const permisos = user?.permisos || [];

    // Administrador y valuador entran directamente a Avalúos.
    if (
        tienePermiso(permisos, [
            "USUARIOS_ADMIN",
            "CRM_VALUADOR",
        ])
    ) {
        return <Navigate to="/usados/avaluos" replace />;
    }

    // Usuarios con interfaces asignadas manualmente.
    if (Array.isArray(user?.interfaces)) {
        return <UsadosIndex />;
    }

    return <Navigate to="/" replace />;
}

const routes = [
        {
            path: "/login",
            element: <Login />,
        },
        {
            element: <ProtectedLayout />,
            children: [
                {
                    path: "/",
                    element: <AppShell />,
                    children: [
                        {
                            index: true,
                            element: <InicioPorPermisos />,
                        },

                        {
                            path: "calidad",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "CRM_RECLAMACIONES",
                                        "USUARIOS_ADMIN",
                                        "CRM_CALIDAD",
                                    ]}
                                >
                                    <CalidadLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <CalidadIndex />,
                                },
                                {
                                    path: "reclamaciones",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_RECLAMACIONES",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <CrmLayout />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <CrmCases />,
                                        },
                                        {
                                            path: "resumen",
                                            element: <CrmOverview />,
                                        },
                                    ],
                                },
                                {
                                    path: "enc_servicio",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_POSTVENTA",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <RegistroServicio />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "encuesta_voz",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_CALIDAD", "CRM_POSTVENTA"]}>
                                            <EncuestasVoz />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "enc_satisfaccion",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <RegistroSatisfaccion />
                                        </RequirePermission>
                                    ),
                                },

                                {
                                    path: "jdpower",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_POSTVENTA",
                                            ]}
                                        >
                                            <JDPower />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "jdpower-servicio",
                                    element: (
                                        <RequirePermission anyOf={["CRM_DIGITALES", "USUARIOS_ADMIN", "CRM_CALIDAD", "CRM_POSTVENTA"]}>
                                            <JDPowerServicio />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "jdpower-invitaciones",
                                    element: (
                                        <RequirePermission anyOf={["CRM_DIGITALES", "USUARIOS_ADMIN", "CRM_CALIDAD", "CRM_POSTVENTA"]}>
                                            <JDPowerInvitaciones />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "jdpower-invitaciones-servicio",
                                    element: (
                                        <RequirePermission anyOf={["CRM_DIGITALES", "USUARIOS_ADMIN", "CRM_CALIDAD", "CRM_POSTVENTA"]}>
                                            <JDPowerInvitacionesServicio />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "no-conformidad",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <NoConformidad />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "enc_piso",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <EncPiso />
                                        </RequirePermission>
                                    ),
                                },
                            ],
                        },
                        {
                            path: "gestion_negocio",
                            element: (
                                <RequirePermission
                                    anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL"]}
                                    anyOfRoles={["Asesor Digital", "Asesor General"]}
                                >
                                    <GestionLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <GestionNegocioIndexPorPermisos />,
                                },
                                {
                                    path: "inventario",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                            <InventarioIndex />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "autos_nuevos",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL"]}>
                                            <VentasVN />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "prospectos_digitales",
                                    element: (
                                        <RequirePermission
                                            anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL"]}
                                            anyOfRoles={["Asesor Digital", "Asesor General"]}
                                        >
                                            <ProspectosDigitales />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "citas",
                                    element: (
                                        <RequirePermission
                                            anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL", "ALL"]}
                                            anyOfRoles={["Asesor Digital", "Asesor General"]}
                                        >
                                            <Citas />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "ingresos_piso",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL", "ALL"]}>
                                            <IngresosPiso />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "pruebas_manejo",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL", "ALL"]}>
                                            <PruebasManejo />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "solicitudes_credito",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL", "ALL"]}>
                                            <SolicitudesCredito />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "reporte_asesores",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL", "ALL"]}>
                                            <ReporteAsesores />
                                        </RequirePermission>
                                    ),
                                },
                            ],
                        },
                        {
                            path: "partes",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL"]}>
                                    <GestionPartesLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <GestionPartesIndexPorPermisos />,
                                },
                                {
                                    path: "refacciones_obsolescencia",
                                    handle: { submodulo: { interfazKey: "partes", key: "refacciones_obsolescencia", label: "Obsolescencia de Refacciones", icon: Cog } },
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                            <RefaccionesObsolescencia />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "compra_refacciones",
                                    handle: { submodulo: { interfazKey: "partes", key: "compra_refacciones", label: "Compra de Refacciones", icon: ShoppingCart } },
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL"]}>
                                            <CompraRefacciones />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "venta_refacciones",
                                    handle: { submodulo: { interfazKey: "partes", key: "venta_refacciones", label: "Venta de Refacciones", icon: DollarSign } },
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL"]}>
                                            <VentaRefacciones />
                                        </RequirePermission>
                                    ),
                                },
                            ]
                        },

                        {
                            path: "servicio",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_COORDINADOR_DIGITAL"]}>
                                    <GestionServicioLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <GestionServicioIndexPorPermisos />,
                                },
                                {
                                    path: "presupuestos",
                                    handle: { submodulo: { interfazKey: "servicio", key: "presupuestos", label: "Presupuestos de Servicio", icon: LayoutList } },
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                            <Presupuestos />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "gota",
                                    handle: { submodulo: { interfazKey: "servicio", key: "gota", label: "GOTA - Órdenes de Taller", icon: Wrench } },
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                            <Gota />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "ordenes-facturadas",
                                    handle: { submodulo: { interfazKey: "servicio", key: "ordenes-facturadas", label: "Órdenes Facturadas", icon: ReceiptText } },
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                            <OrdenesFacturadas />
                                        </RequirePermission>
                                    ),
                                },
                            ]
                        },

                        {
                            path: "comisiones",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_VENTAS", "CRM_FINANCIEROS"]}>
                                    <Comisiones />
                                </RequirePermission>
                            ),
                        },
                        {
                            path: "comercial",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "CRM_RECLAMACIONES",
                                        "CRM_DIGITALES",
                                        "CRM_VENTAS",
                                        "USUARIOS_ADMIN",
                                        "CRM_CALIDAD",
                                        "CRM_CALL_CENTER",
                                        "CRM_COORDINADOR_DIGITAL",
                                        "CRM_PAUTAJE_LECTURA",
                                        "CRM_CAPI_LECTURA",
                                    ]}
                                >
                                    <ComercialLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <ComercialIndexPorPermisos />,
                                },
                                {
                                    path: "campanas_meta",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_VENTAS",
                                                "CRM_COORDINADOR_DIGITAL",
                                            ]}
                                        >
                                            <CampanasMeta />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "pautaje",
                                    handle: { submodulo: { interfazKey: "comercial", key: "pautaje", label: "Pautaje", asignacionExplicita: true } },
                                    element: (
                                        <RequirePermission submoduloRequerido={["comercial", "pautaje"]}>
                                            <React.Suspense
                                                fallback={
                                                    <div className="flex items-center justify-center p-12">
                                                        <Loader2 className="h-6 w-6 animate-spin text-[#131E5C]" />
                                                    </div>
                                                }
                                            >
                                                <Pautaje />
                                            </React.Suspense>
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "capi",
                                    handle: { submodulo: { interfazKey: "comercial", key: "capi", label: "CAPI Meta", asignacionExplicita: true } },
                                    element: (
                                        <RequirePermission submoduloRequerido={["comercial", "capi"]}>
                                            <CAPI />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "prospectos",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_VENTAS",
                                                "CRM_COORDINADOR_DIGITAL",
                                            ]}
                                        >
                                            <DigitalesLayout />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <DigitalesProspectos />,
                                        },
                                        {
                                            path: "resumen",
                                            element: <DigitalesOverView />,
                                        },
                                        {
                                            path: "plantillas",
                                            element: <DigitalesPlantillas />,
                                        },
                                        {
                                            path: "rendimiento_digitales",
                                            element: <DigitalesRendimiento />,
                                        },
                                        {
                                            path: "contacto",
                                            element: <DigitalesContacto />,
                                        },
                                        {
                                            path: "bandeja",
                                            element: <DigitalesBandeja />,
                                        },
                                    ],
                                },
                                {
                                    path: "citas",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_COORDINADOR_DIGITAL",
                                            ]}
                                        >
                                            <React.Suspense fallback={<div className="flex items-center justify-center p-12"><Loader2 className="h-6 w-6 animate-spin text-[#131E5C]" /></div>}>
                                                <CitasLayout />
                                            </React.Suspense>
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <RegistroCitas />,
                                        },
                                        {
                                            path: "resumen",
                                            element: <CitasOverView />,
                                        },
                                    ],
                                },
                                {
                                    path: "control_piso",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_COORDINADOR_DIGITAL",
                                            ]}
                                        >
                                            <CitasPisoLayout />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <RegistroCitasPiso />,
                                        },
                                        {
                                            path: "resumen",
                                            element: <CitasPisoOverView />,
                                        },
                                    ],
                                },
                                {
                                    path: "trafico_piso",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_COORDINADOR_DIGITAL",
                                            ]}
                                        >
                                            <TraficoPiso />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "pruebas_manejo",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_COORDINADOR_DIGITAL",
                                                "CRM_DIGITALES",
                                            ]}
                                        >
                                            <PruebaManejoLayout />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <RegistroPruebaManejo />,
                                        },
                                    ],
                                },
                                {
                                    path: "entregas",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_CALL_CENTER",
                                                "CRM_COORDINADOR_DIGITAL",
                                            ]}
                                        >
                                            <EntregasLayout />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <RegistroEntregas />,
                                        },
                                    ],
                                },
                            ],
                        },

                        {
                            path: "encuesta_whats",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_POSTVENTA",
                                    ]}
                                >
                                    <WhatsLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <WhatsIndex />,
                                },
                                {
                                    path: "envio_satisfaccion",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_POSTVENTA",
                                            ]}
                                        >
                                            <EncuestasWhats />
                                        </RequirePermission>
                                    ),
                                },
                            ],
                        },
                        {
                            path: "usados",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_CALIDAD", "CRM_VALUADOR"]}>
                                    <UsadosLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <GestionUsadosIndexPorPermisos />,
                                },
                                {
                                    path: "valuaciones",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_VALUADOR"]}>
                                            <Valuaciones />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "inventario",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_VALUADOR"]}>
                                            <UsadosInventario />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "avaluos",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_VALUADOR"]}>
                                            <RegistroAvaluos />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "ventas",
                                    element: (
                                        <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_VALUADOR"]}>
                                            <VentasUsados />
                                        </RequirePermission>
                                    ),
                                },
                            ]
                        },
                        {
                            path: "financieros",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "CRM_RECLAMACIONES",
                                        "CRM_FINANCIEROS",
                                        "CRM_DIGITALES",
                                        "CRM_VENTAS",
                                        "USUARIOS_ADMIN",
                                        "CRM_CALIDAD",
                                        "CRM_COORDINADOR_DIGITAL",
                                        "CRM_ASESOR_PISO",
                                    ]}
                                >
                                    <FinancierosLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <FinancierosIndex />,
                                },
                                {
                                    path: "credito",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_FINANCIEROS",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_COORDINADOR_DIGITAL",
                                                "CRM_DIGITALES",
                                            ]}
                                        >
                                            <CreditoLayout />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <RegistroCredito />,
                                        },
                                    ],
                                },
                                {
                                    path: "long_drive",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_FINANCIEROS",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <LongDriveLayout />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <RegistroLongDrive />,
                                        },
                                    ],
                                },
                                {
                                    path: "documentacion",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "CRM_DIGITALES",
                                                "CRM_FINANCIEROS",
                                                "CRM_VENTAS",
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_ASESOR_PISO",
                                            ]}
                                        >
                                            <Documentacion />
                                        </RequirePermission>
                                    ),
                                    children: [
                                        {
                                            index: true,
                                            element: <Documentacion />,
                                        },
                                    ],
                                },
                            ],
                        },

                        {
                            path: "salesforce",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_POSTVENTA",
                                        "CRM_CALIDAD",
                                        "CRM_CALL_CENTER",
                                    ]}
                                >
                                    <SalesForce />
                                </RequirePermission>
                            ),
                        },
                        {
                            path: "postventa",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_POSTVENTA",
                                        "CRM_CALIDAD",
                                        "CRM_CALL_CENTER",
                                    ]}
                                >
                                    <PostVentaLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <PostVentaIndexPorPermisos />,
                                },

                                {
                                    path: "pedidos_piezas",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_POSTVENTA",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <RegistroPiezas />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "hoja_ingresos",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_POSTVENTA",
                                                "CRM_CALIDAD",
                                                "CRM_CALL_CENTER",
                                            ]}
                                        >
                                            <HojaIngresos />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "taller",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_POSTVENTA",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <Taller />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "safety",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_CALIDAD",
                                                "CRM_POSTVENTA",
                                            ]}
                                        >
                                            <Safety />
                                        </RequirePermission>
                                    ),
                                },
                            ],
                        },
                        {
                            path: "administrativos",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_RRHH",
                                        "CRM_CALIDAD",
                                    ]}
                                >
                                    <AdministrativosLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <AdministrativosIndex />,
                                },
                                {
                                    path: "reclutamiento",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_RRHH",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <Reclutamiento />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "alta-personal",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_RRHH",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <AltaPersonal />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "puestos",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_RRHH",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <Puestos />
                                        </RequirePermission>
                                    ),
                                },
                                {
                                    path: "ambiente-laboral",
                                    element: (
                                        <RequirePermission
                                            anyOf={[
                                                "USUARIOS_ADMIN",
                                                "CRM_RRHH",
                                                "CRM_CALIDAD",
                                            ]}
                                        >
                                            <AmbienteLaboral />
                                        </RequirePermission>
                                    ),
                                },
                            ],
                        },

                        {
                            path: "timeforaction",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_CALIDAD",
                                    ]}
                                >
                                    <TimeForActionLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <TimeForAction />,
                                },
                            ],
                        },

                        {
                            path: "qr",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                    <QR />
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "logs",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                    <React.Suspense fallback={<div className="flex items-center justify-center p-12"><Loader2 className="h-6 w-6 animate-spin text-[#131E5C]" /></div>}>
                                        <LogsUsuario />
                                    </React.Suspense>
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "flujo_procesos",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                    <FlujoProcesos />
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "configuracion_ia",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_DIGITALES", "CRM_COORDINADOR_DIGITAL"]}>
                                    <ConfigIA />
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "dvr_ia",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_DIGITALES", "CRM_COORDINADOR_DIGITAL"]}>
                                    <DVR />
                                </RequirePermission>
                            ),
                        },
                        {
                            path: "administracion_asesores",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                    <AdministracionAsesores />
                                </RequirePermission>
                            ),
                        },
                        {
                            path: "webs",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_DIGITALES", "CRM_COORDINADOR_DIGITAL"]}>
                                    <DirectorioWeb />
                                </RequirePermission>
                            ),
                        },
                        {
                            path: "gestor_actividades",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_CALIDAD"]}>
                                    <GestorActividadesLayout />
                                </RequirePermission>
                            ),
                            children: [
                                {
                                    index: true,
                                    element: <GestorActividades />,
                                },
                            ],
                        },
                        {
                            path: "business-plan",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN"]}>
                                    <BusinessPlan />
                                </RequirePermission>
                            ),
                        },
                        {
                            path: "facturas",
                            element: (
                                <RequirePermission anyOf={["USUARIOS_ADMIN", "CRM_DIGITALES", "CRM_COORDINADOR_DIGITAL"]}>
                                    <AnalisisFacturas />
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "tableros",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_DIGITALES",
                                        "CRM_COORDINADOR_DIGITAL",
                                        "CRM_VENTAS",
                                        "CRM_CALIDAD",
                                    ]}
                                >
                                    <Tableros />
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "retencion",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_VENTAS",
                                        "CRM_CALIDAD",
                                        "CRM_CALL_CENTER",
                                    ]}
                                >
                                    <Retencion />
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "retencion_no_ventas",
                            element: (
                                <RequirePermission
                                    anyOf={[
                                        "USUARIOS_ADMIN",
                                        "CRM_VENTAS",
                                        "CRM_CALIDAD",
                                        "CRM_CALL_CENTER",
                                    ]}
                                >
                                    <RetencionNoVentas />
                                </RequirePermission>
                            ),
                        },

                        {
                            path: "configuracion",
                            element: <Settings />,
                        },

                        {
                            path: "*",
                            element: <NotFound />,
                        },
                    ],
                },
            ],
        },

        {
            path: "*",
            element: <NotFound />,
        },
];

registrarInterfacesDeRutas(routes);
export const router = createBrowserRouter(routes, { basename });
