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
  formatearFechaBogota,
  obtenerFechaBogota,
  obtenerEstadoInscripcion,
  sumarDiasAFecha,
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
const enlaceGestionarPartidos = document.getElementById("nav-gestion-partidos");
const saludo = document.getElementById("saludo");
const contadorUsuarios = document.getElementById("contador-usuarios");
const textoContadorUsuarios = document.getElementById("texto-contador-usuarios");
const dialogoInscritos = document.getElementById("dialogo-inscritos");
const tituloInscritos = document.getElementById("titulo-inscritos");
const mensajeInscritos = document.getElementById("mensaje-inscritos");
const filasInscritos = document.getElementById("filas-inscritos");
const tablaInscritos = document.querySelector("#dialogo-inscritos .tabla-inscripciones-contenedor");
const tituloFormulario = document.getElementById("titulo-formulario");
const botonGuardar = document.getElementById("guardar-evento");
const botonAbrirFormulario = document.getElementById("abrir-formulario");
const campoDeporte = document.getElementById("deporte");
const ayudaModalidad = document.getElementById("ayuda-modalidad");
const campoImagenEvento = document.getElementById("imagen-evento");
const contenedorVistaPreviaImagenEvento = document.getElementById(
  "previsualizacion-imagen-evento"
);
const vistaPreviaImagenEvento = document.getElementById("vista-previa-imagen-evento");
let puedeGestionarEventos = false;
let fechasDisponibles = true;
let eventoEnEdicion = null;
let modoSoloFechas = false;
let urlVistaPreviaTemporal = null;
const conteosInscripciones = new Map();
const tamanoMaximoImagenEvento = 2 * 1024 * 1024;
const partidosPorTorneo = new Map();
let partidosVerificados = false;
let estadoSorteoDisponible = true;
const extensionesImagenEvento = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const sugerenciasModalidadEsports = new Map([
  ["Valorant", "equipos"],
  ["CS2", "equipos"],
  ["COD Mobile", "equipos"],
  ["Warzone", "equipos"],
  ["Fortnite", "equipos"],
  ["Free Fire", "equipos"],
  ["LoL", "equipos"],
  ["Dota 2", "equipos"],
  ["Mobile Legends", "equipos"],
  ["Pokemon UNITE", "equipos"],
  ["Rocket League", "equipos"],
  ["EA Sports FC", "individual"],
  ["eFootball", "individual"],
  ["NBA 2K", "individual"],
  ["Smash Bros", "individual"],
  ["Street Fighter 6", "individual"],
  ["Tekken 8", "individual"],
  ["Mortal Kombat 1", "individual"],
  ["Clash Royale", "individual"],
  ["TFT", "individual"],
  ["Hearthstone", "individual"],
  ["Mario Kart 8", "individual"],
  ["Fall Guys", "individual"],
]);

const normalizarTexto = (texto) =>
  String(texto || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const actualizarAyudaModalidad = () => {
  const modalidadSugerida = sugerenciasModalidadEsports.get(campoDeporte.value);
  if (!modalidadSugerida) {
    ayudaModalidad.textContent = "La sugerencia de modalidad se muestra para los E-Sports.";
    return;
  }

  const etiquetaModalidad = modalidadSugerida === "equipos" ? "Por equipos" : "Individual";
  const etiquetaDeporte = campoDeporte.selectedOptions[0]?.textContent || campoDeporte.value;
  ayudaModalidad.textContent =
    `Sugerencia para ${etiquetaDeporte}: ${etiquetaModalidad}. Puedes cambiarla manualmente.`;
};

const limpiarDeporteLegado = () => {
  campoDeporte.querySelector('option[data-deporte-legado="true"]')?.remove();
};

const seleccionarDeporte = (deporte) => {
  limpiarDeporteLegado();
  const valor = String(deporte || "");
  const existeEnCatalogo = [...campoDeporte.options].some((opcion) => opcion.value === valor);

  if (valor && !existeEnCatalogo) {
    const opcionLegada = document.createElement("option");
    opcionLegada.value = valor;
    opcionLegada.textContent = `${valor} (deporte actual fuera del catálogo)`;
    opcionLegada.dataset.deporteLegado = "true";
    campoDeporte.append(opcionLegada);
  }

  campoDeporte.value = valor;
  actualizarAyudaModalidad();
};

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

const liberarVistaPreviaTemporal = () => {
  if (urlVistaPreviaTemporal) {
    URL.revokeObjectURL(urlVistaPreviaTemporal);
    urlVistaPreviaTemporal = null;
  }
};

const limpiarVistaPreviaImagenEvento = () => {
  liberarVistaPreviaTemporal();
  vistaPreviaImagenEvento.removeAttribute("src");
  vistaPreviaImagenEvento.alt = "";
  contenedorVistaPreviaImagenEvento.hidden = true;
};

const mostrarVistaPreviaImagenEvento = (url, textoAlternativo) => {
  if (!url) {
    limpiarVistaPreviaImagenEvento();
    return;
  }

  vistaPreviaImagenEvento.src = url;
  vistaPreviaImagenEvento.alt = textoAlternativo;
  contenedorVistaPreviaImagenEvento.hidden = false;
};

const prepararImagenEvento = (torneo = null) => {
  campoImagenEvento.value = "";
  campoImagenEvento.setCustomValidity("");
  liberarVistaPreviaTemporal();
  const urlGuardada = torneo?.imagen_url || torneo?.imagenUrl || "";
  mostrarVistaPreviaImagenEvento(
    urlGuardada,
    urlGuardada ? `Imagen del evento ${torneo.nombre || ""}`.trim() : ""
  );
};

const validarArchivoImagenEvento = (archivo) => {
  if (!archivo) return "";
  if (!extensionesImagenEvento[archivo.type]) {
    return "Elige una imagen en formato JPG, PNG o WEBP.";
  }
  if (archivo.size > tamanoMaximoImagenEvento) {
    return "La imagen debe pesar como máximo 2 MB.";
  }
  return "";
};

const subirImagenEvento = async (archivo) => {
  const extension = extensionesImagenEvento[archivo.type];
  const ruta = `torneos/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabaseClient.storage
    .from("imagenes-eventos")
    .upload(ruta, archivo, {
      cacheControl: "3600",
      contentType: archivo.type,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `No se pudo subir la imagen al bucket "imagenes-eventos". Verifica que la política de Storage permita subir a organizadores y administradores. ${error.message}`
    );
  }

  const { data } = supabaseClient.storage.from("imagenes-eventos").getPublicUrl(ruta);
  if (!data?.publicUrl) {
    throw new Error("Supabase no devolvió la URL pública de la imagen subida.");
  }

  return data.publicUrl;
};

campoImagenEvento.addEventListener("change", (evento) => {
  const archivo = evento.target.files?.[0];
  campoImagenEvento.setCustomValidity("");

  if (!archivo) {
    prepararImagenEvento(eventoEnEdicion);
    return;
  }

  const error = validarArchivoImagenEvento(archivo);
  if (error) {
    campoImagenEvento.setCustomValidity(error);
    mostrarMensaje(mensajeError, error);
    liberarVistaPreviaTemporal();
    const urlGuardada = eventoEnEdicion?.imagen_url || eventoEnEdicion?.imagenUrl || "";
    mostrarVistaPreviaImagenEvento(
      urlGuardada,
      urlGuardada ? `Imagen del evento ${eventoEnEdicion.nombre || ""}`.trim() : ""
    );
    return;
  }

  limpiarMensaje(mensajeError);
  liberarVistaPreviaTemporal();
  urlVistaPreviaTemporal = URL.createObjectURL(archivo);
  mostrarVistaPreviaImagenEvento(
    urlVistaPreviaTemporal,
    `Vista previa de imagen: ${archivo.name}`
  );
});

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
  limpiarDeporteLegado();
  formulario.reset();
  actualizarValidacionFechas();
  actualizarAyudaModalidad();
  prepararImagenEvento();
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
  limpiarDeporteLegado();
  formulario.reset();
  actualizarValidacionFechas();
  actualizarAyudaModalidad();
  prepararImagenEvento();
  eventoEnEdicion = null;
  tituloFormulario.textContent = "Crear un evento";
  botonGuardar.textContent = "Publicar evento";
};

document.getElementById("cerrar-formulario").addEventListener("click", cerrarFormulario);
document.getElementById("cerrar-inscritos").addEventListener("click", () => dialogoInscritos.close());
document.getElementById("cerrar-modal-inscritos").addEventListener("click", () => dialogoInscritos.close());
contadorUsuarios.addEventListener("click", () => {
  window.location.assign("admin-usuarios.html");
});

dialogoInscritos.addEventListener("click", (evento) => {
  if (evento.target === dialogoInscritos) dialogoInscritos.close();
});
const formatearFecha = formatearFechaBogota;

const actualizarValidacionFechas = () => {
  const fechaInscripcionesInicio = formulario.elements.inscripciones_inicio;
  const fechaInscripcionesFin = formulario.elements.inscripciones_fin;
  const fechaInicioEvento = formulario.elements.fecha_inicio;
  const fechaFinEvento = formulario.elements.fecha_fin;
  const fechaMinimaEvento = sumarDiasAFecha(obtenerFechaBogota(), 5);
  const inicioEvento = fechaInicioEvento.value;
  const finInscripciones = fechaInscripcionesFin.value;
  const inicioInscripciones = fechaInscripcionesInicio.value;

  fechaInicioEvento.min = fechaMinimaEvento;
  fechaFinEvento.min = inicioEvento || "";
  fechaInscripcionesFin.max = inicioEvento
    ? sumarDiasAFecha(inicioEvento, -1)
    : "";

  const errores = [
    [
      fechaInscripcionesInicio,
      document.getElementById("error-inscripciones-inicio"),
      inicioInscripciones && finInscripciones && inicioInscripciones > finInscripciones
        ? "El inicio de inscripciones debe ser el mismo día o anterior a su fecha de fin."
        : "",
    ],
    [
      fechaInscripcionesFin,
      document.getElementById("error-inscripciones-fin"),
      finInscripciones && inicioEvento && finInscripciones >= inicioEvento
        ? "La fecha de fin de inscripción debe ser anterior al inicio del evento."
        : "",
    ],
    [
      fechaInicioEvento,
      document.getElementById("error-fecha-inicio"),
      inicioEvento && inicioEvento < fechaMinimaEvento
        ? "La fecha de inicio del evento debe ser al menos 5 días después de hoy para permitir inscripciones."
        : "",
    ],
    [
      fechaFinEvento,
      document.getElementById("error-fecha-fin"),
      fechaFinEvento.value && inicioEvento && fechaFinEvento.value < inicioEvento
        ? "La fecha de fin del evento debe ser igual o posterior a su fecha de inicio."
        : "",
    ],
  ];

  errores.forEach(([campo, mensajeElemento, mensaje]) => {
    campo.setCustomValidity(mensaje);
    mensajeElemento.textContent = mensaje;
    mensajeElemento.hidden = !mensaje;
    mensajeElemento.classList.toggle("visible", Boolean(mensaje));
  });
};

[
  formulario.elements.inscripciones_inicio,
  formulario.elements.inscripciones_fin,
  formulario.elements.fecha_inicio,
  formulario.elements.fecha_fin,
].forEach((campo) => campo.addEventListener("input", actualizarValidacionFechas));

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
  seleccionarDeporte(torneo.deporte || "");
  formulario.elements.modalidad.value = torneo.modalidad || "individual";
  formulario.elements.formato.value = torneo.formato || "";
  formulario.elements.inscripciones_inicio.value = torneo.inscripciones_inicio || "";
  formulario.elements.inscripciones_fin.value = torneo.inscripciones_fin || "";
  formulario.elements.fecha_inicio.value = torneo.fecha_inicio || "";
  formulario.elements.fecha_fin.value = torneo.fecha_fin || "";
  actualizarValidacionFechas();
  formulario.elements.cupos.value = torneo.cupos ?? "";
  prepararImagenEvento(torneo);
  limpiarMensaje(mensajeError);
  dialogoEvento.showModal();
  formulario.elements[soloFechas ? "inscripciones_inicio" : "nombre"].focus();
};

const crearCelda = (fila, valor) => {
  const celda = document.createElement("td");
  celda.textContent = valor || "—";
  fila.append(celda);
};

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

const reiniciarTorneo = async (torneo, boton, enlaceSorteo) => {
  const confirmar = window.confirm(
    "¿Estás seguro de reiniciar este torneo? Se borrarán todos los partidos y sorteos generados. Esta acción no se puede deshacer."
  );
  if (!confirmar) return;

  boton.disabled = true;
  boton.textContent = "Reiniciando...";
  const { error } = await supabaseClient.rpc("reiniciar_sorteo_torneo", {
    p_torneo_id: torneo.id,
  });
  if (error) throw error;

  partidosPorTorneo.delete(torneo.id);
  enlaceSorteo.href = `sorteo.html?evento=${encodeURIComponent(torneo.id)}`;
  enlaceSorteo.removeAttribute("aria-disabled");
  enlaceSorteo.removeAttribute("tabindex");
  enlaceSorteo.setAttribute("aria-label", `Realizar sorteo para ${torneo.nombre || "evento"}`);
  enlaceSorteo.textContent = "Realizar Sorteo";
  boton.remove();
  mostrarMensaje(mensajeOk, "Torneo reiniciado. Ya puedes realizar un nuevo sorteo.");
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
    const tienePartidos = partidosPorTorneo.has(torneo.id);
    const sorteoRealizado =
      tienePartidos ||
      (estadoSorteoDisponible && torneo.estado_sorteo !== "borrador");
    const puedeConsultarEstado = estadoSorteoDisponible && partidosVerificados;
    if (puedeConsultarEstado && !sorteoRealizado) {
      botonRealizarSorteo.href = `sorteo.html?evento=${encodeURIComponent(torneo.id)}`;
      botonRealizarSorteo.textContent = "Realizar Sorteo";
      botonRealizarSorteo.setAttribute(
        "aria-label",
        `Realizar sorteo para ${torneo.nombre || "evento"}`
      );
    } else {
      botonRealizarSorteo.setAttribute("aria-disabled", "true");
      botonRealizarSorteo.tabIndex = -1;
      botonRealizarSorteo.textContent = sorteoRealizado
        ? "✔ Sorteo Realizado"
        : "Sorteo no disponible";
      botonRealizarSorteo.setAttribute(
        "aria-label",
        sorteoRealizado
          ? `Sorteo realizado para ${torneo.nombre || "evento"}`
          : `Sorteo deshabilitado: no se pudo comprobar si ${torneo.nombre || "el evento"} ya tiene partidos`
      );
    }

    const botonReiniciar = document.createElement("button");
    botonReiniciar.className = "btn btn-reiniciar-torneo";
    botonReiniciar.type = "button";
    botonReiniciar.textContent = "Reiniciar Torneo";
    botonReiniciar.setAttribute("aria-label", `Reiniciar torneo ${torneo.nombre || ""}`.trim());
    botonReiniciar.addEventListener("click", () => {
      reiniciarTorneo(torneo, botonReiniciar, botonRealizarSorteo).catch((error) => {
        console.error("No se pudo reiniciar el torneo.", error);
        mostrarMensaje(mensajeError, `No se pudo reiniciar el torneo. ${error.message}`);
        botonReiniciar.disabled = false;
        botonReiniciar.textContent = "Reiniciar Torneo";
      });
    });

    const botonGestionarPartidos = document.createElement("a");
    botonGestionarPartidos.className = "btn btn-gestionar-partidos";
    botonGestionarPartidos.href =
      `gestion-partidos.html?torneo=${encodeURIComponent(torneo.id)}`;
    botonGestionarPartidos.textContent = "Gestionar Partidos";
    botonGestionarPartidos.setAttribute(
      "aria-label",
      `Gestionar partidos de ${torneo.nombre || "evento"}`
    );

    acciones.append(
      botonVerInscritos,
      botonRealizarSorteo,
      botonGestionarPartidos,
      botonEditar,
      botonAplazar,
      botonCancelar
    );
    if (puedeConsultarEstado && sorteoRealizado) acciones.append(botonReiniciar);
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
  estadoSorteoDisponible = true;
  let { data, error } = await supabaseClient
    .from("torneos")
    .select(
      "id, nombre, deporte, modalidad, formato, estado_sorteo, reglas_personalizadas, inscripciones_inicio, inscripciones_fin, fecha_inicio, fecha_fin, cupos, estado, imagen_url"
    )
    .order("fecha_inicio", { ascending: true });

  fechasDisponibles = true;
  if (
    error &&
    (error.code === "42703" ||
      error.code === "PGRST204" ||
      /inscripciones_inicio|inscripciones_fin|fecha_fin|imagen_url|estado_sorteo/i.test(error.message))
  ) {
    const resultadoAnterior = await supabaseClient
      .from("torneos")
      .select(
        "id, nombre, deporte, modalidad, formato, reglas_personalizadas, fecha_inicio, cupos, estado"
      )
      .order("fecha_inicio", { ascending: true });
    data = resultadoAnterior.data;
    error = resultadoAnterior.error;
    fechasDisponibles = !error;
    estadoSorteoDisponible = false;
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
  if (!estadoSorteoDisponible) {
    mostrarMensaje(
      mensajeEventos,
      "La gestión segura de sorteos requiere ejecutar la migración fase_final_y_reinicio en Supabase."
    );
  }
  partidosPorTorneo.clear();
  partidosVerificados = false;
  const { data: partidos, error: errorPartidos } = await supabaseClient
    .from("partidos")
    .select("torneo_id")
    .in("torneo_id", eventosActivos.map((torneo) => torneo.id));
  if (errorPartidos) {
    console.error("No se pudo comprobar si los torneos ya tienen partidos.", errorPartidos);
    mostrarMensaje(
      mensajeEventos,
      `No se pudo verificar si ya se realizaron sorteos. Los botones de sorteo quedan deshabilitados. ${errorPartidos.message}`
    );
  } else {
    partidosVerificados = true;
    (partidos || []).forEach((partido) => partidosPorTorneo.set(partido.torneo_id, true));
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
    window.location.replace("../index.html#torneos");
    return;
  }

  enlaceGestionarEventos.hidden = false;
  enlaceGestionarPartidos.hidden = false;
  agregarPanelNotificaciones(document.getElementById("nav-cuenta"), rol);
  seccionCrear.hidden = false;

  if (rol === "administrador") {
    contadorUsuarios.hidden = false;
    textoContadorUsuarios.textContent = "Cargando usuarios registrados...";
    document.getElementById("nav-admin-usuarios").hidden = false;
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
campoDeporte.addEventListener("change", actualizarAyudaModalidad);
formularioFiltrosEventos.addEventListener("submit", (evento) => {
  evento.preventDefault();
  aplicarFiltrosEventos();
});

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  limpiarMensaje(mensajeError);
  limpiarMensaje(mensajeOk);
  actualizarValidacionFechas();

  const archivoImagen = campoImagenEvento.files?.[0] || null;
  const errorImagen = validarArchivoImagenEvento(archivoImagen);
  campoImagenEvento.setCustomValidity(errorImagen);
  if (errorImagen) {
    mostrarMensaje(mensajeError, errorImagen);
    campoImagenEvento.focus();
    return;
  }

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
  if (finInscripciones >= inicioEvento) {
    mostrarMensaje(mensajeError, "Cambia «Fin de inscripciones»: debe ser anterior al «Inicio del evento».");
    return;
  }

  const boton = formulario.querySelector('button[type="submit"]');
  const textoBotonOriginal = boton.textContent;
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
          imagen_url: eventoEnEdicion?.imagen_url || eventoEnEdicion?.imagenUrl || null,
          inscripciones_inicio: inicioInscripciones,
          inscripciones_fin: finInscripciones,
          fecha_inicio: inicioEvento,
          fecha_fin: finEvento,
          cupos,
        };

    if (!modoSoloFechas && archivoImagen) {
      boton.textContent = "Subiendo imagen...";
      datosEvento.imagen_url = await subirImagenEvento(archivoImagen);
    }

    boton.textContent = "Guardando...";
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
    limpiarDeporteLegado();
    formulario.reset();
    actualizarValidacionFechas();
    actualizarAyudaModalidad();
    limpiarVistaPreviaImagenEvento();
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
    if (dialogoEvento.open) boton.textContent = textoBotonOriginal;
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
