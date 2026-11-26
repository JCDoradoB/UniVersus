const textoInicial = "Usa 8 o más caracteres, con mayúsculas, minúsculas, números y un símbolo.";

export const conectarMedidorPassword = (campoPassword, barraPassword, textoPassword) => {
  const actualizar = () => {
    const password = campoPassword.value;
    const tieneMayuscula = /[A-Z]/.test(password);
    const tieneMinuscula = /[a-z]/.test(password);
    const tieneNumero = /\d/.test(password);
    const tieneSimbolo = /[^A-Za-z0-9]/.test(password);
    let nivel = 0;
    let etiqueta = textoInicial;
    let clase = "";

    if (password.length > 0 && password.length < 8) {
      nivel = 1;
      etiqueta = `Contraseña débil: te faltan ${8 - password.length} caracteres.`;
      clase = "nivel-debil";
    } else if (
      password.length >= 8 &&
      tieneMayuscula &&
      tieneMinuscula &&
      tieneNumero &&
      tieneSimbolo
    ) {
      nivel = 3;
      etiqueta = "Contraseña fuerte.";
      clase = "nivel-fuerte";
    } else if (password.length >= 8 && /[A-Za-z]/.test(password) && tieneNumero) {
      nivel = 2;
      etiqueta = "Contraseña media: para reforzarla, combina mayúsculas, minúsculas y un símbolo.";
      clase = "nivel-medio";
    } else if (password.length >= 8) {
      nivel = 1;
      etiqueta = "Contraseña débil: añade números y combina mayúsculas y minúsculas.";
      clase = "nivel-debil";
    }

    barraPassword.className = `medidor-password-barra ${clase}`.trim();
    barraPassword.setAttribute("aria-valuenow", String(nivel));
    barraPassword.setAttribute("aria-valuetext", etiqueta);
    textoPassword.className = `medidor-password-texto ${clase}`.trim();
    if (textoPassword.textContent !== etiqueta) textoPassword.textContent = etiqueta;
  };

  campoPassword.addEventListener("input", actualizar);
  return actualizar;
};
