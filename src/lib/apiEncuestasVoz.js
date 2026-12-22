import { API_ROOT, getAccessToken, http } from "./apiClient";

const base = "/api/encuestas/voz/";
const privateRequest = { retryWithoutAuth: false };

export const apiEncuestasVoz = {
  listar: () => http(base, privateRequest),
  detalle: (id) => http(`${base}${id}/`, privateRequest),
  eliminar: (id) => http(`${base}${id}/`, { ...privateRequest, method: "DELETE" }),
  regenerar: (id) => http(`${base}${id}/regenerar-analisis/`, { ...privateRequest, method: "POST" }),
  async audio(id, signal) {
    const token = getAccessToken();
    if (!token) throw new Error("Tu sesión no está disponible. Inicia sesión nuevamente.");

    const respuesta = await fetch(`${API_ROOT.replace(/\/+$/, "")}${base}${id}/audio/`, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    if (!respuesta.ok) {
      throw new Error(respuesta.status === 404
        ? "El audio ya no está disponible."
        : "No se pudo cargar el audio.");
    }
    return respuesta.blob();
  },
};
