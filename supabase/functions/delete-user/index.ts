import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function jsonResponse(body: object, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const isNotFound = (error: { status?: number; message?: string }) =>
  error.status === 404 || /user not found|not found/i.test(error.message ?? "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Méthode non autorisée" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return jsonResponse({ error: "Configuration serveur incomplète" }, 500);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return jsonResponse({ error: "Non authentifié" }, 401);

    const supabaseAuth = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await supabaseAuth.auth.getUser(token);
    if (userError || !user) return jsonResponse({ error: "Non authentifié" }, 401);

    const supabaseAdmin = createClient(supabaseUrl, serviceKey);
    const { data: callerProfile, error: callerError } = await supabaseAdmin
      .from("Profiles")
      .select("role, status")
      .eq("id", user.id)
      .maybeSingle();
    if (callerError || callerProfile?.role !== "ADMIN" || callerProfile.status !== "ACTIVE") {
      return jsonResponse({ error: "Accès réservé aux administrateurs actifs" }, 403);
    }

    let body: { user_id?: unknown };
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: "Corps JSON invalide" }, 400);
    }
    const targetId = body?.user_id;
    if (typeof targetId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
      return jsonResponse({ error: "user_id invalide" }, 400);
    }
    if (targetId === user.id) {
      return jsonResponse({ error: "Vous ne pouvez pas supprimer votre propre compte" }, 400);
    }

    const { data: targetProfile, error: profileError } = await supabaseAdmin
      .from("Profiles")
      .select("id, role, status")
      .eq("id", targetId)
      .maybeSingle();
    if (profileError) return jsonResponse({ error: profileError.message }, 500);

    if (targetProfile?.role === "ADMIN" && targetProfile.status === "ACTIVE") {
      const { count, error } = await supabaseAdmin
        .from("Profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "ADMIN")
        .eq("status", "ACTIVE");
      if (error) return jsonResponse({ error: error.message }, 500);
      if ((count ?? 0) <= 1) {
        return jsonResponse({ error: "Impossible de supprimer le dernier administrateur actif" }, 409);
      }
    }

    // The RPC performs association cleanup, audit logging and profile deletion
    // in one PostgreSQL transaction. If it fails, none of those DB changes persist.
    const { error: hardDeleteError } = await supabaseAdmin.rpc("hard_delete_profile", {
      p_target_id: targetId,
      p_actor_id: user.id,
    });
    if (hardDeleteError) {
      return jsonResponse({
        error: `Suppression définitive du profil impossible : ${hardDeleteError.message}`,
      }, 409);
    }

    // Profiles is not linked to auth.users by a FK in the inspected schema.
    // Delete the Auth identity after the profile. A retry is safe if Auth deletion
    // previously failed: a missing profile is accepted and Auth deletion is retried.
    const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(targetId);
    if (authDeleteError && !isNotFound(authDeleteError)) {
      return jsonResponse({
        error: `Profil supprimé, mais la suppression du compte Auth a échoué : ${authDeleteError.message}. Relancez la suppression pour terminer.`,
        profile_deleted: true,
        auth_account_deleted: false,
      }, 502);
    }

    const avatars = supabaseAdmin.storage.from("avatars");
    const { data: avatarFiles, error: avatarListError } = await avatars.list(targetId);
    if (!avatarListError && avatarFiles?.length) {
      const { error: avatarDeleteError } = await avatars.remove(
        avatarFiles.map((file) => `${targetId}/${file.name}`),
      );
      if (avatarDeleteError) {
        return jsonResponse({
          success: true,
          warning: `Compte supprimé, mais certains fichiers avatar n'ont pas pu être effacés : ${avatarDeleteError.message}`,
          profile_deleted: true,
          auth_account_deleted: true,
        }, 200);
      }
    }

    return jsonResponse({
      success: true,
      version: "delete-user-v4",
      message: "Compte et profil supprimés définitivement. Les historiques métier sont conservés sans référence personnelle directe.",
      profile_deleted: true,
      auth_account_deleted: true,
    }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inconnue";
    return jsonResponse({ error: message }, 500);
  }
});
