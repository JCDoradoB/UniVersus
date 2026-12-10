import { supabaseClient } from "./supabase.js";
import { puedeGestionarEventos } from "./roles.js";
import { agregarPanelNotificaciones } from "./notificaciones.js";
import {
  columnasPartido,
  fasesEliminatorias,
  generarCrucesFaseFinal,
} from "./fase-final.js";
import {
  calcularPosiciones,
  esDeportePorSets,
  esResultadoFinalizado,
  formatearResultadoPartido,
  todosLosPartidosFinalizados,
} from "./torneos-utils.js";

const mensajeEvento = document.getElementById("mensaje-sorteo-evento");
const detalleEvento = document.getElementById("detalle-sorteo-evento");
const descripcionSorteo = document.getElementById("sorteo-descripcion");
const botonSorteo = document.getElementById("iniciar-sorteo");
const controlCantidadGrupos = document.getElementById("control-cantidad-grupos");
const cantidadGrupos = document.getElementById("cantidad-grupos");
const nombreA = document.getElementById("sorteo-nombre-a");
const nombreB = document.getElementById("sorteo-nombre-b");
const estadoSorteo = document.getElementById("estado-sorteo");
const mensajeVacio = document.getElementById("mensaje-sorteo-vacio");
const listaResultados = document.getElementById("lista-resultados-sorteo");
const seccionPartidos = document.getElementById("seccion-partidos");
const estadoPartidos = document.getElementById("estado-partidos");
const listaPartidos = document.getElementById("lista-partidos");
const seccionPosiciones = document.getElementById("seccion-posiciones");
const filasPosiciones = document.getElementById("filas-posiciones");
const controlesFaseFinal = document.getElementById("controles-fase-final");
const botonFaseFinal = document.getElementById("generar-fase-final");
const estadoFaseFinal = document.getElementById("estado-fase-final");
const listaFaseFinal = document.getElementById("lista-fase-final");
const idEvento = new URLSearchParams(window.location.search).get("evento");
const setsVacios = Object.fromEntries(
  [1, 2, 3, 4, 5].flatMap((numero) => [[`set${numero}_a`, null], [`set${numero}_b`, null]])
);
const formatoLlaves = "Llaves (Eliminación Directa)";
const minimoParticipantesGrupos = 6;
let torneoActual = null;
let participantes = [];
let partidosGrupos = [];
let partidosEliminatoria = [];
let partidosEliminatorias = [];

const mostrarMensaje = (texto) => {
  mensajeEvento.textContent = texto;
  mensajeEvento.hidden = false;
};

const mostrarEstadoPartidos = (texto, esError = false) => {
  estadoPartidos.textContent = texto;
  estadoPartidos.className = esError ? "mensaje-error visible" : "sorteo-estado";
  estadoPartidos.hidden = !texto;
};

const esFormatoDeGrupos = () =>
  String(torneoActual?.formato || "")
    .trim()
    .toLocaleLowerCase("es")
    .includes("fase de grupos");

const obtenerParticipantes = (inscripciones, modalidad) => {
  if (modalidad !== "equipos") {
    return inscripciones
      .map((inscripcion) => inscripcion.nombre_capitan?.trim())
      .filter(Boolean);
  }

  const equiposVistos = new Set();
  return inscripciones.reduce((equipos, inscripcion) => {
    const nombreEquipo =
      inscripcion.nombre_equipo?.trim() || inscripcion.nombre_capitan?.trim();
    if (!nombreEquipo) return equipos;

    const clave = nombreEquipo.toLocaleLowerCase();
    if (equiposVistos.has(clave)) return equipos;

    equiposVistos.add(clave);
    equipos.push(nombreEquipo);
    return equipos;
  }, []);
};

const obtenerIndiceAleatorio = (maximo) => {
  if (!window.crypto || !window.crypto.getRandomValues) {
    throw new Error(
      "Este navegador no ofrece aleatoriedad segura. Abre el proyecto desde localhost o HTTPS."
    );
  }

  const limite = Math.floor(0x100000000 / maximo) * maximo;
  const valor = new Uint32Array(1);
  for (let intento = 0; intento < 64; intento++) {
    window.crypto.getRandomValues(valor);
    if (valor[0] < limite) return valor[0] % maximo;
  }

  throw new Error("No se pudo obtener un número aleatorio.");
};

const mezclarFisherYates = (elementos) => {
  for (let indice = elementos.length - 1; indice > 0; indice--) {
    const otroIndice = obtenerIndiceAleatorio(indice + 1);
    [elementos[indice], elementos[otroIndice]] = [
      elementos[otroIndice],
      elementos[indice],
    ];
  }

  return elementos;
};

const generarBracketAleatorio = (torneoId, competidores) => {
  if (!Array.isArray(competidores) || competidores.length === 0) {
    throw new Error("No hay participantes inscritos.");
  }

  const mezclados = mezclarFisherYates([...competidores]);
  const participanteConPase =
    mezclados.length % 2 === 1 ? mezclados.pop() : null;
  const partidos = [];
  let numero = 1;

  for (let indice = 0; indice < mezclados.length; indice += 2) {
    partidos.push({
      torneo_id: torneoId,
      fase: "eliminatoria",
      grupo: "",
      numero: numero++,
      participante_a: mezclados[indice],
      participante_b: mezclados[indice + 1],
      estado: "programado",
    });
  }

  if (participanteConPase !== null) {
    partidos.push({
      torneo_id: torneoId,
      fase: "eliminatoria",
      grupo: "",
      numero,
      participante_a: participanteConPase,
      participante_b: null,
      estado: "pase_directo",
    });
  }

  return partidos;
};

const animarNombre = (elemento, nombreFinal, indiceInicial) =>
  new Promise((resolve) => {
    const reducirMovimiento = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducirMovimiento || participantes.length < 2) {
      elemento.textContent = nombreFinal;
      resolve();
      return;
    }

    elemento.classList.add("sorteo-animando");
    let indice = indiceInicial;
    const intervalo = window.setInterval(() => {
      elemento.textContent = participantes[indice % participantes.length];
      indice++;
    }, 65);

    window.setTimeout(() => {
      window.clearInterval(intervalo);
      elemento.textContent = nombreFinal;
      elemento.classList.remove("sorteo-animando");
      resolve();
    }, 900);
  });

const agregarResultado = (texto) => {
  const resultado = document.createElement("li");
  resultado.textContent = texto;
  listaResultados.append(resultado);
};

const cargarPartidosTorneo = async (torneoId) => {
  const { data, error } = await supabaseClient
    .from("partidos")
    .select(columnasPartido)
    .eq("torneo_id", torneoId)
    .order("fase", { ascending: true })
    .order("grupo", { ascending: true })
    .order("numero", { ascending: true });

  if (error) throw error;
  return data || [];
};

const marcarSorteoRealizado = async (torneoId) => {
  const { data, error } = await supabaseClient
    .from("torneos")
    .update({ estado_sorteo: "realizado" })
    .eq("id", torneoId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("No se pudo actualizar el estado del sorteo.");
  torneoActual.estado_sorteo = "realizado";
};

const insertarPartidos = async (partidos) => {
  if (!partidos.length) throw new Error("No hay enfrentamientos para guardar.");

  const { data, error } = await supabaseClient
    .from("partidos")
    .insert(partidos)
    .select(columnasPartido);

  if (error) throw error;
  return data || [];
};

export const generarSorteoPorGrupos = async (torneoId, competidores, cantidad = 2) => {
  if (
    !Array.isArray(competidores) ||
    ![2, 4].includes(cantidad) ||
    competidores.length < cantidad * 2
  ) {
    throw new Error(`Se necesitan al menos ${cantidad * 2} participantes para formar ${cantidad} grupos.`);
  }

  const mezclados = mezclarFisherYates([...competidores]);
  const grupos = Array.from({ length: cantidad }, (_, indice) => ({
    nombre: String.fromCharCode(65 + indice),
    integrantes: [],
  }));
  mezclados.forEach((competidor, indice) => {
    grupos[indice % cantidad].integrantes.push(competidor);
  });
  const partidos = grupos.flatMap(({ nombre, integrantes }) => {
    const encuentros = [];
    for (let indiceA = 0; indiceA < integrantes.length; indiceA++) {
      for (let indiceB = indiceA + 1; indiceB < integrantes.length; indiceB++) {
        encuentros.push({
          torneo_id: torneoId,
          fase: "grupos",
          grupo: nombre,
          numero: encuentros.length + 1,
          participante_a: integrantes[indiceA],
          participante_b: integrantes[indiceB],
          estado: "programado",
        });
      }
    }
    return encuentros;
  });

  return insertarPartidos(partidos);
};

const crearCeldaPosicion = (fila, valor) => {
  const celda = document.createElement("td");
  celda.textContent = String(valor);
  fila.append(celda);
};

const renderizarPosiciones = (posiciones) => {
  filasPosiciones.replaceChildren();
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
      equipo.dg,
      equipo.puntos,
    ].forEach((valor) => crearCeldaPosicion(fila, valor));
    filasPosiciones.append(fila);
  });
  seccionPosiciones.hidden = posiciones.length === 0;
};

const crearPartidoCard = (partido, permiteResultado) => {
  const tarjeta = document.createElement("article");
  tarjeta.className = "partido-card";

  const titulo = document.createElement("h5");
  titulo.textContent = `Partido ${partido.numero}`;
  tarjeta.append(titulo);

  const enfrentamiento = document.createElement("p");
  enfrentamiento.className = "partido-enfrentamiento";
  enfrentamiento.textContent = `${partido.participante_a} vs ${
    partido.participante_b || "Pase directo"
  }`;
  tarjeta.append(enfrentamiento);

  if (
    !permiteResultado ||
    !partido.participante_b ||
    esDeportePorSets(torneoActual?.deporte)
  ) {
    const estado = document.createElement("p");
    estado.className = "partido-estado";
    estado.textContent =
      partido.estado === "pase_directo"
        ? "Pase directo"
        : esResultadoFinalizado(partido)
          ? `Resultado finalizado: ${formatearResultadoPartido(partido)}`
          : "Pendiente";
    tarjeta.append(estado);
    if (permiteResultado && partido.participante_b && esDeportePorSets(torneoActual?.deporte)) {
      const enlaceGestion = document.createElement("a");
      enlaceGestion.className = "btn btn-secundario";
      enlaceGestion.href = "gestion-eventos.html";
      enlaceGestion.textContent = "Gestionar sets desde el panel de eventos";
      tarjeta.append(enlaceGestion);
    }
    return tarjeta;
  }

  const formularioMarcador = document.createElement("form");
  formularioMarcador.className = "marcador-partido";
  const identificador = String(partido.id).replace(/[^a-zA-Z0-9_-]/g, "");
  const entradaA = document.createElement("input");
  entradaA.id = `marcador-${identificador}-a`;
  entradaA.name = "marcador_a";
  entradaA.type = "number";
  entradaA.min = "0";
  entradaA.step = "1";
  entradaA.required = true;
  entradaA.value = partido.marcador_a ?? "";
  entradaA.disabled = partidosEliminatorias.length > 0;

  const etiquetaA = document.createElement("label");
  etiquetaA.htmlFor = entradaA.id;
  etiquetaA.textContent = partido.participante_a;

  const entradaB = document.createElement("input");
  entradaB.id = `marcador-${identificador}-b`;
  entradaB.name = "marcador_b";
  entradaB.type = "number";
  entradaB.min = "0";
  entradaB.step = "1";
  entradaB.required = true;
  entradaB.value = partido.marcador_b ?? "";
  entradaB.disabled = partidosEliminatorias.length > 0;

  const etiquetaB = document.createElement("label");
  etiquetaB.htmlFor = entradaB.id;
  etiquetaB.textContent = partido.participante_b;

  const bloqueA = document.createElement("div");
  bloqueA.className = "marcador-campo";
  bloqueA.append(etiquetaA, entradaA);
  const separador = document.createElement("span");
  separador.className = "marcador-separador";
  separador.setAttribute("aria-hidden", "true");
  separador.textContent = "–";
  const bloqueB = document.createElement("div");
  bloqueB.className = "marcador-campo";
  bloqueB.append(etiquetaB, entradaB);

  const botonGuardar = document.createElement("button");
  botonGuardar.className = "btn btn-validar-partido";
  botonGuardar.type = "submit";
  botonGuardar.textContent =
    esResultadoFinalizado(partido) ? "Actualizar resultado" : "Guardar resultado";
  botonGuardar.disabled = partidosEliminatorias.length > 0;

  formularioMarcador.append(bloqueA, separador, bloqueB, botonGuardar);
  formularioMarcador.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioMarcador.reportValidity()) return;

    const marcadorA = Number(entradaA.value);
    const marcadorB = Number(entradaB.value);
    botonGuardar.disabled = true;
    mostrarEstadoPartidos("Guardando el resultado...");

    try {
      const { data, error } = await supabaseClient
        .from("partidos")
        .update({
          ...setsVacios,
          marcador_a: marcadorA,
          marcador_b: marcadorB,
          estado: "finalizado",
        })
        .eq("id", partido.id)
        .select(columnasPartido)
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error("No se pudo confirmar el partido actualizado.");

      partidosGrupos = partidosGrupos.map((actual) =>
        actual.id === data.id ? data : actual
      );
      renderizarPartidos();
      mostrarEstadoPartidos(
        `Resultado finalizado: ${data.participante_a} ${marcadorA}–${marcadorB} ${data.participante_b}.`
      );
    } catch (error) {
      console.error(error);
      mostrarEstadoPartidos(`No se pudo guardar el resultado: ${error.message}`, true);
      botonGuardar.disabled = false;
    }
  });

  tarjeta.append(formularioMarcador);
  if (esResultadoFinalizado(partido)) {
    const estado = document.createElement("p");
    estado.className = "partido-estado";
    estado.textContent = "Resultado finalizado";
    tarjeta.append(estado);
  }
  return tarjeta;
};

const renderizarPartidos = () => {
  listaPartidos.replaceChildren();
  seccionPartidos.hidden = false;

  if (esFormatoDeGrupos()) {
    const grupos = [...new Set(partidosGrupos.map((partido) => partido.grupo))].sort();
    grupos.forEach((grupo) => {
      const seccionGrupo = document.createElement("section");
      seccionGrupo.className = "grupo-partidos";
      const titulo = document.createElement("h4");
      titulo.textContent = `Grupo ${grupo}`;
      const equipos = new Set();
      const partidosGrupo = partidosGrupos.filter((partido) => partido.grupo === grupo);
      partidosGrupo.forEach((partido) => {
        equipos.add(partido.participante_a);
        equipos.add(partido.participante_b);
      });
      const integrantes = document.createElement("p");
      integrantes.className = "grupo-integrantes";
      integrantes.textContent = `Participantes: ${[...equipos].join(", ")}`;
      const lista = document.createElement("div");
      lista.className = "partidos-lista";
      partidosGrupo.forEach((partido) => lista.append(crearPartidoCard(partido, true)));
      seccionGrupo.append(titulo, integrantes, lista);
      listaPartidos.append(seccionGrupo);
    });

    const nombresFases = {
      cuartos: "Cuartos de final",
      semifinal: "Semifinales",
      final: "Final",
    };
    const fases = [...new Set(partidosEliminatorias.map((partido) => partido.fase))];
    fases.forEach((fase) => {
      const seccionFinal = document.createElement("section");
      seccionFinal.className = "grupo-partidos";
      const titulo = document.createElement("h4");
      titulo.textContent = nombresFases[fase] || "Eliminación directa";
      const lista = document.createElement("div");
      lista.className = "partidos-lista";
      partidosEliminatorias
        .filter((partido) => partido.fase === fase)
        .forEach((partido) => lista.append(crearPartidoCard(partido, false)));
      seccionFinal.append(titulo, lista);
      listaPartidos.append(seccionFinal);
    });
    actualizarEstadoFaseFinal();
    return;
  }

  const lista = document.createElement("div");
  lista.className = "partidos-lista";
  partidosEliminatoria.forEach((partido) =>
    lista.append(crearPartidoCard(partido, false))
  );
  listaPartidos.append(lista);
};

const actualizarEstadoFaseFinal = () => {
  controlesFaseFinal.hidden = false;
  if (partidosEliminatorias.length) {
    botonFaseFinal.disabled = true;
    botonFaseFinal.textContent = "✔ Fase final generada";
    listaFaseFinal.replaceChildren();
    partidosEliminatorias.forEach((partido) => {
      const elemento = document.createElement("li");
      elemento.textContent = `${partido.participante_a} vs ${partido.participante_b}`;
      listaFaseFinal.append(elemento);
    });
    listaFaseFinal.hidden = false;
  } else {
    listaFaseFinal.replaceChildren();
    listaFaseFinal.hidden = true;
    botonFaseFinal.textContent = "Generar Cruces de Fase Final";
    const todosValidados = todosLosPartidosFinalizados(partidosGrupos);
    botonFaseFinal.disabled = !todosValidados;
    if (todosValidados) {
      renderizarPosiciones(calcularPosiciones(partidosGrupos));
      estadoFaseFinal.textContent =
        "Todos los resultados están finalizados. Ya puedes generar los cruces de fase final.";
    } else {
      seccionPosiciones.hidden = true;
      filasPosiciones.replaceChildren();
      const pendientes = partidosGrupos.filter((partido) => !esResultadoFinalizado(partido)).length;
      estadoFaseFinal.textContent = `Finaliza los ${pendientes} partidos pendientes para calcular las posiciones.`;
    }
  }
};

const presentarResultadosSorteo = async (partidos, fase) => {
  listaResultados.replaceChildren();
  mensajeVacio.hidden = partidos.length > 0;

  if (fase === "grupos") {
    const grupos = [...new Set(partidos.map((partido) => partido.grupo))].sort();
    grupos.forEach((grupo) => {
      const integrantes = new Set();
      const partidosGrupo = partidos.filter((partido) => partido.grupo === grupo);
      partidosGrupo.forEach((partido) => {
        integrantes.add(partido.participante_a);
        integrantes.add(partido.participante_b);
      });
      agregarResultado(
        `Grupo ${grupo}: ${[...integrantes].join(", ")} (${partidosGrupo.length} enfrentamientos)`
      );
    });

    const primerPartido = partidos[0];
    if (primerPartido) {
      await Promise.all([
        animarNombre(nombreA, primerPartido.participante_a, 0),
        animarNombre(nombreB, primerPartido.participante_b, 1),
      ]);
    }
    return;
  }

  let primerEnfrentamiento;
  partidos.forEach((partido) => {
    if (partido.participante_b) {
      if (!primerEnfrentamiento) primerEnfrentamiento = partido;
      agregarResultado(
        `Enfrentamiento ${partido.numero}: ${partido.participante_a} vs ${partido.participante_b}`
      );
    } else {
      nombreA.textContent = partido.participante_a;
      nombreB.textContent = "Pase directo";
      agregarResultado(`Pase directo para ${partido.participante_a}`);
    }
  });

  if (primerEnfrentamiento) {
    await Promise.all([
      animarNombre(nombreA, primerEnfrentamiento.participante_a, 0),
      animarNombre(nombreB, primerEnfrentamiento.participante_b, 1),
    ]);
  }
};

const actualizarDescripcionGrupos = () => {
  const cantidad = Number(cantidadGrupos.value);
  const grupos = Array.from({ length: cantidad }, (_, indice) =>
    String.fromCharCode(65 + indice)
  ).join(", ");
  descripcionSorteo.textContent = `${participantes.length} ${
    torneoActual.modalidad === "equipos" ? "equipos" : "participantes"
  } inscritos. Se repartirán equilibradamente en los grupos ${grupos}; clasifican los dos primeros de cada grupo.`;
};

const cargarEvento = async () => {
  const { data: sesionData, error: errorSesion } = await supabaseClient.auth.getSession();
  if (errorSesion) throw errorSesion;

  const usuario = sesionData.session?.user;
  if (!usuario) {
    window.location.replace("login.html");
    return;
  }

  const { data: perfil, error: errorPerfil } = await supabaseClient
    .from("perfiles")
    .select("rol")
    .eq("id", usuario.id)
    .single();
  if (errorPerfil) throw errorPerfil;

  if (!puedeGestionarEventos(perfil.rol)) {
    window.location.replace("../index.html#torneos");
    return;
  }

  document.getElementById("nav-gestionar-eventos").hidden = false;
  document.getElementById("nav-gestion-partidos").hidden = false;
  agregarPanelNotificaciones(document.querySelector(".nav-links"), perfil.rol);

  if (!idEvento) {
    mostrarMensaje("No se recibió el ID del evento. Vuelve a Gestión de eventos y selecciona uno.");
    return;
  }

  const { data: evento, error: errorEvento } = await supabaseClient
    .from("torneos")
    .select("id, nombre, deporte, modalidad, formato, estado_sorteo")
    .eq("id", idEvento)
    .maybeSingle();
  if (errorEvento) throw errorEvento;

  if (!evento) {
    mostrarMensaje("No encontramos ese evento. Vuelve a Gestión de eventos y selecciona uno.");
    return;
  }
  torneoActual = evento;

  const { data: inscripciones, error: errorInscripciones } = await supabaseClient
    .from("inscripciones")
    .select("nombre_equipo, nombre_capitan, created_at")
    .eq("torneo_id", evento.id)
    .order("created_at", { ascending: true });
  if (errorInscripciones) throw errorInscripciones;

  participantes = obtenerParticipantes(inscripciones || [], evento.modalidad);
  document.getElementById("sorteo-evento-nombre").textContent =
    evento.nombre || "Sin nombre";
  document.getElementById("sorteo-evento-deporte").textContent =
    evento.deporte || "Sin especificar";
  document.getElementById("sorteo-evento-modalidad").textContent =
    evento.modalidad === "equipos" ? "Por equipos" : "Individual";
  document.getElementById("sorteo-evento-formato").textContent =
    evento.formato || "Llaves (Eliminación Directa)";
  const esGrupos = esFormatoDeGrupos();
  if (esGrupos) {
    cantidadGrupos.querySelector('option[value="4"]').disabled = participantes.length < 8;
    actualizarDescripcionGrupos();
  } else {
    descripcionSorteo.textContent = `${participantes.length} ${
      evento.modalidad === "equipos" ? "equipos" : "participantes"
    } inscritos. Se sortearán en llaves de eliminación directa.`;
  }
  mensajeVacio.textContent = participantes.length
    ? "Los enfrentamientos aparecerán aquí."
    : "No hay participantes inscritos para sortear.";
  estadoSorteo.textContent = participantes.length
    ? "Pulsa «Iniciar sorteo» para generar y guardar los enfrentamientos."
    : "Este evento todavía no tiene inscripciones.";
  detalleEvento.hidden = false;
  mensajeEvento.hidden = true;

  const partidosIniciales = await cargarPartidosTorneo(evento.id);
  const sorteoRealizado =
    partidosIniciales.length > 0 || torneoActual.estado_sorteo !== "borrador";
  partidosGrupos = partidosIniciales.filter((partido) => partido.fase === "grupos");
  partidosEliminatorias = partidosIniciales.filter((partido) =>
    fasesEliminatorias.includes(partido.fase)
  );
  partidosEliminatoria = partidosEliminatorias;

  if (esGrupos) {
    controlesFaseFinal.hidden = !partidosGrupos.length;
    controlCantidadGrupos.hidden = sorteoRealizado;
    if (partidosGrupos.length) {
      botonSorteo.disabled = true;
      botonSorteo.textContent = "✔ Sorteo Realizado";
      await presentarResultadosSorteo(partidosGrupos, "grupos");
      renderizarPartidos();
      if (partidosEliminatorias.length) {
        renderizarPosiciones(calcularPosiciones(partidosGrupos));
      }
      estadoSorteo.textContent = "Los partidos de grupos se cargaron desde la base de datos.";
      return;
    }
    if (sorteoRealizado) {
      botonSorteo.disabled = true;
      botonSorteo.textContent = "✔ Sorteo Realizado";
      estadoSorteo.textContent =
        "Este torneo ya tiene partidos. Usa «Reiniciar Torneo» en gestión de eventos para volver a sortear.";
      return;
    }
    botonSorteo.disabled = participantes.length < 4;
    if (participantes.length < 4) {
      estadoSorteo.textContent = "Se necesitan al menos 4 participantes para formar dos grupos.";
    }
    return;
  }

  if (sorteoRealizado) {
    botonSorteo.disabled = true;
    botonSorteo.textContent = "✔ Sorteo Realizado";
    await presentarResultadosSorteo(partidosEliminatoria, "eliminatoria");
    renderizarPartidos();
    estadoSorteo.textContent = "Los enfrentamientos se cargaron desde la base de datos.";
    return;
  }

  botonSorteo.disabled = participantes.length === 0;
};

const iniciarSorteo = async () => {
  if (!participantes.length || !torneoActual) return;

  botonSorteo.disabled = true;
  botonSorteo.textContent = "Sorteando...";
  estadoSorteo.textContent = "Mezclando inscripciones...";
  listaResultados.replaceChildren();
  mensajeVacio.hidden = true;
  nombreA.textContent = "—";
  nombreB.textContent = "—";

  try {
    const partidosExistentes = await cargarPartidosTorneo(torneoActual.id);
    if (
      partidosExistentes.length > 0 ||
      torneoActual.estado_sorteo !== "borrador"
    ) {
      botonSorteo.disabled = true;
      botonSorteo.textContent = "✔ Sorteo Realizado";
      estadoSorteo.textContent =
        "Este torneo ya tiene partidos. Usa «Reiniciar Torneo» en gestión de eventos para volver a sortear.";
      return;
    }

    let formatoConvertidoALlaves = false;
    if (esFormatoDeGrupos() && participantes.length < minimoParticipantesGrupos) {
      const nombreParticipantes =
        torneoActual.modalidad === "equipos" ? "equipos" : "participantes";
      const cambiarAEliminacion = window.confirm(
        `Hay muy pocos ${nombreParticipantes} inscritos (${participantes.length} ${nombreParticipantes}) para una Fase de Grupos. ¿Deseas que el sistema genere directamente las llaves de Eliminación Directa?`
      );

      if (cambiarAEliminacion) {
        const { data, error } = await supabaseClient
          .from("torneos")
          .update({ formato: formatoLlaves })
          .eq("id", torneoActual.id)
          .select("id, formato")
          .maybeSingle();

        if (error) throw error;
        if (!data) throw new Error("No se pudo actualizar el formato del torneo.");

        torneoActual.formato = data.formato;
        formatoConvertidoALlaves = true;
        controlCantidadGrupos.hidden = true;
        document.getElementById("sorteo-evento-formato").textContent = data.formato;
        descripcionSorteo.textContent = `${participantes.length} ${nombreParticipantes} inscritos. Se sortearán en llaves de eliminación directa.`;
      }
    }

    if (esFormatoDeGrupos()) {
      const gruposSeleccionados = Number(cantidadGrupos.value);
      if (participantes.length < gruposSeleccionados * 2) {
        throw new Error(
          `Se necesitan al menos ${gruposSeleccionados * 2} participantes para formar ${gruposSeleccionados} grupos.`
        );
      }
      partidosGrupos = await generarSorteoPorGrupos(
        torneoActual.id,
        participantes,
        gruposSeleccionados
      );
      await marcarSorteoRealizado(torneoActual.id);
      controlCantidadGrupos.hidden = true;
      await presentarResultadosSorteo(partidosGrupos, "grupos");
      botonSorteo.textContent = "✔ Sorteo Realizado";
      estadoSorteo.textContent =
        "Grupos y enfrentamientos guardados. Registra los resultados para calcular las posiciones.";
      controlesFaseFinal.hidden = false;
      renderizarPartidos();
      mostrarEstadoPartidos("Valida los resultados a medida que se jueguen los partidos.");
      return;
    }

    const filas = generarBracketAleatorio(torneoActual.id, participantes);
    partidosEliminatoria = await insertarPartidos(filas);
    partidosEliminatorias = partidosEliminatoria;
    await marcarSorteoRealizado(torneoActual.id);
    await presentarResultadosSorteo(partidosEliminatoria, "eliminatoria");
    botonSorteo.textContent = "✔ Sorteo Realizado";
    estadoSorteo.textContent = "Enfrentamientos de eliminación directa guardados.";
    renderizarPartidos();
    if (formatoConvertidoALlaves) {
      window.location.replace(
        `detalle-torneo.html?torneo=${encodeURIComponent(torneoActual.id)}#vista-llaves`
      );
    }
  } catch (error) {
    console.error(error);
    const detalleError = error instanceof Error ? error.message : String(error);
    estadoSorteo.textContent =
      `No se pudo generar el bracket, revisa los inscritos. ${detalleError}`;
    try {
      const partidosExistentes = await cargarPartidosTorneo(torneoActual.id);
      const sorteoFinalizado =
        partidosExistentes.length > 0 || torneoActual.estado_sorteo !== "borrador";
      botonSorteo.disabled = sorteoFinalizado;
      botonSorteo.textContent = sorteoFinalizado
        ? "✔ Sorteo Realizado"
        : "Iniciar sorteo";
    } catch (errorVerificacion) {
      console.error("No se pudo comprobar el estado del sorteo tras el error.", errorVerificacion);
      botonSorteo.disabled = true;
      botonSorteo.textContent = "Sorteo no disponible";
    }
  }
};

const guardarCrucesFaseFinal = async () => {
  botonFaseFinal.disabled = true;
  botonFaseFinal.textContent = "Generando cruces...";
  try {
    const resultado = await generarCrucesFaseFinal(torneoActual.id);
    partidosEliminatorias = resultado.partidos;
    renderizarPosiciones(resultado.posiciones);
    renderizarPartidos();
    estadoFaseFinal.textContent = `${
      resultado.fase === "cuartos" ? "Cuartos de final" : "Semifinales"
    } generados correctamente.`;
  } catch (error) {
    console.error(error);
    estadoFaseFinal.textContent = `No se pudo generar la fase final: ${error.message}`;
    botonFaseFinal.disabled = false;
    botonFaseFinal.textContent = "Generar Cruces de Fase Final";
  }
};

botonSorteo.addEventListener("click", iniciarSorteo);
botonFaseFinal.addEventListener("click", guardarCrucesFaseFinal);
cantidadGrupos.addEventListener("change", actualizarDescripcionGrupos);

document.getElementById("cerrar-sesion").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    console.error(error);
    mostrarMensaje("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    return;
  }

  window.location.replace("login.html");
});

cargarEvento().catch((error) => {
  console.error(error);
  mostrarMensaje(`No se pudo cargar el evento. ${error.message}`);
});
