export const esTorneoCancelado = (torneo) =>
  String(torneo?.estado || "").trim().toLowerCase() === "cancelado";

export const obtenerEstadoInscripcion = (torneo, fechaActual = new Date()) => {
  if (esTorneoCancelado(torneo)) return "cancelado";

  const hoy = new Date(
    fechaActual.getFullYear(),
    fechaActual.getMonth(),
    fechaActual.getDate()
  );
  const inicio = torneo.inscripciones_inicio
    ? new Date(`${torneo.inscripciones_inicio}T00:00:00`)
    : null;
  const fin = torneo.inscripciones_fin
    ? new Date(`${torneo.inscripciones_fin}T00:00:00`)
    : null;

  if (!inicio || Number.isNaN(inicio.getTime())) return "proximamente";
  if (hoy < inicio) return "proximamente";
  if (!fin || Number.isNaN(fin.getTime())) return "cerrado";
  if (hoy > fin) return "cerrado";
  return "abierto";
};

export const claseEstadoInscripcion = (estado) => {
  const clases = {
    proximamente: "chip chip-proximamente",
    abierto: "chip chip-abierto",
    cerrado: "chip chip-cerrado",
    cancelado: "chip chip-cancelado",
  };
  return clases[estado] || "chip";
};

export const etiquetaEstadoInscripcion = (estado) => {
  const etiquetas = {
    proximamente: "Próximamente",
    abierto: "Abierto",
    cerrado: "Cerrado",
    cancelado: "Cancelado",
  };
  return etiquetas[estado] || "Sin estado";
};

export const etiquetaCuposDisponibles = (total, inscritos) => {
  if (total == null) return "Sin límite";
  if (inscritos == null) return "—";
  const disponibles = Math.max(0, Number(total) - inscritos);
  return disponibles === 0 ? "Sin cupos" : String(disponibles);
};

export const esResultadoFinalizado = (partido) =>
  partido?.estado === "finalizado" || partido?.estado === "validado";

export const esDeportePorSets = (deporte) => {
  const normalizado = String(deporte || "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return ["voleibol", "voley", "volleyball", "tenis", "tennis"].some((nombre) =>
    normalizado.includes(nombre)
  );
};

export const formatearResultadoPartido = (partido) => {
  const detalles = Array.isArray(partido.detalle_sets) ? partido.detalle_sets : [];
  const detallePuntuacion = detalles.find((detalle) =>
    ["mapas", "rondas"].includes(detalle.tipo)
  );
  if (detallePuntuacion) {
    const etiqueta = detallePuntuacion.tipo === "mapas" ? "Mapas" : "Rondas";
    return `${etiqueta}: ${detallePuntuacion.a}–${detallePuntuacion.b}`;
  }

  const cuartos = detalles
    .filter((detalle) => detalle.cuarto != null)
    .map((detalle) => `${detalle.a}–${detalle.b}`);
  if (cuartos.length) {
    return `Cuartos: ${cuartos.join(", ")} · Total: ${partido.marcador_a}–${partido.marcador_b}`;
  }

  const sets =
    detalles.length
      ? detalles.map((detalle) => `${detalle.a}–${detalle.b}`)
      : [1, 2, 3, 4, 5]
          .map((numero) => [partido[`set${numero}_a`], partido[`set${numero}_b`]])
          .filter(([marcadorA, marcadorB]) => marcadorA != null && marcadorB != null)
          .map(([marcadorA, marcadorB]) => `${marcadorA}–${marcadorB}`);

  if (sets.length) {
    return `Sets: ${sets.join(", ")} · Total: ${partido.marcador_a}–${partido.marcador_b}`;
  }
  return `${partido.marcador_a}–${partido.marcador_b}`;
};

export const calcularPosiciones = (partidos, { permitirPendientes = false } = {}) => {
  const estadisticasPorGrupo = new Map();
  const obtenerEstadistica = (grupo, participante) => {
    const clave = `${grupo}\u0000${participante}`;
    if (!estadisticasPorGrupo.has(clave)) {
      estadisticasPorGrupo.set(clave, {
        grupo,
        equipo: participante,
        pj: 0,
        pg: 0,
        pe: 0,
        pp: 0,
        gf: 0,
        gc: 0,
        puntos: 0,
      });
    }
    return estadisticasPorGrupo.get(clave);
  };

  partidos.forEach((partido) => {
    if (!partido.participante_a || !partido.participante_b) {
      if (permitirPendientes) return;
      throw new Error("Un partido de grupos debe tener dos participantes.");
    }

    const equipoA = obtenerEstadistica(partido.grupo, partido.participante_a);
    const equipoB = obtenerEstadistica(partido.grupo, partido.participante_b);
    const marcadorA = Number(partido.marcador_a);
    const marcadorB = Number(partido.marcador_b);
    const resultadoValido =
      esResultadoFinalizado(partido) &&
      partido.marcador_a !== null &&
      partido.marcador_a !== undefined &&
      partido.marcador_b !== null &&
      partido.marcador_b !== undefined &&
      Number.isInteger(marcadorA) &&
      Number.isInteger(marcadorB) &&
      marcadorA >= 0 &&
      marcadorB >= 0;

    if (!resultadoValido) {
      if (permitirPendientes) return;
      throw new Error("Todos los partidos de grupos deben tener un resultado finalizado.");
    }

    equipoA.pj++;
    equipoB.pj++;
    equipoA.gf += marcadorA;
    equipoA.gc += marcadorB;
    equipoB.gf += marcadorB;
    equipoB.gc += marcadorA;

    if (marcadorA > marcadorB) {
      equipoA.pg++;
      equipoA.puntos += 3;
      equipoB.pp++;
    } else if (marcadorB > marcadorA) {
      equipoB.pg++;
      equipoB.puntos += 3;
      equipoA.pp++;
    } else {
      equipoA.pe++;
      equipoB.pe++;
      equipoA.puntos++;
      equipoB.puntos++;
    }
  });

  return ["A", "B"].flatMap((grupo) => {
    const posiciones = [...estadisticasPorGrupo.values()]
      .filter((equipo) => equipo.grupo === grupo)
      .sort(
        (a, b) =>
          b.puntos - a.puntos ||
          b.pg - a.pg ||
          (b.gf - b.gc) - (a.gf - a.gc) ||
          b.gf - a.gf ||
          a.equipo.localeCompare(b.equipo, "es", { sensitivity: "base" })
      );
    return posiciones.map((equipo, indice) => ({
      ...equipo,
      dg: equipo.gf - equipo.gc,
      posicion: indice + 1,
    }));
  });
};
