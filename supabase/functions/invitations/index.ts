import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-client-info, apikey" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "unauthorized" }, 401);
    const { data: me } = await admin.from("Profiles").select("role, status").eq("id", user.id).single();
    if (me?.role !== "ADMIN" || me?.status !== "ACTIVE") return json({ error: "forbidden" }, 403);

    const { action, email, full_name, role } = await req.json();
    const hours = Number(Deno.env.get("INVITE_EXPIRY_HOURS") ?? 24);

    if (action === "list") {
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (error) throw error;
      const invitations = data.users.filter((u) => u.invited_at).map((u) => {
        const expires = new Date(new Date(u.invited_at!).getTime() + hours * 3600000);
        return {
          id: u.id,
          email: u.email,
          full_name: u.user_metadata?.full_name ?? "",
          expires_at: expires.toISOString(),
          status: u.email_confirmed_at ? "ACCEPTED" : expires.getTime() < Date.now() ? "EXPIRED" : "PENDING",
        };
      });
      return json({ invitations });
    }

    if (action !== "invite") return json({ error: "badRequest" }, 400);
    if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || typeof full_name !== "string" || !full_name.trim() || !["ADMIN", "MENTOR", "INTERN"].includes(role)) {
      return json({ error: "badRequest" }, 400);
    }
    const site = Deno.env.get("SITE_URL");
    if (!site) return json({ error: "notConfigured" });
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name }, redirectTo: `${site}/accept-invite` });
    if (error) return json({ error: error.message.includes("already") ? "emailExists" : "inviteFailed" });
    // An existing profile (resent invitation) is left unchanged.
    const { error: profileError } = await admin.from("Profiles").upsert(
      { id: data.user.id, full_name, email, role, status: "ACTIVE" },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (profileError) return json({ error: "profileFailed" });
    // The signup trigger has already created the row as INTERN/PENDING: only PENDING rows receive the invited role.
    const { data: applied, error: applyError } = await admin.from("Profiles")
      .update({ full_name, role, status: "ACTIVE" }).eq("id", data.user.id).eq("status", "PENDING").select("role, status");
    if (applyError) return json({ error: "profileFailed" });
    if (applied?.length) {
      if (applied[0].role !== role || applied[0].status !== "ACTIVE") return json({ error: "profileFailed" });
    } else {
      // No PENDING row: an existing profile is preserved, but the account must not stay pending.
      const { data: current } = await admin.from("Profiles").select("status").eq("id", data.user.id).single();
      if (!current || current.status === "PENDING") return json({ error: "profileFailed" });
    }
    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ error: "server" }, 500);
  }
});
