const clavePreferencias = "universus-preferencias-accesibilidad";
const tamanosTexto = {
  normal: "16px",
  grande: "18px",
  "muy-grande": "20px",
};

const acordeonesPerfil = [
  [
    document.getElementById("acordeon-seguridad"),
    document.getElementById("opciones-seguridad"),
  ],
  [
    document.getElementById("acordeon-accesibilidad"),
    document.getElementById("opciones-accesibilidad"),
  ],
];
const preferenciaContraste = document.getElementById("preferencia-alto-contraste");
const preferenciaDaltonismo = document.getElementById("preferencia-daltonismo");
const mensajePreferencias = document.getElementById("mensaje-accesibilidad");
const vistaPreviaTamano = document.getElementById("vista-previa-tamano");
const vistaPrevia = document.querySelector(".tamano-vista-previa");
const botonGuardarPreferencias = document.getElementById("guardar-preferencias-accesibilidad");
const botonRestablecerPreferencias = document.getElementById("restablecer-preferencias-accesibilidad");
const opcionesTamano = [...document.querySelectorAll('input[name="tamano_texto"]')];
let preferencias = { tamanoTexto: "normal", altoContraste: false, filtroDaltonismo: false };

try {
  const guardadas = JSON.parse(localStorage.getItem(clavePreferencias) || "null");
  if (guardadas && typeof guardadas === "object") {
    if (Object.prototype.hasOwnProperty.call(tamanosTexto, guardadas.tamanoTexto)) {
      preferencias.tamanoTexto = guardadas.tamanoTexto;
    }
    preferencias.altoContraste = guardadas.altoContraste === true;
    preferencias.filtroDaltonismo = guardadas.filtroDaltonismo === true;
  }
} catch (error) {
  console.error("No se pudieron leer las preferencias de accesibilidad.", error);
}

const aplicarPreferencias = () => {
  document.documentElement.style.fontSize = tamanosTexto[preferencias.tamanoTexto];
  document.body.classList.toggle("modo-alto-contraste", preferencias.altoContraste);
  document.body.classList.toggle("modo-daltonismo", preferencias.filtroDaltonismo);
};

const actualizarVistaPrevia = () => {
  const tamanoSeleccionado = opcionesTamano.find((opcion) => opcion.checked);
  if (vistaPreviaTamano) {
    vistaPreviaTamano.style.fontSize = tamanosTexto[tamanoSeleccionado?.value] || tamanosTexto.normal;
  }
  vistaPrevia?.classList.toggle("modo-alto-contraste", preferenciaContraste?.checked === true);
  vistaPrevia?.classList.toggle("modo-daltonismo", preferenciaDaltonismo?.checked === true);
};

const restablecerVistaPrevia = () => {
  opcionesTamano.forEach((opcion) => {
    opcion.checked = opcion.value === "normal";
  });
  if (preferenciaContraste) preferenciaContraste.checked = false;
  if (preferenciaDaltonismo) preferenciaDaltonismo.checked = false;
  actualizarVistaPrevia();
  mostrarEstadoPreferencias("Vista previa restablecida. Guarda las preferencias para aplicar los cambios.");
};

const mostrarEstadoPreferencias = (texto, esError = false) => {
  if (!mensajePreferencias) return;
  mensajePreferencias.textContent = texto;
  mensajePreferencias.className = esError ? "mensaje-error visible" : "mensaje visible";
  mensajePreferencias.hidden = false;
};

const guardarPreferencias = () => {
  const tamanoSeleccionado = opcionesTamano.find((opcion) => opcion.checked);
  if (tamanoSeleccionado) preferencias.tamanoTexto = tamanoSeleccionado.value;
  preferencias.altoContraste = preferenciaContraste.checked;
  preferencias.filtroDaltonismo = preferenciaDaltonismo.checked;
  aplicarPreferencias();

  try {
    localStorage.setItem(clavePreferencias, JSON.stringify(preferencias));
    if (mensajePreferencias) {
      mostrarEstadoPreferencias("Tus preferencias se guardaron en este dispositivo.");
    }
  } catch (error) {
    console.error("No se pudieron guardar las preferencias de accesibilidad.", error);
    mostrarEstadoPreferencias(
      "No se pudieron guardar tus preferencias. Comprueba la configuración de almacenamiento del navegador.",
      true
    );
  }
};

aplicarPreferencias();

if (preferenciaContraste && preferenciaDaltonismo && opcionesTamano.length) {
  opcionesTamano.forEach((opcion) => {
    opcion.checked = opcion.value === preferencias.tamanoTexto;
    opcion.addEventListener("change", actualizarVistaPrevia);
  });
  preferenciaContraste.checked = preferencias.altoContraste;
  preferenciaDaltonismo.checked = preferencias.filtroDaltonismo;
  preferenciaContraste.addEventListener("change", actualizarVistaPrevia);
  actualizarVistaPrevia();
  botonGuardarPreferencias?.addEventListener("click", guardarPreferencias);
  botonRestablecerPreferencias?.addEventListener("click", restablecerVistaPrevia);
}

const conectarAcordeon = (acordeon, contenido) => {
  if (!acordeon || !contenido) return;

  const boton = acordeon.querySelector("summary");
  if (!boton) return;

  let animacionAcordeon;
  let acordeonExpandido = acordeon.open;
  const actualizarEstadoAcordeon = () => {
    boton.setAttribute("aria-expanded", String(acordeonExpandido));
  };

  actualizarEstadoAcordeon();
  boton.addEventListener("click", (evento) => {
    evento.preventDefault();
    const alturaInicial = contenido.getBoundingClientRect().height;
    animacionAcordeon?.cancel();
    acordeonExpandido = !acordeonExpandido;
    const expandir = acordeonExpandido;

    acordeon.open = true;
    actualizarEstadoAcordeon();

    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      typeof contenido.animate !== "function"
    ) {
      acordeon.open = expandir;
      actualizarEstadoAcordeon();
      return;
    }

    const alturaFinal = expandir ? contenido.scrollHeight : 0;
    animacionAcordeon = contenido.animate(
      [{ height: `${alturaInicial}px` }, { height: `${alturaFinal}px` }],
      { duration: 220, easing: "ease-in-out" }
    );

    if (!expandir) {
      animacionAcordeon.onfinish = () => {
        if (!acordeonExpandido) acordeon.open = false;
        actualizarEstadoAcordeon();
      };
    }
  });
};

acordeonesPerfil.forEach(([acordeon, contenido]) => conectarAcordeon(acordeon, contenido));

document.querySelectorAll("form").forEach((formulario) => {
  const campos = [...formulario.querySelectorAll('input[type="password"]')];
  if (!campos.length) return;

  const controlesVisibilidad = [];
  campos.forEach((campo, indice) => {
    const textoEtiqueta = campo.labels?.[0]?.textContent.trim();
    const nombreCampo = textoEtiqueta || `contraseña ${indice + 1}`;
    const contenedor = document.createElement("div");
    contenedor.className = "password-field-control";
    campo.before(contenedor);
    contenedor.append(campo);

    const boton = document.createElement("button");
    boton.className = "btn-toggle-password";
    boton.type = "button";
    boton.setAttribute("aria-label", `Mostrar ${nombreCampo.toLocaleLowerCase()}`);
    boton.setAttribute("aria-pressed", "false");
    boton.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"></path>
        <circle cx="12" cy="12" r="2.5"></circle>
        <path class="password-eye-slash" d="M3 3l18 18"></path>
      </svg>
    `;

    const actualizarVisibilidad = (mostrar) => {
      campo.type = mostrar ? "text" : "password";
      boton.classList.toggle("password-visible", mostrar);
      boton.setAttribute("aria-pressed", String(mostrar));
      boton.setAttribute(
        "aria-label",
        `${mostrar ? "Ocultar" : "Mostrar"} ${nombreCampo.toLocaleLowerCase()}`
      );
    };

    boton.addEventListener("click", () => {
      actualizarVisibilidad(campo.type === "password");
    });
    contenedor.append(boton);
    controlesVisibilidad.push(() => actualizarVisibilidad(false));
  });

  formulario.addEventListener("reset", () => {
    controlesVisibilidad.forEach((restablecer) => restablecer());
  });
});
