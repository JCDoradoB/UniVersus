import { supabaseClient } from "./supabase.js";
import {
  claseEstadoInscripcion,
  etiquetaCuposDisponibles,
  etiquetaEstadoInscripcion,
  esTorneoCancelado,
  obtenerEstadoInscripcion,
} from "./torneos-utils.js";
import { normalizarRol, puedeGestionarEventos } from "./roles.js";
import { agregarPanelNotificaciones } from "./notificaciones.js";

const rutaPagina = (archivo) =>
  window.location.pathname.split("/").includes("pages")
    ? archivo
    : `pages/${archivo}`;

const listaTorneos = document.getElementById("lista-torneos");
const mensajeVacio = document.getElementById("mensaje-vacio");
const buscarTorneo = document.getElementById("buscar-torneo");
const filtroDeporte = document.getElementById("filtro-deporte");
const formularioFiltros = document.getElementById("filtros-torneos");
const mensajeSinResultados = document.getElementById("mensaje-sin-resultados");
const navCuenta = document.getElementById("nav-cuenta");
const dialogoInscripcion = document.getElementById("dialogo-inscripcion");
const formularioInscripcion = document.getElementById("form-inscripcion");
const mensajeInscripcion = document.getElementById("mensaje-inscripcion");
const grupoEquipo = document.getElementById("grupo-equipo");
const campoNombreEquipo = document.getElementById("nombre-equipo");
const campoNombreCapitan = document.getElementById("nombre-capitan");
const campoCodigoEstudiante = document.getElementById("codigo-estudiante");
const campoCorreoInstitucional = document.getElementById("correo-institucional");
const botonEnviarInscripcion = document.getElementById("enviar-inscripcion");
const nombreTorneoInscripcion = document.getElementById("nombre-torneo-inscripcion");
const mensajeInscripcionOk = document.getElementById("mensaje-inscripcion-ok");
let torneoSeleccionado = null;
const torneosInscritos = new Set();
const botonesInscripcion = new Map();
const conteosInscripciones = new Map();

const normalizarTexto = (texto) =>
  String(texto || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const marcarComoInscrito = (torneoId) => {
  torneosInscritos.add(torneoId);
  const boton = botonesInscripcion.get(torneoId);
  if (!boton) return;

  boton.textContent = "Ya inscrito";
  boton.disabled = true;
  boton.classList.add("btn-inscrito");
};

const formatearFecha = (fecha) => {
  if (!fecha) return "Por definir";

  const fechaLocal = new Date(`${fecha}T00:00:00`);
  if (Number.isNaN(fechaLocal.getTime())) return fecha;

  return fechaLocal.toLocaleDateString("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatearRangoFechas = (inicio, fin) =>
  `${formatearFecha(inicio)} – ${formatearFecha(fin)}`;

const crearImagenDeporte = (torneo) => {
  const contenedor = document.createElement("div");
  contenedor.className = "imagen-torneo";

  const imagenUrl = torneo.imagenUrl || torneo.imagen_url;
  if (imagenUrl) {
    const imagen = document.createElement("img");
    imagen.src = imagenUrl;
    imagen.alt = "";
    imagen.loading = "lazy";
    imagen.addEventListener("error", () => imagen.remove());
    contenedor.append(imagen);
  }
  return contenedor;
};

const mostrarErrorInscripcion = (texto) => {
  mensajeInscripcion.textContent = texto;
  mensajeInscripcion.className = "mensaje-error visible";
  mensajeInscripcion.hidden = false;
};

const limpiarMensajeInscripcion = () => {
  mensajeInscripcion.textContent = "";
  mensajeInscripcion.className = "mensaje-error";
  mensajeInscripcion.hidden = true;
};

const abrirFormularioInscripcion = async (torneo) => {
  formularioInscripcion.reset();
  torneoSeleccionado = torneo;
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) throw error;

  if (!data.session?.user) {
    window.location.href = rutaPagina("login.html");
    return;
  }

  nombreTorneoInscripcion.textContent = torneo.nombre || "Torneo";
  const esPorEquipos = torneo.modalidad === "equipos";
  grupoEquipo.hidden = !esPorEquipos;
  campoNombreEquipo.required = esPorEquipos;
  campoCorreoInstitucional.value = data.session.user.email || "";
  limpiarMensajeInscripcion();
  dialogoInscripcion.showModal();
  campoNombreCapitan.focus();
};

const crearTarjeta = (torneo) => {
  const articulo = document.createElement("article");
  articulo.className = "tarjeta-torneo";
  articulo.dataset.nombre = normalizarTexto(torneo.nombre || "Torneo sin nombre");
  articulo.dataset.deporte = normalizarTexto(torneo.deporte || "");

  const titulo = document.createElement("h2");
  titulo.textContent = torneo.nombre || "Torneo sin nombre";

  const imagenDeporte = crearImagenDeporte(torneo);
  const meta = document.createElement("dl");
  meta.className = "tarjeta-meta";

  const inscritos = conteosInscripciones.get(torneo.id);
  const campos = [
    ["Deporte", torneo.deporte || "No especificado"],
    ["Modalidad", torneo.modalidad === "equipos" ? "Por equipos" : "Individual"],
    [
      "Cupos disponibles",
      etiquetaCuposDisponibles(torneo.cupos, inscritos),
    ],
  ];

  campos.forEach(([etiqueta, valor]) => {
    const dt = document.createElement("dt");
    dt.textContent = etiqueta;
    const dd = document.createElement("dd");
    dd.textContent = String(valor);
    meta.append(dt, dd);
  });

  const chip = document.createElement("span");
  const estado = obtenerEstadoInscripcion(torneo);
  chip.className = claseEstadoInscripcion(estado);
  chip.textContent = etiquetaEstadoInscripcion(estado);

  const fechas = document.createElement("div");
  fechas.className = "torneo-fechas";

  [
    ["Inscripciones", torneo.inscripciones_inicio, torneo.inscripciones_fin],
    ["Evento", torneo.fecha_inicio, torneo.fecha_fin],
  ].forEach(([etiqueta, inicio, fin]) => {
    const bloque = document.createElement("div");
    bloque.className = "fecha-bloque";
    const encabezado = document.createElement("h3");
    encabezado.textContent = etiqueta;
    const rango = document.createElement("p");
    rango.textContent = formatearRangoFechas(inicio, fin);
    bloque.append(encabezado, rango);
    fechas.append(bloque);
  });

  const botonInscribirme = document.createElement("button");
  botonInscribirme.className = "btn btn-inscribirme";
  botonInscribirme.type = "button";
  botonesInscripcion.set(torneo.id, botonInscribirme);
  const cuposAgotados = torneo.cupos != null && inscritos >= torneo.cupos;
  if (torneosInscritos.has(torneo.id)) {
    botonInscribirme.textContent = "Ya inscrito";
    botonInscribirme.disabled = true;
    botonInscribirme.classList.add("btn-inscrito");
  } else if (estado === "cancelado") {
    botonInscribirme.textContent = "Evento cancelado";
    botonInscribirme.disabled = true;
  } else if (estado !== "abierto" || cuposAgotados) {
    botonInscribirme.textContent = cuposAgotados
      ? "Cupos completos"
      : estado === "proximamente"
        ? "Inscripciones próximamente"
        : "Inscripciones cerradas";
    botonInscribirme.disabled = true;
  } else {
    botonInscribirme.textContent = "Inscribirme ahora";
  }
  botonInscribirme.setAttribute("aria-label", `${botonInscribirme.textContent}: ${torneo.nombre || "torneo"}`);
  botonInscribirme.addEventListener("click", () => {
    if (torneosInscritos.has(torneo.id) || estado !== "abierto" || cuposAgotados) return;
    abrirFormularioInscripcion(torneo).catch((error) => {
      console.error(error);
      mostrarErrorInscripcion("No se pudo abrir la inscripción. Revisa tu conexión e inténtalo de nuevo.");
      if (!dialogoInscripcion.open) dialogoInscripcion.showModal();
    });
  });

  const enlaceDetalle = document.createElement("a");
  enlaceDetalle.className = "btn btn-secundario btn-detalle-torneo";
  enlaceDetalle.href = `${rutaPagina("detalle-torneo.html")}?${new URLSearchParams({ torneo: torneo.id })}`;
  enlaceDetalle.textContent = "Ver información";

  const acciones = document.createElement("div");
  acciones.className = "acciones-tarjeta-torneo";
  acciones.append(enlaceDetalle, botonInscribirme);

  articulo.append(imagenDeporte, titulo, meta, fechas, chip, acciones);
  return articulo;
};

const actualizarOpcionesDeporte = (torneos) => {
  if (!filtroDeporte) return;

  const deporteSeleccionado = filtroDeporte.value;
  const deportes = [...new Set(
    torneos
      .map((torneo) => String(torneo.deporte || "").trim())
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, "es"));

  filtroDeporte.replaceChildren();
  const opcionTodos = document.createElement("option");
  opcionTodos.value = "";
  opcionTodos.textContent = "Todos los deportes";
  filtroDeporte.append(opcionTodos);

  deportes.forEach((deporte) => {
    const opcion = document.createElement("option");
    opcion.value = normalizarTexto(deporte);
    opcion.textContent = deporte;
    filtroDeporte.append(opcion);
  });

  if (deportes.some((deporte) => normalizarTexto(deporte) === deporteSeleccionado)) {
    filtroDeporte.value = deporteSeleccionado;
  }
};

const aplicarFiltrosTorneos = () => {
  if (!listaTorneos) return;

  const textoBuscado = normalizarTexto(buscarTorneo?.value);
  const deporteBuscado = filtroDeporte?.value || "";
  let cantidadVisible = 0;

  listaTorneos.querySelectorAll(".tarjeta-torneo").forEach((tarjeta) => {
    const coincideNombre = tarjeta.dataset.nombre.includes(textoBuscado);
    const coincideDeporte = !deporteBuscado || tarjeta.dataset.deporte === deporteBuscado;
    tarjeta.hidden = !coincideNombre || !coincideDeporte;
    if (!tarjeta.hidden) cantidadVisible++;
  });

  if (mensajeSinResultados) {
    mensajeSinResultados.hidden = cantidadVisible > 0;
  }
};

const mostrarError = (texto) => {
  if (!mensajeVacio) return;
  mensajeVacio.hidden = false;
  mensajeVacio.textContent = texto;
};

const cargarTorneos = async () => {
  if (!listaTorneos) return;

  torneosInscritos.clear();
  botonesInscripcion.clear();
  conteosInscripciones.clear();
  if (mensajeVacio) {
    mensajeVacio.hidden = false;
    mensajeVacio.textContent = "Cargando torneos...";
  }

  const { data, error } = await supabaseClient.from("torneos").select("*").order("fecha_inicio", {
    ascending: true,
  });

  if (error) {
    console.error(error);
    mostrarError("No pudimos cargar los torneos. Revisa tu conexión a internet y vuelve a cargar la página.");
    return;
  }

  if (!data || data.length === 0) {
    mostrarError("Aún no hay torneos publicados. Vuelve pronto para inscribirte.");
    return;
  }

  const torneosActivos = data.filter((torneo) => !esTorneoCancelado(torneo));
  if (torneosActivos.length === 0) {
    listaTorneos.replaceChildren();
    actualizarOpcionesDeporte(torneosActivos);
    mostrarError("No hay torneos activos publicados. Vuelve pronto para inscribirte.");
    return;
  }

  const erroresCarga = [];
  const { data: conteos, error: errorConteos } = await supabaseClient.rpc(
    "contar_inscripciones_por_torneo"
  );
  if (errorConteos) {
    console.error(errorConteos);
    erroresCarga.push("No pudimos mostrar los cupos disponibles. Recarga la página; si sigue igual, avisa a los organizadores.");
  } else {
    data.forEach((torneo) => conteosInscripciones.set(torneo.id, 0));
    (conteos || []).forEach((registro) =>
      conteosInscripciones.set(registro.torneo_id, Number(registro.inscritos))
    );
  }

  const { data: sesion, error: errorSesion } = await supabaseClient.auth.getSession();
  if (errorSesion) {
    console.error(errorSesion);
    erroresCarga.push("No pudimos comprobar tus inscripciones. Recarga la página para intentarlo de nuevo.");
  } else if (sesion.session?.user) {
    const { data: inscripciones, error } = await supabaseClient
      .from("inscripciones")
      .select("torneo_id")
      .eq("usuario_id", sesion.session.user.id);

    if (error) {
      console.error(error);
      erroresCarga.push("No pudimos comprobar tus inscripciones. Recarga la página para intentarlo de nuevo.");
    } else {
      inscripciones.forEach((inscripcion) => torneosInscritos.add(inscripcion.torneo_id));
    }
  }

  listaTorneos.replaceChildren(...torneosActivos.map(crearTarjeta));
  actualizarOpcionesDeporte(torneosActivos);
  aplicarFiltrosTorneos();
  if (erroresCarga.length) {
    mostrarError(erroresCarga.join(" "));
  } else if (mensajeVacio) {
    mensajeVacio.hidden = true;
  }
};

const actualizarNavegacion = async () => {
  if (!navCuenta) return;

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    console.error(error);
    mostrarError("No se pudo verificar tu sesión.");
    const enlaceLogin = document.createElement("a");
    enlaceLogin.href = rutaPagina("login.html");
    enlaceLogin.textContent = "Iniciar sesión";
    const enlaceRegistro = document.createElement("a");
    enlaceRegistro.href = rutaPagina("register.html");
    enlaceRegistro.textContent = "Registrarse";
    navCuenta.replaceChildren(enlaceLogin, enlaceRegistro);
    return;
  }

  if (!data.session?.user) {
    const enlaceLogin = document.createElement("a");
    enlaceLogin.href = rutaPagina("login.html");
    enlaceLogin.textContent = "Iniciar sesión";
    const enlaceRegistro = document.createElement("a");
    enlaceRegistro.href = rutaPagina("register.html");
    enlaceRegistro.textContent = "Registrarse";
    navCuenta.replaceChildren(enlaceLogin, enlaceRegistro);
    return;
  }

  const usuario = data.session.user;
  const { data: perfil, error: errorPerfil } = await supabaseClient
    .from("perfiles")
    .select("rol")
    .eq("id", usuario.id)
    .maybeSingle();

  const enlacesCuenta = [];
  if (errorPerfil) {
    console.error(errorPerfil);
    mostrarError("No se pudo comprobar tu rol. Se ocultaron los accesos de gestión.");
  } else {
    if (puedeGestionarEventos(perfil?.rol)) {
      const enlaceGestionar = document.createElement("a");
      enlaceGestionar.href = rutaPagina("gestion-eventos.html");
      enlaceGestionar.textContent = "Gestionar eventos";
      enlacesCuenta.push(enlaceGestionar);

      const enlaceGestionarPartidos = document.createElement("a");
      enlaceGestionarPartidos.href = rutaPagina("gestion-partidos.html");
      enlaceGestionarPartidos.textContent = "Gestionar partidos";
      enlacesCuenta.push(enlaceGestionarPartidos);
    }

    if (normalizarRol(perfil?.rol) === "administrador") {
      const enlaceAdministrarUsuarios = document.createElement("a");
      enlaceAdministrarUsuarios.href = rutaPagina("admin-usuarios.html");
      enlaceAdministrarUsuarios.textContent = "Administrar usuarios";
      enlacesCuenta.push(enlaceAdministrarUsuarios);
    }
  }

  const enlacePerfil = document.createElement("a");
  enlacePerfil.href = rutaPagina("perfil.html");
  enlacePerfil.textContent = "Mi perfil";

  const cerrarSesion = document.createElement("button");
  cerrarSesion.className = "btn-enlace";
  cerrarSesion.id = "cerrar-sesion";
  cerrarSesion.type = "button";
  cerrarSesion.textContent = "Cerrar sesión";
  cerrarSesion.addEventListener("click", async () => {
    const { error: errorSalida } = await supabaseClient.auth.signOut();
    if (errorSalida) {
      console.error(errorSalida);
      mostrarError("No se pudo cerrar la sesión. Inténtalo de nuevo.");
      return;
    }
    window.location.reload();
  });

  navCuenta.replaceChildren(...enlacesCuenta, enlacePerfil, cerrarSesion);
  agregarPanelNotificaciones(navCuenta, perfil?.rol);
};

const cerrarDialogoInscripcion = () => {
  dialogoInscripcion.close();
  formularioInscripcion.reset();
  torneoSeleccionado = null;
  limpiarMensajeInscripcion();
};

dialogoInscripcion.addEventListener("close", () => {
  formularioInscripcion.reset();
  torneoSeleccionado = null;
  limpiarMensajeInscripcion();
});

document.getElementById("cerrar-inscripcion").addEventListener("click", cerrarDialogoInscripcion);
document.getElementById("cancelar-inscripcion").addEventListener("click", cerrarDialogoInscripcion);
buscarTorneo?.addEventListener("input", aplicarFiltrosTorneos);
filtroDeporte?.addEventListener("change", aplicarFiltrosTorneos);
formularioFiltros?.addEventListener("submit", (evento) => {
  evento.preventDefault();
  aplicarFiltrosTorneos();
});
formularioInscripcion.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  limpiarMensajeInscripcion();

  if (!torneoSeleccionado || !formularioInscripcion.reportValidity()) return;

  botonEnviarInscripcion.disabled = true;
  try {
    const { data: sesion, error: errorSesion } = await supabaseClient.auth.getSession();
    if (errorSesion) throw errorSesion;
    if (!sesion.session?.user) {
      window.location.href = rutaPagina("login.html");
      return;
    }

    const { error } = await supabaseClient.rpc("registrar_inscripcion", {
      p_torneo_id: torneoSeleccionado.id,
      p_nombre_equipo: grupoEquipo.hidden ? null : campoNombreEquipo.value.trim(),
      p_nombre_capitan: campoNombreCapitan.value.trim(),
      p_codigo_estudiante: campoCodigoEstudiante.value.trim(),
      p_correo_institucional: campoCorreoInstitucional.value.trim(),
    });

    if (error) {
      const yaInscrito = error.code === "23505" || error.message.includes("Ya tienes una inscripción");
      if (yaInscrito) marcarComoInscrito(torneoSeleccionado.id);
      const mensaje = yaInscrito
        ? "Ya tienes una inscripción para este torneo."
        : error.code === "PGRST202" || error.message.includes("registrar_inscripcion")
          ? "El servicio de inscripciones no está disponible por ahora. Inténtalo más tarde o avisa a los organizadores."
          : "Revisa tu conexión y vuelve a pulsar «Confirmar inscripción». Tus datos siguen en el formulario.";
      console.error(error);
      mostrarErrorInscripcion(`No se pudo enviar la inscripción. ${mensaje}`);
      return;
    }

    const nombreInscrito = torneoSeleccionado.nombre || "el torneo";
    marcarComoInscrito(torneoSeleccionado.id);
    cerrarDialogoInscripcion();
    await cargarTorneos();
    mensajeInscripcionOk.textContent = `Quedaste inscrito en «${nombreInscrito}». Verás “Ya inscrito” en la tarjeta del torneo.`;
    mensajeInscripcionOk.hidden = false;
    mensajeInscripcionOk.classList.add("visible");
    mensajeInscripcionOk.scrollIntoView({ block: "nearest" });
  } catch (error) {
    console.error(error);
    mostrarErrorInscripcion("No se pudo enviar la inscripción. Revisa tu conexión y vuelve a intentarlo.");
  } finally {
    botonEnviarInscripcion.disabled = false;
  }
});

cargarTorneos();
actualizarNavegacion();
