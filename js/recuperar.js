const formulario = document.getElementById("form-recuperar");
const mensaje = document.getElementById("mensaje-recuperacion");

formulario.addEventListener("submit", (evento) => {
  evento.preventDefault();
  mensaje.textContent = "";
  mensaje.hidden = true;

  if (!formulario.reportValidity()) return;

  mensaje.textContent =
    "Si el correo está registrado, te enviaremos un enlace en unos minutos.";
  mensaje.hidden = false;
  mensaje.classList.add("visible");
});
