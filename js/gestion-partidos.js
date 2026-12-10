import { supabaseClient } from "./supabase.js";
import { normalizarRol, puedeGestionarEventos } from "./roles.js";
import { agregarPanelNotificaciones } from "./notificaciones.js";
import {
  crearReglasPredeterminadas,
  obtenerReglasDeporte,
  obtenerTipoDeporte,
} from "./deporte-reglas.js";
import {
  esDeportePorSets,
  esResultadoFinalizado,
  formatearResultadoPartido,
} from "./torneos-utils.js";

const selectorTorneo = document.getElementById("selector-torneo");
const deporteSeleccionado = document.getElementById("deporte-seleccionado");
const mensajePartidos = document.getElementById("mensaje-partidos");
const listaPartidos = document.getElementById("lista-partidos");
const dialogoPartido = document.getElementById("dialogo-partido");
const tituloDialogoPartido = document.getElementById("titulo-dialogo-partido");
const subtituloDialogoPartido = document.getElementById("subtitulo-dialogo-partido");
const estadoDialogoPartido = document.getElementById("estado-dialogo-partido");
const contenidoDialogoPartido = document.getElementById("contenido-dialogo-partido");
const botonReglasPersonalizadas = document.getElementById("boton-reglas-personalizadas");
const formularioReglasPersonalizadas = document.getElementById("form-reglas-personalizadas");
const camposReglasPersonalizadas = document.getElementById("campos-reglas-personalizadas");
const estadoReglasPersonalizadas = document.getElementById("estado-reglas-personalizadas");
const parametrosPagina = new URLSearchParams(window.location.search);
const columnasPartidoBase =
  "id, torneo_id, fase, grupo, numero, participante_a, participante_b, marcador_a, marcador_b, set1_a, set1_b, set2_a, set2_b, set3_a, set3_b, set4_a, set4_b, set5_a, set5_b, detalle_sets, estado";
let torneos = [];
let partidos = [];
let torneoActual = null;
let intervaloReloj = null;
const estadosEnVivo = new Map();

const normalizarTexto = (texto) =>
  String(texto || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const mostrarMensaje = (elemento, texto, esError = false) => {
  elemento.textContent = texto;
  elemento.className = esError ? "mensaje-error visible" : "mensaje";
  elemento.hidden = !texto;
};

const crearElemento = (etiqueta, clase, texto) => {
  const elemento = document.createElement(etiqueta);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
};

const agregarCampoRegla = (contenedor, nombre, etiqueta, valor, minimo, maximo) => {
  const campo = crearElemento("div", "partido-reglas-campo");
  const id = `regla-${nombre}`;
  const label = crearElemento("label", "", etiqueta);
  label.htmlFor = id;
  const entrada = document.createElement("input");
  entrada.id = id;
  entrada.name = nombre;
  entrada.type = "number";
  entrada.min = String(minimo);
  entrada.max = String(maximo);
  entrada.step = "1";
  entrada.required = true;
  entrada.value = String(valor);
  campo.append(label, entrada);
  contenedor.append(campo);
};

const agregarSelectorMejorDe = (contenedor, valor, opciones) => {
  const campo = crearElemento("div", "partido-reglas-campo");
  const label = crearElemento("label", "", "Sets o mapas (mejor de)");
  label.htmlFor = "regla-mejor-de";
  const select = document.createElement("select");
  select.id = "regla-mejor-de";
  select.name = "mejorDe";
  opciones.forEach((opcion) => {
    const option = document.createElement("option");
    option.value = String(opcion);
    option.textContent = `Mejor de ${opcion}`;
    select.append(option);
  });
  select.value = String(valor);
  campo.append(label, select);
  contenedor.append(campo);
};

const renderizarFormularioReglas = (torneo) => {
  const reglas = obtenerReglasDeporte(torneo);
  camposReglasPersonalizadas.replaceChildren();
  if (reglas.tipo === "futbol" || reglas.tipo === "futbol-sala") {
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "duracionMinutos",
      "Duración total del partido (minutos)",
      reglas.duracionMinutos,
      10,
      180
    );
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "prorrogaMinutos",
      "Duración de la prórroga (minutos)",
      reglas.prorrogaMinutos,
      1,
      60
    );
  } else if (reglas.tipo === "baloncesto") {
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "minutosPeriodo",
      "Duración de cada cuarto (minutos)",
      reglas.minutosPeriodo,
      1,
      30
    );
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "minutosProrroga",
      "Duración de la prórroga (minutos)",
      reglas.minutosProrroga,
      1,
      20
    );
  } else if (reglas.tipo === "voleibol") {
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "puntosSet",
      "Puntos para ganar cada set",
      reglas.puntosSet,
      1,
      99
    );
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "puntosSetDecisivo",
      "Puntos para ganar el set decisivo",
      reglas.puntosSetDecisivo,
      1,
      99
    );
    agregarSelectorMejorDe(camposReglasPersonalizadas, reglas.mejorDe, [3, 5]);
  } else if (reglas.tipo === "tenis-mesa") {
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "puntosSet",
      "Puntos para ganar cada set",
      reglas.puntosSet,
      1,
      99
    );
    agregarSelectorMejorDe(camposReglasPersonalizadas, reglas.mejorDe, [5, 7]);
  } else if (reglas.tipo === "tenis") {
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "puntosSet",
      "Juegos para ganar cada set",
      reglas.puntosSet,
      1,
      99
    );
    agregarSelectorMejorDe(camposReglasPersonalizadas, reglas.mejorDe, [3, 5]);
  } else if (reglas.tipo === "esports" && reglas.unidadPuntuacion === "rondas") {
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "puntosParaGanar",
      "Rondas para ganar",
      reglas.puntosParaGanar,
      1,
      99
    );
  } else if (reglas.tipo === "esports") {
    agregarSelectorMejorDe(camposReglasPersonalizadas, reglas.mejorDe, [1, 3, 5]);
  } else {
    agregarCampoRegla(
      camposReglasPersonalizadas,
      "puntosParaGanar",
      "Puntos para ganar",
      reglas.puntosParaGanar,
      1,
      99
    );
  }
};

const crearBoton = (texto, clase, alHacerClic, etiquetaAccesible = texto) => {
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = `btn ${clase || ""}`.trim();
  boton.textContent = texto;
  boton.setAttribute("aria-label", etiquetaAccesible);
  boton.addEventListener("click", alHacerClic);
  return boton;
};

const obtenerNombreFase = (fase, grupo) => {
  if (grupo) return `Grupo ${grupo}`;
  const fases = {
    eliminatoria: "Eliminatoria",
    semifinal: "Semifinal",
    final: "Final",
    cuartos: "Cuartos de final",
  };
  return fases[fase] || "Partido";
};

const obtenerEtiquetaEstado = (estado) => {
  if (estado === "en_juego") return "En Juego";
  if (esResultadoFinalizado({ estado })) return "Finalizado";
  if (estado === "pase_directo") return "Pase directo";
  return "Pendiente";
};

const obtenerClaseEstado = (estado) => {
  if (estado === "en_juego") return "partido-estado-en-juego";
  if (esResultadoFinalizado({ estado })) return "partido-estado-finalizado";
  return "partido-estado-pendiente";
};

const formatearHora = (hora) => {
  if (!hora) return "Por asignar";
  const coincidencia = String(hora).match(/^(\d{2}:\d{2})/);
  return coincidencia ? coincidencia[1] : String(hora);
};

const esFaseDeGrupos = (partido) => normalizarTexto(partido.fase) === "grupos";

const obtenerPuntosObjetivoSet = (reglas, tipo, numeroSet) =>
  tipo === "voleibol" && numeroSet === reglas.mejorDe
    ? reglas.puntosSetDecisivo
    : reglas.puntosSet;

const determinarGanadorSet = (a, b, objetivo, tipo) => {
  if (
    Math.max(a, b) < objetivo ||
    (Math.abs(a - b) < 2 &&
      !(tipo === "tenis" && Math.max(a, b) === 7 && Math.abs(a - b) === 1))
  ) {
    return null;
  }
  return a > b ? "a" : "b";
};

const obtenerTorneoSeleccionado = () =>
  torneos.find((torneo) => torneo.id === selectorTorneo.value) || null;

const obtenerDetalleSets = (partido) => {
  if (Array.isArray(partido.detalle_sets) && partido.detalle_sets.length) {
    return partido.detalle_sets;
  }
  return Array.from({ length: 5 }, (_, indice) => {
    const numero = indice + 1;
    return {
      set: numero,
      a: partido[`set${numero}_a`],
      b: partido[`set${numero}_b`],
    };
  }).filter((detalle) => detalle.a != null && detalle.b != null);
};

const construirTarjetaPartido = (partido) => {
  const tarjeta = crearElemento("article", "partido-card");
  const torneo = torneoActual;
  const encuentro = crearElemento(
    "h3",
    "partido-enfrentamiento",
    `${partido.participante_a} vs ${partido.participante_b || "Pase directo"}`
  );
  const identificacion = crearElemento(
    "p",
    "tarjeta-detalle",
    `${torneo.nombre} · ${obtenerNombreFase(partido.fase, partido.grupo)} · Partido ${partido.numero}`
  );
  const programacion = crearElemento("div", "partido-programacion");
  programacion.append(
    crearElemento("span", "", `Cancha: ${partido.cancha || "Por asignar"}`),
    crearElemento("span", "", `Hora: ${formatearHora(partido.hora)}`)
  );
  const estado = crearElemento(
    "span",
    `partido-estado ${obtenerClaseEstado(partido.estado)}`,
    obtenerEtiquetaEstado(partido.estado)
  );
  tarjeta.append(encuentro, identificacion, programacion, estado);
  if (esResultadoFinalizado(partido)) {
    tarjeta.append(
      crearElemento("p", "partido-resultado", `Resultado: ${formatearResultadoPartido(partido)}`)
    );
  }

  if (!partido.participante_b || partido.estado === "pase_directo") {
    tarjeta.append(crearElemento("p", "tarjeta-detalle", "Este cruce se resolvió por pase directo."));
    return tarjeta;
  }

  const acciones = crearElemento("div", "partido-acciones");
  const botonEnVivo = crearBoton(
    "Iniciar Mesa de Control",
    "btn-mesa-principal",
    () => iniciarMesaControl(partido, botonEnVivo),
    `Iniciar Mesa de Control: ${partido.participante_a} vs ${partido.participante_b}`
  );
  botonEnVivo.disabled = esResultadoFinalizado(partido);
  const botonResultado = crearBoton(
    "Ingresar Resultado Final",
    "btn-secundario",
    () => abrirFormularioFinal(partido),
    `Ingresar Resultado Final: ${partido.participante_a} vs ${partido.participante_b}`
  );
  acciones.append(botonEnVivo, botonResultado);
  tarjeta.append(acciones);
  return tarjeta;
};

const renderizarPartidos = () => {
  listaPartidos.replaceChildren(...partidos.map(construirTarjetaPartido));
  if (partidos.length) {
    mostrarMensaje(mensajePartidos, "");
  } else {
    mostrarMensaje(mensajePartidos, "Este torneo todavía no tiene partidos. Realiza primero el sorteo.");
  }
};

const cargarPartidos = async (torneo) => {
  torneoActual = torneo;
  deporteSeleccionado.textContent =
    `${torneo.deporte || "Deporte no especificado"} · ${torneo.nombre}`;
  renderizarFormularioReglas(torneo);
  formularioReglasPersonalizadas.hidden = true;
  botonReglasPersonalizadas.disabled = false;
  botonReglasPersonalizadas.setAttribute("aria-expanded", "false");
  mostrarMensaje(estadoReglasPersonalizadas, "");
  listaPartidos.replaceChildren();
  mostrarMensaje(mensajePartidos, "Cargando partidos...");

  const resultado = await supabaseClient
    .from("partidos")
    .select("*")
    .eq("torneo_id", torneo.id)
    .order("fase", { ascending: true })
    .order("grupo", { ascending: true })
    .order("numero", { ascending: true });

  if (resultado.error) {
    console.error("No se pudieron cargar los partidos.", resultado.error);
    mostrarMensaje(
      mensajePartidos,
      `No se pudieron cargar los partidos: ${resultado.error.message}`,
      true
    );
    return;
  }

  partidos = resultado.data || [];
  renderizarPartidos();
};

const guardarReglasDelTorneo = async (evento) => {
  evento.preventDefault();
  if (!torneoActual || !formularioReglasPersonalizadas.reportValidity()) return;

  const botonGuardarReglas = formularioReglasPersonalizadas.querySelector(
    'button[type="submit"]'
  );
  const datos = new FormData(formularioReglasPersonalizadas);
  const reglas = { ...crearReglasPredeterminadas(torneoActual.deporte) };
  [
    "duracionMinutos",
    "prorrogaMinutos",
    "minutosPeriodo",
    "minutosProrroga",
    "puntosSet",
    "puntosSetDecisivo",
    "puntosParaGanar",
    "mejorDe",
  ].forEach((nombre) => {
    if (datos.has(nombre)) reglas[nombre] = Number(datos.get(nombre));
  });
  if (reglas.tipo === "esports" && reglas.unidadPuntuacion === "mapas") {
    reglas.puntosParaGanar = Math.ceil(reglas.mejorDe / 2);
  }

  botonGuardarReglas.disabled = true;
  mostrarMensaje(estadoReglasPersonalizadas, "Guardando reglas del torneo...");
  try {
    const { data, error } = await supabaseClient
      .from("torneos")
      .update({ reglas_personalizadas: reglas })
      .eq("id", torneoActual.id)
      .select("id, reglas_personalizadas")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error("No se pudo confirmar la actualización de las reglas.");
    torneoActual.reglas_personalizadas = data.reglas_personalizadas;
    mostrarMensaje(estadoReglasPersonalizadas, "Reglas personalizadas guardadas.");
  } catch (error) {
    console.error("No se pudieron guardar las reglas del torneo.", error);
    mostrarMensaje(
      estadoReglasPersonalizadas,
      `No se pudieron guardar las reglas: ${error.message}`,
      true
    );
  } finally {
    botonGuardarReglas.disabled = false;
  }
};

botonReglasPersonalizadas.addEventListener("click", () => {
  const expandido = formularioReglasPersonalizadas.hidden;
  formularioReglasPersonalizadas.hidden = !expandido;
  botonReglasPersonalizadas.setAttribute("aria-expanded", String(expandido));
});
formularioReglasPersonalizadas.addEventListener("submit", guardarReglasDelTorneo);

const actualizarTorneoEnUrl = (id) => {
  parametrosPagina.set("torneo", id);
  window.history.replaceState(null, "", `${window.location.pathname}?${parametrosPagina.toString()}`);
};

selectorTorneo.addEventListener("change", () => {
  const torneo = obtenerTorneoSeleccionado();
  if (!torneo) return;
  actualizarTorneoEnUrl(torneo.id);
  cargarPartidos(torneo).catch((error) => {
    console.error("No se pudieron cargar los partidos.", error);
    mostrarMensaje(mensajePartidos, `No se pudieron cargar los partidos: ${error.message}`, true);
  });
});

const agregarCampoNumerico = (contenedor, nombre, etiqueta, valor = "", requerido = false) => {
  const campo = crearElemento("div", "partido-campo");
  const id = `partido-${nombre}`;
  const label = crearElemento("label", "", etiqueta);
  label.htmlFor = id;
  const entrada = document.createElement("input");
  entrada.id = id;
  entrada.name = nombre;
  entrada.type = "number";
  entrada.min = "0";
  entrada.step = "1";
  entrada.inputMode = "numeric";
  entrada.value = valor == null ? "" : String(valor);
  entrada.required = requerido;
  campo.append(label, entrada);
  contenedor.append(campo);
  return entrada;
};

const crearMarcadorVivo = (partido, valor, etiqueta, puntos, alSumar) => {
  const tarjeta = crearElemento("section", "partido-lado");
  tarjeta.setAttribute("aria-label", `Marcador de ${etiqueta}`);
  const nombre = crearElemento("span", "partido-lado-nombre", etiqueta);
  const marcador = crearElemento("output", "partido-lado-marcador", String(valor));
  marcador.setAttribute("aria-live", "polite");
  marcador.setAttribute("aria-label", `Marcador de ${etiqueta}`);
  tarjeta.append(nombre, marcador);
  const acciones = crearElemento("div", "partido-puntuacion-rapida");
  puntos.forEach((punto) => {
    acciones.append(
      crearBoton(`+${punto}`, "btn-secundario", () => alSumar(punto), `Sumar ${punto} a ${etiqueta}`)
    );
  });
  tarjeta.append(acciones);
  return { tarjeta, marcador };
};

const crearEstadoVivo = (partido, tipo, reglas) => {
  const estadoExistente = estadosEnVivo.get(partido.id) || partido.estadoVivo;
  if (estadoExistente) return estadoExistente;
  const recordarEstado = (estado) => {
    estadosEnVivo.set(partido.id, estado);
    partido.estadoVivo = estado;
    return estado;
  };
  const marcadorA = Number(partido.marcador_a) || 0;
  const marcadorB = Number(partido.marcador_b) || 0;
  if (esDeportePorSets(torneoActual.deporte)) {
    const sets = obtenerDetalleSets(partido)
      .filter((detalle) => Number.isInteger(Number(detalle.set)))
      .sort((a, b) => Number(a.set) - Number(b.set))
      .map((detalle) => ({
        set: Number(detalle.set),
        a: Number(detalle.a) || 0,
        b: Number(detalle.b) || 0,
      }));
    return recordarEstado({
      sets: sets.length ? sets : [{ set: 1, a: 0, b: 0 }],
      gameOver: false,
      ladoInvertido: false,
    });
  }
  if (tipo === "futbol" || tipo === "futbol-sala") {
    return recordarEstado({
      marcadorA,
      marcadorB,
      restante: reglas.duracionMinutos * 60,
      ladoInvertido: false,
      gameOver: false,
    });
  }
  if (tipo === "baloncesto") {
    return recordarEstado({
      marcadorA,
      marcadorB,
      restante: reglas.minutosPeriodo * 60,
      cuarto: 1,
      prorroga: 0,
      cuartos: [],
      puntosCuartoA: 0,
      puntosCuartoB: 0,
      tiempoAgotado: false,
      ladoInvertido: false,
      gameOver: false,
    });
  }
  return recordarEstado({
    marcadorA,
    marcadorB,
    metaPuntuacion:
      tipo === "esports"
        ? reglas.unidadPuntuacion === "mapas"
          ? Math.ceil(reglas.mejorDe / 2)
          : reglas.puntosParaGanar
        : null,
    ladoInvertido: false,
    gameOver:
      tipo === "esports" &&
      marcadorA !== marcadorB &&
      Math.max(marcadorA, marcadorB) >=
        (reglas.unidadPuntuacion === "mapas"
          ? Math.ceil(reglas.mejorDe / 2)
          : reglas.puntosParaGanar),
  });
};

const limpiarIntervaloReloj = () => {
  if (intervaloReloj) window.clearInterval(intervaloReloj);
  intervaloReloj = null;
};

const prepararDialogo = (titulo, subtitulo) => {
  limpiarIntervaloReloj();
  tituloDialogoPartido.textContent = titulo;
  subtituloDialogoPartido.textContent = subtitulo;
  contenidoDialogoPartido.replaceChildren();
  mostrarMensaje(estadoDialogoPartido, "");
  if (!dialogoPartido.open) dialogoPartido.showModal();
};

const construirPayloadResultado = (partido, tipo, reglas, marcadorA, marcadorB, detalles = []) => {
  if (
    !Number.isInteger(marcadorA) ||
    !Number.isInteger(marcadorB) ||
    marcadorA < 0 ||
    marcadorB < 0
  ) {
    throw new Error("Los marcadores deben ser números enteros iguales o mayores que cero.");
  }

  const resultado = {
    marcador_a: marcadorA,
    marcador_b: marcadorB,
    detalle_sets: detalles,
    estado: "finalizado",
  };
  for (let numero = 1; numero <= 5; numero++) {
    resultado[`set${numero}_a`] = null;
    resultado[`set${numero}_b`] = null;
  }

  if (esDeportePorSets(torneoActual.deporte)) {
    let setsA = 0;
    let setsB = 0;
    let setsVacios = false;
    const detalleSets = [];
    const setsParaGanar = Math.ceil(reglas.mejorDe / 2);

    for (const [indice, detalle] of detalles.entries()) {
      const { a, b } = detalle;
      if (a == null && b == null) {
        setsVacios = true;
        continue;
      }
      if (a == null || b == null) {
        throw new Error(`Completa ambos marcadores del set ${indice + 1}.`);
      }
      if (setsVacios) {
        throw new Error("Completa los sets en orden, sin dejar sets intermedios vacíos.");
      }
      const setNumero = indice + 1;
      const objetivo = obtenerPuntosObjetivoSet(reglas, tipo, setNumero);
      const ganador = determinarGanadorSet(a, b, objetivo, tipo);
      if (!ganador) {
        throw new Error(`El set ${setNumero} requiere ${objetivo} puntos y ventaja de 2.`);
      }
      detalleSets.push({ set: setNumero, a, b });
      if (setNumero <= 5) {
        resultado[`set${setNumero}_a`] = a;
        resultado[`set${setNumero}_b`] = b;
      }
      if (ganador === "a") setsA++;
      else setsB++;
      if (setsA === setsParaGanar || setsB === setsParaGanar) {
        if (detalles.slice(indice + 1).some((set) => set.a != null || set.b != null)) {
          throw new Error("No ingreses resultados después de que se haya definido el ganador.");
        }
        break;
      }
    }

    if (Math.max(setsA, setsB) < setsParaGanar) {
      throw new Error(`El partido se gana al obtener ${setsParaGanar} sets.`);
    }
    resultado.marcador_a = setsA;
    resultado.marcador_b = setsB;
    resultado.detalle_sets = detalleSets;
    return resultado;
  }

  if (tipo === "esports") {
    if (marcadorA === marcadorB) {
      throw new Error("El marcador de mapas o rondas debe definir un ganador.");
    }
    const puntuacionObjetivo =
      reglas.unidadPuntuacion === "mapas"
        ? Math.ceil(reglas.mejorDe / 2)
        : reglas.puntosParaGanar;
    if (Math.max(marcadorA, marcadorB) < puntuacionObjetivo) {
      throw new Error(`El ganador debe alcanzar ${puntuacionObjetivo} ${reglas.unidadPuntuacion}.`);
    }
    if (
      reglas.unidadPuntuacion === "mapas" &&
      (marcadorA + marcadorB > reglas.mejorDe ||
        Math.max(marcadorA, marcadorB) > puntuacionObjetivo)
    ) {
      throw new Error(`El resultado no puede superar el formato de mejor de ${reglas.mejorDe} mapas.`);
    }
    resultado.detalle_sets = [
      {
        tipo: reglas.unidadPuntuacion,
        a: marcadorA,
        b: marcadorB,
      },
    ];
    return resultado;
  }

  if (tipo === "baloncesto" && marcadorA === marcadorB) {
    throw new Error("El baloncesto requiere un ganador; registra la prórroga antes de finalizar.");
  }
  if (
    tipo === "baloncesto" &&
    detalles.length &&
    (detalles.reduce((total, cuarto) => total + Number(cuarto.a || 0), 0) !== marcadorA ||
      detalles.reduce((total, cuarto) => total + Number(cuarto.b || 0), 0) !== marcadorB)
  ) {
    throw new Error("La suma de los cuartos debe coincidir con los puntos totales.");
  }
  if (
    (tipo === "futbol" || tipo === "futbol-sala") &&
    marcadorA === marcadorB &&
    !esFaseDeGrupos(partido)
  ) {
    throw new Error("En eliminatorias registra la prórroga o los penales para definir al ganador.");
  }
  if (marcadorA === marcadorB && tipo === "general" && !esFaseDeGrupos(partido)) {
    throw new Error("El partido debe terminar con un ganador.");
  }
  return resultado;
};

const guardarResultado = async (partido, payload, boton) => {
  boton.disabled = true;
  mostrarMensaje(estadoDialogoPartido, "Guardando resultado...");
  try {
    const { data, error } = await supabaseClient
      .from("partidos")
      .update(payload)
      .eq("id", partido.id)
      .eq("torneo_id", torneoActual.id)
      .select(columnasPartidoBase)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("No se pudo confirmar la actualización del partido.");
    Object.assign(partido, data);
    estadosEnVivo.delete(partido.id);
    delete partido.estadoVivo;
    limpiarIntervaloReloj();
    dialogoPartido.close();
    renderizarPartidos();
    mostrarMensaje(mensajePartidos, "Resultado finalizado y guardado.");
  } catch (error) {
    console.error("No se pudo guardar el resultado del partido.", error);
    mostrarMensaje(estadoDialogoPartido, `No se pudo guardar el resultado: ${error.message}`, true);
  } finally {
    boton.disabled = false;
  }
};

const obtenerDetallesCuartos = (estado) => {
  const cuartos = [...estado.cuartos];
  if (
    estado.cuartos.length ||
    estado.puntosCuartoA ||
    estado.puntosCuartoB ||
    estado.cuarto === 1
  ) {
    cuartos.push({
      cuarto: estado.prorroga ? 4 + estado.prorroga : estado.cuarto,
      a: estado.puntosCuartoA,
      b: estado.puntosCuartoB,
    });
  }
  return cuartos;
};

const crearAccionesModal = (formulario, cancelar, botonGuardar) => {
  const acciones = crearElemento("div", "partido-modal-acciones");
  const botonCancelar = crearBoton("Cancelar", "btn-secundario", cancelar);
  botonGuardar.type = "submit";
  botonGuardar.classList.add("btn-guardar-partido");
  acciones.append(botonCancelar, botonGuardar);
  formulario.append(acciones);
};

const crearFormularioFinal = (partido, tipo, reglas) => {
  const formulario = document.createElement("form");
  formulario.className = "partido-form-final";
  const esPorSets = esDeportePorSets(torneoActual.deporte);
  const detallesGuardados = obtenerDetalleSets(partido);

  if (esPorSets) {
    const lista = crearElemento("div", "partido-set-lista");
    const numSets = Math.min(7, reglas.mejorDe);
    for (let numero = 1; numero <= numSets; numero++) {
      const existente = detallesGuardados.find((detalle) => Number(detalle.set) === numero);
      const set = document.createElement("fieldset");
      set.className = "partido-set-manual";
      set.append(crearElemento("legend", "", `Set ${numero}`));
      const campos = crearElemento("div", "partido-campos-duales");
      agregarCampoNumerico(
        campos,
        `set${numero}_a`,
        `${partido.participante_a} · puntos`,
        existente?.a ?? partido[`set${numero}_a`]
      );
      agregarCampoNumerico(
        campos,
        `set${numero}_b`,
        `${partido.participante_b} · puntos`,
        existente?.b ?? partido[`set${numero}_b`]
      );
      set.append(campos);
      lista.append(set);
    }
    formulario.append(
      crearElemento(
        "p",
        "partido-vivo-resumen",
        `Mejor de ${reglas.mejorDe}. ${reglas.puntosSet} puntos por set, con ventaja de 2.`
      ),
      lista
    );
  } else {
    const marcador = crearElemento("div", "partido-campos-duales");
    const etiquetas =
      tipo === "futbol" || tipo === "futbol-sala"
        ? ["Goles"]
        : tipo === "baloncesto"
          ? ["Puntos totales"]
          : tipo === "esports"
            ? [reglas.unidadPuntuacion === "mapas" ? "Mapas ganados" : "Rondas ganadas"]
            : ["Marcador"];
    agregarCampoNumerico(
      marcador,
      "marcador_a",
      `${etiquetas[0]} · ${partido.participante_a}`,
      partido.marcador_a,
      true
    );
    agregarCampoNumerico(
      marcador,
      "marcador_b",
      `${etiquetas[0]} · ${partido.participante_b}`,
      partido.marcador_b,
      true
    );
    formulario.append(marcador);

    if (tipo === "baloncesto") {
      const detalles = document.createElement("details");
      const resumen = crearElemento("summary", "", "Puntuación opcional por cuarto");
      const listaCuartos = crearElemento("div", "partido-cuartos-lista");
      for (let numero = 1; numero <= 4; numero++) {
        const detalle = detallesGuardados.find((item) => Number(item.cuarto) === numero);
        const cuarto = document.createElement("fieldset");
        cuarto.className = "partido-cuarto";
        cuarto.append(crearElemento("legend", "", `Cuarto ${numero}`));
        const campos = crearElemento("div", "partido-campos-duales");
        agregarCampoNumerico(
          campos,
          `cuarto${numero}_a`,
          partido.participante_a,
          detalle?.a ?? ""
        );
        agregarCampoNumerico(
          campos,
          `cuarto${numero}_b`,
          partido.participante_b,
          detalle?.b ?? ""
        );
        cuarto.append(campos);
        listaCuartos.append(cuarto);
      }
      detalles.append(resumen, listaCuartos);
      formulario.append(detalles);
    }
  }

  const botonGuardar = document.createElement("button");
  botonGuardar.className = "btn";
  botonGuardar.textContent = "Finalizar y guardar";
  crearAccionesModal(formulario, () => dialogoPartido.close(), botonGuardar);
  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    try {
      let payload;
      if (esPorSets) {
        const detalles = Array.from({ length: Math.min(7, reglas.mejorDe) }, (_, indice) => {
          const numero = indice + 1;
          const valorA = formulario.elements.namedItem(`set${numero}_a`).value.trim();
          const valorB = formulario.elements.namedItem(`set${numero}_b`).value.trim();
          return {
            a: valorA ? Number(valorA) : null,
            b: valorB ? Number(valorB) : null,
          };
        });
        payload = construirPayloadResultado(partido, tipo, reglas, 0, 0, detalles);
      } else {
        const marcadorA = Number(formulario.elements.namedItem("marcador_a").value);
        const marcadorB = Number(formulario.elements.namedItem("marcador_b").value);
        let detalles = [];
        if (tipo === "baloncesto") {
          detalles = Array.from({ length: 4 }, (_, indice) => {
            const numero = indice + 1;
            const valorA = formulario.elements.namedItem(`cuarto${numero}_a`).value.trim();
            const valorB = formulario.elements.namedItem(`cuarto${numero}_b`).value.trim();
            return {
              cuarto: numero,
              a: valorA ? Number(valorA) : null,
              b: valorB ? Number(valorB) : null,
            };
          });
          const hayCuartos = detalles.some((cuarto) => cuarto.a != null || cuarto.b != null);
          if (hayCuartos) {
            if (detalles.some((cuarto) => cuarto.a == null || cuarto.b == null)) {
              throw new Error("Completa el marcador de ambos equipos en cada cuarto, o déjalo vacío.");
            }
            if (
              detalles.reduce((total, cuarto) => total + cuarto.a, 0) !== marcadorA ||
              detalles.reduce((total, cuarto) => total + cuarto.b, 0) !== marcadorB
            ) {
              throw new Error("La suma de los cuartos debe coincidir con los puntos totales.");
            }
          } else {
            detalles = [];
          }
        }
        payload = construirPayloadResultado(partido, tipo, reglas, marcadorA, marcadorB, detalles);
      }
      guardarResultado(partido, payload, botonGuardar);
    } catch (error) {
      mostrarMensaje(estadoDialogoPartido, error.message, true);
    }
  });
  return formulario;
};

const abrirFormularioFinal = (partido) => {
  const tipo = obtenerTipoDeporte(torneoActual.deporte);
  const reglas = obtenerReglasDeporte(torneoActual);
  prepararDialogo(
    `Resultado final: ${partido.participante_a} vs ${partido.participante_b}`,
    `${torneoActual.deporte} · ${obtenerNombreFase(partido.fase, partido.grupo)}`
  );
  const contenido = crearElemento("div", "partido-modal-contenido");
  const formulario = crearFormularioFinal(partido, tipo, reglas);
  contenido.append(formulario);
  contenidoDialogoPartido.append(contenido);
};

const crearEntradaPuntosVivos = (partido, marcador, estado, lado, puntos, actualizarResumen) => {
  const tarjeta = crearElemento("section", "partido-lado");
  tarjeta.setAttribute("aria-label", `Marcador de ${partido[`participante_${lado}`]}`);
  tarjeta.append(
    crearElemento("span", "partido-lado-nombre", partido[`participante_${lado}`]),
    marcador
  );
  const acciones = crearElemento("div", "partido-puntuacion-rapida");
  puntos.forEach((incremento) => {
    acciones.append(
      crearBoton(`+${incremento}`, "btn-secundario", () => {
        if (estado.gameOver) return;
        if (Number.isInteger(estado[`marcador${lado.toUpperCase()}`])) {
          estado[`marcador${lado.toUpperCase()}`] += incremento;
          if (estado.cuarto) {
            estado[`puntosCuarto${lado.toUpperCase()}`] += incremento;
          }
          if (
            estado.metaPuntuacion &&
            Math.max(estado.marcadorA, estado.marcadorB) >= estado.metaPuntuacion &&
            estado.marcadorA !== estado.marcadorB
          ) {
            estado.gameOver = true;
          }
          marcador.textContent = String(estado[`marcador${lado.toUpperCase()}`]);
          actualizarResumen();
        }
      }, `Sumar ${incremento} a ${partido[`participante_${lado}`]}`)
    );
  });
  tarjeta.append(acciones);
  return tarjeta;
};

const iniciarRelojVivo = (estado, reglas, tipo, reloj, periodo, mensajeEstado, botonIniciar, botonPausar, botonPeriodo) => {
  if (intervaloReloj || estado.restante <= 0) return;
  botonIniciar.disabled = true;
  botonPausar.disabled = false;
  intervaloReloj = window.setInterval(() => {
    estado.restante = Math.max(0, estado.restante - 1);
    reloj.textContent = formatearReloj(estado.restante);
    if (estado.restante > 0) return;
    limpiarIntervaloReloj();
    botonIniciar.disabled = true;
    botonPausar.disabled = true;
    if (tipo === "baloncesto") {
      estado.tiempoAgotado = true;
      const empate = Number(estado.marcadorA) === Number(estado.marcadorB);
      const debeContinuar = estado.cuarto < 4 || empate;
      botonPeriodo.disabled = !debeContinuar;
      if (estado.cuarto >= 4 && !empate) estado.gameOver = true;
      mensajeEstado.textContent =
        estado.cuarto < 4
          ? `Terminó el cuarto ${estado.cuarto}. Avanza al siguiente periodo.`
          : empate
            ? `Hay empate. Inicia una prórroga de ${reglas.minutosProrroga} minutos.`
            : "Terminó el partido. Puedes finalizar y guardar.";
    } else {
      mensajeEstado.textContent = "Terminó el tiempo reglamentario. Revisa el marcador para finalizar.";
    }
    actualizarResumenVivo();
  }, 1000);
};

const formatearReloj = (segundos) =>
  `${String(Math.floor(segundos / 60)).padStart(2, "0")}:${String(segundos % 60).padStart(2, "0")}`;

const abrirMesaEnVivo = (partido) => {
  const tipo = obtenerTipoDeporte(torneoActual.deporte);
  const reglas = obtenerReglasDeporte(torneoActual);
  const estado = crearEstadoVivo(partido, tipo, reglas);
  const usaSets = esDeportePorSets(torneoActual.deporte);
  const esFutbol = tipo === "futbol" || tipo === "futbol-sala";
  const esBaloncesto = tipo === "baloncesto";
  prepararDialogo(
    `Mesa de control: ${partido.participante_a} vs ${partido.participante_b}`,
    `${torneoActual.deporte} · ${obtenerNombreFase(partido.fase, partido.grupo)}`
  );
  const contenido = crearElemento("section", "partido-vivo");
  const marcador = crearElemento("div", "partido-marcador-vivo");
  let marcadorElementoA = crearElemento("output", "partido-lado-marcador", "");
  let marcadorElementoB = crearElemento("output", "partido-lado-marcador", "");
  marcadorElementoA.setAttribute("aria-live", "polite");
  marcadorElementoB.setAttribute("aria-live", "polite");
  let equipoA;
  let equipoB;
  const mensajeEstado = crearElemento("p", "partido-vivo-resumen");
  const resumen = crearElemento("p", "partido-vivo-resumen");
  let actualizarResumenVivo = () => {};

  const actualizarSetVivo = () => {
    const setsA = estado.sets.filter((set) => {
      const objetivo = obtenerPuntosObjetivoSet(reglas, tipo, set.set);
      return determinarGanadorSet(set.a, set.b, objetivo, tipo) === "a";
    }).length;
    const setsB = estado.sets.filter((set) => {
      const objetivo = obtenerPuntosObjetivoSet(reglas, tipo, set.set);
      return determinarGanadorSet(set.a, set.b, objetivo, tipo) === "b";
    }).length;
    const setActual = estado.sets[estado.sets.length - 1];
    resumen.textContent = `Sets ganados: ${partido.participante_a} ${setsA}–${setsB} ${partido.participante_b}.`;
    if (setActual && !estado.gameOver) {
      resumen.textContent += ` Set actual ${setActual.set}: ${setActual.a}–${setActual.b}.`;
    }
    marcadorElementoA.textContent = String(setActual?.a || 0);
    marcadorElementoB.textContent = String(setActual?.b || 0);
    mensajeEstado.textContent = estado.gameOver
      ? `${setsA > setsB ? partido.participante_a : partido.participante_b} ganó el partido.`
      : `Objetivo: ${obtenerPuntosObjetivoSet(reglas, tipo, setActual?.set || 1)} puntos, ventaja de 2.`;
  };

  const sumarPuntoSet = (lado) => {
    if (estado.gameOver) return;
    const setActual = estado.sets[estado.sets.length - 1];
    setActual[lado]++;
    const objetivo = obtenerPuntosObjetivoSet(reglas, tipo, setActual.set);
    const ganador = determinarGanadorSet(setActual.a, setActual.b, objetivo, tipo);
    if (ganador) {
      const setsA = estado.sets.filter((set) => {
        const meta = obtenerPuntosObjetivoSet(reglas, tipo, set.set);
        return determinarGanadorSet(set.a, set.b, meta, tipo) === "a";
      }).length;
      const setsB = estado.sets.filter((set) => {
        const meta = obtenerPuntosObjetivoSet(reglas, tipo, set.set);
        return determinarGanadorSet(set.a, set.b, meta, tipo) === "b";
      }).length;
      if (Math.max(setsA, setsB) >= Math.ceil(reglas.mejorDe / 2)) {
        estado.gameOver = true;
      } else {
        estado.sets.push({ set: setActual.set + 1, a: 0, b: 0 });
      }
    }
    actualizarSetVivo();
  };

  if (usaSets) {
    const setActual = estado.sets[estado.sets.length - 1];
    equipoA = crearMarcadorVivo(
      partido,
      setActual?.a || 0,
      partido.participante_a,
      [1],
      () => sumarPuntoSet("a")
    );
    equipoB = crearMarcadorVivo(
      partido,
      setActual?.b || 0,
      partido.participante_b,
      [1],
      () => sumarPuntoSet("b")
    );
    marcadorElementoA = equipoA.marcador;
    marcadorElementoB = equipoB.marcador;
    actualizarResumenVivo = actualizarSetVivo;
    actualizarSetVivo();
  } else {
    const puntuaciones =
      tipo === "baloncesto"
        ? [1, 2, 3]
        : tipo === "esports" && reglas.unidadPuntuacion === "rondas"
          ? [1]
          : [1];
    marcadorElementoA.textContent = String(estado.marcadorA);
    marcadorElementoB.textContent = String(estado.marcadorB);
    equipoA = {
      tarjeta: crearEntradaPuntosVivos(
        partido,
        marcadorElementoA,
        estado,
        "a",
        puntuaciones,
        () => actualizarResumenVivo()
      ),
      marcador: marcadorElementoA,
    };
    equipoB = {
      tarjeta: crearEntradaPuntosVivos(
        partido,
        marcadorElementoB,
        estado,
        "b",
        puntuaciones,
        () => actualizarResumenVivo()
      ),
      marcador: marcadorElementoB,
    };
    actualizarResumenVivo = () => {
      if (esBaloncesto) {
        const periodoTexto = estado.prorroga
          ? `Prórroga ${estado.prorroga}`
          : `Cuarto ${estado.cuarto} de 4`;
        resumen.textContent = `${periodoTexto} · Parcial del cuarto: ${estado.puntosCuartoA}–${estado.puntosCuartoB}. Marcador total: ${estado.marcadorA}–${estado.marcadorB}.`;
      } else {
        const unidad = tipo === "esports" ? reglas.unidadPuntuacion : "goles";
        const objetivo = tipo === "esports" ? ` · Objetivo: ${estado.metaPuntuacion}` : "";
        resumen.textContent = `${estado.marcadorA}–${estado.marcadorB} ${unidad}${objetivo}.`;
      }
    };
    actualizarResumenVivo();
  }

  const ordenarLados = () => {
    marcador.replaceChildren(
      ...(estado.ladoInvertido ? [equipoB.tarjeta, equipoA.tarjeta] : [equipoA.tarjeta, equipoB.tarjeta])
    );
  };
  ordenarLados();
  contenido.append(marcador, resumen);

  let reloj = null;
  let periodo = null;
  let botonIniciar = null;
  let botonPausar = null;
  let botonPeriodo = null;
  if (esFutbol || esBaloncesto) {
    const relojPanel = crearElemento("section", "partido-reloj");
    periodo = crearElemento(
      "p",
      "partido-vivo-resumen",
      esBaloncesto
        ? estado.prorroga
          ? `Prórroga ${estado.prorroga}`
          : `Cuarto ${estado.cuarto} de 4`
        : "Tiempo reglamentario"
    );
    reloj = document.createElement("output");
    reloj.textContent = formatearReloj(estado.restante);
    reloj.setAttribute("role", "timer");
    reloj.setAttribute("aria-live", "off");
    const controles = crearElemento("div", "partido-reloj-controles");
    botonIniciar = crearBoton(
      "Iniciar reloj",
      "btn-mesa-principal",
      () =>
        iniciarRelojVivo(
          estado,
          reglas,
          tipo,
          reloj,
          periodo,
          mensajeEstado,
          botonIniciar,
          botonPausar,
          botonPeriodo
        )
    );
    botonPausar = crearBoton("Pausar", "btn-secundario", () => {
      limpiarIntervaloReloj();
      botonIniciar.disabled = estado.restante <= 0;
      botonPausar.disabled = true;
    });
    botonPausar.disabled = true;
    botonIniciar.disabled = estado.restante <= 0;
    controles.append(botonIniciar, botonPausar);
    if (esFutbol) {
      controles.append(
        crearBoton("Cambiar de lado", "btn-secundario", () => {
          estado.ladoInvertido = !estado.ladoInvertido;
          ordenarLados();
          mensajeEstado.textContent = `Lados cambiados. ${partido.participante_a} conserva su marcador.`;
        })
      );
    }
    if (esBaloncesto) {
      botonPeriodo = crearBoton(
        estado.prorroga
          ? "Siguiente prórroga"
          : estado.cuarto >= 4
            ? "Iniciar prórroga"
            : "Siguiente cuarto",
        "btn-secundario",
        () => {
          if (
            !estado.tiempoAgotado ||
            (estado.cuarto >= 4 && estado.marcadorA !== estado.marcadorB)
          ) {
            return;
          }
        estado.cuartos.push({
          cuarto: estado.cuartos.length + 1,
          a: estado.puntosCuartoA,
          b: estado.puntosCuartoB,
        });
        if (estado.cuarto < 4) {
          estado.cuarto++;
        } else {
          estado.prorroga++;
        }
        estado.puntosCuartoA = 0;
        estado.puntosCuartoB = 0;
        estado.restante = (estado.prorroga ? reglas.minutosProrroga : reglas.minutosPeriodo) * 60;
        estado.tiempoAgotado = false;
        periodo.textContent = estado.prorroga
          ? `Prórroga ${estado.prorroga}`
          : `Cuarto ${estado.cuarto} de 4`;
        botonPeriodo.disabled = true;
        botonIniciar.disabled = false;
        mensajeEstado.textContent = "Periodo listo. Inicia el reloj cuando comience el juego.";
        reloj.textContent = formatearReloj(estado.restante);
        actualizarResumenVivo();
        }
      );
      botonPeriodo.disabled = !estado.tiempoAgotado;
      controles.append(botonPeriodo);
    }
    relojPanel.append(periodo, reloj, controles);
    contenido.append(relojPanel);
  }

  contenido.append(mensajeEstado);
  const formularioFinal = document.createElement("form");
  const botonGuardar = document.createElement("button");
  botonGuardar.className = "btn";
  botonGuardar.textContent = "Finalizar y guardar";
  crearAccionesModal(formularioFinal, () => dialogoPartido.close(), botonGuardar);
  formularioFinal.addEventListener("submit", (evento) => {
    evento.preventDefault();
    try {
      let marcadorA;
      let marcadorB;
      let detalles = [];
      if (usaSets) {
        detalles = estado.sets.map((set) => ({ a: set.a, b: set.b }));
        const ganador = estado.sets.some(
          (set) =>
            determinarGanadorSet(
              set.a,
              set.b,
              obtenerPuntosObjetivoSet(reglas, tipo, set.set),
              tipo
            ) !== null
        );
        if (!ganador || !estado.gameOver) throw new Error("Completa los sets necesarios para definir un ganador.");
        marcadorA = estado.sets.filter(
          (set) =>
            determinarGanadorSet(
              set.a,
              set.b,
              obtenerPuntosObjetivoSet(reglas, tipo, set.set),
              tipo
            ) === "a"
        ).length;
        marcadorB = estado.sets.filter(
          (set) =>
            determinarGanadorSet(
              set.a,
              set.b,
              obtenerPuntosObjetivoSet(reglas, tipo, set.set),
              tipo
            ) === "b"
        ).length;
      } else {
        marcadorA = estado.marcadorA;
        marcadorB = estado.marcadorB;
        if (esBaloncesto) detalles = obtenerDetallesCuartos(estado);
      }
      const payload = construirPayloadResultado(
        partido,
        tipo,
        reglas,
        marcadorA,
        marcadorB,
        detalles
      );
      guardarResultado(partido, payload, botonGuardar);
    } catch (error) {
      mostrarMensaje(estadoDialogoPartido, error.message, true);
    }
  });
  contenido.append(formularioFinal);
  contenidoDialogoPartido.append(contenido);
};

const iniciarMesaControl = async (partido, boton) => {
  if (partido.estado !== "en_juego") {
    boton.disabled = true;
    try {
      const { data, error } = await supabaseClient
        .from("partidos")
        .update({ estado: "en_juego" })
        .eq("id", partido.id)
        .eq("torneo_id", torneoActual.id)
        .select("id, estado")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No se confirmó que el partido quedara marcado en vivo.");
      partido.estado = data.estado;
      renderizarPartidos();
    } catch (error) {
      console.error("No se pudo iniciar el partido.", error);
      mostrarMensaje(
        mensajePartidos,
        `No se pudo iniciar el partido: ${error.message}. Verifica que la migración de gestión de partidos esté aplicada.`,
        true
      );
      boton.disabled = false;
      return;
    }
    boton.disabled = false;
  }
  abrirMesaEnVivo(partido);
};

dialogoPartido.addEventListener("close", () => {
  limpiarIntervaloReloj();
  contenidoDialogoPartido.replaceChildren();
});

document.getElementById("cerrar-dialogo-partido").addEventListener("click", () => {
  dialogoPartido.close();
});

document.getElementById("cerrar-sesion").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    mostrarMensaje(mensajePartidos, `No se pudo cerrar sesión: ${error.message}`, true);
    return;
  }
  window.location.replace("login.html");
});

const cargarTorneos = async (torneoSolicitado) => {
  const { data, error } = await supabaseClient
    .from("torneos")
    .select("id, nombre, deporte, reglas_personalizadas, estado, fecha_inicio")
    .order("fecha_inicio", { ascending: true });
  if (error) throw error;

  torneos = (data || []).filter((torneo) => normalizarTexto(torneo.estado) !== "cancelado");
  selectorTorneo.replaceChildren();
  torneos.forEach((torneo) => {
    const opcion = document.createElement("option");
    opcion.value = torneo.id;
    opcion.textContent = `${torneo.nombre} · ${torneo.deporte}`;
    selectorTorneo.append(opcion);
  });
  selectorTorneo.disabled = torneos.length === 0;
  botonReglasPersonalizadas.disabled = torneos.length === 0;

  if (!torneos.length) {
    deporteSeleccionado.textContent = "";
    mostrarMensaje(mensajePartidos, "No hay torneos disponibles para gestionar.");
    return;
  }

  const seleccionado =
    torneos.find((torneo) => torneo.id === torneoSolicitado) || torneos[0];
  selectorTorneo.value = seleccionado.id;
  await cargarPartidos(seleccionado);
};

const iniciar = async () => {
  const { data: sesionData, error: errorSesion } = await supabaseClient.auth.getSession();
  if (errorSesion) throw errorSesion;
  const usuario = sesionData.session?.user;
  if (!usuario) {
    window.location.replace("login.html");
    return;
  }

  const { data: perfil, error: errorPerfil } = await supabaseClient
    .from("perfiles")
    .select("nombre, rol")
    .eq("id", usuario.id)
    .single();
  if (errorPerfil) throw errorPerfil;

  const rol = normalizarRol(perfil.rol);
  if (!puedeGestionarEventos(rol)) {
    window.location.replace("../index.html#torneos");
    return;
  }

  document.getElementById("saludo").textContent = `Hola, ${perfil.nombre || usuario.email}.`;
  document.getElementById("nav-gestionar-eventos").hidden = false;
  document.getElementById("nav-gestion-partidos").hidden = false;
  if (rol === "administrador") {
    document.getElementById("nav-admin-usuarios").hidden = false;
  }
  agregarPanelNotificaciones(document.getElementById("nav-cuenta"), rol);
  await cargarTorneos(parametrosPagina.get("torneo"));
};

iniciar().catch((error) => {
  console.error("No se pudo iniciar la gestión de partidos.", error);
  mostrarMensaje(mensajePartidos, `No se pudo cargar la gestión de partidos: ${error.message}`, true);
});
