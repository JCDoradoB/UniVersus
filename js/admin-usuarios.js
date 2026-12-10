import { supabaseClient } from "./supabase.js";
import { normalizarRol } from "./roles.js";
import { agregarPanelNotificaciones } from "./notificaciones.js";

const saludo = document.getElementById("saludo-admin");
const mensajeUsuarios = document.getElementById("mensaje-usuarios");
const errorUsuarios = document.getElementById("error-usuarios");
const contenedorTabla = document.getElementById("tabla-usuarios-contenedor");
const filasUsuarios = document.getElementById("filas-usuarios");
const buscarUsuarios = document.getElementById("buscar-usuarios");
const navegacionCuenta = document.getElementById("nav-cuenta");
const usuariosRegistrados = [];
let usuarioActualId = null;

const normalizarTexto = (valor) =>
  String(valor || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const textoDeUsuario = (usuario) =>
  normalizarTexto(`${usuario.nombre || ""} ${usuario.correo || ""}`);

const obtenerRolVisible = (usuario) => {
  const rol = obtenerCodigoRol(usuario);
  return {
    administrador: "Administrador",
    organizador: "Organizador",
    participante: "Participante",
  }[rol];
};

const obtenerCodigoRol = (usuario) => {
  const rol = String(usuario.rol || usuario.role || "")
    .trim()
    .toLocaleLowerCase("es");
  if (["admin", "administrador", "administrator"].includes(rol)) {
    return "administrador";
  }
  if (["organizador", "organizer"].includes(rol)) return "organizador";
  return "participante";
};

const obtenerEstadoVisible = (usuario) => {
  const estado = String(usuario.estado || usuario.status || "")
    .trim()
    .toLocaleLowerCase("es");
  return ["inactivo", "inactive", "banned", "disabled"].includes(estado)
    ? "Inactivo"
    : "Activo";
};

const crearCelda = (fila, valor) => {
  const celda = document.createElement("td");
  celda.textContent = valor || "—";
  fila.append(celda);
  return celda;
};

const mostrarCeldaRol = (fila, usuario) => {
  const celda = document.createElement("td");
  const selector = document.createElement("select");
  selector.className = "selector-rol-usuario";
  selector.setAttribute("aria-label", `Rol de ${usuario.nombre || "este usuario"}`);
  selector.title =
    usuario.id === usuarioActualId
      ? "No puedes cambiar tu propio rol desde este panel"
      : `Cambiar el rol de ${usuario.nombre || "este usuario"}`;

  [
    ["participante", "Participante"],
    ["organizador", "Organizador"],
    ["administrador", "Administrador"],
  ].forEach(([valor, etiqueta]) => {
    const opcion = document.createElement("option");
    opcion.value = valor;
    opcion.textContent = etiqueta;
    selector.append(opcion);
  });

  selector.value = obtenerCodigoRol(usuario);
  selector.disabled = !usuario.id || usuario.id === usuarioActualId;
  selector.addEventListener("change", () =>
    actualizarRolUsuario(usuario.id, selector)
  );
  celda.append(selector);
  fila.append(celda);
};

const mostrarError = (mensaje) => {
  errorUsuarios.textContent = mensaje;
  errorUsuarios.hidden = false;
  errorUsuarios.classList.add("visible");
  mensajeUsuarios.hidden = true;
};

const mostrarEstado = (mensaje) => {
  errorUsuarios.hidden = true;
  errorUsuarios.classList.remove("visible");
  mensajeUsuarios.textContent = mensaje;
  mensajeUsuarios.hidden = false;
};

const crearFilaUsuario = (usuario) => {
  const fila = document.createElement("tr");
  fila.dataset.usuarioId = usuario.id || "";
  crearCelda(fila, usuario.nombre);
  crearCelda(fila, usuario.correo);
  crearCelda(fila, usuario.programa);
  mostrarCeldaRol(fila, usuario);

  const estado = obtenerEstadoVisible(usuario);
  const celdaEstado = crearCelda(fila, "");
  const etiquetaEstado = document.createElement("span");
  etiquetaEstado.className =
    estado === "Activo"
      ? "estado-usuario estado-usuario-activo"
      : "estado-usuario estado-usuario-inactivo";
  etiquetaEstado.textContent = estado;
  celdaEstado.append(etiquetaEstado);

  const celdaAcciones = document.createElement("td");
  const botonEliminar = document.createElement("button");
  botonEliminar.className = "btn btn-eliminar-usuario";
  botonEliminar.type = "button";
  botonEliminar.setAttribute("aria-label", `Eliminar a ${usuario.nombre || "este usuario"}`);
  botonEliminar.title = !usuario.id
    ? "Aplica la migración de administración de usuarios para habilitar el borrado"
    : usuario.id === usuarioActualId
      ? "No puedes eliminar tu propia cuenta desde este panel"
      : `Eliminar a ${usuario.nombre || "este usuario"}`;
  botonEliminar.disabled = !usuario.id || usuario.id === usuarioActualId;

  const iconoEliminar = document.createElement("span");
  iconoEliminar.setAttribute("aria-hidden", "true");
  iconoEliminar.textContent = "🗑️";
  botonEliminar.append(iconoEliminar);
  botonEliminar.addEventListener("click", () => eliminarUsuario(usuario.id));
  celdaAcciones.append(botonEliminar);
  fila.append(celdaAcciones);
  return fila;
};

const renderizarTablaUsuarios = () => {
  const textoBuscado = normalizarTexto(buscarUsuarios.value);
  const usuariosFiltrados = usuariosRegistrados.filter((usuario) =>
    textoDeUsuario(usuario).includes(textoBuscado)
  );
  filasUsuarios.replaceChildren(...usuariosFiltrados.map(crearFilaUsuario));
  contenedorTabla.hidden = usuariosFiltrados.length === 0;

  if (usuariosFiltrados.length === 0) {
    mostrarEstado(
      usuariosRegistrados.length
        ? "No hay usuarios que coincidan con la búsqueda."
        : "Todavía no hay cuentas registradas."
    );
    return;
  }

  mostrarEstado(
    `${usuariosFiltrados.length} usuario${usuariosFiltrados.length === 1 ? "" : "s"} encontrado${usuariosFiltrados.length === 1 ? "" : "s"}.`
  );
};

const mensajeErrorFuncion = async (error) => {
  if (error.context instanceof Response) {
    const respuesta = await error.context.json();
    if (respuesta.message) return respuesta.message;
  }
  return error.message;
};

const actualizarRolUsuario = async (id, selector) => {
  const usuario = usuariosRegistrados.find((registrado) => registrado.id === id);
  if (!usuario || !id) {
    mostrarError("No se pudo identificar la cuenta a la que quieres cambiar el rol.");
    return;
  }

  const rolAnterior = obtenerCodigoRol(usuario);
  const nuevoRol = selector.value;
  if (nuevoRol === rolAnterior) return;

  selector.disabled = true;
  mostrarEstado(`Actualizando el rol de ${usuario.nombre}...`);
  try {
    const { error } = await supabaseClient.functions.invoke("admin-update-user-role", {
      body: { userId: id, role: nuevoRol },
    });
    if (error) {
      throw new Error(await mensajeErrorFuncion(error));
    }

    usuario.rol = nuevoRol;
    selector.disabled = id === usuarioActualId;
    mostrarEstado(`Rol de ${usuario.nombre} actualizado a ${obtenerRolVisible(usuario)}.`);
  } catch (error) {
    selector.value = rolAnterior;
    selector.disabled = id === usuarioActualId;
    mostrarError(`No se pudo actualizar el rol de ${usuario.nombre}. ${error.message}`);
  }
};

const eliminarUsuario = async (id) => {
  const usuario = usuariosRegistrados.find((registrado) => registrado.id === id);
  if (!usuario || !id) {
    mostrarError(
      "No se puede eliminar esta cuenta porque el listado no incluye su id. Aplica la migración de administración de usuarios en Supabase."
    );
    return;
  }

  if (
    !window.confirm(
      "¿Estás seguro de eliminar a este usuario? Esta acción no se puede deshacer."
    )
  ) {
    return;
  }

  const fila = [...filasUsuarios.querySelectorAll("tr")].find(
    (elemento) => elemento.dataset.usuarioId === id
  );
  const boton = fila?.querySelector(".btn-eliminar-usuario");
  if (!boton) {
    mostrarError("No se encontró el botón de eliminación de esta cuenta. Actualiza la tabla e inténtalo de nuevo.");
    return;
  }

  boton.disabled = true;
  mostrarEstado(`Eliminando la cuenta de ${usuario.nombre}...`);
  try {
    const { error } = await supabaseClient.functions.invoke("admin-delete-user", {
      body: { userId: usuario.id },
    });
    if (error) {
      throw new Error(await mensajeErrorFuncion(error));
    }

    const indiceUsuario = usuariosRegistrados.findIndex(({ id }) => id === usuario.id);
    if (indiceUsuario !== -1) usuariosRegistrados.splice(indiceUsuario, 1);
    renderizarTablaUsuarios();
    mostrarEstado(`La cuenta de ${usuario.nombre} se eliminó correctamente.`);
  } catch (error) {
    boton.disabled = false;
    mostrarError(`No se pudo eliminar a ${usuario.nombre}. ${error.message}`);
  }
};

const cargarUsuarios = async () => {
  mostrarEstado("Cargando usuarios...");
  const { data, error } = await supabaseClient.rpc("listar_usuarios_registrados");
  if (error) {
    throw new Error(
      `No se pudo cargar la lista. Ejecuta la migración supabase/migrations/20261203192100_admin_usuarios.sql. ${error.message}`
    );
  }

  if (
    (data || []).some(
      (usuario) =>
        !Object.prototype.hasOwnProperty.call(usuario, "rol") &&
        !Object.prototype.hasOwnProperty.call(usuario, "role")
    )
  ) {
    throw new Error(
      "Supabase no está devolviendo el campo rol. Aplica la migración supabase/migrations/20261203192100_admin_usuarios.sql y revisa que los roles estén guardados en public.perfiles.rol."
    );
  }
  if ((data || []).some((usuario) => !usuario.id)) {
    throw new Error(
      "Supabase está devolviendo un listado sin id. Aplica la migración supabase/migrations/20261203192100_admin_usuarios.sql para habilitar el borrado seguro."
    );
  }

  usuariosRegistrados.splice(0, usuariosRegistrados.length, ...(data || []));
  renderizarTablaUsuarios();
};

const iniciar = async () => {
  const { data: sesionData, error: errorSesion } = await supabaseClient.auth.getSession();
  if (errorSesion) {
    mostrarError(`No se pudo verificar la sesión. ${errorSesion.message}`);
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
    mostrarError(`No se pudo verificar tu rol. ${errorPerfil.message}`);
    return;
  }

  if (normalizarRol(perfil.rol) !== "administrador") {
    window.location.replace("../index.html#torneos");
    return;
  }

  usuarioActualId = usuario.id;
  saludo.textContent = `Hola, ${perfil.nombre || usuario.email}.`;
  document.getElementById("nav-admin-usuarios").hidden = false;
  agregarPanelNotificaciones(navegacionCuenta, perfil.rol);

  try {
    await cargarUsuarios();
  } catch (error) {
    mostrarError(error.message);
  }
};

buscarUsuarios.addEventListener("input", renderizarTablaUsuarios);
document.getElementById("cerrar-sesion").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    mostrarError(`No se pudo cerrar sesión. ${error.message}`);
    return;
  }
  window.location.replace("login.html");
});

iniciar().catch((error) => mostrarError(`No se pudo cargar el panel. ${error.message}`));
