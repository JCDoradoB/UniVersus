import { supabaseClient } from "./supabase.js";
import { normalizarRol, puedeGestionarEventos as rolPuedeGestionarEventos } from "./roles.js";
import {
  agregarPanelNotificaciones,
  crearNotificacionesParaInscritos,
} from "./notificaciones.js";
import {
  claseEstadoInscripcion,
  etiquetaEstadoInscripcion,
  esTorneoCancelado,
  obtenerEstadoInscripcion,
} from "./torneos-utils.js";

const seccionCrear = document.getElementById("seccion-crear");
const formulario = document.getElementById("form-evento");
const dialogoEvento = document.getElementById("dialogo-evento");
const mensajeEventos = document.getElementById("mensaje-eventos");
const mensajeError = document.getElementById("mensaje-error");
const mensajeOk = document.getElementById("mensaje-ok");
const listaTorneos = document.getElementById("lista-torneos");
const buscarEvento = document.getElementById("buscar-evento");
const filtroDeporteEvento = document.getElementById("filtro-deporte-evento");
const formularioFiltrosEventos = document.getElementById("filtros-eventos");
const mensajeSinResultados = document.getElementById("mensaje-sin-resultados-eventos");
const enlaceGestionarEventos = document.getElementById("nav-gestionar-eventos");
const saludo = document.getElementById("saludo");
const contadorUsuarios = document.getElementById("contador-usuarios");
const textoContadorUsuarios = document.getElementById("texto-contador-usuarios");
const dialogoUsuarios = document.getElementById("dialogo-usuarios");
const mensajeUsuarios = document.getElementById("mensaje-usuarios");
const tablaUsuarios = document.getElementById("tabla-usuarios-contenedor");
const filasUsuarios = document.getElementById("filas-usuarios");
const dialogoInscritos = document.getElementById("dialogo-inscritos");
const tituloInscritos = document.getElementById("titulo-inscritos");
const mensajeInscritos = document.getElementById("mensaje-inscritos");
const filasInscritos = document.getElementById("filas-inscritos");
const tablaInscritos = document.querySelector("#dialogo-inscritos .tabla-inscripciones-contenedor");
const tituloFormulario = document.getElementById("titulo-formulario");
const botonGuardar = document.getElementById("guardar-evento");
const botonAbrirFormulario = document.getElementById("abrir-formulario");
let puedeGestionarEventos = false;
let fechasDisponibles = true;
let eventoEnEdicion = null;
let modoSoloFechas = false;
const conteosInscripciones = new Map();

const normalizarTexto = (texto) =>
  String(texto || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const mostrarMensaje = (elemento, texto) => {
  elemento.textContent = texto;
  elemento.hidden = false;
  elemento.classList.add("visible");
};

const limpiarMensaje = (elemento) => {
  elemento.textContent = "";
  elemento.hidden = true;
  elemento.classList.remove("visible");
};

const cancelarEvento = async (torneo, botonCancelar) => {
  const nombreEvento = torneo.nombre || "Evento";
  if (!window.confirm(`¿Cancelar «${nombreEvento}»? Las personas inscritas ya no podrán participar y no podrás reactivarlo desde esta página.`)) return;

  botonCancelar.disabled = true;
  limpiarMensaje(mensajeEventos);
  limpiarMensaje(mensajeError);
  limpiarMensaje(mensajeOk);
  let eventoCancelado = false;

  try {
    const cantidadNotificada = await crearNotificacionesParaInscritos(
      torneo.id,
      `El evento ${nombreEvento} ha sido cancelado por la organización.`
    );
    const { data, error } = await supabaseClient
      .from("torneos")
      .update({ estado: "cancelado" })
      .eq("id", torneo.id)
      .select("id");
    if (error) throw error;
    if (!data?.length) {
      mostrarMensaje(mensajeEventos, "No se canceló el evento. Verifica los permisos de edición.");
      return;
    }

    eventoCancelado = true;
    mostrarMensaje(
      mensajeOk,
      cantidadNotificada
        ? `Evento «${nombreEvento}» cancelado. Se notificó a ${cantidadNotificada} inscrito${cantidadNotificada === 1 ? "" : "s"}.`
        : `Evento «${nombreEvento}» cancelado. No había inscritos a quienes notificar.`
    );
    await cargarEventos();
  } catch (error) {
    console.error("No se pudo cancelar el evento.", error);
    mostrarMensaje(mensajeEventos, `No se pudo cancelar el evento. ${error.message}`);
  } finally {
    botonCancelar.disabled = eventoCancelado;
  }
};

const aplazarEvento = async (torneo, fechaInicio, fechaFin) => {
  const cambioFecha =
    String(torneo.fecha_inicio || "") !== fechaInicio ||
    String(torneo.fecha_fin || "") !== fechaFin;
  if (!cambioFecha) return 0;

  return crearNotificacionesParaInscritos(
    torneo.id,
    `El evento ${torneo.nombre || "Evento"} ha cambiado su fecha. Revisa los nuevos detalles.`
  );
};

document.getElementById("abrir-formulario").addEventListener("click", () => {
  modoSoloFechas = false;
  configurarCamposSoloFechas(false);
  eventoEnEdicion = null;
  formulario.reset();
  tituloFormulario.textContent = "Crear un evento";
  botonGuardar.textContent = "Publicar evento";
  dialogoEvento.showModal();
  document.getElementById("nombre").focus();
});

const cerrarFormulario = () => {
  dialogoEvento.close();
  modoSoloFechas = false;
  configurarCamposSoloFechas(false);
  limpiarMensaje(mensajeError);
  formulario.reset();
  eventoEnEdicion = null;
  tituloFormulario.textContent = "Crear un evento";
  botonGuardar.textContent = "Publicar evento";
};

document.getElementById("cerrar-formulario").addEventListener("click", cerrarFormulario);
document.getElementById("cancelar-formulario").addEventListener("click", cerrarFormulario);
document.getElementById("cerrar-inscritos").addEventListener("click", () => dialogoInscritos.close());
document.getElementById("cerrar-modal-inscritos").addEventListener("click", () => dialogoInscritos.close());
document.getElementById("cerrar-usuarios").addEventListener("click", () => dialogoUsuarios.close());
document.getElementById("cerrar-modal-usuarios").addEventListener("click", () => dialogoUsuarios.close());

dialogoInscritos.addEventListener("click", (evento) => {
  if (evento.target === dialogoInscritos) dialogoInscritos.close();
});
dialogoUsuarios.addEventListener("click", (evento) => {
  if (evento.target === dialogoUsuarios) dialogoUsuarios.close();
});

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

const configurarCamposSoloFechas = (soloFechas) => {
  const camposDeFecha = new Set([
    "inscripciones_inicio",
    "inscripciones_fin",
    "fecha_inicio",
    "fecha_fin",
  ]);
  [...formulario.elements].forEach((campo) => {
    if (campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement) {
      campo.disabled = soloFechas && !camposDeFecha.has(campo.name);
    }
  });
};

const editarEvento = (torneo, soloFechas = false) => {
  eventoEnEdicion = torneo;
  modoSoloFechas = soloFechas;
  configurarCamposSoloFechas(soloFechas);
  tituloFormulario.textContent = soloFechas ? "Aplazar evento" : "Editar evento";
  botonGuardar.textContent = soloFechas ? "Guardar nuevas fechas" : "Guardar cambios";
  formulario.elements.nombre.value = torneo.nombre || "";
  formulario.elements.deporte.value = torneo.deporte || "";
  formulario.elements.modalidad.value = torneo.modalidad || "individual";
  formulario.elements.formato.value = torneo.formato || "";
  formulario.elements.inscripciones_inicio.value = torneo.inscripciones_inicio || "";
  formulario.elements.inscripciones_fin.value = torneo.inscripciones_fin || "";
  formulario.elements.fecha_inicio.value = torneo.fecha_inicio || "";
  formulario.elements.fecha_fin.value = torneo.fecha_fin || "";
  formulario.elements.cupos.value = torneo.cupos ?? "";
  formulario.elements.imagen_url.value = torneo.imagen_url || torneo.imagenUrl || "";
  limpiarMensaje(mensajeError);
  dialogoEvento.showModal();
  formulario.elements[soloFechas ? "inscripciones_inicio" : "nombre"].focus();
};

const crearCelda = (fila, valor) => {
  const celda = document.createElement("td");
  celda.textContent = valor || "—";
  fila.append(celda);
};

const formatearFechaRegistro = (fecha) => {
  if (!fecha) return "Sin fecha";
  const fechaLocal = new Date(fecha);
  if (Number.isNaN(fechaLocal.getTime())) return fecha;
  return fechaLocal.toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const cargarUsuarios = async () => {
  mensajeUsuarios.textContent = "Cargando usuarios...";
  mensajeUsuarios.hidden = false;
  tablaUsuarios.hidden = true;
  filasUsuarios.replaceChildren();
  dialogoUsuarios.showModal();

  const { data: usuarios, error } = await supabaseClient.rpc("listar_usuarios_registrados");
  if (error) {
    mostrarMensaje(
      mensajeUsuarios,
      `No se pudo cargar la lista. Ejecuta la migración de listado de usuarios en Supabase. ${error.message}`
    );
    return;
  }

  if (!usuarios?.length) {
    mensajeUsuarios.textContent = "Todavía no hay usuarios registrados.";
    return;
  }

  const filas = usuarios.map((usuario) => {
    const fila = document.createElement("tr");
    [
      usuario.nombre,
      usuario.correo,
      usuario.programa,
      formatearFechaRegistro(usuario.fecha_registro),
    ].forEach((valor) => crearCelda(fila, valor));
    return fila;
  });
  filasUsuarios.replaceChildren(...filas);
  mensajeUsuarios.hidden = true;
  tablaUsuarios.hidden = false;
};

contadorUsuarios.addEventListener("click", () => {
  cargarUsuarios().catch((error) => {
    mostrarMensaje(mensajeUsuarios, `No se pudo cargar la lista. ${error.message}`);
    if (!dialogoUsuarios.open) dialogoUsuarios.showModal();
  });
});

const mostrarInscritos = async (torneo) => {
  tituloInscritos.textContent = `Inscritos: ${torneo.nombre || "Evento"}`;
  mensajeInscritos.textContent = "Cargando inscritos...";
  mensajeInscritos.hidden = false;
  tablaInscritos.hidden = true;
  filasInscritos.replaceChildren();
  dialogoInscritos.showModal();

  const { data: inscripciones, error } = await supabaseClient
    .from("inscripciones")
    .select("nombre_equipo, nombre_capitan, codigo_estudiante, correo_institucional, created_at")
    .eq("torneo_id", torneo.id)
    .order("created_at", { ascending: false });

  if (error) {
    mostrarMensaje(
      mensajeInscritos,
      `No se pudieron cargar los inscritos. Ejecuta la migración contadores_y_gestion_inscripciones en Supabase. ${error.message}`
    );
    return;
  }

  if (!inscripciones?.length) {
    mensajeInscritos.textContent = "Todavía no hay personas inscritas en este evento.";
    tablaInscritos.hidden = true;
    return;
  }

  const filas = inscripciones.map((inscripcion) => {
    const fila = document.createElement("tr");
    [
      inscripcion.nombre_equipo || "Individual",
      inscripcion.nombre_capitan,
      inscripcion.codigo_estudiante,
      inscripcion.correo_institucional,
      formatearFechaInscripcion(inscripcion.created_at),
    ].forEach((valor) => crearCelda(fila, valor));
    return fila;
  });
  filasInscritos.replaceChildren(...filas);
  mensajeInscritos.hidden = true;
  tablaInscritos.hidden = false;
};

const crearTarjeta = (torneo) => {
  const articulo = document.createElement("article");
  articulo.className = "tarjeta-torneo";
  articulo.dataset.nombre = normalizarTexto(torneo.nombre || "Evento sin nombre");
  articulo.dataset.deporte = normalizarTexto(torneo.deporte || "");

  const titulo = document.createElement("h3");
  titulo.textContent = torneo.nombre || "Evento sin nombre";

  const detalles = document.createElement("p");
  detalles.className = "tarjeta-detalle";
  detalles.textContent = `${torneo.deporte || "Deporte no especificado"} · ${
    torneo.modalidad === "equipos" ? "Por equipos" : "Individual"
  }`;

  const inscripciones = document.createElement("p");
  inscripciones.className = "tarjeta-detalle";
  inscripciones.textContent = `Inscripciones: ${formatearFecha(torneo.inscripciones_inicio)} – ${formatearFecha(torneo.inscripciones_fin)}`;

  const fechaEvento = document.createElement("p");
  fechaEvento.className = "tarjeta-detalle";
  fechaEvento.textContent = `Evento: ${formatearFecha(torneo.fecha_inicio)} – ${formatearFecha(torneo.fecha_fin)}`;

  const meta = document.createElement("p");
  meta.className = "tarjeta-detalle";
  const inscritos = conteosInscripciones.get(torneo.id);
  meta.textContent = `${inscritos ?? "—"} / ${torneo.cupos ?? "Sin límite"} ${
    torneo.modalidad === "equipos" ? "equipos" : "cupos"
  }`;

  const estado = document.createElement("span");
  const estadoCalculado = obtenerEstadoInscripcion(torneo);
  estado.className = claseEstadoInscripcion(estadoCalculado);
  estado.textContent = etiquetaEstadoInscripcion(estadoCalculado);

  articulo.append(titulo, detalles, inscripciones, fechaEvento, meta, estado);

  if (puedeGestionarEventos) {
    const acciones = document.createElement("div");
    acciones.className = "acciones-torneo";
    const accionesPrincipales = document.createElement("div");
    accionesPrincipales.className = "acciones-torneo-principal";
    const accionesSecundarias = document.createElement("div");
    accionesSecundarias.className = "acciones-torneo-secundarias";
    const grupoEdicion = document.createElement("div");
    grupoEdicion.className = "acciones-torneo-edicion";

    const botonEditar = document.createElement("button");
    botonEditar.className = "btn btn-editar";
    botonEditar.type = "button";
    botonEditar.textContent = "Editar";
    botonEditar.setAttribute("aria-label", `Editar ${torneo.nombre || "evento"}`);
    botonEditar.disabled = !fechasDisponibles;
    botonEditar.title = fechasDisponibles
      ? ""
      : "Aplica la migración de fechas para poder editar eventos.";
    botonEditar.addEventListener("click", () => editarEvento(torneo));
    const botonAplazar = document.createElement("button");
    botonAplazar.className = "btn btn-aplazar";
    botonAplazar.type = "button";
    botonAplazar.textContent = "Aplazar";
    botonAplazar.setAttribute("aria-label", `Cambiar fechas de ${torneo.nombre || "evento"}`);
    botonAplazar.disabled = !fechasDisponibles;
    botonAplazar.addEventListener("click", () => editarEvento(torneo, true));

    const botonCancelar = document.createElement("button");
    botonCancelar.className = "btn btn-cancelar-evento";
    botonCancelar.type = "button";
    botonCancelar.textContent = "Cancelar evento";
    botonCancelar.setAttribute("aria-label", `Cancelar evento ${torneo.nombre || ""}`.trim());
    botonCancelar.disabled = estadoCalculado === "cancelado";
    botonCancelar.addEventListener("click", () => cancelarEvento(torneo, botonCancelar));

    const botonVerInscritos = document.createElement("button");
    botonVerInscritos.className = "btn btn-ver-inscritos";
    botonVerInscritos.type = "button";
    botonVerInscritos.textContent = `Ver inscritos (${inscritos ?? "—"})`;
    botonVerInscritos.setAttribute("aria-label", `Ver inscritos de ${torneo.nombre || "evento"}: ${inscritos ?? "sin dato"}`);
    botonVerInscritos.addEventListener("click", () => {
      mostrarInscritos(torneo).catch((error) => {
        mostrarMensaje(mensajeInscritos, `No se pudieron cargar los inscritos. ${error.message}`);
        if (!dialogoInscritos.open) dialogoInscritos.showModal();
      });
    });

    const botonRealizarSorteo = document.createElement("a");
    botonRealizarSorteo.className = "btn btn-realizar-sorteo";
    botonRealizarSorteo.href = `sorteo.html?evento=${encodeURIComponent(torneo.id)}`;
    botonRealizarSorteo.textContent = "Realizar Sorteo";
    botonRealizarSorteo.setAttribute(
      "aria-label",
      `Realizar sorteo para ${torneo.nombre || "evento"}`
    );

    grupoEdicion.append(botonEditar, botonAplazar);
    accionesPrincipales.append(botonVerInscritos, botonRealizarSorteo);
    accionesSecundarias.append(grupoEdicion, botonCancelar);
    acciones.append(accionesPrincipales, accionesSecundarias);
    articulo.append(acciones);
  }

  return articulo;
};

const actualizarOpcionesDeporte = (torneos) => {
  const seleccionado = filtroDeporteEvento.value;
  const deportes = [...new Set(
    torneos
      .map((torneo) => String(torneo.deporte || "").trim())
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, "es"));

  filtroDeporteEvento.replaceChildren();
  const opcionTodos = document.createElement("option");
  opcionTodos.value = "";
  opcionTodos.textContent = "Todos los deportes";
  filtroDeporteEvento.append(opcionTodos);
  deportes.forEach((deporte) => {
    const opcion = document.createElement("option");
    opcion.value = normalizarTexto(deporte);
    opcion.textContent = deporte;
    filtroDeporteEvento.append(opcion);
  });
  if (deportes.some((deporte) => normalizarTexto(deporte) === seleccionado)) {
    filtroDeporteEvento.value = seleccionado;
  }
};

const aplicarFiltrosEventos = () => {
  const nombreBuscado = normalizarTexto(buscarEvento.value);
  const deporteSeleccionado = filtroDeporteEvento.value;
  let visibles = 0;

  listaTorneos.querySelectorAll(".tarjeta-torneo").forEach((tarjeta) => {
    const coincideNombre = tarjeta.dataset.nombre.includes(nombreBuscado);
    const coincideDeporte =
      !deporteSeleccionado || tarjeta.dataset.deporte === deporteSeleccionado;
    tarjeta.hidden = !coincideNombre || !coincideDeporte;
    if (!tarjeta.hidden) visibles++;
  });

  mensajeSinResultados.hidden = visibles > 0;
};

const cargarEventos = async () => {
  let { data, error } = await supabaseClient
    .from("torneos")
    .select(
      "id, nombre, deporte, modalidad, formato, inscripciones_inicio, inscripciones_fin, fecha_inicio, fecha_fin, cupos, estado, imagen_url"
    )
    .order("fecha_inicio", { ascending: true });

  fechasDisponibles = true;
  if (
    error &&
    (error.code === "42703" ||
      error.code === "PGRST204" ||
      /inscripciones_inicio|inscripciones_fin|fecha_fin|imagen_url/i.test(error.message))
  ) {
    const resultadoAnterior = await supabaseClient
      .from("torneos")
      .select("id, nombre, deporte, modalidad, formato, fecha_inicio, cupos, estado")
      .order("fecha_inicio", { ascending: true });
    data = resultadoAnterior.data;
    error = resultadoAnterior.error;
    fechasDisponibles = !error;
  }

  if (error) {
    mostrarMensaje(
      mensajeEventos,
      `No se pudieron cargar los eventos. Comprueba que ejecutaste la migración de base de datos. ${error.message}`
    );
    return;
  }

  conteosInscripciones.clear();
  const { data: conteos, error: errorConteos } = await supabaseClient.rpc(
    "contar_inscripciones_por_torneo"
  );
  if (!errorConteos) {
    data.forEach((torneo) => conteosInscripciones.set(torneo.id, 0));
    (conteos || []).forEach((registro) =>
      conteosInscripciones.set(registro.torneo_id, Number(registro.inscritos))
    );
  }

  botonAbrirFormulario.disabled = !fechasDisponibles;
  botonAbrirFormulario.title = fechasDisponibles
    ? ""
    : "Aplica la migración de fechas e inscripciones en Supabase antes de crear eventos.";

  if (!data || data.length === 0) {
    mostrarMensaje(
      mensajeEventos,
      fechasDisponibles
        ? "Aún no hay eventos publicados."
        : "Aún no hay eventos publicados. Aplica la migración de fechas e inscripciones en Supabase para habilitar la creación."
    );
    listaTorneos.replaceChildren();
    return;
  }

  const eventosActivos = data.filter((torneo) => !esTorneoCancelado(torneo));
  if (eventosActivos.length === 0) {
    listaTorneos.replaceChildren();
    actualizarOpcionesDeporte(eventosActivos);
    mostrarMensaje(mensajeEventos, "No hay eventos activos para mostrar.");
    return;
  }

  if (fechasDisponibles) {
    limpiarMensaje(mensajeEventos);
  } else {
    mostrarMensaje(
      mensajeEventos,
      "Los eventos se muestran con el esquema anterior. Este problema afecta por igual a administradores y organizadores. Ejecuta supabase/migrations/20261104200000_inscripciones_torneos.sql en el proyecto Supabase para habilitar fechas completas, edición y nuevas inscripciones."
    );
  }
  if (errorConteos) {
    mostrarMensaje(
      mensajeEventos,
      `No se pudieron cargar los conteos de inscritos. Ejecuta la migración contadores_y_gestion_inscripciones en Supabase. ${errorConteos.message}`
    );
  }
  listaTorneos.replaceChildren(...eventosActivos.map(crearTarjeta));
  actualizarOpcionesDeporte(eventosActivos);
  aplicarFiltrosEventos();
};

const formatearFechaInscripcion = (fecha) => {
  if (!fecha) return "Sin fecha";
  const fechaLocal = new Date(fecha);
  if (Number.isNaN(fechaLocal.getTime())) return fecha;
  return fechaLocal.toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const iniciar = async () => {
  const { data: sesionData, error: errorSesion } = await supabaseClient.auth.getSession();
  if (errorSesion) {
    mostrarMensaje(mensajeEventos, `No se pudo verificar la sesión: ${errorSesion.message}`);
    return;
  }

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

  if (errorPerfil) {
    mostrarMensaje(
      mensajeEventos,
      `No se pudo cargar tu perfil. Comprueba que la política de lectura de perfiles esté aplicada. ${errorPerfil.message}`
    );
    return;
  }

  saludo.textContent = `Hola, ${perfil.nombre || usuario.email}.`;
  const rol = normalizarRol(perfil.rol);
  puedeGestionarEventos = rolPuedeGestionarEventos(rol);
  if (!puedeGestionarEventos) {
    window.location.replace("torneos.html");
    return;
  }

  enlaceGestionarEventos.hidden = false;
  agregarPanelNotificaciones(document.getElementById("nav-cuenta"));
  seccionCrear.hidden = false;

  if (rol === "administrador") {
    contadorUsuarios.hidden = false;
    textoContadorUsuarios.textContent = "Cargando usuarios registrados...";
    const { data: totalUsuarios, error: errorUsuarios } = await supabaseClient.rpc(
      "total_usuarios_registrados"
    );
    if (errorUsuarios) {
      textoContadorUsuarios.textContent = `No se pudo cargar el total de usuarios. ${errorUsuarios.message}`;
      contadorUsuarios.disabled = true;
    } else {
      textoContadorUsuarios.textContent = `Usuarios registrados: ${totalUsuarios}`;
    }
  }

  await cargarEventos();
};

buscarEvento.addEventListener("input", aplicarFiltrosEventos);
filtroDeporteEvento.addEventListener("change", aplicarFiltrosEventos);
formularioFiltrosEventos.addEventListener("submit", (evento) => {
  evento.preventDefault();
  aplicarFiltrosEventos();
});

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  limpiarMensaje(mensajeError);
  limpiarMensaje(mensajeOk);

  if (!fechasDisponibles) {
    mostrarMensaje(
      mensajeError,
      "La base de datos aún no tiene las columnas de fechas. Este cambio aplica tanto a administradores como a organizadores. Ejecuta supabase/migrations/20261104200000_inscripciones_torneos.sql en Supabase."
    );
    return;
  }

  if (!formulario.reportValidity()) return;

  const datos = new FormData(formulario);
  const cupos = Number(datos.get("cupos"));
  if (!modoSoloFechas && (!Number.isInteger(cupos) || cupos < 1)) {
    mostrarMensaje(mensajeError, "Escribe en «Cupos» un número entero de 1 en adelante, por ejemplo 16.");
    return;
  }

  const inicioInscripciones = String(datos.get("inscripciones_inicio"));
  const finInscripciones = String(datos.get("inscripciones_fin"));
  const inicioEvento = String(datos.get("fecha_inicio"));
  const finEvento = String(datos.get("fecha_fin"));
  if (inicioInscripciones > finInscripciones || inicioEvento > finEvento) {
    mostrarMensaje(mensajeError, "Revisa las fechas: cada inicio debe ser el mismo día o anterior a su fin.");
    return;
  }
  if (finInscripciones > inicioEvento) {
    mostrarMensaje(mensajeError, "Cambia «Fin de inscripciones»: debe ser el mismo día o antes del «Inicio del evento».");
    return;
  }

  const boton = formulario.querySelector('button[type="submit"]');
  boton.disabled = true;

  try {
    const { data: sesionData, error: errorSesion } = await supabaseClient.auth.getSession();
    if (errorSesion || !sesionData.session?.user) {
      mostrarMensaje(
        mensajeError,
        "Tu sesión expiró. Cierra sesión, vuelve a iniciarla y publica de nuevo."
      );
      return;
    }

    const datosEvento = modoSoloFechas
      ? {
          inscripciones_inicio: inicioInscripciones,
          inscripciones_fin: finInscripciones,
          fecha_inicio: inicioEvento,
          fecha_fin: finEvento,
        }
      : {
          nombre: String(datos.get("nombre")).trim(),
          deporte: String(datos.get("deporte")).trim(),
          modalidad: String(datos.get("modalidad")),
          formato: String(datos.get("formato")),
          imagen_url: String(datos.get("imagen_url") || "").trim() || null,
          inscripciones_inicio: inicioInscripciones,
          inscripciones_fin: finInscripciones,
          fecha_inicio: inicioEvento,
          fecha_fin: finEvento,
          cupos,
        };

    const resultado = eventoEnEdicion
      ? await supabaseClient
          .from("torneos")
          .update(datosEvento)
          .eq("id", eventoEnEdicion.id)
          .select("id")
      : await supabaseClient
          .from("torneos")
          .insert({ ...datosEvento, estado: "abierto" });
    const error = resultado.error;

    if (error) {
      const mensaje = /formato/i.test(error.message)
        ? "Supabase aún no reconoce la columna formato en public.torneos. Ejecuta supabase/migrations/20261127030359_add_formato_to_torneos.sql y vuelve a intentarlo."
        : /fecha_fin|inscripciones_inicio|inscripciones_fin/i.test(error.message)
          ? "Supabase aún no reconoce las columnas nuevas de fechas. Este problema afecta tanto a administradores como a organizadores. Ejecuta supabase/migrations/20261104200000_inscripciones_torneos.sql en el SQL Editor del proyecto conectado y vuelve a intentar."
          : /permission denied for table torneos/i.test(error.message)
            ? `Falta el permiso SQL ${eventoEnEdicion ? "UPDATE" : "INSERT"} en public.torneos. Ejecuta la migración correspondiente en el proyecto conectado ${error.code ? `(código ${error.code})` : ""}.`
            : /row-level security|new row violates/i.test(error.message)
              ? `La política RLS rechazó la operación. Verifica que el perfil asociado a esta sesión tenga rol administrador u organizador y que aplicaste la migración para editar eventos. ${error.message}`
              : `No se pudo ${eventoEnEdicion ? "guardar los cambios" : "publicar el evento"}. ${error.message}`;

      mostrarMensaje(mensajeError, mensaje);
      return;
    }

    if (eventoEnEdicion && (!resultado.data || resultado.data.length === 0)) {
      mostrarMensaje(
        mensajeError,
        "No se actualizó ningún evento. Verifica que la política RLS de actualización esté aplicada y permita editar este registro."
      );
      return;
    }

    const estabaEditando = Boolean(eventoEnEdicion);
    const estabaAplazando = modoSoloFechas;
    const eventoAplazado = eventoEnEdicion;
    const debeNotificarAplazamiento =
      estabaAplazando &&
      eventoAplazado &&
      (String(eventoAplazado.fecha_inicio || "") !== inicioEvento ||
        String(eventoAplazado.fecha_fin || "") !== finEvento);
    formulario.reset();
    dialogoEvento.close();
    eventoEnEdicion = null;
    modoSoloFechas = false;
    configurarCamposSoloFechas(false);
    tituloFormulario.textContent = "Crear un evento";
    botonGuardar.textContent = "Publicar evento";
    if (debeNotificarAplazamiento) {
      try {
        const cantidadNotificada = await aplazarEvento(
          eventoAplazado,
          inicioEvento,
          finEvento
        );
        mostrarMensaje(
          mensajeOk,
          cantidadNotificada
            ? `Nuevas fechas guardadas. Se notificó a ${cantidadNotificada} inscrito${cantidadNotificada === 1 ? "" : "s"}.`
            : "Nuevas fechas guardadas. No había inscritos a quienes notificar."
        );
      } catch (errorNotificaciones) {
        console.error("Las nuevas fechas se guardaron, pero falló el envío de notificaciones.", errorNotificaciones);
        mostrarMensaje(
          mensajeError,
          `Las nuevas fechas se guardaron, pero no se pudieron notificar los inscritos. ${errorNotificaciones.message}`
        );
      }
    } else {
      mostrarMensaje(
        mensajeOk,
        estabaAplazando
          ? "Nuevas fechas guardadas correctamente."
          : estabaEditando
            ? "Cambios guardados correctamente."
            : "Evento publicado correctamente."
      );
    }
    await cargarEventos();
  } catch (error) {
    mostrarMensaje(
      mensajeError,
      `No se pudo ${eventoEnEdicion ? "guardar los cambios" : "publicar el evento"}: ${error.message}`
    );
  } finally {
    boton.disabled = false;
  }
});

document.getElementById("cerrar-sesion").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    mostrarMensaje(mensajeEventos, `No se pudo cerrar sesión: ${error.message}`);
    return;
  }
  window.location.replace("login.html");
});

iniciar().catch((error) => {
  mostrarMensaje(mensajeEventos, `No se pudo cargar el panel: ${error.message}`);
});
