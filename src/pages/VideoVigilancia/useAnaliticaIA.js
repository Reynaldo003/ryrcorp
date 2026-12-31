import { useEffect, useRef, useState } from "react";

const API_URL = (
  import.meta.env.VITE_API_URL || "https://crm.grupoautomotrizryr.com"
).replace(/\/+$/, "");

const ENDPOINT = "/api/videovigilancia/ia/sala_ventas/";

const INTERVALO_CONSULTA = 750;
const INTERVALO_REINTENTO = 3000;
const TIEMPO_ESPERA = 10000;
const INTERVALO_MUESTRA = 5000;
const MAXIMO_HISTORIAL = 24 * 60 * 60 * 1000;

function numeroValido(valor) {
  if (typeof valor !== "number" && typeof valor !== "string") return null;
  if (typeof valor === "string" && !valor.trim()) return null;

  const numero = Number(valor);

  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

function normalizarRespuesta(resultado) {
  const personas = numeroValido(resultado?.personas);

  if (personas === null || !Number.isInteger(personas)) {
    throw new Error("El servicio no devolvió un conteo válido de personas.");
  }

  const zonas = Array.isArray(resultado.zonas)
    ? resultado.zonas
        .filter((zona) => zona?.nombre)
        .map((zona) => {
          const cantidad = numeroValido(zona.personas);

          return {
            nombre: String(zona.nombre),
            personas: Number.isInteger(cantidad) ? cantidad : null,
            permanencia_minutos: numeroValido(zona.permanencia_minutos),
          };
        })
    : [];

  return {
    personas,
    zonas,
    imagen: typeof resultado.imagen === "string" ? resultado.imagen : null,
    timestamp: Date.now(),
  };
}

export default function useAnaliticaIA() {
  const [datos, setDatos] = useState(null);
  const [muestras, setMuestras] = useState([]);
  const [estado, setEstado] = useState("conectando");
  const [mensaje, setMensaje] = useState("");
  const [ultimaConexion, setUltimaConexion] = useState(null);
  const [intento, setIntento] = useState(0);

  const ultimaMuestraRef = useRef(0);

  useEffect(() => {
    let activo = true;
    let temporizador;
    let controlador;

    setEstado("conectando");
    setDatos(null);
    setMensaje("");

    async function cargarAnalitica() {
      let intervalo = INTERVALO_CONSULTA;
      let reintentar = true;

      controlador = new AbortController();

      const tiempoLimite = setTimeout(() => controlador.abort(), TIEMPO_ESPERA);

      try {
        const token = sessionStorage.getItem("videovigilancia.access");

        if (!token) {
          reintentar = false;
          setMuestras([]);
          setUltimaConexion(null);
          ultimaMuestraRef.current = 0;
          setEstado("sin_acceso");
          setMensaje(
            "No existe un token de videovigilancia. Inicia sesión y reconecta.",
          );
          return;
        }

        const respuesta = await fetch(`${API_URL}${ENDPOINT}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          credentials: "omit",
          cache: "no-store",
          signal: controlador.signal,
        });

        if (!activo) return;

        if (respuesta.status === 401 || respuesta.status === 403) {
          reintentar = false;
          setDatos(null);
          setMuestras([]);
          setUltimaConexion(null);
          ultimaMuestraRef.current = 0;
          setEstado("sin_acceso");
          setMensaje(
            `Acceso rechazado (HTTP ${respuesta.status}). Verifica tu sesión y permisos.`,
          );
          return;
        }

        if (!respuesta.ok) {
          throw new Error(
            `El servicio respondió con HTTP ${respuesta.status}.`,
          );
        }

        const resultado = normalizarRespuesta(await respuesta.json());

        if (!activo) return;

        setDatos(resultado);
        setEstado("en_vivo");
        setMensaje("");
        setUltimaConexion(resultado.timestamp);

        // Guardamos únicamente métricas agregadas, nunca imágenes.
        if (
          resultado.timestamp - ultimaMuestraRef.current >=
          INTERVALO_MUESTRA
        ) {
          ultimaMuestraRef.current = resultado.timestamp;

          const muestra = {
            timestamp: resultado.timestamp,
            personas: resultado.personas,
            zonas: resultado.zonas,
          };

          setMuestras((anteriores) => [
            ...anteriores.filter(
              (item) =>
                item.timestamp >= resultado.timestamp - MAXIMO_HISTORIAL,
            ),
            muestra,
          ]);
        }
      } catch (error) {
        if (!activo) return;

        setDatos(null);
        setEstado("error");
        setMensaje(
          error.name === "AbortError"
            ? "El servicio tardó demasiado en responder."
            : error.message || "No se pudo consultar el servicio de IA.",
        );

        intervalo = INTERVALO_REINTENTO;
      } finally {
        clearTimeout(tiempoLimite);

        if (activo && reintentar) {
          temporizador = setTimeout(cargarAnalitica, intervalo);
        }
      }
    }

    cargarAnalitica();

    return () => {
      activo = false;
      clearTimeout(temporizador);
      controlador?.abort();
    };
  }, [intento]);

  function reconectar() {
    setIntento((anterior) => anterior + 1);
  }

  return {
    datos,
    muestras,
    estado,
    mensaje,
    ultimaConexion,
    reconectar,
  };
}
