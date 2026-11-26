const participantesDemo = [
  "Juan Pérez",
  "Carlos Gómez",
  "María Rodríguez",
  "Ana Martínez",
  "Luis Hernández",
  "Sofía Torres",
  "Camila Vargas",
];

const botonSorteo = document.getElementById("iniciar-sorteo");
const nombreA = document.getElementById("sorteo-nombre-a");
const nombreB = document.getElementById("sorteo-nombre-b");
const estadoSorteo = document.getElementById("estado-sorteo");
const mensajeVacio = document.getElementById("mensaje-sorteo-vacio");
const listaResultados = document.getElementById("lista-resultados-sorteo");

const obtenerIndiceAleatorio = (maximo) => {
  if (!window.crypto || !window.crypto.getRandomValues) {
    throw new Error(
      "Este navegador no ofrece aleatoriedad segura. Abre el proyecto desde localhost o HTTPS."
    );
  }

  const limite = Math.floor(0x100000000 / maximo) * maximo;
  const valor = new Uint32Array(1);

  do {
    window.crypto.getRandomValues(valor);
  } while (valor[0] >= limite);

  return valor[0] % maximo;
};

const mezclarFisherYates = (participantes) => {
  for (let indice = participantes.length - 1; indice > 0; indice--) {
    const otroIndice = obtenerIndiceAleatorio(indice + 1);
    [participantes[indice], participantes[otroIndice]] = [
      participantes[otroIndice],
      participantes[indice],
    ];
  }

  return participantes;
};

const animarNombre = (elemento, nombreFinal, indiceInicial) =>
  new Promise((resolve) => {
    const reducirMovimiento = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducirMovimiento) {
      elemento.textContent = nombreFinal;
      resolve();
      return;
    }

    elemento.classList.add("sorteo-animando");
    let indice = indiceInicial;
    const intervalo = window.setInterval(() => {
      elemento.textContent = participantesDemo[indice % participantesDemo.length];
      indice++;
    }, 65);

    window.setTimeout(() => {
      window.clearInterval(intervalo);
      elemento.textContent = nombreFinal;
      elemento.classList.remove("sorteo-animando");
      resolve();
    }, 900);
  });

const agregarResultado = (texto) => {
  const resultado = document.createElement("li");
  resultado.textContent = texto;
  listaResultados.append(resultado);
};

const iniciarSorteo = async () => {
  botonSorteo.disabled = true;
  botonSorteo.textContent = "Sorteando...";
  estadoSorteo.textContent = "Mezclando participantes...";
  listaResultados.replaceChildren();
  mensajeVacio.hidden = true;

  try {
    const restantes = mezclarFisherYates([...participantesDemo]);
    const totalEnfrentamientos = Math.floor(restantes.length / 2);

    for (let indice = 0; indice < totalEnfrentamientos; indice++) {
      const [participanteA, participanteB] = restantes.splice(0, 2);
      estadoSorteo.textContent =
        `Sorteando enfrentamiento ${indice + 1} de ${totalEnfrentamientos}...`;

      await Promise.all([
        animarNombre(nombreA, participanteA, indice * 2),
        animarNombre(nombreB, participanteB, indice * 2 + 1),
      ]);

      agregarResultado(
        `Enfrentamiento ${indice + 1}: ${participanteA} vs ${participanteB}`
      );
    }

    if (restantes.length === 1) {
      const [participanteConPase] = restantes.splice(0, 1);
      agregarResultado(`Pase directo para ${participanteConPase}`);
    }

    estadoSorteo.textContent = "Sorteo finalizado.";
    botonSorteo.textContent = "Sorteo finalizado";
  } catch (error) {
    estadoSorteo.textContent = `No se pudo realizar el sorteo: ${error.message}`;
    botonSorteo.disabled = false;
    botonSorteo.textContent = "Iniciar Sorteo";
  }
};

botonSorteo.addEventListener("click", iniciarSorteo);
