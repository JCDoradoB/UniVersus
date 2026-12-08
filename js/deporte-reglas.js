const normalizarDeporte = (deporte) =>
  String(deporte || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const deportesEsports = new Set([
  "valorant",
  "cs2",
  "cod mobile",
  "warzone",
  "fortnite",
  "free fire",
  "lol",
  "league of legends",
  "dota 2",
  "mobile legends",
  "pokemon unite",
  "ea sports fc",
  "fifa",
  "efootball",
  "rocket league",
  "nba 2k",
  "smash bros",
  "street fighter 6",
  "tekken 8",
  "mortal kombat 1",
  "clash royale",
  "tft",
  "hearthstone",
  "mario kart 8",
  "fall guys",
  "otro",
]);

export const obtenerTipoDeporte = (deporte) => {
  const normalizado = normalizarDeporte(deporte);
  if (normalizado.includes("futbol sala")) return "futbol-sala";
  if (normalizado.includes("futbol")) return "futbol";
  if (normalizado.includes("voleibol") || normalizado.includes("voley")) return "voleibol";
  if (normalizado.includes("tenis de mesa")) return "tenis-mesa";
  if (normalizado.includes("tenis") || normalizado.includes("tennis")) return "tenis";
  if ([...deportesEsports].some((juego) => normalizado.includes(juego))) return "esports";
  if (normalizado.includes("baloncesto")) return "baloncesto";
  return "general";
};

export const crearReglasPredeterminadas = (deporte) => {
  const tipo = obtenerTipoDeporte(deporte);
  if (tipo === "futbol" || tipo === "futbol-sala") {
    return {
      tipo,
      duracionMinutos: tipo === "futbol-sala" ? 40 : 90,
      prorrogaMinutos: 30,
    };
  }
  if (tipo === "baloncesto") {
    return { tipo, minutosPeriodo: 10, minutosProrroga: 5 };
  }
  if (tipo === "voleibol") {
    return { tipo, puntosSet: 25, puntosSetDecisivo: 15, mejorDe: 5 };
  }
  if (tipo === "tenis-mesa") {
    return { tipo, puntosSet: 11, mejorDe: 5 };
  }
  if (tipo === "tenis") {
    return { tipo, puntosSet: 6, mejorDe: 3 };
  }
  if (tipo === "esports") {
    const juego = normalizarDeporte(deporte);
    const esJuegoDeRondas = juego === "valorant" || juego === "cs2";
    const esLol = juego === "lol" || juego.includes("league of legends");
    return {
      tipo,
      puntosParaGanar: esJuegoDeRondas ? 13 : esLol ? 1 : 2,
      unidadPuntuacion: esJuegoDeRondas ? "rondas" : "mapas",
      mejorDe: esLol ? 1 : 3,
    };
  }
  return { tipo, puntosParaGanar: 1, unidadPuntuacion: "puntos", mejorDe: 1 };
};

const limitarRegla = (valor, predeterminado, minimo, maximo) => {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero >= minimo && numero <= maximo
    ? numero
    : predeterminado;
};

export const obtenerReglasDeporte = (torneo) => {
  const predeterminadas = crearReglasPredeterminadas(torneo?.deporte);
  const guardadas = torneo?.reglas_personalizadas;
  if (
    !guardadas ||
    typeof guardadas !== "object" ||
    Array.isArray(guardadas) ||
    (guardadas.tipo && guardadas.tipo !== predeterminadas.tipo)
  ) {
    return predeterminadas;
  }

  const reglas = { ...predeterminadas };
  if (predeterminadas.tipo === "futbol" || predeterminadas.tipo === "futbol-sala") {
    reglas.duracionMinutos = limitarRegla(
      guardadas.duracionMinutos,
      predeterminadas.duracionMinutos,
      10,
      180
    );
    reglas.prorrogaMinutos = limitarRegla(guardadas.prorrogaMinutos, 30, 1, 60);
  } else if (predeterminadas.tipo === "baloncesto") {
    reglas.minutosPeriodo = limitarRegla(guardadas.minutosPeriodo, 10, 1, 30);
    reglas.minutosProrroga = limitarRegla(guardadas.minutosProrroga, 5, 1, 20);
  } else if (predeterminadas.tipo === "voleibol") {
    reglas.puntosSet = limitarRegla(guardadas.puntosSet, 25, 1, 99);
    reglas.puntosSetDecisivo = limitarRegla(guardadas.puntosSetDecisivo, 15, 1, 99);
    reglas.mejorDe = [3, 5].includes(Number(guardadas.mejorDe))
      ? Number(guardadas.mejorDe)
      : 5;
  } else if (predeterminadas.tipo === "tenis-mesa") {
    reglas.puntosSet = limitarRegla(guardadas.puntosSet, 11, 1, 99);
    reglas.mejorDe = [5, 7].includes(Number(guardadas.mejorDe))
      ? Number(guardadas.mejorDe)
      : 5;
  } else if (predeterminadas.tipo === "tenis") {
    reglas.puntosSet = limitarRegla(guardadas.puntosSet, 6, 1, 99);
    reglas.mejorDe = [3, 5].includes(Number(guardadas.mejorDe))
      ? Number(guardadas.mejorDe)
      : 3;
  } else if (predeterminadas.tipo === "esports") {
    if (predeterminadas.unidadPuntuacion === "rondas") {
      reglas.puntosParaGanar = limitarRegla(
        guardadas.puntosParaGanar,
        predeterminadas.puntosParaGanar,
        1,
        99
      );
    } else {
      reglas.mejorDe = [1, 3, 5].includes(Number(guardadas.mejorDe))
        ? Number(guardadas.mejorDe)
        : predeterminadas.mejorDe;
      reglas.puntosParaGanar = Math.ceil(reglas.mejorDe / 2);
    }
  } else {
    reglas.puntosParaGanar = limitarRegla(guardadas.puntosParaGanar, 1, 1, 99);
  }
  return reglas;
};
