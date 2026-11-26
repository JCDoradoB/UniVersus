import { supabaseClient } from "./supabase.js";
import { puedeGestionarEventos } from "./roles.js";

const mensajeEvento = document.getElementById("mensaje-sorteo-evento");
const detalleEvento = document.getElementById("detalle-sorteo-evento");
const descripcionSorteo = document.getElementById("sorteo-descripcion");
const botonSorteo = document.getElementById("iniciar-sorteo");
const nombreA = document.getElementById("sorteo-nombre-a");
const nombreB = document.getElementById("sorteo-nombre-b");
const estadoSorteo = document.getElementById("estado-sorteo");
const mensajeVacio = document.getElementById("mensaje-sorteo-vacio");
const listaResultados = document.getElementById("lista-resultados-sorteo");
const idEvento = new URLSearchParams(window.location.search).get("evento");
let participantes = [];

const mostrarMensaje = (texto) => {
  mensajeEvento.textContent = texto;
  mensajeEvento.hidden = false;
};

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
  do {
    window.crypto.getRandomValues(valor);
  } while (valor[0] >= limite);

  return valor[0] % maximo;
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
    window.location.replace("index.html");
    return;
  }

  if (!idEvento) {
    mostrarMensaje("No se recibió el ID del evento. Vuelve a Gestión de eventos y selecciona uno.");
    return;
  }

  const { data: evento, error: errorEvento } = await supabaseClient
    .from("torneos")
    .select("id, nombre, deporte, modalidad")
    .eq("id", idEvento)
    .maybeSingle();
  if (errorEvento) throw errorEvento;

  if (!evento) {
    mostrarMensaje("No encontramos ese evento. Vuelve a Gestión de eventos y selecciona uno.");
    return;
  }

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
  descripcionSorteo.textContent = `${participantes.length} ${
    evento.modalidad === "equipos" ? "equipos" : "participantes"
  } inscritos listos para sortear.`;
  estadoSorteo.textContent = participantes.length
    ? "Pulsa «Iniciar sorteo» para generar los emparejamientos."
    : "Este evento todavía no tiene inscripciones.";
  mensajeVacio.textContent = participantes.length
    ? "Los enfrentamientos aparecerán aquí."
    : "No hay participantes inscritos para sortear.";
  botonSorteo.disabled = participantes.length === 0;
  mensajeEvento.hidden = true;
  detalleEvento.hidden = false;
};

const iniciarSorteo = async () => {
  if (!participantes.length) return;

  botonSorteo.disabled = true;
  botonSorteo.textContent = "Sorteando...";
  estadoSorteo.textContent = "Mezclando inscripciones...";
  listaResultados.replaceChildren();
  mensajeVacio.hidden = true;
  nombreA.textContent = "—";
  nombreB.textContent = "—";

  try {
    const restantes = mezclarFisherYates([...participantes]);
    const totalEnfrentamientos = Math.floor(restantes.length / 2);

    for (let indice = 0; indice < totalEnfrentamientos; indice++) {
      const [participanteA, participanteB] = restantes.splice(0, 2);
      estadoSorteo.textContent =
        `Sorteando enfrentamiento ${indice + 1} de ${totalEnfrentamientos}...`;

      await Promise.all([
        animarNombre(nombreA, participanteA, indice * 2),
        animarNombre(nombreB, participanteB, indice * 2 + 1),
      ]);

      agregarResultado(
        `Enfrentamiento ${indice + 1}: ${participanteA} vs ${participanteB}`
      );
    }

    if (restantes.length === 1) {
      const [participanteConPase] = restantes.splice(0, 1);
      if (totalEnfrentamientos === 0) {
        await animarNombre(nombreA, participanteConPase, 0);
        nombreB.textContent = "Pase directo";
      }
      agregarResultado(`Pase directo para ${participanteConPase}`);
    }

    estadoSorteo.textContent = "Sorteo finalizado.";
    botonSorteo.textContent = "Sorteo finalizado";
  } catch (error) {
    console.error(error);
    estadoSorteo.textContent = `No se pudo realizar el sorteo: ${error.message}`;
    botonSorteo.disabled = false;
    botonSorteo.textContent = "Iniciar sorteo";
  }
};

botonSorteo.addEventListener("click", iniciarSorteo);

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
