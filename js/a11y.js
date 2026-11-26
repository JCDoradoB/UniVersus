// Añade "Mostrar contraseña" a cada formulario con campos de contraseña (menos esfuerzo y menos errores al teclear).
document.querySelectorAll("form").forEach((formulario, i) => {
  const campos = [...formulario.querySelectorAll('input[type="password"]')];
  const enviar = formulario.querySelector('button[type="submit"]');
  if (!campos.length || !enviar) return;

  const grupo = document.createElement("div");
  grupo.className = "form-grupo mostrar-password";
  const etiqueta = document.createElement("label");
  const casilla = document.createElement("input");
  casilla.type = "checkbox";
  casilla.id = `mostrar-password-${i}`;
  etiqueta.htmlFor = casilla.id;
  etiqueta.append(casilla, campos.length > 1 ? "Mostrar contraseñas" : "Mostrar contraseña");
  casilla.addEventListener("change", () => {
    campos.forEach((campo) => {
      campo.type = casilla.checked ? "text" : "password";
    });
  });
  grupo.append(etiqueta);
  enviar.before(grupo);
});
