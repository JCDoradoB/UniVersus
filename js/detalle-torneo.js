import { supabaseClient } from "./supabase.js";
import {
  calcularPosiciones,
  claseEstadoInscripcion,
  etiquetaEstadoInscripcion,
  obtenerEstadoInscripcion,
} from "./torneos-utils.js";
import { agregarPanelNotificaciones } from "./notificaciones.js";

const idTorneo = new URLSearchParams(window.location.search).get("torneo");
const columnasPartido =
  "id, torneo_id, fase, grupo, numero, participante_a, participante_b, marcador_a, marcador_b, estado";
const fasesEliminatorias = ["eliminatoria", "cuartos", "semifinal", "final"];
const ordenFases = new Map(fasesEliminatorias.map((fase, indice) => [fase, indice]));
const nombresFases = {
  eliminatoria: "Eliminación directa",
  cuartos: "Cuartos de final",
  semifinal: "Semifinales",
  final: "Final",
};

const estadoDetalle = document.getElementById("estado-detalle-torneo");
const detalleTorneo = document.getElementById("detalle-torneo");
const vistaClasificacion = document.getElementById("vista-clasificacion");
const estadoClasificacion = document.getElementById("estado-clasificacion");
const clasificacionVacia = document.getElementById("clasificacion-vacia");
const contenedorClasificacion = document.getElementById("contenedor-clasificacion");
const filasClasificacion = document.getElementById("filas-clasificacion");
const vistaLlaves = document.getElementById("vista-llaves");
const llavesVacias = document.getElementById("llaves-vacias");
const bracketTorneo = document.getElementById("bracket-torneo");

const mostrarEstado = (mensaje, esError = false) => {
  estadoDetalle.textContent = mensaje;
  estadoDetalle.className = esError ? "mensaje-error visible" : "mensaje";
  estadoDetalle.hidden = !mensaje;
};

const normalizarTexto = (texto) =>
  String(texto || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const obtenerTipoFormato = (formato) => {
  const normalizado = normalizarTexto(formato);
  if (normalizado.includes("grupo")) return "grupos";
  if (normalizado.includes("llave") || normalizado.includes("eliminacion")) {
    return "llaves";
  }
  throw new Error("El formato de este torneo no es compatible con la vista de resultados.");
};

const formatearFecha = (fecha) => {
  if (!fecha) return "Por definir";
  const fechaLocal = new Date(`${fecha}T00:00:00`);
  if (Number.isNaN(fechaLocal.getTime())) return "Por definir";
  return fechaLocal.toLocaleDateString("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const esResultadoValido = (partido) =>
  partido.estado === "validado" &&
  partido.marcador_a !== null &&
  partido.marcador_a !== undefined &&
  partido.marcador_b !== null &&
  partido.marcador_b !== undefined &&
  Number.isInteger(Number(partido.marcador_a)) &&
  Number.isInteger(Number(partido.marcador_b)) &&
  Number(partido.marcador_a) >= 0 &&
  Number(partido.marcador_b) >= 0;

const agregarCelda = (fila, valor, encabezado = false) => {
  const celda = document.createElement(encabezado ? "th" : "td");
  celda.textContent = String(valor);
  fila.append(celda);
};

const renderizarClasificacion = (partidos) => {
  const posiciones = calcularPosiciones(partidos, { permitirPendientes: true });
  const pendientes = partidos.filter((partido) => !esResultadoValido(partido)).length;
  filasClasificacion.replaceChildren();

  posiciones.forEach((equipo) => {
    const fila = document.createElement("tr");
    [
      equipo.grupo,
      equipo.posicion,
      equipo.equipo,
      equipo.pj,
      equipo.pg,
      equipo.pe,
      equipo.pp,
      equipo.puntos,
    ].forEach((valor) => agregarCelda(fila, valor));
    filasClasificacion.append(fila);
  });

  contenedorClasificacion.hidden = posiciones.length === 0;
  clasificacionVacia.hidden = posiciones.length > 0;
  if (posiciones.length === 0) {
    clasificacionVacia.textContent = "Todavía no se han generado partidos para la fase de grupos.";
  }
  if (!partidos.length) {
    estadoClasificacion.textContent = "La clasificación se actualizará cuando se generen los partidos.";
  } else {
    const reglaPuntos = "Victoria: 3 puntos; empate: 1; derrota: 0. ";
    const estadoResultados = pendientes
      ? `${pendientes} partido${pendientes === 1 ? " está" : "s están"} pendiente${pendientes === 1 ? "" : "s"} de resultado; no suma${pendientes === 1 ? "" : "n"} estadísticas.`
      : "Todos los resultados disponibles están validados.";
    estadoClasificacion.textContent = reglaPuntos + estadoResultados;
  }
};

const crearParticipante = (nombre, esGanador) => {
  const elemento = document.createElement("p");
  elemento.className = esGanador ? "bracket-participante bracket-ganador" : "bracket-participante";
  elemento.textContent = nombre || "Por definir";
  return elemento;
};

const crearTarjetaPartido = (partido) => {
  const tarjeta = document.createElement("article");
  tarjeta.className = "bracket-partido";

  const titulo = document.createElement("h4");
  titulo.textContent = `Partido ${partido.numero}`;

  const resultadoValido = esResultadoValido(partido);
  const marcadorA = Number(partido.marcador_a);
  const marcadorB = Number(partido.marcador_b);
  const ganadorA = resultadoValido && marcadorA > marcadorB;
  const ganadorB = resultadoValido && marcadorB > marcadorA;
  const enfrentamiento = document.createElement("div");
  enfrentamiento.className = "bracket-enfrentamiento";
  enfrentamiento.append(
    crearParticipante(partido.participante_a, ganadorA),
    crearParticipante(partido.participante_b, ganadorB)
  );

  const estado = document.createElement("p");
  estado.className = "bracket-estado";
  if (partido.estado === "pase_directo") {
    estado.textContent = "Pase directo a la siguiente ronda";
  } else if (resultadoValido) {
    estado.textContent = `Resultado: ${marcadorA}–${marcadorB}`;
  } else {
    estado.textContent = "Pendiente";
  }

  tarjeta.append(titulo, enfrentamiento, estado);
  return tarjeta;
};

const renderizarLlaves = (partidos) => {
  bracketTorneo.replaceChildren();
  llavesVacias.hidden = partidos.length > 0;
  if (!partidos.length) {
    llavesVacias.textContent = "Todavía no se han generado enfrentamientos para este torneo.";
    return;
  }

  llavesVacias.textContent = "";
  const fases = [...new Set(partidos.map((partido) => partido.fase))].sort(
    (faseA, faseB) =>
      (ordenFases.get(faseA) ?? Number.MAX_SAFE_INTEGER) -
      (ordenFases.get(faseB) ?? Number.MAX_SAFE_INTEGER)
  );

  fases.forEach((fase) => {
    const ronda = document.createElement("section");
    ronda.className = "bracket-ronda";
    const titulo = document.createElement("h3");
    titulo.textContent = nombresFases[fase] || fase;

    const lista = document.createElement("div");
    lista.className = "bracket-partidos";
    partidos
      .filter((partido) => partido.fase === fase)
      .sort((a, b) => Number(a.numero) - Number(b.numero))
      .forEach((partido) => lista.append(crearTarjetaPartido(partido)));

    ronda.append(titulo, lista);
    bracketTorneo.append(ronda);
  });
};

const mostrarDatosTorneo = (torneo) => {
  const formato = torneo.formato || "Llaves (Eliminación Directa)";
  const imagen = document.getElementById("imagen-torneo");
  const contenedorImagen = document.getElementById("contenedor-imagen-torneo");

  document.getElementById("nombre-torneo").textContent = torneo.nombre || "Torneo sin nombre";
  document.getElementById("deporte-torneo").textContent = torneo.deporte || "Deporte no especificado";
  document.getElementById("formato-torneo").textContent = formato;
  document.getElementById("fechas-torneo").textContent =
    `${formatearFecha(torneo.fecha_inicio)} – ${formatearFecha(torneo.fecha_fin)}`;
  const estadoInscripcion = document.getElementById("estado-inscripcion-torneo");
  const estado = obtenerEstadoInscripcion(torneo);
  estadoInscripcion.textContent = etiquetaEstadoInscripcion(estado);
  estadoInscripcion.className = claseEstadoInscripcion(estado);

  if (torneo.imagen_url) {
    imagen.src = torneo.imagen_url;
    imagen.alt = `Imagen de ${torneo.nombre || "este torneo"}`;
    imagen.addEventListener("error", () => {
      contenedorImagen.hidden = true;
    }, { once: true });
    contenedorImagen.hidden = false;
  }
  detalleTorneo.hidden = false;
};

const cargarDetalleTorneo = async () => {
  if (!idTorneo) {
    mostrarEstado("No se indicó el identificador del torneo en la dirección.", true);
    return;
  }

  const { data: torneo, error: errorTorneo } = await supabaseClient
    .from("torneos")
    .select("id, nombre, deporte, formato, imagen_url, fecha_inicio, fecha_fin, estado")
    .eq("id", idTorneo)
    .maybeSingle();
  if (errorTorneo) throw errorTorneo;
  if (!torneo) {
    mostrarEstado("No encontramos el torneo solicitado.", true);
    return;
  }

  mostrarDatosTorneo(torneo);
  const tipoFormato = obtenerTipoFormato(torneo.formato || "Llaves (Eliminación Directa)");
  if (tipoFormato === "grupos") {
    vistaClasificacion.hidden = false;
    const { data: partidos, error } = await supabaseClient
      .from("partidos")
      .select(columnasPartido)
      .eq("torneo_id", torneo.id)
      .eq("fase", "grupos")
      .order("grupo", { ascending: true })
      .order("numero", { ascending: true });
    if (error) throw error;
    renderizarClasificacion(partidos || []);
    mostrarEstado("");
    return;
  }

  vistaLlaves.hidden = false;
  const { data: partidos, error } = await supabaseClient
    .from("partidos")
    .select(columnasPartido)
    .eq("torneo_id", torneo.id)
    .in("fase", fasesEliminatorias)
    .order("numero", { ascending: true });
  if (error) throw error;
  renderizarLlaves(partidos || []);
  mostrarEstado("");
};

cargarPanelNotificacionesDeUsuario().catch((error) => {
  console.error("No se pudo comprobar la sesión para mostrar notificaciones.", error);
});

async function cargarPanelNotificacionesDeUsuario() {
  const { data: sesion, error } = await supabaseClient.auth.getSession();
  if (error) throw error;
  if (sesion.session?.user) {
    agregarPanelNotificaciones(document.getElementById("nav-cuenta"));
  }
}

cargarDetalleTorneo().catch((error) => {
  console.error("No se pudo cargar el detalle del torneo.", error);
  mostrarEstado("No se pudo cargar el torneo y sus resultados. Intenta de nuevo más tarde.", true);
});
