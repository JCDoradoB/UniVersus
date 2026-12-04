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

  const authorization = request.headers.get("Authorization");
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) {
    return jsonResponse(401, { message: "Debes iniciar sesión para continuar." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Faltan variables de entorno requeridas para admin-delete-user.");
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

  let body: { userId?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse(400, { message: "La solicitud debe contener JSON válido." });
  }

  const requestedUserId = typeof body.userId === "string" ? body.userId : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedUserId)) {
    return jsonResponse(400, { message: "El identificador del usuario no es válido." });
  }
  const targetUserId = requestedUserId.toLowerCase();
  if (targetUserId === authData.user.id.toLowerCase()) {
    return jsonResponse(400, { message: "No puedes eliminar tu propia cuenta desde este panel." });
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
    return jsonResponse(403, { message: "Solo un administrador puede eliminar usuarios." });
  }

  const { data: perfilObjetivo, error: errorObjetivo } = await supabaseAdmin
    .from("perfiles")
    .select("rol")
    .eq("id", targetUserId)
    .maybeSingle();
  if (errorObjetivo) {
    console.error("No se pudo consultar el rol de la cuenta objetivo.", errorObjetivo);
    return jsonResponse(500, { message: "No se pudo verificar la cuenta que se desea eliminar." });
  }

  if (
    perfilObjetivo &&
    ["admin", "administrador"].includes(normalizeRole(perfilObjetivo.rol))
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
        message: "No se puede eliminar al último administrador del proyecto.",
      });
    }
  }

  const { error: errorEliminacion } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);
  if (errorEliminacion) {
    console.error("Supabase no pudo eliminar la cuenta solicitada.", errorEliminacion);
    return jsonResponse(500, { message: "Supabase no pudo eliminar la cuenta. Inténtalo de nuevo." });
  }

  return jsonResponse(200, { message: "La cuenta se eliminó correctamente." });
});
