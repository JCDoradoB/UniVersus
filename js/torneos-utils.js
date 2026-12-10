export const esTorneoCancelado = (torneo) =>
  String(torneo?.estado || "").trim().toLowerCase() === "cancelado";

export const obtenerFechaBogota = (fechaActual = new Date()) => {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(fechaActual);
  const obtenerParte = (tipo) => partes.find((parte) => parte.type === tipo)?.value;
  return `${obtenerParte("year")}-${obtenerParte("month")}-${obtenerParte("day")}`;
};

export const sumarDiasAFecha = (fecha, dias) => {
  const [year, month, day] = fecha.split("-").map(Number);
  const resultado = new Date(Date.UTC(year, month - 1, day + dias));
  return resultado.toISOString().slice(0, 10);
};

export const formatearFechaBogota = (fecha) => {
  if (!fecha) return "Por definir";
  const fechaUTC = new Date(`${fecha}T12:00:00Z`);
  if (Number.isNaN(fechaUTC.getTime())) return fecha;
  return fechaUTC.toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

export const obtenerEstadoInscripcion = (torneo, fechaActual = new Date()) => {
  if (esTorneoCancelado(torneo)) return "cancelado";

  const hoy = obtenerFechaBogota(fechaActual);
  const inicio = String(torneo.inscripciones_inicio || "");
  const fin = String(torneo.inscripciones_fin || "");

  if (!inicio || Number.isNaN(Date.parse(`${inicio}T00:00:00Z`))) {
    return "proximamente";
  }
  if (hoy < inicio) return "proximamente";
  if (!fin || Number.isNaN(Date.parse(`${fin}T00:00:00Z`))) return "cerrado";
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

export const todosLosPartidosFinalizados = (partidos) =>
  Array.isArray(partidos) &&
  partidos.length > 0 &&
  partidos.every(
    (partido) =>
      esResultadoFinalizado(partido) &&
      partido.marcador_a !== null &&
      partido.marcador_a !== undefined &&
      partido.marcador_b !== null &&
      partido.marcador_b !== undefined &&
      Number.isInteger(Number(partido.marcador_a)) &&
      Number.isInteger(Number(partido.marcador_b)) &&
      Number(partido.marcador_a) >= 0 &&
      Number(partido.marcador_b) >= 0
  );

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

  const grupos = [...new Set(
    [...estadisticasPorGrupo.values()].map((equipo) => equipo.grupo)
  )].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));

  return grupos.flatMap((grupo) => {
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

export const crearCrucesFaseFinal = (posiciones) => {
  const grupos = [...new Set(posiciones.map((equipo) => equipo.grupo))].sort(
    (a, b) => a.localeCompare(b, "es", { sensitivity: "base" })
  );
  if (grupos.length !== 2 && grupos.length !== 4) {
    throw new Error("La fase final requiere 2 o 4 grupos con al menos dos participantes.");
  }

  const posicionesPorGrupo = new Map(
    grupos.map((grupo) => [
      grupo,
      posiciones
        .filter((equipo) => equipo.grupo === grupo)
        .sort((a, b) => a.posicion - b.posicion),
    ])
  );
  if (grupos.some((grupo) => posicionesPorGrupo.get(grupo).length < 2)) {
    throw new Error("Cada grupo necesita al menos dos participantes para crear los cruces.");
  }

  const parejasGrupos = [];
  for (let indice = 0; indice < grupos.length; indice += 2) {
    parejasGrupos.push([grupos[indice], grupos[indice + 1]]);
  }
  const ida = parejasGrupos.map(([grupoA, grupoB]) => [
    posicionesPorGrupo.get(grupoA)[0].equipo,
    posicionesPorGrupo.get(grupoB)[1].equipo,
  ]);
  const vuelta = parejasGrupos.map(([grupoA, grupoB]) => [
    posicionesPorGrupo.get(grupoB)[0].equipo,
    posicionesPorGrupo.get(grupoA)[1].equipo,
  ]);

  return {
    fase: grupos.length === 2 ? "semifinal" : "cuartos",
    cruces: [...ida, ...vuelta],
  };
};
