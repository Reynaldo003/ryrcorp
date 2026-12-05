// src/lib/apiSalesforce.js
import { buildQuery, http } from "./apiClient";

const BASE_URL = "/salesforce/api";
const authOptions = { retryWithoutAuth: false };

export const apiSalesforceBI = {
  resumen: (filtros = {}) =>
    http(`${BASE_URL}/analitica/resumen/${buildQuery(filtros)}`, authOptions),
  registros: (filtros = {}) =>
    http(`${BASE_URL}/analitica/registros/${buildQuery(filtros)}`, authOptions),
  exploradorGrupos: (filtros = {}) =>
    http(
      `${BASE_URL}/analitica/explorador/grupos/${buildQuery(filtros)}`,
      authOptions,
    ),
  exploradorRegistros: (filtros = {}) =>
    http(
      `${BASE_URL}/analitica/explorador/registros/${buildQuery(filtros)}`,
      authOptions,
    ),
  graficas: (filtros = {}) =>
    http(
      `${BASE_URL}/analitica/explorador/graficas/${buildQuery(filtros)}`,
      authOptions,
    ),
};

function crearFormularioArchivo(tabla, archivo, huella = "") {
  if (!tabla) throw new Error("Selecciona la tabla que deseas actualizar.");
  if (!(archivo instanceof File))
    throw new Error("Selecciona un archivo Excel o CSV válido.");

  const formData = new FormData();
  formData.set("tabla", String(tabla));
  formData.set("archivo", archivo);
  if (huella) formData.set("huella", String(huella));
  return formData;
}

export const apiSalesforce = {
  tablas: () => http(`${BASE_URL}/tablas/`, authOptions),
  historial: (params = {}) =>
    http(`${BASE_URL}/importaciones/${buildQuery(params)}`, authOptions),
  detalleImportacion: (id) =>
    http(`${BASE_URL}/importaciones/${encodeURIComponent(id)}/`, authOptions),
  validar: (tabla, archivo) =>
    http(`${BASE_URL}/importaciones/validar/`, {
      ...authOptions,
      method: "POST",
      body: crearFormularioArchivo(tabla, archivo),
    }),
  importar: (tabla, archivo, huella) => {
    if (!huella) throw new Error("Primero debes validar el archivo.");
    return http(`${BASE_URL}/importaciones/importar/`, {
      ...authOptions,
      method: "POST",
      body: crearFormularioArchivo(tabla, archivo, huella),
    });
  },
  listar: (tabla, params = {}) =>
    http(`${BASE_URL}/${tabla}/${buildQuery(params)}`, authOptions),
  obtener: (tabla, id) =>
    http(`${BASE_URL}/${tabla}/${encodeURIComponent(id)}/`, authOptions),
  crear: (tabla, datos) =>
    http(`${BASE_URL}/${tabla}/`, {
      ...authOptions,
      method: "POST",
      data: datos,
    }),
  actualizar: (tabla, id, datos) =>
    http(`${BASE_URL}/${tabla}/${encodeURIComponent(id)}/`, {
      ...authOptions,
      method: "PATCH",
      data: datos,
    }),
  eliminar: (tabla, id) =>
    http(`${BASE_URL}/${tabla}/${encodeURIComponent(id)}/`, {
      ...authOptions,
      method: "DELETE",
    }),
};
