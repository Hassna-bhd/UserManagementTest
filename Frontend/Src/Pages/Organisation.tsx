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
  { table: "audit_logs", write: "none", fields: [{ key: "created_at", type: "date" }, { key: "actor_id" }, { key: "action" }, { key: "entity_type" }, { key: "entity_id" }, { key: "details" }] },
];

export default function Organisation({
  initialSection,
  initialStatus,
  requiredRole,
}: { initialSection?: string; initialStatus?: string; requiredRole?: string }) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [admin, setAdmin] = useState(false);
  const [role, setRole] = useState("");
  const [me, setMe] = useState("");
  const [tab, setTab] = useState(() => Math.max(0, SECTIONS.findIndex((section) => section.table === initialSection)));
  const [draft, setDraft] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [layout, setLayout] = useState<"table" | "kanban">("table");
  const [page, setPage] = useState(0);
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
    const currentProfile = next.Profiles.find((p: Row) => p.id === user?.id);
    setRole(currentProfile?.role ?? "");
    setAdmin(currentProfile?.role === "ADMIN");
    setState("ready");
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (initialSection) {
      const index = SECTIONS.findIndex((section) => section.table === initialSection);
      if (index >= 0) setTab(index);
    }
  }, [initialSection]);
  useEffect(() => { setStatusFilter(initialStatus ?? ""); }, [initialStatus]);

  const mentor = (data.Profiles ?? []).some((p) => p.id === me && p.role === "MENTOR");
  const allowedTables = admin
    ? SECTIONS.map((section) => section.table)
    : ["cohorts", "tracks", "cohort_members", "mentorships", "projects", "project_members", "tasks", "notifications"];
  const visibleSections = SECTIONS.filter((section) => allowedTables.includes(section.table));
  const currentSection = visibleSections.find((section) => SECTIONS.indexOf(section) === tab) ?? visibleSections[0];
  const { table, fields, write } = currentSection;
  useEffect(() => {
    if (state === "ready" && !allowedTables.includes(SECTIONS[tab]?.table)) {
      setTab(SECTIONS.findIndex((section) => section.table === allowedTables[0]));
    }
  }, [admin, mentor, state, tab]);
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
    if (f.key === "actor_id") {
      const actor = (data.Profiles ?? []).find((profile) => profile.id === v);
      return actor?.full_name ?? actor?.email ?? t("org.actorUnavailable");
    }
    if (f.key === "entity_id") {
      const related = Object.values(data).flat().find((row) => row.id === v);
      return related?.title ?? related?.name ?? related?.full_name ?? related?.email ?? t("org.resourceUnavailable");
    }
    if (f.key === "details" && v && typeof v === "object") {
      const audit = v as Record<string, unknown>;
      const parts: string[] = [];
      if (Array.isArray(audit.changed_fields)) {
        const labels = audit.changed_fields
          .filter((field): field is string => typeof field === "string")
          .map((field) => t(`org.${field}`, { defaultValue: "" }))
          .filter(Boolean);
        const omitted = audit.changed_fields.length - labels.length;
        if (labels.length) parts.push(`${t("org.changedFields")}: ${labels.join(", ")}`);
        if (omitted) parts.push(`${t("org.otherFields")}: ${omitted}`);
      }
      if (typeof audit.status_before === "string" || typeof audit.status_after === "string") {
        const before = typeof audit.status_before === "string" ? t(`org.${audit.status_before}`, { defaultValue: t("org.otherStatus") }) : "—";
        const after = typeof audit.status_after === "string" ? t(`org.${audit.status_after}`, { defaultValue: t("org.otherStatus") }) : "—";
        parts.push(`${t("org.statusTransition")}: ${before} → ${after}`);
      }
      if (typeof audit.role_before === "string" || typeof audit.role_after === "string") {
        const before = typeof audit.role_before === "string" ? t(`role_${audit.role_before}`, { defaultValue: t("org.otherRole") }) : "—";
        const after = typeof audit.role_after === "string" ? t(`role_${audit.role_after}`, { defaultValue: t("org.otherRole") }) : "—";
        parts.push(`${t("org.roleTransition")}: ${before} → ${after}`);
      }
      return parts.join(" · ") || "—";
    }
    if (["type", "action", "entity_type"].includes(f.key) && typeof v === "string") {
      return t(`org.${v}`, { defaultValue: v });
    }
    return f.ref || f.options ? choices(f).find(([id]) => id === v)?.[1] ?? "—" : v || "—";
  };
  const blank = () => Object.fromEntries(fields.map((f) => [f.key, f.type === "checkbox" ? true : f.options?.[0] ?? ""]));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setState("saving");
    const immutableMentorshipFields = ["cohort_id", "mentor_id", "intern_id", "starts_at"];
    const previous = (data.mentorships ?? []).find((r) => r.id === draft!.id);
    const replacing = table === "mentorships" && !!previous && immutableMentorshipFields.some((k) => (draft![k] ?? "") !== (previous[k] ?? ""));
    const editableFields = fields.filter((f) => !f.ro && !(draft!.id && table === "mentorships" && !replacing && immutableMentorshipFields.includes(f.key)));
    const values = Object.fromEntries(editableFields.map((f) => [f.key, draft![f.key] === "" ? null : draft![f.key]]));
    if (table === "mentorships" && values.status === "ENDED" && !values.ends_at) {
      values.ends_at = new Date().toISOString().slice(0, 10);
    }
    if (
      (table === "cohorts" && values.end_date && values.end_date < values.start_date)
      || (table === "projects" && values.start_date && values.end_date && values.end_date < values.start_date)
      || (table === "mentorships" && values.ends_at && values.ends_at < (values.starts_at ?? draft!.starts_at))
    ) {
      setMessage("org.invalidDateRange");
      setState("ready");
      return;
    }
    const { error } = replacing
      ? await supabase.rpc("replace_mentorship", { old_id: draft!.id, cohort: values.cohort_id, mentor: values.mentor_id, intern: values.intern_id, starts: values.starts_at, ends: values.ends_at, new_status: values.status })
      : draft!.id ? await supabase.from(table).update(values).eq("id", draft!.id) : await supabase.from(table).insert(values);
    setMessage(error ? "org.error" : "org.saved");
    if (!error) setDraft(null);
    await load();
  };

  if (state === "loading") return <p>{t("loading")}</p>;
  if (requiredRole && role !== requiredRole) return <p className="error-box">{t("forbidden")}</p>;
  const rows = data[table] ?? [];
  const tasks = (data.tasks ?? []).filter((r) => r.status !== "CANCELLED");
  const completed = tasks.filter((r) => r.status === "DONE").length;
  const today = new Date().toLocaleDateString("en-CA");
  const searchText = search.trim().toLocaleLowerCase(i18n.language);
  const filteredRows = rows.filter((row) => {
    if (statusFilter && row.status !== statusFilter) return false;
    if (priorityFilter && row.priority !== priorityFilter) return false;
    return !searchText || fields.some((field) => String(show(field, row[field.key]) ?? "").toLocaleLowerCase(i18n.language).includes(searchText));
  });
  const orderedRows = table === "tasks"
    ? [...filteredRows].sort((a, b) => String(a.due_date ?? "9999-12-31").localeCompare(String(b.due_date ?? "9999-12-31")))
    : filteredRows;
  const pageSize = 25;
  const pageCount = Math.max(1, Math.ceil(orderedRows.length / pageSize));
  const pageRows = orderedRows.slice(page * pageSize, (page + 1) * pageSize);
  const exportCsv = () => {
    const cell = (v: unknown) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const lines = [fields.map((f) => t(`org.${f.key}`)), ...filteredRows.map((r) => fields.map((f) => show(f, r[f.key])))];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.map((l) => l.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    a.download = `${table}.csv`; a.click();
  };
  const markRead = async (id: string) => {
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    setMessage(error ? "org.error" : "org.saved");
    if (!error) await load();
  };
  const progressFor = (projectRows: Row[]) => {
    const projectIds = projectRows.map((project) => project.id);
    const relatedTasks = (data.tasks ?? []).filter((task) => projectIds.includes(task.project_id) && task.status !== "CANCELLED");
    const done = relatedTasks.filter((task) => task.status === "DONE").length;
    return { total: relatedTasks.length, done, percent: relatedTasks.length ? Math.round((done * 100) / relatedTasks.length) : null };
  };
  const detailContent = detail && (() => {
    if (table === "cohorts") {
      const cohortProjects = (data.projects ?? []).filter((project) => project.cohort_id === detail.id);
      const cohortMembers = (data.cohort_members ?? []).filter((member) => member.cohort_id === detail.id);
      const assignments = (data.mentorships ?? []).filter((assignment) => assignment.cohort_id === detail.id);
      const progress = progressFor(cohortProjects);
      return <section className="panel" aria-label={t("org.details")}>
        <h3>{detail.title}</h3>
        <p>{t("org.members")}: {cohortMembers.length} · {t("org.projects")}: {cohortProjects.length} · {t("org.progress")}: {progress.done}/{progress.total} ({progress.percent ?? "—"}{progress.percent === null ? "" : "%"})</p>
        <h4>{t("org.projects")}</h4>
        {cohortProjects.length ? <ul>{cohortProjects.map((project) => {
          const projectProgress = progressFor([project]);
          return <li key={project.id}>{project.title} · {t(`org.${project.status}`)} · {projectProgress.done}/{projectProgress.total} ({projectProgress.percent ?? "—"}{projectProgress.percent === null ? "" : "%"})</li>;
        })}</ul> : <p>{t("org.noProjects")}</p>}
        <h4>{t("org.members")}</h4>
        {cohortMembers.length ? <ul>{cohortMembers.map((member) => {
          const intern = (data.Profiles ?? []).find((profile) => profile.id === member.intern_id);
          const track = (data.tracks ?? []).find((item) => item.id === member.track_id);
          return <li key={member.id}>{intern?.full_name ?? intern?.email ?? t("org.personUnavailable")} · {track?.name ?? "—"} · {t(`org.${member.status}`)}</li>;
        })}</ul> : <p>{t("org.noMembers")}</p>}
        <h4>{t("org.mentorships")}</h4>
        {assignments.length ? <ul>{assignments.map((assignment) => {
          const intern = (data.Profiles ?? []).find((profile) => profile.id === assignment.intern_id);
          const mentorProfile = (data.Profiles ?? []).find((profile) => profile.id === assignment.mentor_id);
          return <li key={assignment.id}>{mentorProfile?.full_name ?? mentorProfile?.email ?? t("org.personUnavailable")} → {intern?.full_name ?? intern?.email ?? t("org.personUnavailable")} · {t(`org.${assignment.status}`)}</li>;
        })}</ul> : <p>{t("org.noAssignments")}</p>}
        <button className="btn-small" onClick={() => setDetail(null)}>{t("org.closeDetails")}</button>
      </section>;
    }
    if (table === "tracks") {
      const trackMembers = (data.cohort_members ?? []).filter((member) => member.track_id === detail.id);
      return <section className="panel" aria-label={t("org.details")}>
        <h3>{detail.name}</h3>
        <p>{t("org.members")}: {trackMembers.length}</p>
        {trackMembers.length ? <ul>{trackMembers.map((member) => {
          const intern = (data.Profiles ?? []).find((profile) => profile.id === member.intern_id);
          const cohort = (data.cohorts ?? []).find((item) => item.id === member.cohort_id);
          return <li key={member.id}>{intern?.full_name ?? intern?.email ?? t("org.personUnavailable")} · {cohort?.title ?? "—"}</li>;
        })}</ul> : <p>{t("org.noMembers")}</p>}
        <button className="btn-small" onClick={() => setDetail(null)}>{t("org.closeDetails")}</button>
      </section>;
    }
    if (table === "projects") {
      const projectMembers = (data.project_members ?? []).filter((member) => member.project_id === detail.id);
      const projectTasks = (data.tasks ?? []).filter((task) => task.project_id === detail.id && task.status !== "CANCELLED");
      const progress = progressFor([detail]);
      return <section className="panel" aria-label={t("org.details")}>
        <h3>{detail.title}</h3>
        <p>{t("org.members")}: {projectMembers.length} · {t("org.tasks")}: {projectTasks.length} · {t("org.progress")}: {progress.done}/{progress.total} ({progress.percent ?? "—"}{progress.percent === null ? "" : "%"})</p>
        <h4>{t("org.projectTasks")}</h4>
        {projectTasks.length ? <ul>{projectTasks.map((task) =>
          <li key={task.id}>{task.title} · {t(`org.${task.status}`)} · {task.due_date ? new Date(`${task.due_date}T00:00:00`).toLocaleDateString(i18n.language) : "—"}</li>)}</ul> : <p>{t("org.noTasks")}</p>}
        {projectMembers.length ? <ul>{projectMembers.map((member) => {
          const intern = (data.Profiles ?? []).find((profile) => profile.id === member.intern_id);
          return <li key={member.id}>{intern?.full_name ?? intern?.email ?? t("org.personUnavailable")}</li>;
        })}</ul> : <p>{t("org.noMembers")}</p>}
        <button className="btn-small" onClick={() => setDetail(null)}>{t("org.closeDetails")}</button>
      </section>;
    }
    return null;
  })();
  return (
    <div>
      {table === "tasks" && <p><strong>{t("org.progress")}: {tasks.length ? `${completed}/${tasks.length} = ${Math.round((completed * 100) / tasks.length)} %` : "—"}</strong>{" · "}{t("org.IN_REVIEW")}: {tasks.filter((r) => r.status === "IN_REVIEW").length}{" · "}{t("org.overdue")}: {tasks.filter((r) => r.status !== "DONE" && r.due_date && r.due_date < today).length}</p>}
      {message && <p role="status" className={message === "org.saved" ? "success-box" : "error-box"}>{t(message)}</p>}
      {canWrite && !draft && <button className="btn btn-primary" onClick={() => setDraft(blank())}>{t("org.add")}</button>}
      {draft && <form className="card" onSubmit={save}>
        {fields.filter((f) => !f.ro).map((f) => {
          return <p key={f.key}><label>{t(`org.${f.key}`)}{" "}
          {f.ref || f.options
            ? <select required={!f.optional} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}><option value="">—</option>{choices(f).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
            : f.type === "checkbox"
              ? <input type="checkbox" checked={!!draft[f.key]} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.checked })} />
              : <input type={f.type ?? "text"} required={!f.optional} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />}
        </label></p>;
        })}
        <button className="btn btn-primary" disabled={state === "saving"}>{t("org.save")}</button>
        <button type="button" className="btn-small" onClick={() => setDraft(null)}>{t("org.cancel")}</button>
      </form>}
      <div className="toolbar">
        <input aria-label={t("org.search")} placeholder={t("org.search")} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
        {table === "tasks" && <>
          <select aria-label={t("org.filterStatus")} value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }}>
            <option value="">{t("allStatuses")}</option>
            {["TODO", "IN_PROGRESS", "IN_REVIEW", "CHANGES_REQUESTED", "DONE", "CANCELLED"].map((status) =>
              <option key={status} value={status}>{t(`org.${status}`)}</option>)}
          </select>
          <select aria-label={t("org.filterPriority")} value={priorityFilter} onChange={(event) => { setPriorityFilter(event.target.value); setPage(0); }}>
            <option value="">{t("org.allPriorities")}</option>
            {["LOW", "MEDIUM", "HIGH", "URGENT"].map((priority) =>
              <option key={priority} value={priority}>{t(`org.${priority}`)}</option>)}
          </select>
          <button className="btn-small" aria-pressed={layout === "table"} onClick={() => setLayout("table")}>{t("org.tableView")}</button>
          <button className="btn-small" aria-pressed={layout === "kanban"} onClick={() => setLayout("kanban")}>{t("org.kanbanView")}</button>
        </>}
      </div>
      {table === "tasks" && layout === "kanban" ? <div className="kanban">
        {["TODO", "IN_PROGRESS", "IN_REVIEW", "CHANGES_REQUESTED", "DONE", "CANCELLED"].map((status) =>
          <section className="panel" key={status}><h3>{t(`org.${status}`)}</h3>
            {filteredRows.filter((row) => row.status === status).map((row) => <article className="card" key={row.id}>
              <b>{row.title}</b><p>{row.due_date ? new Date(`${row.due_date}T00:00:00`).toLocaleDateString(i18n.language) : "—"}</p>
              {canWrite && <button className="btn-small" onClick={() => setDraft(row)}>{t("org.edit")}</button>}
              <TaskActions task={row} me={me} reviewer={admin || mentor} done={load} />
            </article>)}
          </section>)}
      </div> : pageRows.length === 0 ? <p>{t("org.empty")}</p> : <div className="table-scroll"><table className="admin-table">
        <thead><tr>{fields.map((f) => <th key={f.key}>{t(`org.${f.key}`)}</th>)}<th /></tr></thead>
        <tbody>{pageRows.map((r) => <tr key={r.id}>{fields.map((f) => <td key={f.key} data-label={t(`org.${f.key}`)}>{show(f, r[f.key])}</td>)}
          <td>
            {canWrite && <button className="btn-small" onClick={() => setDraft(r)}>{t("org.edit")}</button>}
            {["cohorts", "tracks", "projects"].includes(table) && <button className="btn-small" onClick={() => setDetail(r)}>{t("org.details")}</button>}
            {table === "tasks" && <TaskActions task={r} me={me} reviewer={admin || mentor} done={load} />}
            {table === "notifications" && !r.read_at && <button className="btn-small" onClick={() => markRead(r.id)}>{t("org.markRead")}</button>}
          </td></tr>)}</tbody>
      </table></div>}
      {layout === "table" && orderedRows.length > pageSize && <nav className="pagination" aria-label={t("org.pagination")}>
        <button className="btn-small" disabled={page === 0} onClick={() => setPage((current) => current - 1)}>{t("previous")}</button>
        <span>{page + 1} / {pageCount}</span>
        <button className="btn-small" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>{t("next")}</button>
      </nav>}
      {detailContent}
      <button className="btn-small" onClick={exportCsv}>{t("org.exportCsv")}</button>
    </div>
  );
}
