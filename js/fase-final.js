import { supabaseClient } from "./supabase.js";
import {
  calcularPosiciones,
  crearCrucesFaseFinal,
  todosLosPartidosFinalizados,
} from "./torneos-utils.js";

export const fasesEliminatorias = ["eliminatoria", "cuartos", "semifinal", "final"];
export const columnasPartido =
  "id, torneo_id, fase, grupo, numero, participante_a, participante_b, marcador_a, marcador_b, set1_a, set1_b, set2_a, set2_b, set3_a, set3_b, set4_a, set4_b, set5_a, set5_b, detalle_sets, estado";

export const generarCrucesFaseFinal = async (torneoId) => {
  const { data: partidosGrupos, error: errorGrupos } = await supabaseClient
    .from("partidos")
    .select(columnasPartido)
    .eq("torneo_id", torneoId)
    .eq("fase", "grupos")
    .order("grupo", { ascending: true })
    .order("numero", { ascending: true });

  if (errorGrupos) throw errorGrupos;
  if (!partidosGrupos?.length) {
    throw new Error("Primero debes generar la fase de grupos.");
  }
  if (!todosLosPartidosFinalizados(partidosGrupos)) {
    throw new Error(
      "Aún hay partidos de grupo pendientes por jugar. Finaliza todos los partidos antes de generar las llaves."
    );
  }

  const posiciones = calcularPosiciones(partidosGrupos);
  const { fase, cruces } = crearCrucesFaseFinal(posiciones);
  const { data: existentes, error: errorExistentes } = await supabaseClient
    .from("partidos")
    .select("id")
    .eq("torneo_id", torneoId)
    .in("fase", fasesEliminatorias)
    .limit(1);

  if (errorExistentes) throw errorExistentes;
  if (existentes?.length) {
    throw new Error("La fase final ya fue generada para este torneo.");
  }

  const filas = cruces.map(([participante_a, participante_b], indice) => ({
    torneo_id: torneoId,
    fase,
    grupo: "",
    numero: indice + 1,
    participante_a,
    participante_b,
    estado: "programado",
  }));
  const { data: partidos, error: errorInsercion } = await supabaseClient
    .from("partidos")
    .insert(filas)
    .select(columnasPartido);

  if (errorInsercion) throw errorInsercion;
  return { fase, partidos: partidos || [], posiciones };
};
