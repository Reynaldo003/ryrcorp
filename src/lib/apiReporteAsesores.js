import { buildQuery, http } from './apiClient';

export const apiReporteAsesores = {
  list: (params = {}) => http(`/digitales/analitica/reporte-asesores/${buildQuery(params)}`, {
    auth: true,
    retryWithoutAuth: false,
  }),
};
