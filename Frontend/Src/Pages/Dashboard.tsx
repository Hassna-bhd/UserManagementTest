import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import State from "../components/State";
import { supabase } from "../lib/supabase";
import type { Profile } from "../types/profile";
import { roleLabel } from "../lib/roleLabel";
import { getStatusLabel } from "../lib/statusLabels.mjs";

type DashboardTask = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
};

type InternSummary = {
  id: string;
  full_name: string | null;
  email: string | null;
};

type Metric = { key: string; value: string | number };

export default function Dashboard() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const { t, i18n } = useTranslation();
  const [since, setSince] = useState("");
  const [error, setError] = useState("");
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [tasks, setTasks] = useState<DashboardTask[]>([]);
  const [interns, setInterns] = useState<InternSummary[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const load = async (): Promise<void> => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          navigate("/login");
          return;
        }
        if (active) setSince(user.created_at);

        const { data, error: profileError } = await supabase.from("Profiles").select("*").eq("id", user.id).maybeSingle<Profile>();
        if (profileError || !data) {
          if (active) setError("loadError");
          return;
        }
        if (active) setProfile(data);

        const today = new Date().toISOString().slice(0, 10);
        const [taskRows, taskTotal, taskDone, taskInProgress, taskReview, taskOverdue] = await Promise.all([
          supabase.from("tasks").select("id,title,status,due_date").not("status", "in", "(DONE,CANCELLED)")
            .order("due_date", { ascending: true, nullsFirst: false }).limit(5),
          supabase.from("tasks").select("id", { count: "exact", head: true }).neq("status", "CANCELLED"),
          supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "DONE"),
          supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "IN_PROGRESS"),
          supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "IN_REVIEW"),
          supabase.from("tasks").select("id", { count: "exact", head: true })
            .lt("due_date", today).not("status", "in", "(DONE,CANCELLED)"),
        ]);
        if ([taskRows, taskTotal, taskDone, taskInProgress, taskReview, taskOverdue].some((result) => result.error)) {
          if (active) setError("loadError");
          return;
        }

        const total = taskTotal.count ?? 0;
        const done = taskDone.count ?? 0;
        const common: Metric[] = [
          { key: "activeTasks", value: total },
          { key: "completedTasks", value: done },
          { key: "inProgressTasks", value: taskInProgress.count ?? 0 },
          { key: "reviewTasks", value: taskReview.count ?? 0 },
          { key: "overdueTasks", value: taskOverdue.count ?? 0 },
          { key: "progress", value: total ? `${Math.round((done * 100) / total)}%` : "—" },
        ];
        let roleMetrics: Metric[] = [];
        let assignedInterns: InternSummary[] = [];

        if (data.role === "ADMIN") {
          const [activeUsers, mentorsCount, internsCount, cohortsCount, projectsCount] = await Promise.all([
            supabase.from("Profiles").select("id", { count: "exact", head: true }).eq("status", "ACTIVE"),
            supabase.from("Profiles").select("id", { count: "exact", head: true }).eq("role", "MENTOR").eq("status", "ACTIVE"),
            supabase.from("Profiles").select("id", { count: "exact", head: true }).eq("role", "INTERN").eq("status", "ACTIVE"),
            supabase.from("cohorts").select("id", { count: "exact", head: true }).eq("status", "ACTIVE"),
            supabase.from("projects").select("id", { count: "exact", head: true }).eq("status", "ACTIVE"),
          ]);
          if ([activeUsers, mentorsCount, internsCount, cohortsCount, projectsCount].some((result) => result.error)) {
            if (active) setError("loadError");
            return;
          }
          roleMetrics = [
            { key: "activeUsers", value: activeUsers.count ?? 0 },
            { key: "mentors", value: mentorsCount.count ?? 0 },
            { key: "interns", value: internsCount.count ?? 0 },
            { key: "activeCohorts", value: cohortsCount.count ?? 0 },
            { key: "activeProjects", value: projectsCount.count ?? 0 },
          ];
        } else if (data.role === "MENTOR") {
          const internRows = await supabase.from("Profiles").select("id,full_name,email").eq("role", "INTERN").eq("status", "ACTIVE");
          if (internRows.error) {
            if (active) setError("loadError");
            return;
          }
          assignedInterns = internRows.data ?? [];
          const checkIns = assignedInterns.length
            ? await supabase.from("check_ins").select("id", { count: "exact", head: true })
              .eq("mentor_id", user.id).in("intern_id", assignedInterns.map((intern) => intern.id))
            : { count: 0, error: null };
          if (checkIns.error) {
            if (active) setError("loadError");
            return;
          }
          roleMetrics = [
            { key: "assignedInterns", value: assignedInterns.length },
            { key: "checkIns", value: checkIns.count ?? 0 },
          ];
        } else if (data.role === "INTERN") {
          const [projectsCount, submissionsCount, reportsCount] = await Promise.all([
            supabase.from("project_members").select("id", { count: "exact", head: true }).eq("intern_id", user.id),
            supabase.from("submissions").select("id", { count: "exact", head: true }).eq("submitted_by", user.id),
            supabase.from("weekly_reports").select("id", { count: "exact", head: true }).eq("intern_id", user.id),
          ]);
          if ([projectsCount, submissionsCount, reportsCount].some((result) => result.error)) {
            if (active) setError("loadError");
            return;
          }
          roleMetrics = [
            { key: "myProjects", value: projectsCount.count ?? 0 },
            { key: "mySubmissions", value: submissionsCount.count ?? 0 },
            { key: "weeklyReports", value: reportsCount.count ?? 0 },
          ];
        }

        if (active) {
          setMetrics([...roleMetrics, ...common]);
          setTasks(taskRows.data ?? []);
          setInterns(assignedInterns);
        }
      } catch {
        if (active) setError("loadError");
      }
    };
    load();
    return () => { active = false; };
  }, [navigate]);

  if (error) return <State kind="loadError" />;
  if (!profile) return <State kind="loading" />;

  const nom = profile.full_name || (profile.email ?? "").split("@")[0];

  return (
    <>
      <h1>{t("welcome", { name: nom })}</h1>
      <p className="card-subtitle">{t(profile.role === "ADMIN" ? "dashboardMetrics.adminOverview" : profile.role === "MENTOR" ? "dashboardMetrics.mentorOverview" : profile.role === "INTERN" ? "dashboardMetrics.internOverview" : "overview")}</p>
      <div className="stats">
        <div className="panel"><span>{t("role")}</span><b>{roleLabel(profile.role)}</b></div>
        <div className="panel"><span>{t("status")}</span><b>{getStatusLabel(profile.status, i18n.resolvedLanguage ?? i18n.language)}</b></div>
        <div className="panel"><span>{t("since")}</span><b>{new Date(since).toLocaleDateString(i18n.language, { dateStyle: "medium" })}</b></div>
        {metrics.map((metric) => <div className="panel" key={metric.key}><span>{t(`dashboardMetrics.${metric.key}`)}</span><b>{metric.value}</b></div>)}
      </div>
      {(profile.role === "ADMIN" || profile.role === "MENTOR" || profile.role === "INTERN") && <section className="panel">
        <h3>{t("dashboardMetrics.taskList")}</h3>
        {tasks.length === 0 ? <p>{t("dashboardMetrics.noTasks")}</p> : <div className="table-scroll"><table className="admin-table">
          <thead><tr><th>{t("org.title")}</th><th>{t("status")}</th><th>{t("org.due_date")}</th></tr></thead>
          <tbody>{tasks.map((task) => <tr key={task.id}>
            <td data-label={t("org.title")}>{task.title}</td>
            <td data-label={t("status")}>{t(`org.${task.status}`)}</td>
            <td data-label={t("org.due_date")}>{task.due_date ? new Date(`${task.due_date}T00:00:00`).toLocaleDateString(i18n.language) : "—"}</td>
          </tr>)}</tbody>
        </table></div>}
        <p><Link className="link" to="/organisation">{t("dashboardMetrics.viewOrganisation")}</Link></p>
      </section>}
      {profile.role === "MENTOR" && <section className="panel">
        <h3>{t("dashboardMetrics.internList")}</h3>
        {interns.length === 0 ? <p>{t("dashboardMetrics.noInterns")}</p> : <ul>{interns.map((intern) =>
          <li key={intern.id}><Link to={`/interns/${intern.id}`}>{intern.full_name || intern.email || t("interns.personUnavailable")}</Link></li>)}</ul>}
      </section>}
      <section className="panel">
        <h3>{t("profile")}</h3>
        <dl className="details">
          <dt>{t("name")}</dt><dd>{nom}</dd>
          <dt>{t("email")}</dt><dd>{profile.email}</dd>
        </dl>
        <p className="mt-15"><Link className="link" to="/profile">{t("editProfile")}</Link></p>
        <p className="mt-15">
          <a className="link" href="mailto:hassnaa.bahadou@gmail.com?subject=Besoin d'aide">{t("help")}</a>
        </p>
      </section>
    </>
  );
}
