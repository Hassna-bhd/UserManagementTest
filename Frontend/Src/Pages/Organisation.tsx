import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import TaskActions from "./TaskActions";

type Row = Record<string, any>;
type Field = { key: string; type?: "date" | "checkbox" | "number" | "url"; ro?: boolean; options?: string[]; ref?: "cohorts" | "tracks" | "projects" | "MENTOR" | "INTERN"; optional?: boolean };
const SECTIONS: { table: string; fields: Field[]; write?: "staff" | "none" }[] = [
  { table: "cohorts", fields: [{ key: "title" }, { key: "description", optional: true }, { key: "start_date", type: "date" }, { key: "end_date", type: "date", optional: true }, { key: "status", options: ["PLANNED", "ACTIVE", "COMPLETED", "ARCHIVED"] }] },
  { table: "tracks", fields: [{ key: "name" }, { key: "description", optional: true }, { key: "is_active", type: "checkbox" }] },
  { table: "cohort_members", fields: [{ key: "cohort_id", ref: "cohorts" }, { key: "intern_id", ref: "INTERN" }, { key: "track_id", ref: "tracks", optional: true }, { key: "status", options: ["ACTIVE", "ENDED"] }] },
  { table: "mentorships", fields: [{ key: "cohort_id", ref: "cohorts" }, { key: "mentor_id", ref: "MENTOR" }, { key: "intern_id", ref: "INTERN" }, { key: "starts_at", type: "date" }, { key: "ends_at", type: "date", optional: true }, { key: "status", options: ["ACTIVE", "ENDED"] }] },
  { table: "projects", fields: [{ key: "cohort_id", ref: "cohorts" }, { key: "title" }, { key: "description", optional: true }, { key: "status", options: ["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"] }, { key: "start_date", type: "date", optional: true }, { key: "end_date", type: "date", optional: true }, { key: "repository_url", type: "url", optional: true }, { key: "demo_url", type: "url", optional: true }] },
  { table: "project_members", fields: [{ key: "project_id", ref: "projects" }, { key: "intern_id", ref: "INTERN" }] },
  { table: "tasks", write: "staff", fields: [{ key: "project_id", ref: "projects" }, { key: "assigned_to", ref: "INTERN" }, { key: "title" }, { key: "description", optional: true }, { key: "acceptance_criteria", optional: true }, { key: "priority", options: ["MEDIUM", "LOW", "HIGH", "URGENT"] }, { key: "due_date", type: "date", optional: true }, { key: "estimated_hours", type: "number", optional: true }, { key: "status", ro: true }, { key: "cancel_reason", optional: true }] },
  { table: "notifications", write: "none", fields: [{ key: "type" }, { key: "created_at", type: "date" }, { key: "read_at", type: "date" }] },
  { table: "audit_logs", write: "none", fields: [{ key: "created_at", type: "date" }, { key: "actor_id" }, { key: "action" }, { key: "entity_type" }, { key: "entity_id" }] },
];

export default function Organisation() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [admin, setAdmin] = useState(false);
  const [me, setMe] = useState("");
  const [tab, setTab] = useState(0);
  const [draft, setDraft] = useState<Row | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "saving">("loading");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const names = [...SECTIONS.map((s) => s.table), "Profiles"];
    const results = await Promise.all(names.map((n) => supabase.from(n).select("*")));
    if (results.some((r) => r.error)) setMessage("org.error");
    const next = Object.fromEntries(names.map((n, i) => [n, results[i].data ?? []]));
    setData(next);
    setMe(user?.id ?? "");
    setAdmin(next.Profiles.some((p: Row) => p.id === user?.id && p.role === "ADMIN"));
    setState("ready");
  }, []);
  useEffect(() => { load(); }, [load]);

  const { table, fields, write } = SECTIONS[tab];
  const mentor = (data.Profiles ?? []).some((p) => p.id === me && p.role === "MENTOR");
  const canWrite = write !== "none" && (admin || (write === "staff" && mentor));
  const choices = (f: Field): [string, string][] => {
    if (f.options) return f.options.map((o) => [o, t(`org.${o}`)]);
    const isRole = f.ref === "MENTOR" || f.ref === "INTERN";
    const rows = data[isRole ? "Profiles" : f.ref!] ?? [];
    return rows.filter((r) => !isRole || r.role === f.ref).map((r) => [r.id, r.full_name ?? r.title ?? r.name ?? r.email]);
  };
  const show = (f: Field, v: any) => {
    if (f.type === "checkbox") return v ? "✓" : "—";
    if (f.type === "date") return v ? new Date(v).toLocaleDateString(i18n.language, { timeZone: "UTC" }) : "—";
    if (f.key === "status" && f.ro) return t(`org.${v}`);
    return f.ref || f.options ? choices(f).find(([id]) => id === v)?.[1] ?? "—" : v || "—";
  };
  const blank = () => Object.fromEntries(fields.map((f) => [f.key, f.type === "checkbox" ? true : f.options?.[0] ?? ""]));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setState("saving");
    const values = Object.fromEntries(fields.filter((f) => !f.ro).map((f) => [f.key, draft![f.key] === "" ? null : draft![f.key]]));
    const { error } = draft!.id ? await supabase.from(table).update(values).eq("id", draft!.id) : await supabase.from(table).insert(values);
    setMessage(error ? "org.error" : "org.saved");
    if (!error) setDraft(null);
    await load();
  };

  if (state === "loading") return <p>{t("loading")}</p>;
  const rows = data[table] ?? [];
  const tasks = (data.tasks ?? []).filter((r) => r.status !== "CANCELLED");
  const completed = tasks.filter((r) => r.status === "DONE").length;
  const today = new Date().toLocaleDateString("en-CA");
  const exportCsv = () => {
    const cell = (v: unknown) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const lines = [fields.map((f) => t(`org.${f.key}`)), ...rows.map((r) => fields.map((f) => show(f, r[f.key])))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    a.download = `${table}.csv`; a.click();
  };
  const markRead = async (id: string) => { await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id); await load(); };
  return (
    <div>
      <p><strong>{t("org.progress")}: {tasks.length ? `${completed}/${tasks.length} = ${Math.round((completed * 100) / tasks.length)} %` : "—"}</strong>{" · "}{t("org.IN_REVIEW")}: {tasks.filter((r) => r.status === "IN_REVIEW").length}{" · "}{t("org.overdue")}: {tasks.filter((r) => r.status !== "DONE" && r.due_date && r.due_date < today).length}</p>
      <button className="btn-small" onClick={exportCsv}>CSV</button>
      <p>{SECTIONS.map((s, i) => <button key={s.table} className="btn-small" aria-pressed={i === tab} onClick={() => { setTab(i); setDraft(null); setMessage(""); }}>{t(`org.${s.table}`)}</button>)}</p>
      {message && <p role="status" className={message === "org.saved" ? "success-box" : "error-box"}>{t(message)}</p>}
      {canWrite && !draft && <button className="btn btn-primary" onClick={() => setDraft(blank())}>{t("org.add")}</button>}
      {draft && <form className="card" onSubmit={save}>
        {fields.filter((f) => !f.ro).map((f) => <p key={f.key}><label>{t(`org.${f.key}`)}{" "}
          {f.ref || f.options
            ? <select required={!f.optional} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}><option value="">—</option>{choices(f).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
            : f.type === "checkbox"
              ? <input type="checkbox" checked={!!draft[f.key]} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.checked })} />
              : <input type={f.type ?? "text"} required={!f.optional} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />}
        </label></p>)}
        <button className="btn btn-primary" disabled={state === "saving"}>{t("org.save")}</button>
        <button type="button" className="btn-small" onClick={() => setDraft(null)}>{t("org.cancel")}</button>
      </form>}
      {rows.length === 0 ? <p>{t("org.empty")}</p> : <div style={{ overflowX: "auto" }}><table>
        <thead><tr>{fields.map((f) => <th key={f.key}>{t(`org.${f.key}`)}</th>)}<th /></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}>{fields.map((f) => <td key={f.key}>{show(f, r[f.key])}</td>)}
          <td>{canWrite && <button className="btn-small" onClick={() => setDraft(r)}>{t("org.edit")}</button>}
            {table === "tasks" && <TaskActions task={r} me={me} reviewer={admin || mentor} done={load} />}
            {table === "notifications" && !r.read_at && <button className="btn-small" onClick={() => markRead(r.id)}>✓</button>}</td></tr>)}</tbody>
      </table></div>}
    </div>
  );
}
