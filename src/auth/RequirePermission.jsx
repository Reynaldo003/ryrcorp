// src/auth/RequirePermission.jsx
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { INTERFACES, submodulosDeInterfaz, submoduloActivo } from "../config/interfaces";

function tieneAlguno(permisos = [], permitidos = []) {
    if (permisos.includes("ALL")) return true;

    return permitidos.some((permiso) => permisos.includes(permiso));
}

function tieneRolAlguno(rol, permitidos = []) {
    const rolNorm = String(rol || "").trim().toLowerCase();

    return permitidos.some((r) => String(r).trim().toLowerCase() === rolNorm);
}

// True si la ruta actual pertenece a la interfaz (route prefix match).
function rutaPerteneceAInterfaz(pathname, item) {
    if (item.to === "/") return pathname === "/";

    return pathname === item.to || pathname.startsWith(item.to + "/");
}

export function obtenerRutaInicialPorUsuario(user) {
    const permisos = user?.permisos || [];
    const interfaces = user?.interfaces;

    if (permisos.includes("ALL")) {
        return "/";
    }

    // Si tiene interfaces asignadas manualmente,
    // usamos la primera interfaz disponible.
    if (Array.isArray(interfaces)) {
        for (const item of INTERFACES) {
            if (item.alwaysOn) continue;

            if (interfaces.includes(item.key)) {
                return item.to;
            }
        }

        return "/";
    }

    if (permisos.includes("USUARIOS_ADMIN")) {
        return "/";
    }

    if (permisos.includes("CRM_CALIDAD")) {
        return "/";
    }

    // Valuador entra directamente a Autos Usados
    if (permisos.includes("CRM_VALUADOR")) {
        return "/usados";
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

    if (permisos.includes("CRM_ASESOR_PISO")) {
        return "/financieros/documentacion";
    }

    return "/";
}

export default function RequirePermission({ anyOf = [], anyOfRoles = [], submoduloRequerido, children }) {
    const { user, ready } = useAuth();
    const location = useLocation();

    if (ready === false) {
        return null;
    }

    if (!anyOf.length && !anyOfRoles.length && !submoduloRequerido) {
        return children;
    }

    const permisos = user?.permisos || [];
    const interfaces = user?.interfaces;
    const autorizado = tieneAlguno(permisos, anyOf) || tieneRolAlguno(user?.rol, anyOfRoles);
    const pathname = location.pathname.replace(/\/+$/, "") || "/";

    if (permisos.includes("ALL")) return children;

    const interfacesManuales = !submoduloRequerido && Array.isArray(interfaces);
    const interfazPorSubmodulo = interfacesManuales && INTERFACES.find(
        (item) => item.asignacionPorSubmodulo && rutaPerteneceAInterfaz(pathname, item)
    );

    if (interfazPorSubmodulo) {
        const { key, to } = interfazPorSubmodulo;
        if (interfaces.includes(key)) return children;

        const submodulos = submodulosDeInterfaz(key);
        const tieneAsignado = (submodulo) => interfaces.includes(`${key}:${submodulo.key}`);
        if (pathname === to && submodulos.some(tieneAsignado)) return children;

        const submodulo = submodulos
            .filter((item) => rutaPerteneceAInterfaz(pathname, item))
            .sort((a, b) => b.to.length - a.to.length)[0];
        if (submodulo && tieneAsignado(submodulo)) return children;
    } else if (interfacesManuales) {
        const interfazHabilitada = INTERFACES.some(
            (item) =>
                (interfaces.includes(item.key) ||
                    item.interfacesEquivalentes?.some((key) => interfaces.includes(key))) &&
                rutaPerteneceAInterfaz(location.pathname, item)
        );

        if (interfazHabilitada) return children;
    }

    if (submoduloRequerido ? submoduloActivo(user, ...submoduloRequerido) : !interfazPorSubmodulo && autorizado) {
        return children;
    }

    const rutaInicial = obtenerRutaInicialPorUsuario(user);

    if (location.pathname === rutaInicial) {
        return null;
    }

    return (
        <Navigate
            to={rutaInicial}
            replace
            state={{ from: location.pathname }}
        />
    );
}
