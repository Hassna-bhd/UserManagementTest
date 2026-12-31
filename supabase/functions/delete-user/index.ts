
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

function jsonResponse(body: object, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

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

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");

    if (!token) {
      return jsonResponse({ error: "Non authentifié" }, 401);
    }

    // Verify the caller.
    const supabaseAuth = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await supabaseAuth.auth.getUser(token);

    if (userError || !user) {
      return jsonResponse({ error: "Non authentifié" }, 401);
    }

    const { data: callerProfile, error: callerError } =
      await supabaseAuth
        .from("Profiles")
        .select("role, status")
        .eq("id", user.id)
        .single();

    if (
      callerError ||
      !callerProfile ||
      callerProfile.role !== "ADMIN" ||
      callerProfile.status !== "ACTIVE"
    ) {
      return jsonResponse(
        { error: "Accès réservé aux administrateurs actifs" },
        403,
      );
    }

    const body = await req.json();
    const targetId = body?.user_id;

    if (
      typeof targetId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        .test(targetId)
    ) {
      return jsonResponse({ error: "user_id invalide" }, 400);
    }

    if (targetId === user.id) {
      return jsonResponse(
        { error: "Vous ne pouvez pas supprimer votre propre compte" },
        400,
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey);

    // Load the target profile before changing anything.
    const { data: targetProfile, error: profileError } =
      await supabaseAdmin
        .from("Profiles")
        .select("id, full_name, email, phone, avatar_url, status, role")
        .eq("id", targetId)
        .maybeSingle();

    if (profileError) {
      return jsonResponse({ error: profileError.message }, 500);
    }

    if (!targetProfile) {
      return jsonResponse({ error: "Utilisateur introuvable" }, 404);
    }

    // Never remove the last active administrator.
    if (
      targetProfile.role === "ADMIN" &&
      targetProfile.status === "ACTIVE"
    ) {
      const { count, error: adminCountError } = await supabaseAdmin
        .from("Profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "ADMIN")
        .eq("status", "ACTIVE");

      if (adminCountError) {
        return jsonResponse({ error: adminCountError.message }, 500);
      }

      if ((count ?? 0) <= 1) {
        return jsonResponse(
          { error: "Impossible de supprimer le dernier administrateur actif" },
          409,
        );
      }
    }

    // Keep the profile as an anonymized historical record.
    const { error: anonymizeError } = await supabaseAdmin
      .from("Profiles")
      .update({
        full_name: "Utilisateur supprimé",
        email: `deleted-${targetId}@deleted.invalid`,
        phone: null,
        avatar_url: null,
        status: "PENDING",
      })
      .eq("id", targetId);

    if (anonymizeError) {
      return jsonResponse(
        { error: `Anonymisation impossible : ${anonymizeError.message}` },
        500,
      );
    }

    // Permanently remove the authentication account.
    const { error: deleteError } =
      await supabaseAdmin.auth.admin.deleteUser(targetId);

    if (deleteError) {
      // Restore the profile if Auth deletion failed.
      const { error: restoreError } = await supabaseAdmin
        .from("Profiles")
        .update({
          full_name: targetProfile.full_name,
          email: targetProfile.email,
          phone: targetProfile.phone,
          avatar_url: targetProfile.avatar_url,
          status: targetProfile.status,
        })
        .eq("id", targetId);

      if (restoreError) {
        return jsonResponse(
          {
            error: "Suppression Auth échouée et restauration du profil échouée. Intervention nécessaire.",
          },
          500,
        );
      }

      return jsonResponse({ error: deleteError.message }, 400);
    }

    return jsonResponse(
      {
        success: true,
        message:
          "Compte Auth supprimé. Profil anonymisé et historiques conservés.",
      },
      200,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inconnue";
    return jsonResponse({ error: message }, 500);
  }
});
