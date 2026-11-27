import { supabaseClient } from "./supabase.js";
import { puedeGestionarEventos } from "./roles.js";
import { conectarMedidorPassword } from "./password-meter.js";
import { agregarPanelNotificaciones } from "./notificaciones.js";

const elementoNombre = document.getElementById("perfil-nombre");
const elementoCorreo = document.getElementById("perfil-correo");
const elementoPrograma = document.getElementById("perfil-programa");
const elementoEstado = document.getElementById("perfil-estado");
const elementoRol = document.getElementById("perfil-rol");
const mensajePerfil = document.getElementById("mensaje-perfil");
const mensajeError = document.getElementById("mensaje-error-password");
const mensajeOk = document.getElementById("mensaje-ok-password");
const formulario = document.getElementById("form-cambiar-password");
const botonGuardar = document.getElementById("guardar-password");
const botonCancelar = document.getElementById("cancelar-password");
const modalPassword = document.getElementById("modal-password");
const botonCerrarModal = document.getElementById("cerrar-modal-password");
const enlaceCrearEvento = document.getElementById("crear-evento-nav");
let cambioPasswordEnCurso = false;

const restablecerBotonGuardar = () => {
  botonGuardar.disabled = false;
  botonGuardar.removeAttribute("aria-busy");
  botonGuardar.classList.remove("btn-password-cargando", "btn-password-exito");
  botonGuardar.textContent = "Guardar cambios";
};

const actualizarMedidorPassword = conectarMedidorPassword(
  formulario.elements.password_nueva,
  document.getElementById("nivel-password"),
  document.getElementById("nivel-password-texto")
);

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

const limpiarMensajes = () => {
  [mensajePerfil, mensajeError, mensajeOk].forEach(limpiarMensaje);
};

document.getElementById("abrir-modal-password").addEventListener("click", () => {
  formulario.reset();
  actualizarMedidorPassword();
  limpiarMensaje(mensajeError);
  limpiarMensaje(mensajeOk);
  modalPassword.showModal();
  formulario.elements.password_actual.focus();
});

botonCancelar.addEventListener("click", () => {
  modalPassword.close();
});

botonCerrarModal.addEventListener("click", () => {
  modalPassword.close();
});

modalPassword.addEventListener("cancel", (evento) => {
  if (cambioPasswordEnCurso) evento.preventDefault();
});

modalPassword.addEventListener("click", (evento) => {
  if (evento.target === modalPassword && !cambioPasswordEnCurso) modalPassword.close();
});

modalPassword.addEventListener("close", () => {
  formulario.reset();
  actualizarMedidorPassword();
  limpiarMensaje(mensajeError);
  botonCancelar.disabled = false;
  botonCerrarModal.disabled = false;
  restablecerBotonGuardar();
});

const cargarPerfil = async () => {
  const { data: sesionData, error: errorSesion } = await supabaseClient.auth.getSession();
  if (errorSesion) throw errorSesion;

  const usuario = sesionData.session?.user;
  if (!usuario) {
    window.location.replace("login.html");
    return null;
  }

  const { data: perfil, error } = await supabaseClient
    .from("perfiles")
    .select("nombre, programa, rol")
    .eq("id", usuario.id)
    .single();
  if (error) throw error;

  enlaceCrearEvento.hidden = !puedeGestionarEventos(perfil.rol);
  agregarPanelNotificaciones(document.querySelector(".nav-links"));
  elementoNombre.textContent = perfil.nombre || "Sin nombre";
  elementoCorreo.textContent = usuario.email || "Sin correo";
  elementoPrograma.textContent = perfil.programa || "Sin especificar";
  const rolVisible = perfil.rol || "participante";
  elementoRol.textContent = rolVisible.charAt(0).toUpperCase() + rolVisible.slice(1);

  const correoConfirmado = Boolean(usuario.email_confirmed_at);
  elementoEstado.textContent = correoConfirmado
    ? "Cuenta activa"
    : "Correo pendiente de confirmar";
  elementoEstado.classList.toggle("estado-cuenta-activa", correoConfirmado);
  elementoEstado.classList.toggle("estado-cuenta-pendiente", !correoConfirmado);

  return usuario;
};

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  limpiarMensajes();

  if (!formulario.reportValidity()) return;

  const passwordActual = formulario.elements.password_actual.value;
  const passwordNueva = formulario.elements.password_nueva.value;
  const passwordConfirmar = formulario.elements.password_confirmar.value;

  if (passwordNueva !== passwordConfirmar) {
    mostrarMensaje(mensajeError, "La nueva contraseña y su confirmación no coinciden.");
    formulario.elements.password_confirmar.focus();
    return;
  }

  if (passwordNueva.length < 8) {
    mostrarMensaje(mensajeError, "La nueva contraseña necesita al menos 8 caracteres.");
    formulario.elements.password_nueva.focus();
    return;
  }

  if (passwordNueva === passwordActual) {
    mostrarMensaje(mensajeError, "La nueva contraseña debe ser diferente a la actual.");
    formulario.elements.password_nueva.focus();
    return;
  }

  botonGuardar.disabled = true;
  botonGuardar.setAttribute("aria-busy", "true");
  botonGuardar.classList.add("btn-password-cargando");
  botonGuardar.textContent = "Guardando...";
  botonCancelar.disabled = true;
  botonCerrarModal.disabled = true;
  cambioPasswordEnCurso = true;
  let actualizacionExitosa = false;
  try {
    const { data: sesionData, error: errorSesion } = await supabaseClient.auth.getSession();
    if (errorSesion) throw errorSesion;

    const usuario = sesionData.session?.user;
    if (!usuario?.email) {
      window.location.replace("login.html");
      return;
    }

    const { error: errorValidar } = await supabaseClient.auth.signInWithPassword({
      email: usuario.email,
      password: passwordActual,
    });
    if (errorValidar) {
      mostrarMensaje(mensajeError, "La contraseña actual no es correcta.");
      formulario.elements.password_actual.focus();
      return;
    }

    const { error: errorActualizar } = await supabaseClient.auth.updateUser({
      password: passwordNueva,
    });
    if (errorActualizar) throw errorActualizar;

    formulario.reset();
    mostrarMensaje(mensajeOk, "Tu contraseña se cambió correctamente.");
    cambioPasswordEnCurso = false;
    actualizacionExitosa = true;
    botonGuardar.classList.remove("btn-password-cargando");
    botonGuardar.classList.add("btn-password-exito");
    botonGuardar.textContent = "✔ ¡Actualizada!";
    botonGuardar.setAttribute("aria-busy", "false");
    window.setTimeout(() => {
      if (modalPassword.open) modalPassword.close();
    }, 2000);
  } catch (error) {
    console.error(error);
    mostrarMensaje(mensajeError, "No se pudo cambiar la contraseña. Revisa tu conexión y vuelve a intentarlo; tu contraseña actual sigue vigente.");
  } finally {
    cambioPasswordEnCurso = false;
    botonCancelar.disabled = false;
    botonCerrarModal.disabled = false;
    if (!actualizacionExitosa) restablecerBotonGuardar();
  }
});

document.getElementById("cerrar-sesion").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    console.error(error);
    mostrarMensaje(mensajeError, "No se pudo cerrar la sesión. Inténtalo de nuevo.");
    return;
  }
  window.location.replace("login.html");
});

cargarPerfil().catch((error) => {
  console.error(error);
  mostrarMensaje(mensajePerfil, "No pudimos cargar tu perfil. Recarga la página; si sigue igual, cierra sesión y vuelve a entrar.");
  [elementoNombre, elementoCorreo, elementoPrograma, elementoEstado, elementoRol].forEach(
    (elemento) => {
      elemento.textContent = "No disponible";
    }
  );
});
