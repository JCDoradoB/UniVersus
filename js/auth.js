import { supabaseClient } from "./supabase.js";
import { puedeGestionarEventos } from "./roles.js";

const correoValido = (correo) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim());

const mostrarMensaje = (elemento, texto, tipo = "error") => {
  if (!elemento) return;
  elemento.textContent = texto;
  elemento.classList.add("visible");
  elemento.classList.toggle("mensaje-error", tipo === "error");
  elemento.classList.toggle("mensaje-ok", tipo === "ok");
};

const limpiarMensajes = (...elementos) => {
  elementos.forEach((elemento) => {
    if (!elemento) return;
    elemento.textContent = "";
    elemento.classList.remove("visible");
  });
};

// Error junto al campo (texto + aria-invalid + aria-describedby), nunca solo color.
const marcarCampo = (campo, texto) => {
  const idAviso = `${campo.id}-error`;
  let aviso = document.getElementById(idAviso);
  if (campo.dataset.describedby === undefined) {
    campo.dataset.describedby = campo.getAttribute("aria-describedby") || "";
  }
  if (!texto) {
    aviso?.classList.remove("visible");
    if (aviso && !aviso.hasAttribute("data-fijo")) aviso.remove();
    if (aviso?.hasAttribute("data-fijo")) aviso.hidden = true;
    campo.removeAttribute("aria-invalid");
    if (campo.dataset.describedby) campo.setAttribute("aria-describedby", campo.dataset.describedby);
    else campo.removeAttribute("aria-describedby");
    return;
  }
  if (!aviso) {
    aviso = document.createElement("p");
    aviso.id = idAviso;
    aviso.className = "mensaje-error error-campo";
    campo.after(aviso);
  }
  aviso.textContent = texto;
  aviso.hidden = false;
  aviso.classList.add("visible");
  campo.setAttribute("aria-invalid", "true");
  campo.setAttribute("aria-describedby", `${campo.dataset.describedby} ${idAviso}`.trim());
};

// Valida todos los campos a la vez: un resumen arriba, el detalle junto a cada campo y el foco en el primero.
const revisar = (resumen, reglas) => {
  const fallos = reglas.filter(([, texto]) => texto);
  reglas.forEach(([campo, texto]) => marcarCampo(campo, texto));
  if (!fallos.length) return true;
  mostrarMensaje(
    resumen,
    fallos.length === 1
      ? "Hay 1 campo por corregir. Revisa el mensaje junto al campo marcado."
      : `Hay ${fallos.length} campos por corregir. Revisa los mensajes junto a cada campo marcado.`
  );
  fallos[0][0].focus();
  return false;
};

const mensajeCorreo = (correo) => {
  if (!correo.trim()) return "Escribe tu correo electrónico.";
  if (!correoValido(correo)) return "Revisa el formato: el correo debe incluir @ y un dominio, por ejemplo nombre@correounivalle.edu.co.";
  return null;
};

const traducirErrorAuth = (mensaje = "") => {
  const m = mensaje.toLowerCase();
  if (m.includes("email not confirmed")) return "Aún no confirmas tu correo. Abre el mensaje que te enviamos, pulsa el enlace y vuelve a iniciar sesión.";
  if (m.includes("invalid login credentials")) return "El correo o la contraseña no coinciden. Revisa ambos o usa «Mostrar contraseña» para verificar lo que escribes.";
  if (m.includes("already registered")) return "Ya existe una cuenta con este correo. Ve a «Iniciar sesión» para entrar.";
  if (m.includes("rate limit") || m.includes("too many")) return "Hiciste muchos intentos seguidos. Espera un minuto e inténtalo de nuevo.";
  if (m.includes("password")) return "La contraseña no cumple los requisitos. Usa 8 o más caracteres e incluye letras y números.";
  return "No pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo.";
};

const formularioLogin = document.getElementById("form-login");
const formularioRegistro = document.getElementById("form-registro");

[formularioLogin, formularioRegistro].forEach((formulario) => {
  formulario?.addEventListener("input", (evento) => {
    if (evento.target.id) marcarCampo(evento.target, null);
  });
});

if (formularioRegistro) {
  const campoPassword = formularioRegistro.elements.password;
  const barraPassword = document.getElementById("nivel-password");
  const textoPassword = document.getElementById("nivel-password-texto");

  campoPassword.addEventListener("input", () => {
    const password = campoPassword.value;
    const tieneMayuscula = /[A-Z]/.test(password);
    const tieneMinuscula = /[a-z]/.test(password);
    const tieneNumero = /\d/.test(password);
    const tieneSimbolo = /[^A-Za-z0-9]/.test(password);
    let nivel = 0;
    let etiqueta = "Usa 8 o más caracteres, con mayúsculas, minúsculas, números y un símbolo.";
    let clase = "";

    if (password.length > 0 && password.length < 8) {
      nivel = 1;
      etiqueta = `Contraseña débil: te faltan ${8 - password.length} caracteres.`;
      clase = "nivel-debil";
    } else if (password.length >= 8 && tieneMayuscula && tieneMinuscula && tieneNumero && tieneSimbolo) {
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
    if (textoPassword.textContent !== etiqueta) textoPassword.textContent = etiqueta; // evita anunciar lo mismo en cada tecla
  });
}

if (formularioLogin) {
  const mensajeError = document.getElementById("mensaje-error");
  const boton = formularioLogin.querySelector('button[type="submit"]');
  const textoBoton = boton.textContent;

  formularioLogin.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    limpiarMensajes(mensajeError);

    const correo = formularioLogin.email.value.trim();
    const password = formularioLogin.password.value;
    const valido = revisar(mensajeError, [
      [formularioLogin.email, mensajeCorreo(correo)],
      [formularioLogin.password, password ? null : "Escribe tu contraseña."],
    ]);
    if (!valido) return;

    boton.disabled = true;
    boton.textContent = "Iniciando sesión…";

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email: correo, password });

      if (error) {
        console.error(error);
        mostrarMensaje(mensajeError, traducirErrorAuth(error.message));
        return;
      }

      const { data: perfil, error: errorPerfil } = await supabaseClient
        .from("perfiles")
        .select("rol")
        .eq("id", data.user.id)
        .single();

      if (errorPerfil) {
        console.error(errorPerfil);
        mostrarMensaje(mensajeError, "Iniciaste sesión, pero no pudimos cargar tu perfil. Recarga la página e inténtalo de nuevo.");
        return;
      }

      window.location.href = puedeGestionarEventos(perfil.rol) ? "eventos.html" : "index.html";
    } catch (error) {
      console.error(error);
      mostrarMensaje(mensajeError, "No pudimos iniciar la sesión. Revisa tu conexión a internet e inténtalo de nuevo.");
    } finally {
      boton.disabled = false;
      boton.textContent = textoBoton;
    }
  });
}

if (formularioRegistro) {
  const mensajeError = document.getElementById("mensaje-error");
  const mensajeOk = document.getElementById("mensaje-ok");
  const campoPrograma = formularioRegistro.elements.programa;
  const errorPrograma = document.getElementById("error-programa");
  errorPrograma.setAttribute("data-fijo", "");

  campoPrograma.addEventListener("change", () => marcarCampo(campoPrograma, null));

  formularioRegistro.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    limpiarMensajes(mensajeError, mensajeOk);

    const nombre = formularioRegistro.nombre.value.trim();
    const programa = campoPrograma.value;
    const correo = formularioRegistro.email.value.trim();
    const password = formularioRegistro.password.value;

    const valido = revisar(mensajeError, [
      [formularioRegistro.nombre, nombre ? null : "Escribe tu nombre completo."],
      [campoPrograma, programa ? null : "Elige tu programa y jornada de la lista."],
      [formularioRegistro.email, mensajeCorreo(correo)],
      [
        formularioRegistro.password,
        !password
          ? "Crea una contraseña de 8 o más caracteres."
          : password.length < 8
            ? `La contraseña necesita al menos 8 caracteres; te faltan ${8 - password.length}.`
            : null,
      ],
    ]);
    if (!valido) return;

    const boton = formularioRegistro.querySelector('button[type="submit"]');
    const textoBoton = boton.textContent;
    boton.disabled = true;
    boton.textContent = "Creando cuenta…";

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email: correo,
        password,
        options: { data: { nombre, programa } },
      });

      if (error) {
        console.error(error);
        mostrarMensaje(mensajeError, traducirErrorAuth(error.message));
        return;
      }

      if (data.user) {
        const { error: errorPerfil } = await supabaseClient.from("perfiles").insert({
          id: data.user.id,
          nombre,
          programa,
          rol: "participante",
        });

        if (errorPerfil) {
          console.error(errorPerfil);
          mostrarMensaje(mensajeError, "Tu cuenta se creó, pero no pudimos guardar tu perfil. Inicia sesión; si el problema continúa, avisa a los organizadores.");
          return;
        }
      }

      formularioRegistro.reset();
      mostrarMensaje(
        mensajeOk,
        "Cuenta creada. Revisa tu correo: si te pedimos confirmarlo, pulsa el enlace del mensaje y luego inicia sesión.",
        "ok"
      );
    } catch (error) {
      console.error(error);
      mostrarMensaje(mensajeError, "No pudimos crear la cuenta. Revisa tu conexión a internet e inténtalo de nuevo.");
    } finally {
      boton.disabled = false;
      boton.textContent = textoBoton;
    }
  });
}
