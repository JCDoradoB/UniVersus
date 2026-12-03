import { supabaseClient } from "./supabase.js";

const formulario = document.getElementById("form-recuperar");
const campoCorreo = document.getElementById("correo-recuperacion");
const mensaje = document.getElementById("mensaje-recuperacion");
const botonEnviar = formulario?.querySelector('button[type="submit"]');

if (!(formulario instanceof HTMLFormElement)) {
  throw new Error("No se encontró el formulario de recuperación de contraseña.");
}
if (!(campoCorreo instanceof HTMLInputElement)) {
  throw new Error("No se encontró el campo de correo para recuperación.");
}
if (!(mensaje instanceof HTMLElement)) {
  throw new Error("No se encontró el contenedor de mensajes de recuperación.");
}
if (!(botonEnviar instanceof HTMLButtonElement)) {
  throw new Error("No se encontró el botón para enviar el enlace de recuperación.");
}

const textoOriginalBoton = botonEnviar.textContent.trim();

const mostrarMensaje = (tipo, texto) => {
  mensaje.textContent = texto;
  mensaje.className = tipo === "error" ? "mensaje-error visible" : "mensaje-ok visible";
  mensaje.setAttribute("role", tipo === "error" ? "alert" : "status");
  mensaje.setAttribute("aria-live", tipo === "error" ? "assertive" : "polite");
  mensaje.hidden = false;
};

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();

  mensaje.textContent = "";
  mensaje.hidden = true;
  mensaje.className = "mensaje-ok";

  if (!formulario.reportValidity()) return;

  botonEnviar.disabled = true;
  botonEnviar.textContent = "Enviando...";
  formulario.setAttribute("aria-busy", "true");

  try {
    const { error } = await supabaseClient.auth.resetPasswordForEmail(
      campoCorreo.value.trim(),
      {
        redirectTo: "http://127.0.0.1:5500/pages/login.html",
      }
    );

    if (error) {
      console.error("No se pudo enviar el enlace de recuperación:", error);
      mostrarMensaje(
        "error",
        "No pudimos enviar el enlace. Revisa tu conexión e inténtalo de nuevo."
      );
      return;
    }

    mostrarMensaje(
      "ok",
      "Si el correo está asociado a una cuenta, recibirás instrucciones para restablecer tu contraseña."
    );
  } catch (error) {
    console.error("Error inesperado al solicitar la recuperación:", error);
    mostrarMensaje(
      "error",
      "No pudimos enviar el enlace. Revisa tu conexión e inténtalo de nuevo."
    );
  } finally {
    botonEnviar.disabled = false;
    botonEnviar.textContent = textoOriginalBoton;
    formulario.removeAttribute("aria-busy");
  }
});
