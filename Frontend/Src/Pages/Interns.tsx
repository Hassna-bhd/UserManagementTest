import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import State from "../components/State";
import { supabase } from "../lib/supabase";

type InternRecord = { id: string; full_name: string | null; email: string | null; created_at: string };
type Assignment = {
  id: string;
  mentor_id: string;
  cohort_id: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  mentor_name?: string;
  cohort_title?: string;
};
type Summary = {
  activeTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  overdueTasks: number;
  projects: number;
  submissions: number;
  checkIns: number;
  weeklyReports: number;
};

export default function Interns() {
  const { internId } = useParams();
  const { t, i18n } = useTranslation();
  const [role, setRole] = useState("");
  const [me, setMe] = useState("");
  const [interns, setInterns] = useState<InternRecord[]>([]);
  const [intern, setIntern] = useState<InternRecord | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
          if (active) { setError("loadError"); setLoading(false); }
          return;
        }
        const { data: myProfile, error: roleError } = await supabase.from("Profiles").select("role").eq("id", user.id).maybeSingle();
        if (roleError || !myProfile) {
          if (active) { setError("loadError"); setLoading(false); }
          return;
        }
        if (!["ADMIN", "MENTOR"].includes(myProfile.role)) {
          if (active) { setRole(myProfile.role); setLoading(false); }
          return;
        }
        const { data: internRows, error: internsError } = await supabase.from("Profiles")
          .select("id,full_name,email,created_at").eq("role", "INTERN").eq("status", "ACTIVE")
          .order("full_name", { ascending: true });
        if (internsError) {
          if (active) { setError("loadError"); setLoading(false); }
          return;
        }
        const available = (internRows ?? []) as InternRecord[];
        if (active) {
          setRole(myProfile.role);
          setMe(user.id);
          setInterns(available);
        }
        if (!internId) {
          if (active) setLoading(false);
          return;
        }
        const selected = available.find((item) => item.id === internId);
        if (!selected) {
          if (active) { setError("forbidden"); setLoading(false); }
          return;
        }
        const today = new Date().toISOString().slice(0, 10);
        const countTasks = (status?: string, overdueOnly = false) => {
          let query = supabase.from("tasks").select("id", { count: "exact", head: true }).eq("assigned_to", internId);
          if (overdueOnly) query = query.lt("due_date", today).not("status", "in", "(DONE,CANCELLED)");
          else if (status) query = query.eq("status", status);
          else query = query.neq("status", "CANCELLED");
          return query;
        };
        const [total, done, inProgress, inReview, overdue, projectCount, submissionCount, checkInCount, reportCount, assignmentRows] = await Promise.all([
          countTasks(),
          countTasks("DONE"),
          countTasks("IN_PROGRESS"),
          countTasks("IN_REVIEW"),
          countTasks(undefined, true),
          supabase.from("project_members").select("id", { count: "exact", head: true }).eq("intern_id", internId),
          supabase.from("submissions").select("id", { count: "exact", head: true }).eq("submitted_by", internId),
          supabase.from("check_ins").select("id", { count: "exact", head: true })
            .eq("intern_id", internId).eq(myProfile.role === "MENTOR" ? "mentor_id" : "intern_id", myProfile.role === "MENTOR" ? user.id : internId),
          supabase.from("weekly_reports").select("id", { count: "exact", head: true }).eq("intern_id", internId),
          supabase.from("mentorships").select("id,mentor_id,cohort_id,status,starts_at,ends_at").eq("intern_id", internId).order("starts_at", { ascending: false }),
        ]);
        if ([total, done, inProgress, inReview, overdue, projectCount, submissionCount, checkInCount, reportCount, assignmentRows].some((result) => result.error)) {
          if (active) { setError("loadError"); setLoading(false); }
          return;
        }
        const mentorships = (assignmentRows.data ?? []) as Assignment[];
        const cohortIds = [...new Set(mentorships.map((assignment) => assignment.cohort_id))];
        const mentorIds = [...new Set(mentorships.map((assignment) => assignment.mentor_id))];
        const [cohortRows, mentorRows] = await Promise.all([
          cohortIds.length ? supabase.from("cohorts").select("id,title").in("id", cohortIds) : Promise.resolve({ data: [], error: null }),
          mentorIds.length ? supabase.from("Profiles").select("id,full_name,email").in("id", mentorIds) : Promise.resolve({ data: [], error: null }),
        ]);
        if (cohortRows.error || mentorRows.error) {
          if (active) { setError("loadError"); setLoading(false); }
          return;
        }
        const cohortNames = new Map((cohortRows.data ?? []).map((item) => [item.id, item.title]));
        const mentorNames = new Map((mentorRows.data ?? []).map((item) => [item.id, item.full_name ?? item.email]));
        if (active) {
          setIntern(selected);
          setAssignments(mentorships.map((assignment) => ({
            ...assignment,
            cohort_title: cohortNames.get(assignment.cohort_id),
            mentor_name: mentorNames.get(assignment.mentor_id),
          })));
          setSummary({
            activeTasks: total.count ?? 0,
            doneTasks: done.count ?? 0,
            inProgressTasks: inProgress.count ?? 0,
            inReviewTasks: inReview.count ?? 0,
            overdueTasks: overdue.count ?? 0,
            projects: projectCount.count ?? 0,
            submissions: submissionCount.count ?? 0,
            checkIns: checkInCount.count ?? 0,
            weeklyReports: reportCount.count ?? 0,
          });
          setLoading(false);
        }
      } catch {
        if (active) { setError("loadError"); setLoading(false); }
      }
    };
    void load();
    return () => { active = false; };
  }, [internId]);

  if (loading) return <State kind="loading" />;
  if (error === "loadError") return <State kind="loadError" />;
  if (error === "forbidden" || !["ADMIN", "MENTOR"].includes(role)) return <p className="error-box">{t("forbidden")}</p>;

  if (!internId) return <div className="stack">
    <h1>{t("interns.title")}</h1>
    <p className="card-subtitle">{t(role === "ADMIN" ? "interns.adminDescription" : "interns.mentorDescription")}</p>
    {interns.length === 0 ? <p>{t("interns.empty")}</p> : <div className="table-scroll"><table className="admin-table">
      <thead><tr><th>{t("name")}</th><th>{t("email")}</th><th>{t("since")}</th><th /></tr></thead>
      <tbody>{interns.map((item) => <tr key={item.id}>
        <td data-label={t("name")}>{item.full_name ?? "—"}</td>
        <td data-label={t("email")}>{item.email ?? "—"}</td>
        <td data-label={t("since")}>{new Date(item.created_at).toLocaleDateString(i18n.language)}</td>
        <td><Link className="link" to={`/interns/${item.id}`}>{t("interns.viewDetails")}</Link></td>
      </tr>)}</tbody>
    </table></div>}
  </div>;

  const name = intern?.full_name ?? intern?.email ?? t("interns.personUnavailable");
  const progress = summary?.activeTasks ? Math.round((summary.doneTasks * 100) / summary.activeTasks) : null;
  return <div className="stack">
    <p><Link className="link" to="/interns">{t("interns.backToList")}</Link></p>
    <h1>{name}</h1>
    <p className="card-subtitle">{intern?.email ?? ""}</p>
    {summary && <div className="stats">
      <div className="panel"><span>{t("tracking.totalTasks")}</span><b>{summary.activeTasks}</b></div>
      <div className="panel"><span>{t("tracking.doneTasks")}</span><b>{summary.doneTasks}</b></div>
      <div className="panel"><span>{t("tracking.inProgressTasks")}</span><b>{summary.inProgressTasks}</b></div>
      <div className="panel"><span>{t("tracking.inReviewTasks")}</span><b>{summary.inReviewTasks}</b></div>
      <div className="panel"><span>{t("tracking.overdueTasks")}</span><b>{summary.overdueTasks}</b></div>
      <div className="panel"><span>{t("tracking.progress")}</span><b>{progress === null ? "—" : `${progress}%`}</b></div>
      <div className="panel"><span>{t("tracking.myProjects")}</span><b>{summary.projects}</b></div>
      <div className="panel"><span>{t("tracking.mySubmissions")}</span><b>{summary.submissions}</b></div>
      <div className="panel"><span>{t("tracking.checkins")}</span><b>{summary.checkIns}</b></div>
      <div className="panel"><span>{t("tracking.weeklyReports")}</span><b>{summary.weeklyReports}</b></div>
    </div>}
    <section className="panel">
      <h2>{t("interns.assignments")}</h2>
      {assignments.length === 0 ? <p>{t("interns.noAssignments")}</p> : <div className="table-scroll"><table className="admin-table">
        <thead><tr><th>{t("org.cohort_id")}</th><th>{t("org.mentor_id")}</th><th>{t("status")}</th><th>{t("org.starts_at")}</th><th>{t("org.ends_at")}</th></tr></thead>
        <tbody>{assignments.map((assignment) => <tr key={assignment.id}>
          <td data-label={t("org.cohort_id")}>{assignment.cohort_title ?? t("interns.personUnavailable")}</td>
          <td data-label={t("org.mentor_id")}>{assignment.mentor_id === me ? t("interns.you") : assignment.mentor_name ?? t("interns.personUnavailable")}</td>
          <td data-label={t("status")}>{t(`org.${assignment.status}`)}</td>
          <td data-label={t("org.starts_at")}>{new Date(`${assignment.starts_at}T00:00:00`).toLocaleDateString(i18n.language)}</td>
          <td data-label={t("org.ends_at")}>{assignment.ends_at ? new Date(`${assignment.ends_at}T00:00:00`).toLocaleDateString(i18n.language) : "—"}</td>
        </tr>)}</tbody>
      </table></div>}
    </section>
  </div>;
}
