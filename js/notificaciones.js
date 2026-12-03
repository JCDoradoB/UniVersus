import { supabaseClient } from "./supabase.js";
import { normalizarRol } from "./roles.js";

export const crearNotificacionesParaInscritos = async (eventoId, mensaje) => {
  if (!eventoId || !String(mensaje || "").trim()) {
    throw new Error("Se requiere el evento y el mensaje para enviar notificaciones.");
  }

  const { data: inscripciones, error: errorInscripciones } = await supabaseClient
    .from("inscripciones")
    .select("usuario_id")
    .eq("torneo_id", eventoId);
  if (errorInscripciones) {
    throw new Error(`No se pudo consultar la lista de inscritos. ${errorInscripciones.message}`);
  }

  const usuarios = [
    ...new Set((inscripciones || []).map(({ usuario_id }) => usuario_id).filter(Boolean)),
  ];
  if (!usuarios.length) return 0;

  const notificaciones = usuarios.map((usuarioId) => ({
    usuario_id: usuarioId,
    evento_id: eventoId,
    mensaje: String(mensaje).trim(),
    leida: false,
  }));
  const { error: errorNotificaciones } = await supabaseClient
    .from("notificaciones")
    .insert(notificaciones);
  if (errorNotificaciones) {
    throw new Error(`No se pudieron guardar las notificaciones. ${errorNotificaciones.message}`);
  }

  return notificaciones.length;
};

export const agregarPanelNotificaciones = (navegacion, rol) => {
  if (!navegacion) return;

  const ocultarPorRol = ["administrador", "organizador"].includes(normalizarRol(rol));
  const contenedorExistente = navegacion.querySelector(".notificaciones");
  if (contenedorExistente) {
    if (ocultarPorRol) contenedorExistente.style.display = "none";
    return;
  }

  const contenedor = document.createElement("div");
  contenedor.className = "notificaciones";
  if (ocultarPorRol) {
    contenedor.style.display = "none";
    navegacion.append(contenedor);
    return;
  }

  const boton = document.createElement("button");
  boton.className = "btn-notificaciones";
  boton.type = "button";
  boton.setAttribute("aria-label", "Notificaciones");
  boton.setAttribute("aria-haspopup", "true");
  boton.setAttribute("aria-expanded", "false");
  boton.setAttribute("aria-controls", "panel-notificaciones");

  const icono = document.createElement("span");
  icono.setAttribute("aria-hidden", "true");
  icono.textContent = "🔔";

  const indicador = document.createElement("span");
  indicador.className = "notificaciones-indicador";
  indicador.setAttribute("aria-hidden", "true");
  indicador.hidden = true;
  boton.append(icono, indicador);

  const panel = document.createElement("section");
  panel.id = "panel-notificaciones";
  panel.className = "notificaciones-panel";
  panel.setAttribute("role", "region");
  panel.setAttribute("aria-labelledby", "titulo-panel-notificaciones");
  panel.hidden = true;

  const titulo = document.createElement("h2");
  titulo.id = "titulo-panel-notificaciones";
  titulo.className = "notificaciones-panel-titulo";
  titulo.textContent = "Notificaciones";

  const estado = document.createElement("p");
  estado.className = "notificaciones-estado";
  estado.setAttribute("role", "status");
  estado.setAttribute("aria-live", "polite");
  estado.textContent = "Cargando notificaciones...";

  const lista = document.createElement("ul");
  lista.className = "notificaciones-lista";
  lista.setAttribute("aria-label", "Notificaciones");
  lista.hidden = true;

  const errorPanel = document.createElement("p");
  errorPanel.className = "notificaciones-error";
  errorPanel.setAttribute("role", "alert");
  errorPanel.hidden = true;

  panel.append(titulo, estado, lista, errorPanel);

  let usuarioId = null;
  let notificaciones = [];

  const actualizarIndicador = () => {
    const cantidadNoLeidas = notificaciones.filter(({ leida }) => !leida).length;
    indicador.hidden = cantidadNoLeidas === 0;
    boton.setAttribute(
      "aria-label",
      cantidadNoLeidas
        ? `Notificaciones, ${cantidadNoLeidas} sin leer`
        : "Notificaciones"
    );
  };

  const renderizarMensajes = (mensajes, textoEstado = "") => {
    lista.replaceChildren();
    mensajes.forEach((notificacion) => {
      const elemento = document.createElement("li");
      elemento.className = "notificaciones-item";

      const texto = document.createElement("p");
      texto.className = "notificaciones-mensaje";
      texto.textContent = notificacion.mensaje;
      elemento.append(texto);

      if (notificacion.fecha_creacion) {
        const fecha = new Date(notificacion.fecha_creacion);
        if (!Number.isNaN(fecha.getTime())) {
          const fechaElemento = document.createElement("time");
          fechaElemento.className = "notificaciones-fecha";
          fechaElemento.dateTime = notificacion.fecha_creacion;
          fechaElemento.textContent = fecha.toLocaleString("es-CO", {
            dateStyle: "medium",
            timeStyle: "short",
          });
          elemento.append(fechaElemento);
        }
      }

      lista.append(elemento);
    });

    lista.hidden = mensajes.length === 0;
    estado.textContent =
      textoEstado ||
      (mensajes.length ? "" : "No tienes notificaciones nuevas");
    estado.hidden = mensajes.length > 0 && !textoEstado;
  };

  const cargarNotificaciones = async () => {
    errorPanel.hidden = true;
    const { data: usuarioData, error: errorUsuario } = await supabaseClient.auth.getUser();
    if (errorUsuario) throw errorUsuario;

    usuarioId = usuarioData.user?.id || null;
    if (!usuarioId) {
      notificaciones = [];
      actualizarIndicador();
      renderizarMensajes([], "Inicia sesión para consultar tus notificaciones.");
      return notificaciones;
    }

    const { data, error } = await supabaseClient
      .from("notificaciones")
      .select("id, evento_id, mensaje, leida, fecha_creacion")
      .eq("usuario_id", usuarioId)
      .order("fecha_creacion", { ascending: false });
    if (error) throw error;

    notificaciones = data || [];
    actualizarIndicador();
    renderizarMensajes(notificaciones);
    return notificaciones;
  };

  const mostrarError = (error, texto) => {
    console.error(texto, error);
    errorPanel.textContent = texto;
    errorPanel.hidden = false;
  };

  const promesaCargaInicial = cargarNotificaciones().catch((error) => {
    mostrarError(error, "No se pudieron cargar las notificaciones. Intenta de nuevo.");
  });

  const marcarComoLeidas = async () => {
    if (!usuarioId || !notificaciones.some(({ leida }) => !leida)) return;

    const { error } = await supabaseClient
      .from("notificaciones")
      .update({ leida: true })
      .eq("usuario_id", usuarioId)
      .eq("leida", false);
    if (error) throw error;

    await cargarNotificaciones();
    if (notificaciones.some(({ leida }) => !leida)) {
      const errorLectura = new Error("Quedaron notificaciones sin marcar como leídas.");
      mostrarError(errorLectura, "No se pudieron marcar todas las notificaciones como leídas.");
      renderizarMensajes(notificaciones, "Algunas notificaciones siguen pendientes de lectura.");
    }
  };

  const cerrarPanel = () => {
    panel.hidden = true;
    boton.setAttribute("aria-expanded", "false");
  };

  const alHacerClicCampanita = async () => {
    if (!panel.hidden) {
      cerrarPanel();
      return;
    }

    panel.hidden = false;
    boton.setAttribute("aria-expanded", "true");
    errorPanel.hidden = true;
    boton.disabled = true;

    try {
      await promesaCargaInicial;
      await cargarNotificaciones();
      await marcarComoLeidas();
    } catch (error) {
      mostrarError(error, "No se pudieron cargar o actualizar las notificaciones. Intenta de nuevo.");
      renderizarMensajes(notificaciones, "No se pudieron actualizar las notificaciones.");
    } finally {
      boton.disabled = false;
    }
  };
  boton.addEventListener("click", alHacerClicCampanita);

  document.addEventListener("click", (evento) => {
    if (!contenedor.contains(evento.target)) cerrarPanel();
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && !panel.hidden) {
      cerrarPanel();
      boton.focus();
    }
  });

  contenedor.append(boton, panel);
  navegacion.prepend(contenedor);
};
