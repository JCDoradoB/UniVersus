import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json",
};

const jsonResponse = (status: number, body: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const normalizeRole = (role: unknown) =>
  String(role || "").trim().toLocaleLowerCase("es");

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { message: "Método no permitido." });
  }

  const accessToken = request.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return jsonResponse(401, { message: "Debes iniciar sesión para continuar." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Faltan variables de entorno requeridas para admin-update-user-role.");
    return jsonResponse(500, { message: "La función no está configurada correctamente." });
  }

  const supabaseAuth = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: authData, error: authError } = await supabaseAuth.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return jsonResponse(401, { message: "La sesión no es válida o ha expirado." });
  }

  let body: { userId?: unknown; role?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse(400, { message: "La solicitud debe contener JSON válido." });
  }

  const targetUserId = typeof body.userId === "string" ? body.userId.toLowerCase() : "";
  const newRole = typeof body.role === "string" ? body.role.trim().toLowerCase() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)) {
    return jsonResponse(400, { message: "El identificador del usuario no es válido." });
  }
  if (!["participante", "organizador", "administrador"].includes(newRole)) {
    return jsonResponse(400, { message: "El rol solicitado no está permitido." });
  }
  if (targetUserId === authData.user.id.toLowerCase()) {
    return jsonResponse(403, { message: "No puedes cambiar tu propio rol desde este panel." });
  }

  const { data: perfilAdmin, error: errorAdmin } = await supabaseAdmin
    .from("perfiles")
    .select("rol")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (errorAdmin) {
    console.error("No se pudo consultar el rol del solicitante.", errorAdmin);
    return jsonResponse(500, { message: "No se pudieron verificar los permisos de administrador." });
  }
  if (!perfilAdmin || !["admin", "administrador"].includes(normalizeRole(perfilAdmin.rol))) {
    return jsonResponse(403, { message: "Solo un administrador puede asignar roles." });
  }

  const { data: perfilObjetivo, error: errorObjetivo } = await supabaseAdmin
    .from("perfiles")
    .select("rol")
    .eq("id", targetUserId)
    .maybeSingle();
  if (errorObjetivo) {
    console.error("No se pudo consultar el rol de la cuenta objetivo.", errorObjetivo);
    return jsonResponse(500, { message: "No se pudo verificar la cuenta que se desea actualizar." });
  }
  if (!perfilObjetivo) {
    return jsonResponse(404, { message: "La cuenta no tiene un perfil asociado." });
  }

  const rolActual = normalizeRole(perfilObjetivo.rol);
  if (
    ["admin", "administrador"].includes(rolActual) &&
    newRole !== "administrador"
  ) {
    const { count: cantidadAdministradores, error: errorConteo } = await supabaseAdmin
      .from("perfiles")
      .select("id", { count: "exact", head: true })
      .in("rol", ["admin", "administrador"]);
    if (errorConteo) {
      console.error("No se pudo comprobar el número de administradores.", errorConteo);
      return jsonResponse(500, { message: "No se pudo verificar que quede otro administrador." });
    }
    if ((cantidadAdministradores || 0) <= 1) {
      return jsonResponse(409, {
        message: "No se puede cambiar el rol del último administrador.",
      });
    }
  }

  const { data: perfilActualizado, error: errorActualizacion } = await supabaseAdmin
    .from("perfiles")
    .update({ rol: newRole })
    .eq("id", targetUserId)
    .select("id, rol")
    .maybeSingle();
  if (errorActualizacion) {
    console.error("No se pudo actualizar el rol de la cuenta.", errorActualizacion);
    return jsonResponse(500, { message: "Supabase no pudo actualizar el rol. Inténtalo de nuevo." });
  }
  if (!perfilActualizado) {
    return jsonResponse(404, { message: "No se actualizó el perfil solicitado." });
  }

  return jsonResponse(200, {
    message: "El rol se actualizó correctamente.",
    role: perfilActualizado.rol,
  });
});
