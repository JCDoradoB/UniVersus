import { supabaseClient } from "./supabase.js";
import {
  columnasPartido,
  fasesEliminatorias,
  generarCrucesFaseFinal,
} from "./fase-final.js";
import {
  calcularPosiciones,
  claseEstadoInscripcion,
  etiquetaEstadoInscripcion,
  esResultadoFinalizado,
  formatearResultadoPartido,
  obtenerEstadoInscripcion,
} from "./torneos-utils.js";
import { puedeGestionarEventos } from "./roles.js";
import { agregarPanelNotificaciones } from "./notificaciones.js";

const idTorneo = new URLSearchParams(window.location.search).get("torneo");
const ordenFases = new Map(fasesEliminatorias.map((fase, indice) => [fase, indice]));
const nombresFases = {
  eliminatoria: "Eliminación directa",
  cuartos: "Cuartos de final",
  semifinal: "Semifinales",
  final: "Final",
};

const estadoDetalle = document.getElementById("estado-detalle-torneo");
const detalleTorneo = document.getElementById("detalle-torneo");
const estadoClasificacion = document.getElementById("estado-clasificacion");
const clasificacionVacia = document.getElementById("clasificacion-vacia");
const contenedorClasificacion = document.getElementById("contenedor-clasificacion");
const filasClasificacion = document.getElementById("filas-clasificacion");
const llavesVacias = document.getElementById("llaves-vacias");
const bracketTorneo = document.getElementById("bracket-torneo");
const pestanaGrupos = document.getElementById("pestana-grupos");
const pestanaLlaves = document.getElementById("pestana-llaves");
const controlesGenerarCruces = document.getElementById("controles-cruces-fase-final");
const botonGenerarCruces = document.getElementById("generar-cruces-fase-final");
const estadoGenerarCruces = document.getElementById("estado-generar-cruces");
const pestanasDetalle = [...document.querySelectorAll(".detalle-pestana")];
let usuarioPuedeGestionarEventos = false;
let torneoTieneFaseGrupos = false;
let partidosGruposActuales = [];
let partidosEliminatoriosActuales = [];

const seleccionarPestana = (pestanaActiva) => {
  pestanasDetalle.forEach((pestana) => {
    const seleccionada = pestana === pestanaActiva;
    pestana.setAttribute("aria-selected", String(seleccionada));
    pestana.tabIndex = seleccionada ? 0 : -1;
    document.getElementById(pestana.getAttribute("aria-controls")).hidden = !seleccionada;
  });
};

pestanasDetalle.forEach((pestana) => {
  pestana.addEventListener("click", () => seleccionarPestana(pestana));
});

document.querySelector('[role="tablist"]').addEventListener("keydown", (evento) => {
  const teclasMovimiento = ["ArrowLeft", "ArrowRight", "Home", "End"];
  if (!teclasMovimiento.includes(evento.key)) return;
  evento.preventDefault();

  const pestanasHabilitadas = pestanasDetalle.filter((pestana) => !pestana.disabled);
  const indiceActual = pestanasHabilitadas.findIndex((pestana) => pestana === document.activeElement);
  const desplazamiento = evento.key === "ArrowLeft" ? -1 : 1;
  const indiceSiguiente =
    evento.key === "Home"
      ? 0
      : evento.key === "End"
        ? pestanasHabilitadas.length - 1
        : (indiceActual + desplazamiento + pestanasHabilitadas.length) %
          pestanasHabilitadas.length;
  const siguiente = pestanasHabilitadas[indiceSiguiente];
  siguiente.focus();
  seleccionarPestana(siguiente);
});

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
  esResultadoFinalizado(partido) &&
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
      : "Todos los resultados disponibles están finalizados.";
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
  tarjeta.append(titulo);

  const estado = document.createElement("p");
  estado.className = "bracket-estado";
  if (partido.estado === "pase_directo") {
    const enfrentamiento = document.createElement("div");
    enfrentamiento.className = "bracket-enfrentamiento";
    enfrentamiento.append(
      crearParticipante(partido.participante_a, true),
      crearParticipante(partido.participante_b, false)
    );
    tarjeta.append(enfrentamiento);
    estado.textContent = "Pase directo a la siguiente ronda";
  } else if (resultadoValido) {
    const resultado = document.createElement("p");
    resultado.className = "bracket-resultado";
    resultado.setAttribute(
      "aria-label",
      `Marcador final: ${partido.participante_a} ${marcadorA} a ${marcadorB} ${partido.participante_b}`
    );
    const equipoA = document.createElement("span");
    equipoA.className = ganadorA
      ? "bracket-resultado-equipo bracket-ganador"
      : "bracket-resultado-equipo";
    equipoA.textContent = partido.participante_a;
    const puntosA = document.createElement("strong");
    puntosA.className = ganadorA ? "bracket-resultado-puntos bracket-ganador" : "bracket-resultado-puntos";
    puntosA.textContent = String(marcadorA);
    const separador = document.createElement("span");
    separador.textContent = "-";
    separador.setAttribute("aria-hidden", "true");
    const puntosB = document.createElement("strong");
    puntosB.className = ganadorB ? "bracket-resultado-puntos bracket-ganador" : "bracket-resultado-puntos";
    puntosB.textContent = String(marcadorB);
    const equipoB = document.createElement("span");
    equipoB.className = ganadorB
      ? "bracket-resultado-equipo bracket-ganador"
      : "bracket-resultado-equipo";
    equipoB.textContent = partido.participante_b;
    resultado.append(equipoA, puntosA, separador, puntosB, equipoB);
    tarjeta.append(resultado);
    const detalleResultado = formatearResultadoPartido(partido);
    estado.textContent = detalleResultado.startsWith("Sets:")
      ? detalleResultado
      : "Resultado finalizado";
  } else {
    const enfrentamiento = document.createElement("div");
    enfrentamiento.className = "bracket-enfrentamiento";
    enfrentamiento.append(
      crearParticipante(partido.participante_a, false),
      crearParticipante(partido.participante_b, false)
    );
    tarjeta.append(enfrentamiento);
    estado.textContent = "Pendiente";
  }

  tarjeta.append(estado);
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

const actualizarControlGenerarCruces = () => {
  controlesGenerarCruces.hidden =
    !usuarioPuedeGestionarEventos ||
    !torneoTieneFaseGrupos ||
    partidosGruposActuales.length === 0;
  botonGenerarCruces.hidden = controlesGenerarCruces.hidden;
  if (controlesGenerarCruces.hidden) return;

  const faseFinalGenerada = partidosEliminatoriosActuales.length > 0;
  botonGenerarCruces.disabled = faseFinalGenerada;
  botonGenerarCruces.textContent = faseFinalGenerada
    ? "✔ Fase final generada"
    : "Generar Cruces de Fase Final";
};

const generarFaseFinalDesdeClasificacion = async () => {
  if (!usuarioPuedeGestionarEventos || !torneoTieneFaseGrupos || !idTorneo) return;

  botonGenerarCruces.disabled = true;
  botonGenerarCruces.textContent = "Generando cruces...";
  estadoGenerarCruces.hidden = false;
  estadoGenerarCruces.className = "detalle-torneo-ayuda";
  estadoGenerarCruces.textContent = "Validando resultados de la fase de grupos...";

  try {
    const resultado = await generarCrucesFaseFinal(idTorneo);
    partidosEliminatoriosActuales = [
      ...partidosEliminatoriosActuales,
      ...resultado.partidos,
    ];
    renderizarLlaves(partidosEliminatoriosActuales);
    seleccionarPestana(pestanaLlaves);
    botonGenerarCruces.disabled = true;
    botonGenerarCruces.textContent = "✔ Fase final generada";
    estadoGenerarCruces.textContent = `${
      resultado.fase === "cuartos" ? "Cuartos de final" : "Semifinales"
    } generados correctamente.`;
  } catch (error) {
    console.error("No se pudieron generar los cruces de fase final.", error);
    estadoGenerarCruces.className = "mensaje-error visible";
    estadoGenerarCruces.textContent =
      error instanceof Error
        ? error.message
        : "No se pudieron generar los cruces de fase final.";
    botonGenerarCruces.disabled = false;
    botonGenerarCruces.textContent = "Generar Cruces de Fase Final";
  }
};

botonGenerarCruces.addEventListener("click", generarFaseFinalDesdeClasificacion);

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
    imagen.alt = `Fotografía del torneo ${torneo.nombre || "universitario"} de ${
      torneo.deporte || "deporte"
    }`;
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
  pestanaGrupos.disabled = tipoFormato !== "grupos";
  if (tipoFormato === "llaves") seleccionarPestana(pestanaLlaves);
  torneoTieneFaseGrupos = tipoFormato === "grupos";
  if (torneoTieneFaseGrupos) {
    const { data: partidos, error } = await supabaseClient
      .from("partidos")
      .select(columnasPartido)
      .eq("torneo_id", torneo.id)
      .eq("fase", "grupos")
      .order("grupo", { ascending: true })
      .order("numero", { ascending: true });
    if (error) throw error;
    partidosGruposActuales = partidos || [];
    renderizarClasificacion(partidosGruposActuales);
    const { data: cruces, error: errorCruces } = await supabaseClient
      .from("partidos")
      .select(columnasPartido)
      .eq("torneo_id", torneo.id)
      .in("fase", fasesEliminatorias)
      .order("numero", { ascending: true });
    if (errorCruces) throw errorCruces;
    partidosEliminatoriosActuales = cruces || [];
    renderizarLlaves(partidosEliminatoriosActuales);
    actualizarControlGenerarCruces();
    if (
      partidosEliminatoriosActuales.length > 0 ||
      window.location.hash === "#vista-llaves"
    ) {
      seleccionarPestana(pestanaLlaves);
    }
    mostrarEstado("");
    return;
  }

  partidosGruposActuales = [];
  partidosEliminatoriosActuales = [];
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
  const usuario = sesion.session?.user;
  if (!usuario) return;

  const { data: perfil, error: errorPerfil } = await supabaseClient
    .from("perfiles")
    .select("rol")
    .eq("id", usuario.id)
    .single();
  if (errorPerfil) throw errorPerfil;

  usuarioPuedeGestionarEventos = puedeGestionarEventos(perfil.rol);
  if (usuarioPuedeGestionarEventos) {
    document.getElementById("nav-gestionar-eventos").hidden = false;
    document.getElementById("nav-gestion-partidos").hidden = false;
  }
  actualizarControlGenerarCruces();
  agregarPanelNotificaciones(document.getElementById("nav-cuenta"), perfil.rol);
}

cargarDetalleTorneo().catch((error) => {
  console.error("No se pudo cargar el detalle del torneo.", error);
  mostrarEstado("No se pudo cargar el torneo y sus resultados. Intenta de nuevo más tarde.", true);
});
