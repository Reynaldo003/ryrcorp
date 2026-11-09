// API independiente: no altera JD Power Ventas ni Servicio.
import { buildQuery, http } from "./apiClient";

const URL = "/jdpower/api/invitaciones";

export const obtenerInvitacionesJDPower = (filtros = {}, options = {}) =>
  http(`${URL}/${buildQuery(filtros)}`, options);

export const obtenerOpcionesInvitacionesJDPower = (options = {}) =>
  http(`${URL}/opciones/`, options);

export const obtenerResumenInvitacionesJDPower = (filtros = {}, options = {}) =>
  http(`${URL}/resumen/${buildQuery(filtros)}`, options);
