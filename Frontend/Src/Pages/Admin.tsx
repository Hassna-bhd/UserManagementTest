import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { paginate } from "../lib/paginate";
import { isStrongPassword } from "../lib/password";
import Field from "../components/Field";
import State from "../components/State";
import ConfirmDialog from "../components/ConfirmDialog";
import type { Profile } from "../types/profile";
import { roleLabel } from "../lib/roleLabel";
import { getRoleLabel } from "../lib/roleLabels.mjs";
import { getStatusLabel } from "../lib/statusLabels.mjs";

// Separate session-less client: creating an account must not replace the admin's session.
const signupClient = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { storageKey: "secondary-auth", persistSession: false, autoRefreshToken: false },
});

const name = z.string().trim().min(1, "required");
const email = z.string().trim().min(1, "required").email("badEmail");
const createSchema = z.object({ name, email, password: z.string().refine(isStrongPassword, "weak"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "mismatch" });
const inviteSchema = z.object({ name, email, role: z.enum(["ADMIN", "MENTOR", "INTERN"]) });
const editSchema = z.object({ name });

interface Invitation { id: string; email: string; full_name: string; role: Profile["role"] | null; expires_at: string; status: string }

export default function Admin() {
  const { t, i18n } = useTranslation();
  const [users, setUsers] = useState<Profile[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [inviteState, setInviteState] = useState<"loading" | "ready" | "loadError">("loading");
  const [state, setState] = useState<"loading" | "ready" | "loadError">("loading");
  const [me, setMe] = useState("");
  const [notice, setNotice] = useState<{ key: string; ok: boolean } | null>(null);
  const [pending, setPending] = useState<{ message: string; run: () => Promise<void> } | null>(null);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);

  const create = useForm<z.infer<typeof createSchema>>({ resolver: zodResolver(createSchema) });
  const invite = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { role: "INTERN" } });
  const edit = useForm<z.infer<typeof editSchema>>({ resolver: zodResolver(editSchema) });

  const ok = (key: string) => setNotice({ key, ok: true });
  const fail = (key = "genericError") => setNotice({ key, ok: false });

  async function loadUsers() {
    const { data, error } = await supabase.from("Profiles").select("*").order("created_at", { ascending: false });
    if (error) return setState("loadError");
    setUsers(data.filter((u) => !u.email?.endsWith('@deleted.invalid')));
    setState("ready");
  }
  async function loadInvitations() {
    const { data, error } = await supabase.functions.invoke("invitations", { body: { action: "list" } });
    if (error || data?.error || !Array.isArray(data?.invitations)) return setInviteState("loadError");
    setInvitations(data.invitations);
    setInviteState("ready");
  }
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? ""));
    loadUsers();
    loadInvitations();
  }, []);
  useEffect(() => setPage(1), [search, role, status]);

  async function sendInvite(body: { email: string; full_name: string; role: string }) {
    setNotice(null);
    const { data, error } = await supabase.functions.invoke("invitations", { body: { action: "invite", ...body } });
    if (error || data?.error) return fail(data?.error ?? "inviteFailed");
    ok("invited");
    invite.reset();
    await Promise.all([loadUsers(), loadInvitations()]);
  }

  async function createUser(v: z.infer<typeof createSchema>) {
    setNotice(null);
    const { data, error } = await signupClient.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.name } } });
    if (error || !data.user) return fail();
    if (data.user.identities?.length === 0) return fail("emailExists");
    const { error: profileError } = await supabase.from("Profiles").upsert({ id: data.user.id, full_name: v.name, email: v.email, role: "INTERN", status: "ACTIVE" });
    if (profileError) return fail("profileFailed");
    ok("userCreated");
    create.reset();
    await loadUsers();
  }

  // .select() detects updates that RLS silently ignored.
  async function update(id: string, changes: Partial<Profile>) {
    const { data, error } = await supabase.from("Profiles").update(changes).eq("id", id).select();
    const applied = !error && data?.length === 1 && Object.entries(changes).every(([k, v]) => data[0][k] === v);
    if (!applied) return fail();
    ok("saved_ok");
    setEditing(null);
    await loadUsers();
  }

  async function remove(id: string) {
    const { data, error } = await supabase.functions.invoke("delete-user", { body: { user_id: id } });
    if (error || data?.error) {
      const body = await (error as { context?: Response } | null)?.context?.json().catch(() => null);
      return setNotice({ key: body?.error ?? data?.error ?? "genericError", ok: false });
    }
    ok("deleted");
    await Promise.all([loadUsers(), loadInvitations()]);
  }

  const q = search.trim().toLowerCase();
  const filtered = users.filter((u) =>
    (!q || u.full_name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q)) &&
    (role === "ALL" || u.role === role) && (status === "ALL" || u.status === status));
  const { rows, current, pages } = paginate(filtered, page);
  const date = (d: string) => new Date(d).toLocaleString(i18n.language);
  const roleOptions = (["ADMIN", "MENTOR", "INTERN"] as const).map((r) => (
    <option key={r} value={r}>{getRoleLabel(r, i18n.resolvedLanguage ?? i18n.language)}</option>
  ));
  const field = (form: any, key: string, label: string, type = "text") => (
    <Field label={t(label)} type={type} autoComplete="off" error={form.formState.errors[key]?.message} {...form.register(key)} />
  );
  const submit = (form: any, label: string) => (
    <button className="btn btn-primary" disabled={form.formState.isSubmitting}>{t(form.formState.isSubmitting ? "loading" : label)}</button>
  );

  return (
    <div className="stack">
      <h1>{t("users")}</h1>
      {notice && <div className={notice.ok ? "success-box" : "error-box"} role="status">{t(notice.key)}</div>}

      <div className="forms">
        <form className="panel" noValidate onSubmit={invite.handleSubmit((v) => sendInvite({ email: v.email, full_name: v.name, role: v.role }))}>
          <h3>{t("inviteUser")}</h3>
          {field(invite, "name", "name")}
          {field(invite, "email", "email", "email")}
          <label className="label" htmlFor="invite-role">{t("role")}</label>
          <select id="invite-role" className="input" {...invite.register("role")}>{roleOptions}</select>
          {submit(invite, "sendInvite")}
        </form>
        <form className="panel" noValidate onSubmit={create.handleSubmit(createUser)}>
          <h3>{t("createUser")}</h3>
          {field(create, "name", "name")}
          {field(create, "email", "email", "email")}
          {field(create, "password", "password", "password")}
          {field(create, "confirm", "confirm", "password")}
          {submit(create, "createUser")}
        </form>
      </div>

      {editing && (
        <form className="panel" noValidate onSubmit={edit.handleSubmit((v) => update(editing.id, { full_name: v.name }))}>
          <h3>{t("editUser")} : {editing.email}</h3>
          {field(edit, "name", "name")}
          <div className="actions">{submit(edit, "save")}<button type="button" className="btn" onClick={() => setEditing(null)}>{t("cancel")}</button></div>
        </form>
      )}

      <section className="panel">
        <div className="filters">
          <input className="input" aria-label={t("search")} placeholder={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input" aria-label={t("role")} value={role} onChange={(e) => setRole(e.target.value)}><option value="ALL">{t("allRoles")}</option>{roleOptions}</select>
          <select className="input" aria-label={t("status")} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ALL">{t("allStatuses")}</option>
            {(["PENDING", "ACTIVE", "SUSPENDED"] as const).map((s) => (
              <option key={s} value={s}>{getStatusLabel(s, i18n.resolvedLanguage ?? i18n.language)}</option>
            ))}
          </select>
          <button className="btn" onClick={() => { setSearch(""); setRole("ALL"); setStatus("ALL"); }}>{t("clear")}</button>
        </div>
        {state !== "ready" ? <State kind={state} /> : filtered.length === 0 ? <State kind="empty" /> : (
          <table className="admin-table">
            <thead><tr>{["name", "email", "role", "status", "actionsLabel"].map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td data-label={t("name")}>{u.full_name}</td>
                  <td data-label={t("email")}>{u.email}</td>
                  <td data-label={t("role")}><span className="badge">{roleLabel(u.role)}</span></td>
                  <td data-label={t("status")}><span className={u.status === "ACTIVE" ? "badge badge-ok" : "badge badge-bad"}>{getStatusLabel(u.status, i18n.resolvedLanguage ?? i18n.language)}</span></td>
                  <td data-label={t("actionsLabel")}>
                    <div className="actions">
                      <button className="btn-small" onClick={() => { setEditing(u); edit.reset({ name: u.full_name ?? "" }); }}>{t("edit")}</button>
                      {u.id !== me && <>
                        <select className="btn-small" aria-label={u.email ?? ""} value={u.role} onChange={(e) => { const role = e.target.value as typeof u.role; setPending({ message: t("askRole", { email: u.email }), run: () => update(u.id, { role }) }); }}>
                          {u.role === "USER" && <option value="USER" disabled>{roleLabel("USER")}</option>}
                          {roleOptions}
                        </select>
                        <button className="btn-small" onClick={() => setPending({ message: t(u.status === "ACTIVE" ? "askSuspend" : "askActivate", { email: u.email }), run: () => update(u.id, { status: u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" }) })}>{t(u.status === "ACTIVE" ? "suspend" : "activate")}</button>
                        <button className="btn-small btn-danger" onClick={() => setPending({ message: t("askDelete", { email: u.email }), run: () => remove(u.id) })}>{t("delete")}</button>
                      </>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="actions mt-15">
            <button className="btn" disabled={current === 1} onClick={() => setPage(current - 1)}>{t("previous")}</button>
            <span className="badge">{current} / {pages}</span>
            <button className="btn" disabled={current === pages} onClick={() => setPage(current + 1)}>{t("next")}</button>
          </div>
        )}
      </section>

      <section className="panel">
        <h3>{t("invitations")}</h3>
        {inviteState !== "ready" ? <State kind={inviteState} /> : invitations.length === 0 ? <State kind="empty" /> : (
          <table className="admin-table">
            <thead><tr>{["email", "status", "expires", "actionsLabel"].map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
            <tbody>
              {invitations.map((i) => (
                <tr key={i.id}>
                  <td data-label={t("email")}>{i.email}</td>
                  <td data-label={t("status")}><span className="badge">{t(`inv_${i.status}`)}</span></td>
                  <td data-label={t("expires")}>{i.status === "ACCEPTED" ? "-" : date(i.expires_at)}</td>
                  <td data-label={t("actionsLabel")}>
                    {i.status !== "ACCEPTED" && i.role && <button className="btn-small" onClick={() => sendInvite({ email: i.email, full_name: i.full_name || i.email, role: i.role! })}>{t("resend")}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {pending && <ConfirmDialog message={pending.message} onCancel={() => setPending(null)} onConfirm={() => { const { run } = pending; setPending(null); run(); }} />}
    </div>
  );
}
