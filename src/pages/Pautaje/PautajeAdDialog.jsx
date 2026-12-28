import { nombreDestino } from "./utilidades";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CalendarDays, ExternalLink, Image as ImageIcon, LockKeyhole, RefreshCw, Settings, Search, X } from "lucide-react";
import { http } from "../../lib/apiClient";

function advertirLinea(texto, filas) {
  const linea = filas?.find(f=>f.titulo==="WhatsApp" && f.estado==="ok")?.mensaje?.match(/(\d{4})\s*$/)?.[1];
  if (!linea) return "";
  const numeros = String(texto || "").match(/(?<![0-9])(?:\+?52[ .-]?(?:1[ .-]?)?)?\(?[2-9]\d{1,2}\)?[ .-]?\d{3,4}[ .-]?\d{4}(?![0-9])/g) || [];
  const otro = numeros.find(n=>[10,12,13].includes(n.replace(/\D/g,"").length) && !n.endsWith(linea));
  return otro ? "El texto menciona un teléfono terminado en "+otro.slice(-4)+" y la línea de WhatsApp del conjunto termina en "+linea+". Verifica que ambos sean intencionales. Se conservará la configuración." : "";
}

function combinarLista(actual, nuevos, campo) {
  const mapa = new Map(actual.map(item => [String(item[campo]), item]));
  for (const item of nuevos) {
    if (item?.[campo]) mapa.set(String(item[campo]), item);
  }
  return Array.from(mapa.values());
}

function errorCarga(error) {
  const mensaje = String(error?.message || "");
  if (/cursor/i.test(mensaje)) return "Meta rechazó la continuación. Pulsa Actualizar lista para volver al inicio sin perder tu selección.";
  return mensaje.slice(0, 260) || "No se pudo continuar. Intenta nuevamente.";
}

const API = "/pautaje/api";

const CREATIVE_MODES = [
  { value: "post", label: "Publicación existente", description: "Utiliza una publicación ya publicada en la página de Facebook." },
  { value: "creative", label: "Creativo existente", description: "Selecciona un creativo de la biblioteca de esta cuenta publicitaria." },
  { value: "image", label: "Crear con imagen", description: "Selecciona una imagen local y prepara el contenido." },
  { value: "video", label: "Crear con video", description: "Selecciona un video local y prepara el contenido." },
];

const CREATIVE_TYPE_LABELS = {
  PHOTO: "Imagen",
  VIDEO: "Video",
  SHARE: "Publicación compartida",
  STATUS: "Publicación de texto",
  PAGE: "Página",
  LINK: "Enlace",
};

function creativeTypeLabel(value) {
  const key = String(value || "").toUpperCase();
  return CREATIVE_TYPE_LABELS[key] || String(value || "Formato no informado").replaceAll("_", " ");
}

const CTA_OPTIONS = [
  ["MESSAGE_PAGE", "Enviar mensaje"],
  ["WHATSAPP_MESSAGE", "Enviar WhatsApp"],
  ["LEARN_MORE", "Más información"],
  ["CONTACT_US", "Contactar"],
  ["NO_BUTTON", "Sin botón"],
];
const DESTINOS = ["UNDEFINED","ON_AD","WHATSAPP","INSTAGRAM_DIRECT","MESSENGER","MESSAGING_INSTAGRAM_DIRECT_WHATSAPP","MESSAGING_INSTAGRAM_DIRECT_MESSENGER","MESSAGING_MESSENGER_WHATSAPP","MESSAGING_INSTAGRAM_DIRECT_MESSENGER_WHATSAPP"];

// Altura independiente del contenido y de la disponibilidad de line-clamp en Tailwind.
const estiloTarjeta = {
  height: 108, minWidth: 0, width: "100%", boxSizing: "border-box",
  display: "flex", alignItems: "center", overflow: "hidden", gap: 10, padding: 10,
};
const estiloMiniatura = {width: 68, height: 68, flexShrink: 0, objectFit: "cover"};
const estiloLinea = {
  display: "block", overflow: "hidden", textOverflow: "ellipsis",
  whiteSpace: "nowrap", fontSize: 12, lineHeight: "16px",
};
function extractoTarjeta(lineas) {
  return {
    display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lineas,
    overflow: "hidden", overflowWrap: "anywhere", whiteSpace: "normal",
    fontSize: 13, lineHeight: "17px", maxHeight: lineas * 17,
  };
}

function paginaDeCreativo(item) {
  if (item?.identidad_conflictiva) return "";
  if (item?.pagina_verificada) return String(item.pagina_verificada);
  const id = String(item?.object_story_id || "");
  return /^\d+_\d+$/.test(id) ? id.split("_")[0] : String(item?.pagina_verificada || "");
}
function correspondePagina(item, pagina, incluirDesconocidos) {
  if (item?.identidad_conflictiva) return false;
  const origen = paginaDeCreativo(item);
  return Boolean(pagina && (origen ? origen === String(pagina) : incluirDesconocidos));
}

function publicacionDelCreativo(item, pagina) {
  if (paginaDeCreativo(item) !== pagina || item?.identidad_conflictiva) return "";
  return [item?.object_story_id, item?.effective_object_story_id].find(id => /^\d+_\d+$/.test(id || "") && id.split("_")[0] === pagina) || "";
}

function creativoIncompatible(item, destino) {
  if (destino === "ON_AD") return item?.formulario?.estado === "no_admitido";
  if (!destino.startsWith("MESSAGING_")) return false;
  if (item?.revision_destinos === "sin_especificacion" || item?.revision_destinos === "distintos") return true;
  const declarados = item?.destinos_declarados || [];
  const esperados = ["WHATSAPP","INSTAGRAM_DIRECT","MESSENGER"].filter(app => destino.includes(app));
  return declarados.length > 0 && (declarados.length !== esperados.length || esperados.some(app => !declarados.includes(app)));
}

function etiquetaFormulario(item) {
  return item?.formulario?.estado === "detectado" ? "Formulario detectado · validar con Meta" :
    item?.formulario?.estado === "no_admitido" ? "Sin formulario reutilizable en este flujo" : "Formulario por comprobar";
}
function prioridadFormulario(item) {
  return item?.formulario?.estado === "detectado" ? 2 : item?.formulario?.estado === "no_admitido" ? 0 : 1;
}

function errorMedio(file, modo) {
  if (!file) return "Selecciona un archivo local.";
  const imagen = modo === "image";
  const limite = imagen ? 30 : 100;
  if (file.size <= 0 || file.size > limite*1024*1024) return `Selecciona un archivo de hasta ${limite} MB que no esté vacío.`;
  if (!(imagen ? /\.(jpe?g|png)$/i : /\.(mp4|mov|m4v)$/i).test(file.name)) return "Formato de archivo no permitido.";
  return "";
}

function fileSizeLabel(bytes) {
  if (!Number.isFinite(Number(bytes))) return "";
  return `${(Number(bytes) / (1024 * 1024)).toFixed(1)} MB`;
}

function fechaPublicacion(value) {
  if (!value) return "Fecha no disponible";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-MX", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(parsed);
}

export default function PautajeAdDialog({
  open,
  account,
  adSet,
  adSets = [],
  ad,
  saving = false,
  onClose,
  onCreado,
  puedeActivar,
  saveError,
}) {
  const [adSetId, setAdSetId] = useState("");
  const [diagnostico, setDiagnostico] = useState(null);
  const turnoConsulta = useRef(0);
  const consultaEnCurso = useRef(null);
  const [step, setStep] = useState(0);
  const [adSetSearch, setAdSetSearch] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState("PAUSED");
  const [creativeMode, setCreativeMode] = useState("post");
  const [selectedPostId, setSelectedPostId] = useState("");
  const [posts, setPosts] = useState([]);
  const [postsCursor, setPostsCursor] = useState("");
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [postsError, setPostsError] = useState("");
  const [postSearch, setPostSearch] = useState("");
  const [creatives, setCreatives] = useState([]);
  const [creativesCursor, setCreativesCursor] = useState("");
  const [loadingCreatives, setLoadingCreatives] = useState(false);
  const [loadingMoreCreatives, setLoadingMoreCreatives] = useState(false);
  const [creativesError, setCreativesError] = useState("");
  const [incluirDesconocidos, setIncluirDesconocidos] = useState(false);
  const [incluirIncompatibles, setIncluirIncompatibles] = useState(false);
  const [creativeSearch, setCreativeSearch] = useState("");
  const [creativeId, setCreativeId] = useState("");
  const preparadoPendiente = useRef(null);
  const publicacionPendiente = useRef(null);
  const [origenPreparado, setOrigenPreparado] = useState(null);
  const [formError, setFormError] = useState("");

  const [identities, setIdentities] = useState({ pages: [], instagram_accounts: [], advertencia_instagram: "", advertencia_paginas: "", fuente_paginas: "" });
  const [loadingIdentities, setLoadingIdentities] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const [pageId, setPageId] = useState("");
  const [vinculo, setVinculo] = useState(null);
  const postVersion = useRef(0);
  const creativeVersion = useRef(0);
  const [instagramActorId, setInstagramActorId] = useState("");

  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [resultadoImagen, setResultadoImagen] = useState(null);
  const cargaImagen = useRef(false);
  const [portadaVideo,setPortadaVideo]=useState(null);
  const [vistaPortada,setVistaPortada]=useState("");
  useEffect(()=>{
    const url=portadaVideo ? URL.createObjectURL(portadaVideo) : "";
    setVistaPortada(url);
    return ()=>{if(url) URL.revokeObjectURL(url);};
  },[portadaVideo]);
  const [resultadoVideo,setResultadoVideo]=useState(null);
  const [primaryText, setPrimaryText] = useState("");
  const [headline, setHeadline] = useState("");
  const [description, setDescription] = useState("");
  const [callToAction, setCallToAction] = useState("MESSAGE_PAGE");
  const [usarPlantilla, setUsarPlantilla] = useState(false);
  const [saludo, setSaludo] = useState("");
  const [preguntas, setPreguntas] = useState(["","",""]);
  const [tipoPlantilla, setTipoPlantilla] = useState("preguntas");
  const [mensajePrellenado, setMensajePrellenado] = useState("");
  const videoLocal = useRef(null);

  const selectedAdSet = useMemo(
    () => adSets.find((item) => String(item.meta_id) === String(adSetId)) || adSet || null,
    [adSets, adSetId, adSet],
  );

  const paginaHeredada = String(selectedAdSet?.objeto_promocionado?.page_id || "");
  const objetivoPadre = selectedAdSet?.campana_objetivo;
  const sinDestino = ["", "UNDEFINED"].includes(String(selectedAdSet?.tipo_destino || ""));
  const esTrafico = sinDestino && objetivoPadre === "OUTCOME_TRAFFIC" && selectedAdSet?.objetivo_optimizacion === "LANDING_PAGE_VIEWS";
  const esAlcance = sinDestino && objetivoPadre === "OUTCOME_AWARENESS" && selectedAdSet?.objetivo_optimizacion === "REACH";
  const destinoHeredado = esTrafico || esAlcance ? "UNDEFINED" : String(selectedAdSet?.tipo_destino || "");
  const esFormulario = destinoHeredado === "ON_AD";
  const soloCreativo = esFormulario || esTrafico || esAlcance;
  const destinoAdmitido = DESTINOS.includes(destinoHeredado) && (destinoHeredado !== "UNDEFINED" || esTrafico || esAlcance);

  const conjuntoDisponible = ["ACTIVE", "PAUSED"].includes(String(selectedAdSet?.estado_configurado || selectedAdSet?.estado || "").toUpperCase());
  const cuentaCoincide = String(selectedAdSet?.cuenta_id) === String(account?.id);
  const selectedPost = useMemo(
    () => posts.find((item) => String(item.promotable_id) === String(selectedPostId)) || null,
    [posts, selectedPostId],
  );
  const selectedCreative = useMemo(
    () => creatives.find((item) => String(item.id) === String(creativeId) && correspondePagina(item,pageId,incluirDesconocidos)) || null,
    [creatives, creativeId, pageId, incluirDesconocidos],
  );
  const adSetsFiltrados = useMemo(() => {
    const needle = adSetSearch.trim().toLocaleLowerCase("es-MX");
    if (!needle) return adSets;
    return adSets.filter((item) => String(item.meta_id) === adSetId || [item.nombre, item.campana_nombre, item.meta_id]
      .some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle)));
  }, [adSets, adSetSearch, adSetId]);
  const postsFiltradas = useMemo(() => {
    const needle = postSearch.trim().toLocaleLowerCase("es-MX");
    if (!needle) return posts;
    return posts.filter((item) => [item.mensaje, item.fecha, item.promotable_id]
      .some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle)));
  }, [posts, postSearch]);
  const creativesFiltrados = useMemo(() => {
    const needle = creativeSearch.trim().toLocaleLowerCase("es-MX");
    const visibles = creatives.filter(item=>correspondePagina(item,pageId,incluirDesconocidos) && (incluirIncompatibles || !creativoIncompatible(item,destinoHeredado)));
    if (!needle) return visibles;
    return visibles.filter((item) => [item.nombre, item.texto, item.titulo, item.object_type, item.id]
      .some((value) => String(value || "").toLocaleLowerCase("es-MX").includes(needle)));
  }, [creatives, creativeSearch, pageId, incluirDesconocidos, incluirIncompatibles, destinoHeredado]);
  useEffect(()=>{
    setIncluirDesconocidos(false);
    setIncluirIncompatibles(false);
    setCreativeId("");
  },[pageId, account?.id, open, adSetId]);
  useEffect(() => {
    if (!open) return;
    setAdSetId(String(adSet?.meta_id || ad?.adset_id || ""));
    setStep(0);
    setAdSetSearch("");
    setName(ad?.nombre || "");
    setStatus(String(ad?.estado || "PAUSED").toUpperCase() === "ACTIVE" ? "ACTIVE" : "PAUSED");
    setCreativeMode(adSet?.tipo_destino === "ON_AD" ? "creative" : "post");
    setSelectedPostId("");
    setPosts([]);
    setPostsCursor("");
    setPostsError("");
    setPostSearch("");
    setCreatives([]);
    setCreativesCursor("");
    setCreativesError("");
    setCreativeSearch("");
    preparadoPendiente.current = null;
    publicacionPendiente.current = null;
    setOrigenPreparado(null);
    setCreativeId("");
    setFormError("");
    setIdentities({ pages: [], instagram_accounts: [], advertencia_instagram: "", advertencia_paginas: "", fuente_paginas: "" });
    setIdentityError("");
    setPageId("");
    setInstagramActorId("");
    setMediaFile(null);
    setPortadaVideo(null);
    setPrimaryText("");
    setHeadline("");
    setDescription("");
    setCallToAction("MESSAGE_PAGE");
    setUsarPlantilla(false); setSaludo(""); setPreguntas(["","",""]); setTipoPlantilla("preguntas"); setMensajePrellenado("");
  }, [open, account?.id, adSet?.meta_id, ad?.meta_id]);
  useEffect(() => {
    if (open && soloCreativo) setCreativeMode("creative");
    else if (open && !["WHATSAPP","MESSAGING_INSTAGRAM_DIRECT_WHATSAPP"].includes(destinoHeredado) && ["image","video"].includes(creativeMode)) setCreativeMode("post");
  }, [open, soloCreativo, adSetId, destinoHeredado, creativeMode]);

  useEffect(() => {
    if ((!open) || !account?.id) {
      setLoadingIdentities(false);
      return undefined;
    }
    let active = true;
    setLoadingIdentities(true);
    setIdentityError("");
    http(`${API}/cuentas/${account.id}/identidades/`)
      .then((result) => {
        if (!active) return;
        const pages = Array.isArray(result?.pages) ? result.pages : [];
        const instagramAccounts = Array.isArray(result?.instagram_accounts) ? result.instagram_accounts : [];
        setIdentities({
          pages,
          instagram_accounts: instagramAccounts,
          advertencia_instagram: result?.advertencia_instagram || "",
          advertencia_paginas: result?.advertencia_paginas || "",
          fuente_paginas: result?.fuente_paginas || "",
        });


      })
      .catch((error) => {
        if (active) setIdentityError(error?.message || "No fue posible consultar las páginas de esta cuenta.");
      })
      .finally(() => {
        if (active) setLoadingIdentities(false);
      });
    return () => {
      active = false;
    };
  }, [open, account?.id]);

  const clavePagina = JSON.stringify([account?.id, pageId]);
  const requiereVinculo = creativeMode === "image" || creativeMode === "video";
  const paginaElegida = identities.pages.find(p => String(p.id) === paginaHeredada);
  useEffect(() => {
    if ((!open)) return;
    if (esTrafico) setPageId("");
    else setPageId(paginaElegida ? paginaHeredada : "");
    setSelectedPostId("");
    setCallToAction(requiereVinculo && destinoHeredado.includes("WHATSAPP") ? "WHATSAPP_MESSAGE" : "MESSAGE_PAGE");
  }, [open,false,paginaHeredada,adSetId,Boolean(paginaElegida),destinoHeredado,requiereVinculo,esTrafico]);
  const identidad = vinculo?.clave === clavePagina ? vinculo : null;
  const opcionesIG = identidad?.opciones || [];

  useEffect(() => {
    setInstagramActorId("");
    setVinculo(null);
    if ((!open) || !account?.id || !pageId || loadingIdentities) return;
    let vigente = true;
    const guardar = (mensaje, opciones = []) => {
      if (vigente) setVinculo({ clave: clavePagina, mensaje, opciones });
    };
    http(`${API}/cuentas/${account.id}/identidades/?page_id=${encodeURIComponent(pageId)}`)
      .then((data) => {
        const mensajes = {
          sin_identidades: "La cuenta publicitaria no devolvió identidades de Instagram.",
          sin_vinculo_visible: "Meta no mostró una cuenta profesional vinculada a esta página.",
          fuera_de_cuenta: "El Instagram de esta página no aparece en la cuenta publicitaria.",
        };
        const lista = data?.instagram_accounts;
        if (String(data?.page_id) === String(pageId) && data?.estado_vinculo === "coincide" &&
            Array.isArray(lista) && lista.length === 1 && lista[0]?.id) {
          guardar("Instagram vinculado y visible. El permiso efectivo de publicación sigue pendiente.", lista);
        } else {
          guardar((String(data?.page_id) === String(pageId) && data?.detalle_instagram) || mensajes[data?.estado_vinculo] || "No se pudo confirmar la vinculación de Instagram.");
        }
      })
      .catch(() => guardar("No se pudo consultar el vínculo de Instagram. La identidad de publicación sigue pendiente."));
    return () => { vigente = false; };
  }, [open, account?.id, pageId, clavePagina, loadingIdentities]);

  useEffect(() => {
    postVersion.current += 1;
    setLoadingMorePosts(false);
    if ((!open) || creativeMode !== "post" || !account?.id || !pageId) {
      setPosts([]);
      setPostsCursor("");
      setSelectedPostId("");
      setPostsError("");
      setLoadingPosts(false);
      return undefined;
    }
    let active = true;
    setLoadingPosts(true);
    setPosts([]);
    setPostsCursor("");
    setSelectedPostId("");
    setPostsError("");
    http(`${API}/cuentas/${account.id}/publicaciones/?page_id=${encodeURIComponent(pageId)}`)
      .then((result) => {
        if (!active) return;
        const filas = Array.isArray(result?.publicaciones) ? result.publicaciones : [];
        const candidato = publicacionPendiente.current;
        publicacionPendiente.current = null;
        if (candidato && candidato.pagina === pageId && candidato.cuenta === String(account.id)) {
          setPosts(filas.some(x => String(x.promotable_id) === candidato.promotable_id) ? filas : [candidato, ...filas]);
          setSelectedPostId(candidato.promotable_id);
        } else setPosts(filas);
        setPostsCursor(result?.next_cursor || "");
      })
      .catch((error) => {
        if (active) setPostsError(errorCarga(error) || "No fue posible consultar las publicaciones promocionables de esta página.");
      })
      .finally(() => {
        if (active) setLoadingPosts(false);
      });
    return () => { active = false; };
  }, [open, creativeMode, account?.id, pageId]);

  useEffect(() => {
    creativeVersion.current += 1;
    setLoadingMoreCreatives(false);
    if ((!open) || creativeMode !== "creative" || !account?.id) {
      setCreatives([]);
      setCreativesCursor("");
      setCreativesError("");
      setLoadingCreatives(false);
      return undefined;
    }
    let active = true;
    setLoadingCreatives(true);
    setCreatives([]);
    setCreativesCursor("");
    setCreativeId("");
    setCreativesError("");
    const preparado = preparadoPendiente.current;
    preparadoPendiente.current = null;
    const carga = preparado && preparado.cuenta === String(account.id) &&
      preparado.conjunto === adSetId && preparado.pagina === pageId
      ? http(`${API}/cuentas/${account.id}/conjuntos/${encodeURIComponent(adSetId)}/revisar-creativo/`, {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({consultar_creativo:preparado.id}),
        }).then(r => {
          if (r?.modo !== "consulta_id" || r.cuenta !== String(account.id) ||
              r.conjunto !== adSetId || r.pagina !== pageId ||
              r.creativo?.id !== preparado.id || paginaDeCreativo(r.creativo) !== pageId)
            throw new Error(r?.error || "No se confirmó el creativo preparado. Busca por ID para volver a consultar.");
          return {creativos:[r.creativo], seleccionado:preparado.id};
        })
      : http(`${API}/cuentas/${account.id}/creativos/${esFormulario ? "?perfil=formulario" : ""}`);
    carga.then((result) => {
        if (!active) return;
        setCreatives(Array.isArray(result?.creativos) ? result.creativos : []);
        setCreativesCursor(result?.next_cursor || "");
        if (result.seleccionado) { setCreativeId(result.seleccionado); setStep(2); }
      })
      .catch((error) => {
        if (active) setCreativesError(errorCarga(error) || "No fue posible consultar la biblioteca de creativos de Meta.");
      })
      .finally(() => {
        if (active) setLoadingCreatives(false);
      });
    return () => { active = false; };
  }, [open, creativeMode, account?.id, adSetId, pageId, esFormulario]);

  useEffect(() => {
    if (!mediaFile) {
      setMediaPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(mediaFile);
    setMediaPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaFile]);

  const consultaId = useRef(0);
  const [busquedaId, setBusquedaId] = useState(null);
  const idBuscado = creativeSearch.trim();
  const esId = /^[0-9]{1,40}$/.test(idBuscado);
  useEffect(() => {
    setBusquedaId(null);
    return () => { consultaId.current += 1; };
  }, [open, account?.id, adSetId, pageId, creativeMode, creativeSearch, incluirDesconocidos]);

  async function buscarPorId() {
    if (!esId || !pageId || !account?.id || !adSetId || busquedaId?.cargando) return;
    const turno = ++consultaId.current;
    setBusquedaId({cargando:true});
    setCreativeId("");
    setFormError("");
    setDiagnostico(null);
    try {
      const r = await http(`${API}/cuentas/${account.id}/conjuntos/${encodeURIComponent(adSetId)}/revisar-creativo/`, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({consultar_creativo:idBuscado}),
      });
      if (turno !== consultaId.current) return;
      if (r?.modo !== "consulta_id" || r.cuenta !== String(account.id) || r.conjunto !== String(adSetId)) throw new Error();
      if (typeof r.error === "string") {
        setBusquedaId({error:r.error});
        return;
      }
      const item = r.creativo;
      if (item?.id !== idBuscado || r.pagina !== pageId || paginaDeCreativo(item) !== pageId) throw new Error();
      setCreatives(actual => [item, ...actual.filter(x => String(x.id) !== idBuscado)]);
      if (creativoIncompatible(item,destinoHeredado)) setIncluirIncompatibles(true);
      setCreativeId(idBuscado);
      setBusquedaId({ok:true});
    } catch {
      if (turno === consultaId.current) setBusquedaId({error:"No se confirmó el creativo. Verifica la conexión y la versión del servidor."});
    }
  }

  const borrador = {
    nombre:name.trim(), modo:creativeMode, pagina:pageId,
    publicacion:creativeMode==="post" ? selectedPostId : "",
    creativo:creativeMode==="creative" ? creativeId : "",
    instagram:requiereVinculo ? instagramActorId : "",
    destino:destinoHeredado, estado:status,
    medio:requiereVinculo && mediaFile ? {nombre:mediaFile.name,bytes:mediaFile.size} : null,
    contenido:requiereVinculo ? {texto:primaryText.trim(),titulo:headline.trim(),descripcion:description.trim(),cta:callToAction} : null,
    plantilla:requiereVinculo && usarPlantilla ? {
      saludo:saludo.trim(),
      ...(tipoPlantilla==="prellenado" ? {mensaje_prellenado:mensajePrellenado.trim()} : {preguntas:preguntas.map(x=>x.trim()).filter(Boolean)})
    } : null,
  };
  const confirmacion = useRef(null);
  const [operacion, setOperacion] = useState(null);
  const enviando = useRef(false);
  const claveConsulta = JSON.stringify([account?.id, adSetId, borrador]);
  useEffect(() => {
    turnoConsulta.current += 1;
    consultaEnCurso.current = null;
    setDiagnostico(null);
    confirmacion.current?.close();
    setOperacion(null);

    setResultadoImagen(null);
    setResultadoVideo(null);

  }, [open, claveConsulta, mediaFile]);
  const page = identities.pages.find(p => String(p.id) === pageId);
  const informe = diagnostico?.clave === claveConsulta ? diagnostico : null;
  const plantillaHeredada = creativeMode==="creative" ? (informe?.plantillaInfo || selectedCreative?.plantilla_info) : null;
  const admiteMultimedia = ["WHATSAPP","MESSAGING_INSTAGRAM_DIRECT_WHATSAPP"].includes(destinoHeredado);
  const admitePlantilla = admiteMultimedia && callToAction==="WHATSAPP_MESSAGE";
  const plantillaCompleta = !usarPlantilla || (admitePlantilla && Boolean(saludo.trim()) &&
    (tipoPlantilla==="prellenado" ? Boolean(mensajePrellenado.trim()) : preguntas.some(q=>q.trim())));
  const errorBorrador = () => {
    if (!name.trim() || !selectedAdSet?.meta_id || !adSetId || !cuentaCoincide) return "Escribe el nombre y selecciona un conjunto de esta cuenta.";
    if (!conjuntoDisponible) return "Elige un conjunto activo o pausado.";
    if (!destinoAdmitido) return "El destino no está admitido.";
    if (soloCreativo && creativeMode !== "creative") return "Selecciona un creativo existente compatible.";
    if (!page || (!esTrafico && pageId !== paginaHeredada) || loadingIdentities) return "No se confirmó la página heredada. Sincroniza el conjunto y revisa las identidades.";
    if (creativeMode === "post" && (!selectedPost || loadingPosts)) return "Selecciona una publicación de la página heredada.";
    if (creativeMode === "creative" && (!selectedCreative || loadingCreatives)) return "Selecciona un creativo de esta cuenta.";
    if (creativeMode === "creative" && creativoIncompatible(selectedCreative, destinoHeredado)) return esFormulario ? "Selecciona un creativo con un formulario de enlace reutilizable." : "Este creativo no confirma todos los destinos. Elige una publicación o un creativo compatible.";
    if (creativeMode === "creative" && paginaDeCreativo(selectedCreative) && paginaDeCreativo(selectedCreative)!==pageId) return "El creativo corresponde a una página diferente.";
    if (requiereVinculo) {
      if (errorMedio(mediaFile,creativeMode)) return errorMedio(mediaFile,creativeMode);
      if (creativeMode==="video" && errorMedio(portadaVideo,"image")) return "Selecciona una portada JPG o PNG válida para el video.";
      if (!admiteMultimedia) return "La imagen o el video nuevo requieren WhatsApp o Instagram Direct + WhatsApp en esta versión.";
      if (!headline.trim() || callToAction!=="WHATSAPP_MESSAGE") return "Escribe un título y selecciona Enviar WhatsApp para preparar el archivo.";
      if (!primaryText.trim()) return "Escribe el texto principal.";
      if (instagramActorId && !opcionesIG.some(x=>String(x.id)===instagramActorId)) return "Confirma de nuevo Instagram.";
      if (callToAction==="WHATSAPP_MESSAGE" && !destinoHeredado.includes("WHATSAPP")) return "El destino no incluye WhatsApp.";
      if (!plantillaCompleta) return "Completa el saludo y las preguntas sugeridas o el mensaje prellenado. Comprueba el destino WhatsApp.";
    }
    return "";
  };
  const revisarMeta = async () => {
    const error = errorBorrador();
    if (error) { setFormError(error); return; }
    if (informe?.cargando || consultaEnCurso.current?.clave === claveConsulta) return;
    const turno = ++turnoConsulta.current;
    consultaEnCurso.current = {clave:claveConsulta, turno};
    const clave = claveConsulta;
    setFormError("");
    setDiagnostico({clave,cargando:true});
    try {
      const result = await http(`${API}/cuentas/${account.id}/conjuntos/${encodeURIComponent(adSetId)}/revisar-creativo/`,{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({borrador,validar:true}),
      });
      if (turno !== turnoConsulta.current) return;
      if (result?.modo!=="validate_only" || String(result?.cuenta)!==String(account.id) || result?.conjunto!==adSetId ||
          !Array.isArray(result?.comprobaciones) || !result.comprobaciones.length ||
          !result.comprobaciones.every(x=>["ok","aviso","error"].includes(x?.estado)&&typeof x.titulo==="string"&&typeof x.mensaje==="string")) throw new Error();
      setDiagnostico({clave,filas:result.comprobaciones,validar:true,ticket:result.ticket,bloqueo:result.bloqueo,plantillaInfo:result.plantilla_info});
    } catch {
      if (turno===turnoConsulta.current) setDiagnostico({clave,error:"No se completó la consulta. Revisa la instalación o los permisos y vuelve a intentar."});
    } finally { if (consultaEnCurso.current?.turno===turno) consultaEnCurso.current=null; }
  };
  const go = next => {
    setFormError("");
    if (next>0 && (!name.trim() || !adSetId || !cuentaCoincide || !conjuntoDisponible || !destinoAdmitido)) {
      setStep(0);setFormError("Escribe un nombre y selecciona un conjunto compatible activo o pausado de esta cuenta.");return;
    }
    if (next===2) {
      const error=errorBorrador();
      if (error) {setStep(1);setFormError(error);return;}
    }
    setStep(next);
    // Entrar explícitamente en Revisión autoriza preparar los activos,
    // no crear el anuncio. No disparar escrituras desde un efecto de React.
    if (next===2 && step!==2 && !cargaImagen.current) {
      if (creativeMode==="image" && !resultadoImagen) prepararImagenMeta();
      if (creativeMode==="video" && !resultadoVideo) operarVideo("preparar_video");
    }
  };

  const continuarLista = async (publicaciones, reiniciar = false) => {
    const cursor = publicaciones ? postsCursor : creativesCursor;
    const ocupado = publicaciones ? loadingPosts || loadingMorePosts : loadingCreatives || loadingMoreCreatives;
    if (ocupado || !account?.id || (!reiniciar && !cursor) || (publicaciones && !pageId)) return;
    const ref = publicaciones ? postVersion : creativeVersion;
    const version = ++ref.current;
    const setBusy = publicaciones ? setLoadingMorePosts : setLoadingMoreCreatives;
    const setError = publicaciones ? setPostsError : setCreativesError;
    const setItems = publicaciones ? setPosts : setCreatives;
    const setCursor = publicaciones ? setPostsCursor : setCreativesCursor;
    const recurso = publicaciones ? "publicaciones" : "creativos";
    const params = new URLSearchParams();
    if (publicaciones) params.set("page_id", pageId);
    else if (esFormulario) params.set("perfil", "formulario");
    if (!reiniciar) params.set("after", cursor);
    setBusy(true);
    setError("");
    try {
      const result = await http(`${API}/cuentas/${account.id}/${recurso}/?${params.toString()}`);
      if (ref.current !== version) return;
      if (!Array.isArray(result?.[recurso])) throw new Error("Respuesta incompleta. Vuelve a intentar la carga.");
      setItems(actual => combinarLista(reiniciar ? [] : actual, result[recurso], publicaciones ? "promotable_id" : "id"));
      if (reiniciar && !publicaciones) setCreativeId("");
      const next = result.next_cursor || "";
      if (!reiniciar && next && next === cursor) {
        setCursor("");
        setError("Meta devolvió la misma página. Actualiza la lista para continuar.");
      } else {
        setCursor(next);
      }
    } catch (error) {
      if (ref.current === version) setError(errorCarga(error));
    } finally {
      if (ref.current === version) setBusy(false);
    }
  };

  const probarPublicacionOriginal = item => {
    const id = publicacionDelCreativo(item, pageId);
    if (!id) return;
    cambiarModoCreativo("post");
    publicacionPendiente.current = {promotable_id:id, pagina:pageId, cuenta:String(account.id), mensaje:item.texto || "Referencia de publicación por confirmar", imagen_url:item.thumbnail_url || "", elegible:null, por_confirmar:true};
    setPostSearch("");
  };
  const cambiarModoCreativo = (value) => {
    setOrigenPreparado(null);
    publicacionPendiente.current = null;
    if(["image","video"].includes(value) && destinoHeredado.includes("WHATSAPP")) setCallToAction("WHATSAPP_MESSAGE");
    setCreativeMode(value);
    setPortadaVideo(null);
    setMediaFile(null);
    setMediaPreview("");
    setFormError("");
  };

  function capturarPortada() {
    try {
      const video=videoLocal.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) throw Error();
      const canvas=document.createElement("canvas");
      const escala=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
      canvas.width=Math.max(1,Math.round(video.videoWidth*escala));
      canvas.height=Math.max(1,Math.round(video.videoHeight*escala));
      canvas.getContext("2d").drawImage(video,0,0,canvas.width,canvas.height);
      const encoded=canvas.toDataURL("image/jpeg",0.9).split(",")[1];
      if (!encoded) throw Error();
      const bytes=Uint8Array.from(atob(encoded), x=>x.charCodeAt(0));
      const file=new File([bytes],"portada-video.jpg",{type:"image/jpeg"});
      const error=errorMedio(file,"image");
      if (error) throw Error(error);
      setPortadaVideo(file);
      setResultadoVideo(null);

      setFormError("");
    } catch {
      setFormError("No se pudo obtener el fotograma. Reproduce o pausa el video y vuelve a intentar; también puedes elegir una imagen.");
    }
  }

  const seleccionarArchivo = (event) => {
    const file = event.target.files?.[0] || null;
    const error = file ? errorMedio(file,creativeMode) : "";
    if (error) {
      event.target.value = "";
      setFormError(error);
      setMediaFile(null);
      setPortadaVideo(null);
      return;
    }
    setPortadaVideo(null);
    setMediaFile(file);
    setFormError("");
  };

  const admiteImagen = creativeMode==="image" && admiteMultimedia;
  const listaImagen = admiteImagen && Boolean(headline.trim()) && plantillaCompleta && callToAction==="WHATSAPP_MESSAGE";
  async function prepararImagenMeta() {
    if (!listaImagen || cargaImagen.current || resultadoImagen || errorBorrador()) return;
    cargaImagen.current=true;
    setUploadingMedia(true);
    setFormError("");

    try {
      const form=new FormData();
      form.append("preparar_imagen","true");
      form.append("borrador",JSON.stringify(borrador));
      form.append("archivo",mediaFile);
      const r=await http(`${API}/cuentas/${account.id}/conjuntos/${encodeURIComponent(adSetId)}/revisar-creativo/`,{method:"POST",retryWithoutAuth:false,body:form});
      if (r?.modo!=="preparar_imagen" || r.cuenta!==String(account.id) || r.conjunto!==String(adSetId) ||
          !["bloqueado","preparado","incierto"].includes(r.estado) ||
          (r.estado==="preparado" && !/^\d+$/.test(r.creativo_id))) throw new Error();
      setResultadoImagen(r);
      if (r.estado==="preparado") usarCreativoPreparado(r.creativo_id);
    } catch {
      setResultadoImagen({estado:"incierto",mensaje:"No se recibió confirmación. Revisa la biblioteca de creativos antes de repetir. No se solicitó crear el anuncio."});
    } finally {
      cargaImagen.current=false;
      setUploadingMedia(false);
    }
  }
  const admiteVideo = creativeMode==="video" && admiteMultimedia;
  const listaVideo = admiteVideo && Boolean(headline.trim()) && plantillaCompleta && callToAction==="WHATSAPP_MESSAGE";
  async function operarVideo(accion) {
    if (!listaVideo || errorBorrador() || cargaImagen.current) return;
    if (accion==="preparar_video" && (!portadaVideo || !mediaFile || resultadoVideo)) return;
    if (accion==="finalizar_video" && resultadoVideo?.estado!=="listo") return;
    cargaImagen.current=true;
    setUploadingMedia(true);

    setFormError("");
    let reciboSeguro=resultadoVideo?.recibo || "";
    try {
      let opt={method:"POST",retryWithoutAuth:false,headers:{"Content-Type":"application/json"},body:JSON.stringify({[accion]:true,borrador,recibo:resultadoVideo?.recibo || ""})};
      if(accion==="preparar_video") {
        const form=new FormData();
        form.append(accion,"true");form.append("borrador",JSON.stringify(borrador));
        form.append("archivo",mediaFile);form.append("portada",portadaVideo);
        opt={method:"POST",retryWithoutAuth:false,body:form};
      }
      const url=`${API}/cuentas/${account.id}/conjuntos/${encodeURIComponent(adSetId)}/revisar-creativo/`;
      const comprobar=(r, modo)=>{
        if (r?.modo!==modo || r.cuenta!==String(account.id) || r.conjunto!==String(adSetId) ||
          !["bloqueado","sin_reserva","incierto","procesando","listo","preparado"].includes(r.estado) ||
          (r.estado==="preparado" && !/^\d+$/.test(r.creativo_id))) throw new Error();
        return r;
      };
      let r=comprobar(await http(url,opt),accion);
      reciboSeguro=r.recibo || reciboSeguro;
      setResultadoVideo(r);
      // Espera acotada. Nunca volver a subir el video durante el procesamiento.
      if (accion==="preparar_video" || (accion==="consultar_video" && resultadoVideo?.estado==="procesando")) {
        for (let i=0; i<12 && r.estado==="procesando" && /^[a-f0-9]{64}$/.test(r.recibo || ""); i++) {
          await new Promise(resolve=>setTimeout(resolve,5000));
          r=comprobar(await http(url,{method:"POST",retryWithoutAuth:false,headers:{"Content-Type":"application/json"},
            body:JSON.stringify({consultar_video:true,borrador,recibo:r.recibo})}),"consultar_video");
          reciboSeguro=r.recibo || reciboSeguro;
          setResultadoVideo(r);
        }
      }
      // La preparación autorizada incluye finalizar el creativo, pero nunca crear el anuncio.
      // Si Meta sigue procesando, se espera una petición explícita de continuar.
      if ((accion==="preparar_video" || (accion==="consultar_video" && resultadoVideo?.estado==="procesando")) && r.estado==="listo" && /^[a-f0-9]{64}$/.test(r.recibo || "")) {
        r=comprobar(await http(url,{method:"POST",retryWithoutAuth:false,headers:{"Content-Type":"application/json"},
          body:JSON.stringify({finalizar_video:true,borrador,recibo:r.recibo})}),"finalizar_video");
        setResultadoVideo(r);
      }
      if (r.estado==="preparado") usarCreativoPreparado(r.creativo_id);
    } catch {
      setResultadoVideo({estado:"incierto",recibo:reciboSeguro,mensaje:"Sin confirmación. Consulta el estado antes de repetir. No se solicitó crear el anuncio."});
    } finally {
      cargaImagen.current=false;setUploadingMedia(false);
    }
  }

  const usarCreativoPreparado = id => {
    preparadoPendiente.current = {id:String(id), cuenta:String(account.id), conjunto:adSetId, pagina:pageId};
    setOrigenPreparado({id:String(id), modo:creativeMode, archivo:mediaFile?.name, portada:portadaVideo?.name, cuenta:String(account.id), conjunto:adSetId, pagina:pageId});
    setCreativeSearch(String(id));
    setCreativeMode("creative");
    setStep(1);
  };
  const origenConfirmado = origenPreparado && origenPreparado.id===creativeId && origenPreparado.cuenta===String(account?.id) && origenPreparado.conjunto===adSetId && origenPreparado.pagina===pageId ? origenPreparado : null;
  const avisoLinea = creativeMode==="creative" ? advertirLinea(selectedCreative?.texto,informe?.filas) : "";
  const requiereValidacion = open && step===2 && ["creative","post"].includes(creativeMode);
  const errorRevision = requiereValidacion ? errorBorrador() : "";
  const listoRevision = Boolean(requiereValidacion && !errorRevision && !uploadingMedia && !operacion);
  const progresoVideo = resultadoVideo?.estado==="procesando" && Number.isInteger(resultadoVideo.progreso)
    && resultadoVideo.progreso>0 && resultadoVideo.progreso<100 ? resultadoVideo.progreso : null;
  const validandoVideo = origenConfirmado?.modo==="video" && listoRevision && (!informe || informe.cargando);
  const preparandoVideo = (step===2 && creativeMode==="video" && (uploadingMedia || resultadoVideo?.estado==="procesando")) || validandoVideo;
  const actividadVideo = uploadingMedia || validandoVideo;
  const faseVideo = validandoVideo ? "Validando anuncio en Meta" : resultadoVideo?.estado==="procesando" ? "Meta está procesando el video"
    : resultadoVideo?.estado==="listo" ? "Preparando creativo en Meta" : "Cargando video y portada";

  useEffect(() => {
    // También se alcanza la revisión al preparar un creativo; no solo mediante el botón Continuar.
    // Un único intento automático por borrador: los errores requieren un reintento explícito.
    if (!listoRevision || informe) return;
    const inicio = setTimeout(() => { revisarMeta(); }, 0);
    return () => clearTimeout(inicio);
  }, [listoRevision, claveConsulta, informe]);
  const permitido = listoRevision && informe?.validar &&
    typeof informe.ticket==="string" && Boolean(informe.ticket) && !informe.filas.some(f=>f.estado==="error");
  const ocupado = operacion?.estado==="enviando";
  async function confirmarCreacion() {
    if (!permitido || enviando.current || errorBorrador()) return;
    if (!confirmacion.current?.open) return;
    confirmacion.current.close();
    enviando.current = true;
    setOperacion({estado:"enviando",mensaje:"Revalidando y creando anuncio…"});
    let respuesta;
    try {
      const r = await http(`${API}/cuentas/${account.id}/conjuntos/${encodeURIComponent(adSetId)}/revisar-creativo/`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        retryWithoutAuth:false,body:JSON.stringify({crear_pausado:true,borrador,ticket:informe.ticket}),
      });
      if (r?.modo!=="crear_pausado" || r.cuenta!==String(account.id) || r.conjunto!==String(adSetId) ||
          !["confirmado","bloqueado","incierto"].includes(r.estado) ||
          (r.estado==="confirmado" && !/^[0-9]+$/.test(r.meta_id))) throw new Error();
      respuesta=r;
    } catch {
      respuesta={estado:"incierto",mensaje:"No se recibió confirmación. No reenvíes. Comprueba Ads Manager y sincroniza el CRM."};
    } finally {
      enviando.current=false;
    }
    setOperacion(respuesta);
    if (respuesta.estado==="confirmado") onCreado?.({...respuesta, estadoConfigurado:status, nombre: name.trim()});
  }

  const submit = event => {
    event.preventDefault();
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-1 sm:p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pautaje-ad-dialog-title"
        className="flex h-[96dvh] max-h-[960px] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 bg-[#131E5C] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold uppercase tracking-wider text-indigo-200">Anuncio　/　{account?.nombre || account?.alias}　/　{account?.moneda || "MXN"}</p>
            <h2 id="pautaje-ad-dialog-title" className="mt-1 text-xl font-bold text-white">{("Crear anuncio")}</h2>
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-1 font-semibold">{("Borrador de anuncio")}</span>
              <span className="truncate">{selectedAdSet ? [selectedAdSet.campana_nombre, selectedAdSet.nombre].filter(Boolean).join(" · ") : "Sin conjunto seleccionado"}</span>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" disabled={saving || uploadingMedia || ocupado} className="rounded-full border border-white/30 bg-white/10 p-2 hover:bg-white/20"><X size={16}/></button>
        </header>
        {(<nav aria-label="Preparar anuncio" className="grid grid-cols-3 gap-1 border-b border-slate-200 bg-white px-2">
          {["General","Creativo","Revisión"].map((label,i) => <button type="button" key={label} onClick={() => go(i)} disabled={saving || uploadingMedia || Boolean(operacion)}
            aria-current={step === i ? "step" : undefined}
            className={`border-b-2 py-3 text-xs font-semibold sm:text-sm ${step === i ? "border-[#131E5C] bg-blue-50 text-[#131E5C]" : "border-transparent text-slate-600 hover:bg-slate-50"}`}>{i+1}. {label}</button>)}
        </nav>)}
        {preparandoVideo && <div className="shrink-0 border-b border-blue-100 bg-blue-50 px-5 py-3 text-sm text-[#131E5C] flex flex-wrap items-center gap-4" role="status" aria-live="polite">
          <div aria-hidden="true" className="relative h-11 w-14 shrink-0">
            <Settings size={34} strokeWidth={1.8} className={"absolute left-0 top-0 "+(actividadVideo?"motion-safe:animate-spin":"") } style={{animationDuration:"3s"}}/>
            <Settings size={23} strokeWidth={1.8} className={"absolute bottom-0 right-0 text-[#526999] "+(actividadVideo?"motion-safe:animate-spin":"")} style={{animationDuration:"2s",animationDirection:"reverse"}}/>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{faseVideo}{actividadVideo?"…":""}</span>
              {!validandoVideo && progresoVideo!==null && <span className="tabular-nums rounded-full bg-white px-2 py-0.5 text-xs">{progresoVideo}%</span>}
            </div>
            <p className="mt-1 text-xs text-slate-600">{actividadVideo?"Puedes consultar el resumen. El anuncio aún no se crea.":"La carga ya está registrada. Continúa sin volver a subir el archivo."}</p>
          </div>
          {!actividadVideo && <button type="button" onClick={()=>operarVideo("consultar_video")} className="shrink-0 rounded-lg border border-[#131E5C] bg-white px-3 py-1.5 text-xs font-semibold">Continuar preparación</button>}
        </div>}
        <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-3 sm:p-5"
            ref={node => { if (node && node.dataset.view !== String(step)) { node.scrollTop = 0; node.dataset.view = String(step); } }}>
          <div inert={Boolean(uploadingMedia || ocupado)}>
          <div data-step="0" hidden={step !== 0}>
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div>
            <label htmlFor="pautaje-ad-name" className="mb-1.5 block text-sm font-semibold text-slate-700">Nombre del anuncio</label>
            <input
              id="pautaje-ad-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={500}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-[#131E5C] focus:ring-2 focus:ring-[#131E5C]/10"
              placeholder="Ej. Jetta Comfortline - Video vertical"
            />
          </div>

          <label className="block text-sm font-semibold text-slate-700">Estado inicial
                <select value={status} onChange={e=>setStatus(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
                  <option value="PAUSED">Pausado</option><option value="ACTIVE" disabled={!puedeActivar}>Activo</option>
                </select>
                {status === "ACTIVE" && <span className="mt-2 block rounded-lg bg-amber-50 p-2 text-xs font-normal text-amber-900">Puede iniciar entrega y generar gasto cuando todos los niveles estén activos y Meta lo apruebe. No se activarán otros niveles.</span>}
              </label>
          {(<div>
                <label htmlFor="pautaje-ad-adset" className="mb-1.5 block text-sm font-semibold text-slate-700">Conjunto de anuncios</label>
                {adSet ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <p className="text-sm font-semibold text-slate-800">{adSet.nombre}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={adSetSearch}
                        onChange={(event) => setAdSetSearch(event.target.value)}
                        placeholder="Buscar conjunto o campaña..."
                        className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]"
                      />
                    </div>
                    <select
                      id="pautaje-ad-adset"
                      value={adSetId}
                      onChange={(event) => { setAdSetId(event.target.value); setSelectedPostId(""); }}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#131E5C] focus:ring-2 focus:ring-[#131E5C]/10"
                    >
                      <option value="">Selecciona un conjunto ({adSetsFiltrados.length} resultados)</option>
                      {adSetsFiltrados.map((item) => (
                        <option key={item.meta_id} value={item.meta_id}>{item.nombre} · {item.campana_nombre || "Campaña"}</option>
                      ))}
                    </select>
                    {adSetsFiltrados.length === 0 && <p className="text-xs text-amber-700">No hay conjuntos que coincidan con la búsqueda.</p>}
                  </div>
                )}
              </div>)}
            {(selectedAdSet) && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
              <dl className="grid grid-cols-2 gap-2">
                <dt className="text-slate-500">Destino heredado</dt><dd>{esTrafico ? "Sitio web" : esAlcance ? "Alcance" : nombreDestino(destinoHeredado)||"Sin confirmar"}</dd>
                <dt className="text-slate-500">Estado del conjunto</dt><dd>{conjuntoDisponible ? (String(selectedAdSet?.estado_configurado || selectedAdSet?.estado).toUpperCase() === "ACTIVE" ? "Activo" : "Pausado") : "No disponible"}</dd>
                <dt className="text-slate-500">{esTrafico ? "Página del anuncio" : "Página heredada"}</dt><dd>{esTrafico ? <select aria-label="Página del anuncio" value={pageId} onChange={e=>setPageId(e.target.value)} className="w-full rounded-lg border p-2"><option value="">Selecciona página</option>{identities.pages.map(p=><option key={p.id} value={String(p.id)}>{p.name}</option>)}</select> : paginaElegida?.name||"Pendiente de confirmar"}</dd>
                {destinoHeredado.includes("INSTAGRAM_DIRECT")&&<><dt className="text-slate-500">Instagram</dt><dd>{opcionesIG[0]?.username ? "@"+opcionesIG[0].username : identidad?.mensaje||"Pendiente de consultar"}</dd></>}
                {destinoHeredado.includes("WHATSAPP")&&<><dt className="text-slate-500">WhatsApp</dt><dd>{String(selectedAdSet?.objeto_promocionado?.whatsapp_phone_number||"").match(/\d{4}$/)?.[0] ? "•••• "+String(selectedAdSet.objeto_promocionado.whatsapp_phone_number).slice(-4) : "Línea por confirmar en Meta"}</dd></>}
              </dl>
              <p className="mt-2 text-xs text-slate-600">{esTrafico ? "Meta comprobará la página seleccionada y el enlace del creativo existente." : "El anuncio conserva la cuenta, página y canales del conjunto; no reasigna WhatsApp."}</p>
            </div>}
          </div></div>
          {(<div data-step="1" hidden={step !== 1}>
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">

              <div>
                <p className="mb-2 block text-sm font-semibold text-slate-700">Origen del creativo</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {esFormulario && <p className="text-xs text-slate-600 sm:col-span-2">Se conserva el formulario del creativo original. No se crea ni modifica el formulario.</p>}
                  {CREATIVE_MODES.filter(item => (!soloCreativo || item.value === "creative") && (!["image","video"].includes(item.value) || admiteMultimedia)).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => cambiarModoCreativo(item.value)}
                      className={`rounded-xl border p-3 text-left transition ${creativeMode === item.value ? "border-[#131E5C] bg-[#131E5C]/5 ring-1 ring-[#131E5C]" : "border-slate-200 hover:border-slate-400"}`}
                    >
                      <span className="block text-xs font-bold text-slate-800">{item.label}</span>
                      <span className="mt-1 block text-[11px] leading-4 text-slate-500">{item.description}</span>
                    </button>
                  ))}
                </div>
              </div>

              {creativeMode === "post" && (
                <section className="space-y-3 rounded-2xl border border-slate-200 p-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Seleccionar publicación existente</h3>
                    <p className="mt-1 text-xs text-slate-500">Selecciona una publicación de la página heredada del conjunto.</p>
                  </div>
                  {loadingIdentities && <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600"><RefreshCw className="h-4 w-4 animate-spin" /> Consultando páginas disponibles...</div>}
                  <div>
                    <label htmlFor="pautaje-post-page" className="mb-1.5 block text-sm font-semibold text-slate-700">Página de Facebook</label>
                    
                    <select
                      id="pautaje-post-page"
                      value={pageId}
                      onChange={(event) => { setPageId(event.target.value); setSelectedPostId(""); }}
                      disabled
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#131E5C] disabled:bg-slate-100"
                    >
                      <option value="">Selecciona una página</option>
                      {paginaElegida && <option value={paginaHeredada}>{paginaElegida.name}</option>}
                    </select>
                    {identityError && <p className="mt-1.5 text-xs text-rose-700">{identityError}</p>}
                    {identities.advertencia_paginas && <p role="status" className="mt-1.5 rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-800">{identities.advertencia_paginas}</p>}
                  </div>
                  {loadingPosts && <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600"><RefreshCw className="h-4 w-4 animate-spin" /> Consultando publicaciones promocionables...</div>}
                  {postsError && (
                    <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <p className="break-all">{postsError}</p>
                      <button type="button" className="mt-2 font-bold underline" disabled={loadingMorePosts}
                        onClick={() => continuarLista(true, true)}>Actualizar lista</button>
                    </div>
                  )}
                  {pageId && !loadingPosts && (
                    <>
                      <p className="text-[11px] text-slate-500">La búsqueda filtra los resultados cargados. Puedes solicitar más publicaciones para explorar el historial.</p>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input type="search" value={postSearch} onChange={(event) => { setPostSearch(event.target.value); setSelectedPostId(""); }} placeholder="Buscar por texto de la publicación..." className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]" />
                      </div>
                      <div role="group" aria-label="Seleccionar publicación" style={{maxHeight:360,gridAutoRows:108,alignContent:"start"}} className="grid gap-2 overflow-y-auto rounded-xl p-1 sm:grid-cols-2">
                        {postsFiltradas.map(post=><button type="button" style={estiloTarjeta} key={post.promotable_id} aria-pressed={String(selectedPostId)===String(post.promotable_id)} onClick={()=>{setSelectedPostId(String(post.promotable_id));setFormError("");}} className={`flex min-w-0 gap-3 rounded-xl border p-2 text-left ${String(selectedPostId)===String(post.promotable_id)?"border-[#131E5C] bg-blue-50":"border-slate-200 hover:bg-slate-50"}`}>
                          {post.imagen_url?<img loading="lazy" src={post.imagen_url} alt="" style={estiloMiniatura} className="rounded-lg"/>:<span style={estiloMiniatura} className="flex items-center justify-center rounded-lg bg-slate-100 text-slate-400"><ImageIcon size={22}/></span>}
                          <span className="min-w-0 flex-1" style={{minWidth:0}}>
                            <span style={estiloLinea} className="text-slate-500">{fechaPublicacion(post.fecha)}</span>
                            <span style={extractoTarjeta(3)} className="font-semibold text-slate-800">{post.mensaje||"Publicación sin texto"}</span>
                            <span style={estiloLinea} className="text-slate-600">{post.elegible===true?"Elegibilidad indicada":post.por_confirmar?"Referencia de origen · por verificar":"Elegibilidad pendiente"}</span>
                          </span>
                        </button>)}
                      </div>
                      {postsFiltradas.length === 0 && <p className="text-xs text-amber-700">No se encontraron publicaciones seleccionables en los resultados cargados. Puedes actualizar la lista o cargar más resultados.</p>}
                      {selectedPost && (
                        <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          {selectedPost.imagen_url ? <img src={selectedPost.imagen_url} alt="Vista previa de la publicación" className="h-20 w-20 shrink-0 rounded-lg object-cover" /> : <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-white text-slate-400"><ImageIcon className="h-7 w-7" /></div>}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-500"><CalendarDays className="mr-1 inline h-3.5 w-3.5" />{fechaPublicacion(selectedPost.fecha)}</p>
                            <p style={extractoTarjeta(3)} className="mt-1 text-slate-800">{selectedPost.mensaje || "Publicación sin texto"}</p>
                            <p className="mt-2 text-xs text-slate-600">{selectedPost.elegible === true ? "Elegibilidad indicada por Meta; compatibilidad del anuncio pendiente." : "Referencia seleccionada; elegibilidad publicitaria pendiente."}</p>
                            {selectedPost.url && <a href={selectedPost.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">Ver publicación <ExternalLink className="h-3 w-3" /></a>}
                          </div>
                        </div>
                      )}
                      {posts.length > 0 && <p className="text-xs text-slate-600">{posts.length} publicaciones en la lista</p>}
                      {postsCursor && <button type="button" onClick={() => continuarLista(true)} disabled={loadingMorePosts} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{loadingMorePosts ? "Cargando..." : "Cargar más publicaciones"}</button>}
                    </>
                  )}
                  {!loadingIdentities && identities.pages.length === 0 && !identityError && !identities.advertencia_paginas && <p className="text-xs text-amber-700">No hay páginas disponibles para esta cuenta publicitaria.</p>}
                </section>
              )}

              {creativeMode === "creative" && (
                <section className="space-y-3 rounded-2xl border border-slate-200 p-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Biblioteca de creativos</h3>
                    <p className="mt-1 text-xs text-slate-500">{esFormulario ? "Los formularios detectados aparecen primero. La comprobación final de Meta sigue siendo obligatoria." : "Selecciona un creativo que ya pertenezca a esta cuenta publicitaria."}</p>
                  </div>
                  {loadingCreatives && <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600"><RefreshCw className="h-4 w-4 animate-spin" /> Consultando biblioteca de Meta...</div>}
                  {creativesError && (
                    <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <p className="break-all">{creativesError}</p>
                      <button type="button" className="mt-2 font-bold underline" disabled={loadingMoreCreatives || Boolean(busquedaId?.cargando)}
                        onClick={() => continuarLista(false, true)}>Actualizar lista</button>
                    </div>
                  )}
                  {!loadingCreatives && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <strong>{page?.name || "Página del conjunto"} · {creativesFiltrados.length} visibles</strong>
                        <label className="flex items-center gap-2"><input type="checkbox" checked={incluirDesconocidos} onChange={e=>{setIncluirDesconocidos(e.target.checked);setCreativeId("");setFormError("");}}/>Incluir página por confirmar ({creatives.filter(x=>!x.identidad_conflictiva&&!paginaDeCreativo(x)).length})</label>
                        <label className="flex items-center gap-2"><input type="checkbox" checked={incluirIncompatibles} onChange={e=>{setIncluirIncompatibles(e.target.checked);setCreativeId("");setFormError("");}}/>Mostrar incompatibles ({creatives.filter(x=>correspondePagina(x,pageId,incluirDesconocidos)&&creativoIncompatible(x,destinoHeredado)).length})</label>
                      </div>
                      {esFormulario && <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
                        {creatives.filter(x=>correspondePagina(x,pageId,incluirDesconocidos)&&x.formulario?.estado==="detectado").length} con formulario detectado · {creatives.filter(x=>correspondePagina(x,pageId,incluirDesconocidos)&&prioridadFormulario(x)===1).length} por comprobar en los creativos cargados.
                        {creativesCursor && " Carga más si necesitas buscar en otras páginas de la biblioteca."}
                      </p>}
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input type="search" value={creativeSearch} onChange={(event) => { setCreativeSearch(event.target.value); setCreativeId(""); }} placeholder="Buscar por ID, nombre, texto o formato..." className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#131E5C]" />
                      </div>
                      {esId && !esTrafico && <div className="flex flex-wrap items-center gap-3 text-xs" role="status">
                        <button type="button" onClick={buscarPorId} disabled={!pageId || loadingMoreCreatives || busquedaId?.cargando}
                          className="rounded-xl bg-[#131E5C] px-4 py-2 font-semibold text-white disabled:opacity-50">
                          {busquedaId?.cargando ? "Consultando..." : "Buscar ID en Meta"}
                        </button>
                        {busquedaId?.error ? <span className="text-rose-700">{busquedaId.error}</span> :
                          busquedaId?.ok && creativeId===idBuscado ? <span className="text-emerald-700">Cuenta y página verificadas · Creativo seleccionado</span> :
                          <span>Consulta directa sin cargar más páginas.</span>}
                      </div>}
                      <div role="group" aria-label="Seleccionar creativo" style={{maxHeight:360,gridAutoRows:108,alignContent:"start"}} className="grid gap-2 overflow-y-auto rounded-xl p-1 sm:grid-cols-2">
                        {[...creativesFiltrados].sort((a,b)=>(esFormulario ? prioridadFormulario(b)-prioridadFormulario(a) : 0) || Number(paginaDeCreativo(b)===pageId)-Number(paginaDeCreativo(a)===pageId)).map(item=>{
                          const origen=paginaDeCreativo(item);
                          const ajeno=Boolean(origen && origen!==pageId);
                          const incompatible=creativoIncompatible(item,destinoHeredado);
                          const seleccionado=String(item.id)===String(creativeId);
                          return <button type="button" style={estiloTarjeta} key={item.id} disabled={ajeno || Boolean(busquedaId?.cargando)} aria-pressed={seleccionado} onClick={()=>{setCreativeId(String(item.id));setFormError("");}} className={`flex min-w-0 gap-3 rounded-xl border p-2 text-left disabled:opacity-50 ${seleccionado?"border-[#131E5C] bg-blue-50":"border-slate-200 hover:bg-slate-50"}`}>
                            {(item.thumbnail_url||item.image_url)?<img loading="lazy" src={item.thumbnail_url||item.image_url} alt="" style={estiloMiniatura} className="rounded-lg"/>:<span style={estiloMiniatura} className="flex items-center justify-center rounded-lg bg-slate-100 text-slate-400"><ImageIcon size={22}/></span>}
                            <span className="min-w-0 flex-1" style={{minWidth:0}}>
                              <span style={estiloLinea} className="text-slate-500">{creativeTypeLabel(item.object_type)}</span>
                              <span style={{...estiloLinea,fontSize:13,lineHeight:"17px"}} className="font-semibold text-slate-800" title={item.nombre}>{item.titulo||item.nombre}</span>
                              {item.texto&&<span style={extractoTarjeta(2)} className="text-slate-600">{item.texto}</span>}
                              <span style={estiloLinea} className={ajeno||incompatible?"text-rose-700":"text-slate-600"}>{ajeno?"Otra página":esFormulario?etiquetaFormulario(item):incompatible?"No compatible como creativo":origen?(destinoHeredado.startsWith("MESSAGING_")?(item.revision_destinos==="coinciden"?"Multidestino coincidente":"Compatibilidad por confirmar"):"Página del conjunto"):"Página por confirmar"}</span>
                            </span>
                          </button>;
                        })}
                      </div>
                      {selectedCreative && (
                        <div className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          {(selectedCreative.thumbnail_url || selectedCreative.image_url) ? <img src={selectedCreative.thumbnail_url || selectedCreative.image_url} alt="Vista previa del creativo" className="h-20 w-20 shrink-0 rounded-lg object-cover" /> : <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-white text-slate-400"><ImageIcon className="h-7 w-7" /></div>}
                          <div className="min-w-0 flex-1">
                            <p style={extractoTarjeta(2)} className="font-semibold text-slate-800">{selectedCreative.nombre}</p>
                            <p className="mt-1 text-xs text-slate-500">{creativeTypeLabel(selectedCreative.object_type)} · ID {selectedCreative.id}{selectedCreative.cta && " · "+selectedCreative.cta}</p>
                            {selectedCreative.titulo && <p className="mt-1 text-xs font-semibold text-slate-700">{selectedCreative.titulo}</p>}
                            {selectedCreative.texto && <p style={extractoTarjeta(3)} className="mt-1 text-slate-600">{selectedCreative.texto}</p>}
                          </div>
                        </div>
                      )}
                      {selectedCreative && esFormulario && <p className="text-xs text-slate-700">{etiquetaFormulario(selectedCreative)}{selectedCreative.formulario?.id && " · ID "+selectedCreative.formulario.id}</p>}
                      {selectedCreative && !esFormulario && creativoIncompatible(selectedCreative,destinoHeredado) && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
                        <p>Este creativo no es reutilizable directamente para todos los destinos. No se modificará el original.</p>
                        {publicacionDelCreativo(selectedCreative,pageId) ? <button type="button" onClick={()=>probarPublicacionOriginal(selectedCreative)} className="mt-2 rounded-lg bg-[#131E5C] px-4 py-2 font-semibold text-white">Probar publicación de origen</button> : <p className="mt-2">No hay una publicación de origen de esta página confirmable. Elige otro creativo o un archivo nuevo.</p>}
                      </div>}
                      {!esId && creativesFiltrados.length === 0 && <p className="text-xs text-amber-700">Sin coincidencias visibles. Ajusta los filtros o carga más creativos.</p>}
                      {creatives.length > 0 && <p className="text-xs text-slate-600">{creatives.length} creativos cargados de la cuenta</p>}
                      {creativesCursor && <button type="button" onClick={() => continuarLista(false)} disabled={loadingMoreCreatives || Boolean(busquedaId?.cargando)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{loadingMoreCreatives ? "Cargando..." : "Cargar más creativos"}</button>}
                    </>
                  )}
                </section>
              )}

              {(creativeMode === "image" || creativeMode === "video") && (
                <section className="space-y-4 rounded-2xl border border-slate-200 p-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Identidad de la publicación</h3>
                    <p className="mt-1 text-xs text-slate-500">La página se hereda del conjunto. La identidad de Instagram se selecciona solamente si está confirmada.</p>
                  </div>

                  {loadingIdentities && (
                    <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                      <RefreshCw className="h-4 w-4 animate-spin" /> Consultando páginas e identidades disponibles...
                    </div>
                  )}
                  {identityError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{identityError}</p>}
                  {identities.advertencia_paginas && <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">{identities.advertencia_paginas}</p>}

                  <div className="grid items-end gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="pautaje-ad-page" className="mb-1.5 block text-sm font-semibold text-slate-700">Página de Facebook</label>
                      <select
                        id="pautaje-ad-page"
                        value={pageId}
                        onChange={(event) => { setInstagramActorId(""); setPageId(event.target.value); }}
                        disabled
                        required
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#131E5C] disabled:bg-slate-100"
                      >
                        <option value="">Selecciona una página</option>
                        {paginaElegida && <option value={paginaHeredada}>{paginaElegida.name}</option>}
                      </select>
                      {!loadingIdentities && identities.pages.length === 0 && !identityError && !identities.advertencia_paginas && (
                        <p className="mt-1 text-xs text-amber-700">No hay páginas disponibles para esta cuenta publicitaria.</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="pautaje-ad-instagram" className="mb-1.5 block text-sm font-semibold text-slate-700">Cuenta de Instagram <span className="font-normal text-slate-400">(opcional)</span></label>
                      <select
                        id="pautaje-ad-instagram"
                        value={instagramActorId}
                        onChange={(event) => setInstagramActorId(event.target.value)}
                        disabled={loadingIdentities || opcionesIG.length === 0}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#131E5C] disabled:bg-slate-100"
                      >
                        <option value="">Sin selección explícita de Instagram</option>
                        {opcionesIG.map((item) => (
                          <option key={item.id} value={item.id}>{item.username ? `@${item.username}` : item.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div role="status" className={`rounded-xl px-3 py-2 text-xs leading-5 ${opcionesIG.length ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-600"}`}>
                    {!pageId ? "Selecciona una página para consultar su Instagram." : identidad?.mensaje || "Consultando el vínculo de Instagram…"}
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="pautaje-ad-media-file" className="text-sm font-semibold text-slate-700">
                        {creativeMode === "image" ? "Imagen del anuncio" : "Video del anuncio"}
                      </label>
                      <span className="text-[11px] text-slate-500">
                        {creativeMode === "image" ? "JPG / PNG · máximo 30 MB" : "MP4 / MOV / M4V · máximo 100 MB"}
                      </span>
                    </div>
                    <input
                      key={creativeMode}
                      id="pautaje-ad-media-file"
                      type="file"
                      accept={creativeMode === "image" ? ".jpg,.jpeg,.png,image/jpeg,image/png" : ".mp4,.mov,.m4v,video/mp4,video/quicktime"}
                      onChange={seleccionarArchivo}
                      className="sr-only"
                    />
                    <label htmlFor="pautaje-ad-media-file" className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-50 p-3 hover:border-[#131E5C]">
                      <span className="min-w-0 break-all text-sm text-slate-700">{mediaFile ? mediaFile.name+" · "+fileSizeLabel(mediaFile.size) : "Ningún archivo seleccionado"}</span>
                      <span className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#131E5C]">{mediaFile?"Cambiar archivo":"Seleccionar archivo"}</span>
                    </label>
                    {mediaPreview && (
                      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                        {creativeMode === "image" ? (
                          <img src={mediaPreview} alt="Vista previa del creativo" className="mx-auto max-h-52 max-w-full object-contain" />
                        ) : (
                          <video ref={videoLocal} src={mediaPreview} poster={vistaPortada || undefined} controls className="mx-auto max-h-72 max-w-full" />
                        )}
                      </div>
                    )}
                    <p className="mt-2 text-xs text-slate-600">{creativeMode==="image" ? "Archivo local. Django comprobará los activos antes de subirlo." : "Archivo local. Puedes usar un fotograma del video como portada o subir una imagen."}</p>
                  </div>

                  {creativeMode === "video" && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-700">Portada del video</p>
                          {mediaFile && <button type="button" disabled={uploadingMedia} onClick={capturarPortada} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-[#131E5C]">Usar fotograma actual</button>}
                        </div>
                        <label className={`flex flex-wrap items-center gap-3 rounded-xl border border-slate-300 bg-slate-50 p-3 focus-within:ring-2 focus-within:ring-[#131E5C] ${uploadingMedia ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-[#131E5C]"}`}>
                          <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" disabled={uploadingMedia}
                            onChange={e=>{
                              const file=e.target.files?.[0]||null;
                              if(!file) return;
                              const error=errorMedio(file,"image");
                              setFormError(error);
                              setPortadaVideo(error ? null : file);
                              setResultadoVideo(null);
                              e.target.value="";
                            }} className="sr-only"/>
                          {vistaPortada ? <img src={vistaPortada} alt="Portada seleccionada" className="h-11 w-14 shrink-0 rounded-md object-cover"/> :
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-[#131E5C]"><ImageIcon size={18}/></span>}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-slate-700">{portadaVideo?.name || "Ninguna portada seleccionada"}</span>
                            <span className="block text-xs text-slate-500">{destinoHeredado.includes("INSTAGRAM_DIRECT") ? "JPG o PNG · más de 500 px de ancho" : "JPG o PNG"}</span>
                          </span>
                          <span className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#131E5C]">{portadaVideo?"Cambiar imagen":"Seleccionar imagen"}</span>
                        </label>
                      </div>
                  )}
                  <div className="border-t border-slate-100 pt-4">
                    <h3 className="text-sm font-bold text-slate-900">Contenido publicitario</h3>
                    <div className="mt-3 space-y-3">
                      <div>
                        <label htmlFor="pautaje-ad-primary-text" className="mb-1.5 block text-sm font-semibold text-slate-700">Texto principal</label>
                        <textarea
                          id="pautaje-ad-primary-text"
                          value={primaryText}
                          onChange={(event) => setPrimaryText(event.target.value)}
                          rows={4}
                          maxLength={2200}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#131E5C]"
                          placeholder="Escribe el mensaje que acompañará al anuncio..."
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="pautaje-ad-headline" className="mb-1.5 block text-sm font-semibold text-slate-700">Título</label>
                          <input id="pautaje-ad-headline" value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={255} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#131E5C]" placeholder="Ej. Agenda tu prueba de manejo" />
                        </div>
                        <div>
                          <label htmlFor="pautaje-ad-cta" className="mb-1.5 block text-sm font-semibold text-slate-700">Botón de acción</label>
                          <select id="pautaje-ad-cta" value={callToAction} onChange={(event) => setCallToAction(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#131E5C]">
                            {CTA_OPTIONS.filter(([v])=>admiteVideo||admiteImagen ? v==="WHATSAPP_MESSAGE" : v!=="WHATSAPP_MESSAGE"||destinoHeredado.includes("WHATSAPP")).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="pautaje-ad-description" className="mb-1.5 block text-sm font-semibold text-slate-700">Descripción <span className="font-normal text-slate-400">(opcional)</span></label>
                        <input id="pautaje-ad-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={255} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#131E5C]" placeholder="Información complementaria" />
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <p className="font-semibold text-sm">Destino de mensajes</p>
                        <p className="mt-1 text-sm">{nombreDestino(destinoHeredado)}</p>
                        <label className="mt-3 flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={usarPlantilla} disabled={!admitePlantilla && !usarPlantilla} onChange={e=>setUsarPlantilla(e.target.checked)}/> Personalizar conversación</label>
                        {!admitePlantilla && <p className="mt-2 text-xs text-slate-600">Disponible para WhatsApp, con el botón Enviar WhatsApp.</p>}
                        {usarPlantilla && <div className="mt-3 grid gap-4 lg:grid-cols-2">
                          <div className="space-y-3">
                            <label className="block text-sm font-medium">Mensaje de bienvenida<textarea className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" rows={3} maxLength={500} value={saludo} onChange={e=>setSaludo(e.target.value)}/></label>
                            <fieldset className="space-y-2">
                              <legend className="text-sm font-medium">Inicio de conversación</legend>
                              <label className="flex items-center gap-2 text-sm"><input type="radio" name="tipo-conversacion" checked={tipoPlantilla==="preguntas"} onChange={()=>setTipoPlantilla("preguntas")}/> Preguntas sugeridas</label>
                              <label className="flex items-center gap-2 text-sm"><input type="radio" name="tipo-conversacion" checked={tipoPlantilla==="prellenado"} onChange={()=>setTipoPlantilla("prellenado")}/> Mensaje prellenado</label>
                            </fieldset>
                            {tipoPlantilla==="preguntas" ? <>
                              {preguntas.map((q,i)=><label key={i} className="block text-xs font-medium">Pregunta {i+1}{i>0?" (opcional)":""}<input className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" maxLength={80} value={q} onChange={e=>setPreguntas(prev=>prev.map((v,k)=>k===i?e.target.value:v))}/></label>)}
                            </> : <label className="block text-sm font-medium">Mensaje que podrá enviar el cliente<textarea className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" rows={2} maxLength={80} value={mensajePrellenado} onChange={e=>setMensajePrellenado(e.target.value)}/><span className="text-xs text-slate-500">{mensajePrellenado.length}/80</span></label>}
                          </div>
                          <div className="self-start overflow-hidden rounded-xl border border-slate-200 bg-[#eaf2eb]" aria-label="Vista previa local de conversación">
                            <p className="bg-white px-3 py-2 text-xs font-semibold text-slate-700">Vista previa · {page?.name}</p>
                            <div className="space-y-2 p-3">
                              <p className="whitespace-pre-wrap break-words rounded-xl bg-white p-3 text-sm">{saludo || "Escribe el mensaje de bienvenida."}</p>
                              {tipoPlantilla==="preguntas" ? preguntas.filter(q=>q.trim()).map((q,i)=><p key={i} className="rounded-lg bg-white p-2 text-center text-sm text-emerald-800 break-words">{q}</p>) : <p className="ml-auto w-fit max-w-full rounded-lg bg-emerald-50 p-2 text-sm break-words">{mensajePrellenado || "Mensaje prellenado"}</p>}
                            </div>
                          </div>
                          <p className="lg:col-span-2 text-xs text-slate-600">La configuración se comprobará en Meta al preparar el creativo.</p>
                        </div>}
                      </div>
                    </div>
                  </div>
                </section>
              )}

            </div>
          </div>)}
          {(step === 2) && (
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="font-bold text-[#131E5C]">Revisión del anuncio</h3>
              <dl className="divide-y divide-slate-100 text-sm">
                {[
                  ["Campaña", selectedAdSet?.campana_nombre],
                  ["Conjunto", selectedAdSet?.nombre],
                  ["ID del conjunto", adSetId],
                  ["Anuncio", name.trim()],
                  ["Origen", origenConfirmado ? (origenConfirmado.modo==="video"?"Video nuevo · creativo preparado":"Imagen nueva · creativo preparado") : CREATIVE_MODES.find(item=>item.value===creativeMode)?.label],
                  ...(origenConfirmado ? [["Archivo original",origenConfirmado.archivo],...(origenConfirmado.portada?[["Portada",origenConfirmado.portada]]:[])] : []),
                  ...(creativeMode === "post" || requiereVinculo ? [["Página",page?.name]] : [["Página heredada",page?.name]]),
                  ...(creativeMode === "post" ? [["ID de publicación",selectedPost?.promotable_id]] : []),
                  ...(creativeMode === "creative" ? [["Creativo",selectedCreative?.nombre],["ID del creativo",selectedCreative?.id],["Botón",selectedCreative?.cta || "Sin confirmar"]] : []),
                  ...(requiereVinculo ? [["Archivo",mediaFile?.name],["Texto principal",primaryText],["Título",headline],["Descripción",description],["Llamada a la acción",CTA_OPTIONS.find(x=>x[0]===callToAction)?.[1]],["Instagram",opcionesIG.find(x=>String(x.id)===instagramActorId)?.username||"Por confirmar"]] : []),
                  ["Destino del conjunto",esTrafico ? "Sitio web" : esAlcance ? "Alcance" : nombreDestino(selectedAdSet?.tipo_destino)],
                  ...(destinoHeredado.includes("INSTAGRAM_DIRECT") && !requiereVinculo ? [["Instagram",opcionesIG[0]?.username ? "@"+opcionesIG[0].username+" · Publicación por confirmar" : identidad?.mensaje||"Por confirmar"]] : []),
                  ["Estado previsto",status==="ACTIVE"?"Activo":"Pausado"],["Plantilla",creativeMode==="creative" ? (plantillaHeredada?.estado==="confirmada" ? (origenConfirmado ? "Del creativo preparado · confirmada en Meta" : "Heredada · confirmada en Meta") : plantillaHeredada?.estado==="no_devuelta" ? "Meta no devolvió una plantilla" : "Heredada · por confirmar") : usarPlantilla&&requiereVinculo?"Personalizada · pendiente de preparación":"Sin plantilla nueva"]
                ].map(([k,v])=><div key={k} className="grid gap-1 py-2 sm:grid-cols-3"><dt className="text-slate-500">{k}</dt><dd className="break-words font-medium sm:col-span-2">{v || "Sin confirmar"}</dd></div>)}
              </dl>
              <section hidden={Boolean(operacion)} aria-busy={Boolean(informe?.cargando)} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-[#131E5C]">Revisión final</h4>
                  {requiereValidacion && !informe && !listoRevision && <p role="status" className="text-sm text-slate-600">{errorRevision || "Preparando la revisión…"}</p>}
                  {requiereValidacion && ((listoRevision && !informe) || informe?.cargando) && <p role="status" className="text-sm text-[#131E5C]">Validando anuncio automáticamente en Meta…</p>}
                  {requiereValidacion && informe && !informe.cargando && !permitido && <button type="button" disabled={!listoRevision} onClick={()=>setDiagnostico(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-[#131E5C] disabled:opacity-50">Volver a comprobar</button>}
                  {permitido && <p role="status" className="text-sm text-emerald-800">Validación completada. Confirma la creación {status==="ACTIVE"?"activa":"en pausa"}.</p>}
                </div>
                {creativeMode==="image" && <div className="space-y-3 rounded-xl border bg-white p-4">
                  <h4 className="font-bold text-[#131E5C]">Preparar creativo con imagen</h4>
                  <p className="text-xs text-slate-600">Carga la imagen a la cuenta y crea un creativo en Meta. Todavía no se crea el anuncio.</p>
                  {destinoHeredado==="MESSAGING_INSTAGRAM_DIRECT_WHATSAPP" && <p className="text-xs text-slate-600">Se verificara el Instagram vinculado a la pagina antes de cargar y se configuraran ambos destinos.</p>}
                  {!listaImagen && <p className="text-xs text-amber-800">Completa el título, el botón Enviar WhatsApp y la plantilla si se personaliza. Django comprobará los activos al preparar la imagen.</p>}
                  {listaImagen && !resultadoImagen && <p role="status" className="text-sm text-[#131E5C]">{uploadingMedia?"Cargando imagen y preparando el creativo automáticamente…":"Iniciando preparación…"}</p>}
                  {resultadoImagen && <div role="status" className="space-y-2 text-sm"><p>{resultadoImagen.mensaje}</p>
                    {resultadoImagen.creativo_id && <><p className="font-bold">ID {resultadoImagen.creativo_id}</p>
                    {resultadoImagen.estado==="preparado" && <button type="button" className="rounded-xl bg-[#131E5C] px-4 py-2 text-white" onClick={()=>{usarCreativoPreparado(resultadoImagen.creativo_id);}}>Usar este creativo</button>}</>}
                    {resultadoImagen.estado==="bloqueado" && <button type="button" className="underline" onClick={()=>{setResultadoImagen(null);go(1);}}>Corregir preparación</button>}
                  </div>}
                </div>}
                {creativeMode==="video" && <div className="rounded-xl border border-slate-300 p-4 space-y-3">
                  <h4 className="font-bold text-[#131E5C]">Preparar creativo con video</h4>
                  <p className="text-xs text-slate-600">{destinoHeredado.includes("INSTAGRAM_DIRECT")?"MP4/MOV/M4V y portada JPG/PNG; ambos deben superar 500 px de ancho.":"MP4/MOV/M4V y portada JPG/PNG."} No se crea el anuncio en este paso.</p>
                  {!listaVideo && <p className="text-xs text-amber-800">Completa el título, el botón Enviar WhatsApp y la conversación si se personaliza. Django comprobará los activos al preparar el video.</p>}
                  {listaVideo && <>
                    {(!resultadoVideo || ["sin_reserva","bloqueado"].includes(resultadoVideo.estado)) && <>
                      <div className="flex items-center gap-3 text-sm">
                        {vistaPortada && <img src={vistaPortada} alt="Portada seleccionada" className="h-16 w-24 rounded-lg object-contain"/>}
                        <span>Portada: {portadaVideo?.name || "Sin seleccionar"}</span>
                        <button type="button" disabled={uploadingMedia} className="ml-auto underline text-[#131E5C]" onClick={()=>go(1)}>Editar en Creativo</button>
                      </div>
                      {!resultadoVideo && <p role="status" className="text-sm text-[#131E5C]">{uploadingMedia?"Cargando video y portada automáticamente…":"Iniciando preparación…"}</p>}
                      {resultadoVideo && <button type="button" disabled={uploadingMedia} onClick={()=>{setResultadoVideo(null);go(1);}} className="text-sm underline text-[#131E5C]">Corregir preparación</button>}
                    </>}
                    {resultadoVideo && <div role="status" className="space-y-2 text-sm"><p>{resultadoVideo.mensaje}</p>
                      {resultadoVideo.video_id && <p>Video ID {resultadoVideo.video_id}</p>}
                      {resultadoVideo.creativo_id && <p className="font-bold">Creativo ID {resultadoVideo.creativo_id}</p>}
                    </div>}
                    {resultadoVideo && ["procesando","incierto"].includes(resultadoVideo.estado) && <button type="button" disabled={uploadingMedia} onClick={()=>operarVideo("consultar_video")} className="rounded-xl border border-[#131E5C] px-4 py-2 text-sm">{resultadoVideo.estado==="procesando"?"Continuar preparación":"Consultar estado del video"}</button>}
                    {resultadoVideo?.estado==="listo" && <button type="button" disabled={uploadingMedia} onClick={()=>operarVideo("finalizar_video")} className="rounded-xl bg-[#131E5C] px-4 py-2 text-white">{uploadingMedia?"Finalizando preparación…":"Finalizar preparación del video"}</button>}
                    {resultadoVideo?.estado==="preparado" && <button type="button" disabled={uploadingMedia} className="rounded-xl bg-[#131E5C] px-4 py-2 text-white" onClick={()=>{usarCreativoPreparado(resultadoVideo.creativo_id);}}>Usar este creativo</button>}
                    {uploadingMedia && <p role="status" className="text-sm">Consultando o preparando en Meta…</p>}
                  </>}
                </div>}

                {avisoLinea && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{avisoLinea}</p>}
                {informe?.filas?.some(f=>f.estado==="error" && f.mensaje.includes("1487891")) && <p className="rounded-xl bg-amber-50 p-3 text-sm">{creativeMode === "post" ? "Meta rechazó esta combinación de contenido y objetivo. Comprueba la identidad de Instagram indicada en la revisión. Puedes probar un creativo compatible de la misma página como alternativa explícita. Esta validación no creó un anuncio ni sustituyó la publicación." : "Meta rechazó esta combinación de contenido y objetivo. Prueba un creativo de la misma página preparado para el destino del conjunto. Esta validación no creó un anuncio."}</p>}
                {informe?.bloqueo && <p className="text-sm text-amber-800">{informe.bloqueo}</p>}
                {informe?.error && <p role="alert" className="text-sm text-rose-800">{informe.error}</p>}
                {!operacion && informe?.filas && <div aria-live="polite">
                  <p className="text-sm font-semibold">Errores {informe.filas.filter(x=>x.estado==="error").length} · Avisos {informe.filas.filter(x=>x.estado==="aviso").length}</p>
                  {[...informe.filas].sort((a,b)=>Number(b.estado==="error")-Number(a.estado==="error")).map((fila,i)=><div key={i} className="border-t border-slate-200 py-2 text-sm"><strong className={fila.estado==="ok"?"text-emerald-800":fila.estado==="aviso"?"text-amber-800":"text-rose-800"}>{fila.estado==="ok"?"✓":fila.estado==="aviso"?"Aviso":"Error"} · {fila.titulo}</strong><p style={{overflowWrap:"anywhere"}}>{fila.mensaje}</p></div>)}
                </div>}
                {!operacion && <p className="text-xs text-slate-600">{permitido ? "Confirmación disponible durante cinco minutos. La revisión de políticas es independiente." : "La validación no crea anuncios. La creación requiere un creativo o publicación existente validado."}</p>}
              </section>
              {creativeMode === "post" && selectedPost && <article className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-xs text-slate-500">{fechaPublicacion(selectedPost.fecha)}</p>
                <p className="whitespace-pre-wrap break-words text-sm">{selectedPost.mensaje || "Publicación sin texto"}</p>
                {selectedPost.imagen_url && <img className="mx-auto mt-3 max-h-64 max-w-full rounded-lg object-contain" src={selectedPost.imagen_url} alt="Publicación seleccionada"/>}
              </article>}
              {creativeMode==="creative" && selectedCreative && <article className="rounded-xl border border-slate-200 p-3">
                <h4 className="font-semibold text-sm">{selectedCreative.nombre}</h4>
                <p className="mt-2 text-sm break-words">{selectedCreative.texto||"Sin texto disponible"}</p>
                {origenConfirmado?.modo==="video" && mediaPreview ? <video src={mediaPreview} poster={vistaPortada || undefined} controls className="mx-auto mt-2 max-h-72 w-full rounded-lg bg-slate-950"/> : (selectedCreative.image_url||selectedCreative.thumbnail_url) && <img alt="Vista del creativo existente" className="mx-auto mt-2 max-h-64 rounded-lg object-contain" src={selectedCreative.image_url||selectedCreative.thumbnail_url}/>}
                {plantillaHeredada?.estado==="confirmada" && <div className="mt-3 rounded-xl border bg-slate-50 p-3 text-sm">
                  <p className="font-semibold text-[#131E5C]">{origenConfirmado ? "Conversación del creativo preparado" : "Conversación heredada"} · confirmada en Meta</p>
                  <p className="mt-2 whitespace-pre-wrap break-words">{plantillaHeredada.saludo}</p>
                  {(plantillaHeredada.preguntas || []).map((q,i)=><p key={i} className="mt-2 rounded-lg border bg-white p-2 text-xs break-words">{q}</p>)}
                  {plantillaHeredada.mensaje_prellenado && <p className="mt-2 rounded-lg border bg-white p-2 text-xs break-words">Mensaje prellenado: {plantillaHeredada.mensaje_prellenado}</p>}
                </div>}
              </article>}
              {requiereVinculo && <article className="mx-auto max-w-md overflow-hidden rounded-xl border border-slate-200">
                <div className="p-3"><strong>{page?.name}</strong><p className="text-xs text-slate-500">Vista previa local · Anuncio</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{primaryText}</p></div>
                {mediaPreview && (creativeMode==="image"?<img src={mediaPreview} alt="Imagen del borrador" className="max-h-72 w-full object-contain bg-slate-100"/>:<video src={mediaPreview} poster={vistaPortada || undefined} controls className="max-h-72 w-full bg-slate-950"/>)}
                <div className="p-3 bg-slate-50"><strong className="break-words">{headline||name}</strong><p className="text-xs break-words text-slate-600">{description}</p>{callToAction!=="NO_BUTTON"&&<span className="mt-2 inline-block rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold">{CTA_OPTIONS.find(x=>x[0]===callToAction)?.[1]}</span>}</div>
                {usarPlantilla&&<div className="border-t p-3 text-sm"><p className="font-semibold">Conversación · Borrador</p><p className="mt-2 whitespace-pre-wrap break-words">{saludo}</p>{tipoPlantilla==="preguntas"?preguntas.filter(x=>x.trim()).map((x,i)=><p key={i} className="mt-2 rounded-lg border p-2 text-xs break-words">{x}</p>):<p className="mt-2 rounded-lg border p-2 text-xs break-words">Mensaje prellenado: {mensajePrellenado}</p>}</div>}
              </article>}
              <details className="rounded-xl border p-3"><summary className="text-sm font-semibold cursor-pointer">Ver datos del borrador local</summary><pre className="mt-2 max-h-64 overflow-auto text-xs">{JSON.stringify(borrador,null,2)}</pre></details>
              
            </section>
          )}
          </div>
          </div>
          {saveError && <p role="alert" className="max-h-24 overflow-auto bg-rose-50 p-3 text-sm text-rose-800">{saveError}</p>}


          {step===1 && requiereVinculo && <p className="shrink-0 border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-600">Al pasar a Revisión se cargará el medio y se preparará el creativo en Meta. El anuncio todavía no se crea.</p>}
          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{formError}</p>
            </div>
          )}

          {operacion && <div role="status" className={`shrink-0 px-5 py-3 text-sm font-semibold ${operacion.estado==="confirmado"?"bg-emerald-50 text-emerald-900":"bg-amber-50 text-amber-900"}`}>
            {operacion.mensaje} {operacion.meta_id && " · ID "+operacion.meta_id}
            {operacion.estado==="bloqueado" && <button type="button" className="ml-3 underline" onClick={()=>{setOperacion(null);setDiagnostico(null);}}>Volver a comprobar</button>}
          </div>}
          <footer inert={Boolean(uploadingMedia || ocupado)} className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 p-3">
            {(<span className="mr-auto hidden items-center gap-2 text-xs text-slate-600 sm:flex"><LockKeyhole size={14}/> {uploadingMedia ? (resultadoVideo?.estado==="procesando" ? "Meta está procesando el video" : resultadoVideo?.estado==="listo" ? "Preparando el creativo en Meta" : "Cargando activos en Meta") : operacion ? "Creación en Meta" : informe?.cargando || (listoRevision && !informe) ? "Validando automáticamente en Meta" : permitido ? "Validado · listo para confirmar" : origenConfirmado ? "Activos preparados en Meta · anuncio aún no creado" : (resultadoImagen || resultadoVideo) ? "Preparación de activos" : step===1 && requiereVinculo ? "Al revisar se cargarán los activos, sin crear el anuncio" : "Sin cargas ni cambios en Meta"}</span>)}
            <button type="button" onClick={onClose} disabled={saving || uploadingMedia || ocupado} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{operacion?"Cerrar":"Cancelar"}</button>
            {(step < 2) ? <button type="button" key="next" onClick={() => go(step+1)} disabled={saving || uploadingMedia || ocupado} className="rounded-xl bg-[#131E5C] px-4 py-2.5 text-sm font-semibold text-white">{step ? (requiereVinculo ? "Preparar y revisar" : "Revisar contenido") : "Continuar"}</button> :
            (["post","creative"].includes(creativeMode) && <button key="crear" type="button" onClick={()=>confirmacion.current?.showModal()} disabled={!permitido}
              className="rounded-xl bg-[#131E5C] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-45">
              {ocupado?"Procesando…":informe?.cargando || (listoRevision && !informe)?"Validando…":operacion?.estado==="confirmado"?(status==="ACTIVE"?"Creado activo":"Creado en pausa"):["creative","post"].includes(creativeMode)?(status==="ACTIVE"?"Crear activo":"Crear en pausa"):"Preparar creativo"}
            </button>)}
          </footer>
        </form>
      </section>
      <dialog ref={confirmacion} aria-labelledby="confirmar-pausa" className="m-auto w-[94vw] max-w-lg overflow-y-auto rounded-2xl bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-950/60">
        <header className="bg-[#131E5C] px-6 py-5 text-white">
          <p className="text-xs font-semibold uppercase tracking-wide">Meta · {page?.name}</p>
          <h3 id="confirmar-pausa" className="mt-1 text-xl font-bold">¿Crear el anuncio {status==="ACTIVE"?"activo":"en pausa"}?</h3>
        </header>
        <div className="space-y-3 p-6 text-sm">
          <p className="break-words font-bold">{name.trim()}</p>
          <p>{selectedAdSet?.nombre} · {adSetId}<br/>{creativeMode==="post"?`Publicación ${selectedPostId}`:`Creativo ${creativeId}`}<br/>{nombreDestino(destinoHeredado)}</p>
          <p>Se creará un anuncio real en Meta. No se cambia la configuración del conjunto ni su presupuesto.</p>
          {(Number(selectedAdSet?.presupuesto_diario)>0 || Number(selectedAdSet?.presupuesto_total)>0) && <p className="rounded-lg bg-slate-50 p-3">Presupuesto del conjunto (última consulta): {Number(selectedAdSet?.presupuesto_diario)>0 ? selectedAdSet.presupuesto_diario+" MXN diarios" : selectedAdSet.presupuesto_total+" MXN totales"}. Meta puede actualizarlo.</p>}
          {status==="ACTIVE" && <p className="rounded-xl bg-amber-50 p-3 text-amber-900">Puede generar gasto si el conjunto y la campaña están activos y Meta autoriza la entrega. Si un padre está pausado, no habrá entrega mientras siga pausado.</p>}
          {informe?.filas?.filter(f=>f.estado==="aviso").map(f=><p key={f.titulo} className="text-amber-800">{f.mensaje}</p>)}
          {avisoLinea && <p className="rounded-xl bg-amber-50 p-3 text-amber-900">{avisoLinea}</p>}
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button type="button" className="rounded-xl border px-4 py-3" onClick={()=>confirmacion.current.close()}>Cancelar</button>
            <button type="button" className="rounded-xl bg-[#131E5C] px-4 py-3 font-bold text-white" disabled={!permitido} onClick={confirmarCreacion}>Confirmar creación {status==="ACTIVE"?"activa":"en pausa"}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
