import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import State from "../components/State";
import { supabase } from "../lib/supabase";
import type { UserRole } from "../types/profile";

type Person = { id: string; full_name: string | null; email: string | null; role?: UserRole };
type CheckIn = {
  id: string;
  intern_id: string;
  mentor_id: string;
  meeting_date: string;
  duration: number;
  summary: string;
  blockers: string | null;
  next_actions: string | null;
};
type Snapshot = {
  total_tasks: number;
  done_tasks: number;
  in_progress_tasks: number;
  in_review_tasks: number;
  overdue_tasks: number;
  progress_pct: number;
};
type WeeklyReport = {
  id: string;
  intern_id: string;
  week_start: string;
  week_end: string;
  snapshot: Partial<Snapshot> | null;
  generated_at: string;
  generated_by: string | null;
};
type ProjectRef = { id: string; title: string; cohort_id: string };
type CohortRef = { id: string; title: string };
type MentorshipRef = { mentor_id: string; intern_id: string };
type ReportDimension = "organization" | "cohort" | "project" | "mentor" | "intern";
type ReportSummary = {
  label: string;
  total: number;
  done: number;
  inProgress: number;
  inReview: number;
  overdue: number;
};
type CheckInDraft = {
  intern_id: string;
  mentor_id: string;
  meeting_date: string;
  duration: string;
  summary: string;
  blockers: string;
  next_actions: string;
};

const emptyDraft = (): CheckInDraft => ({
  intern_id: "",
  mentor_id: "",
  meeting_date: dateTimeLocalValue(new Date().toISOString()),
  duration: "30",
  summary: "",
  blockers: "",
  next_actions: "",
});

function mondayOf(date: Date): string {
  const monday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - day);
  return monday.toISOString().slice(0, 10);
}

function endOfWeek(start: string): string {
  const date = new Date(`${start}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}

function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
}

function dateTimeLocalValue(value: string): string {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function Tracking() {
  const { t, i18n } = useTranslation();
  const [role, setRole] = useState<UserRole | null>(null);
  const [me, setMe] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [projects, setProjects] = useState<ProjectRef[]>([]);
  const [cohorts, setCohorts] = useState<CohortRef[]>([]);
  const [mentorships, setMentorships] = useState<MentorshipRef[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [reportDimension, setReportDimension] = useState<ReportDimension>("organization");
  const [reportTarget, setReportTarget] = useState("");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [reportSummary, setReportSummary] = useState<ReportSummary | null>(null);
  const [draft, setDraft] = useState<CheckInDraft>(emptyDraft);
  const [editing, setEditing] = useState<string | null>(null);
  const [selectedIntern, setSelectedIntern] = useState("");
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [tab, setTab] = useState<"checkins" | "reports">("checkins");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isStaff = role === "ADMIN" || role === "MENTOR";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setError("loadError");
        setLoading(false);
        return;
      }
      const { data: myProfile, error: profileError } = await supabase.from("Profiles")
        .select("role").eq("id", user.id).maybeSingle();
      if (profileError || !myProfile) {
        setError("loadError");
        setLoading(false);
        return;
      }
      const currentRole = myProfile.role as UserRole;
      setRole(currentRole);
      setMe(user.id);

      const peopleQuery = supabase.from("Profiles").select("id,full_name,email,role")
        .eq("status", "ACTIVE")
        .in("role", currentRole === "ADMIN" ? ["MENTOR", "INTERN"] : ["INTERN"]);
      const reportQuery = supabase.from("weekly_reports").select("*").order("week_start", { ascending: false });
      const projectsQuery = supabase.from("projects").select("id,title,cohort_id");
      const cohortsQuery = supabase.from("cohorts").select("id,title");
      const mentorshipsQuery = supabase.from("mentorships").select("mentor_id,intern_id");
      let checkInQuery = supabase.from("check_ins")
        .select("id,intern_id,mentor_id,meeting_date,duration,summary,blockers,next_actions")
        .order("meeting_date", { ascending: false });

      const [
        { data: peopleRows, error: peopleError },
        { data: reportRows, error: reportError },
        { data: projectRows, error: projectsError },
        { data: cohortRows, error: cohortsError },
        { data: mentorshipRows, error: mentorshipsError },
      ] = await Promise.all([
        peopleQuery,
        reportQuery,
        projectsQuery,
        cohortsQuery,
        mentorshipsQuery,
      ]);
      if (peopleError || reportError || projectsError || cohortsError || mentorshipsError) {
        setError("loadError");
        setLoading(false);
        return;
      }
      const scopedPeople = (peopleRows ?? []) as Person[];
      const scopedProjects = (projectRows ?? []) as ProjectRef[];
      const scopedCohorts = (cohortRows ?? []) as CohortRef[];
      if (currentRole === "MENTOR") {
        const internIds = scopedPeople.filter((person) => person.role === "INTERN").map((person) => person.id);
        if (!internIds.length) {
          setCheckIns([]);
        } else {
          checkInQuery = checkInQuery.eq("mentor_id", user.id).in("intern_id", internIds);
        }
      } else if (currentRole === "INTERN") {
        checkInQuery = checkInQuery.eq("intern_id", user.id);
      }
      const checkInResult = currentRole === "MENTOR" && !scopedPeople.some((person) => person.role === "INTERN")
        ? { data: [], error: null }
        : await checkInQuery;
      if (checkInResult.error) {
        setError("loadError");
        setLoading(false);
        return;
      }
      setPeople(scopedPeople);
      setProjects(scopedProjects);
      setCohorts(scopedCohorts);
      setMentorships((mentorshipRows ?? []) as MentorshipRef[]);
      setCheckIns((checkInResult.data ?? []) as CheckIn[]);
      setReports((reportRows ?? []) as WeeklyReport[]);
      if (currentRole === "MENTOR") {
        setSelectedIntern((current) => current || scopedPeople.find((person) => person.role === "INTERN")?.id || "");
      }
      if (currentRole !== "ADMIN") {
        setReportDimension((current) => current === "organization" ? "intern" : current);
        setReportTarget((current) => current || (currentRole === "INTERN" ? user.id : scopedPeople.find((person) => person.role === "INTERN")?.id || ""));
      }
      setLoading(false);
    } catch {
      setError("loadError");
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const interns = useMemo(() => people.filter((person) => person.role === "INTERN"), [people]);
  const mentors = useMemo(() => people.filter((person) => person.role === "MENTOR"), [people]);
  const reportTargets = useMemo(() => {
    if (reportDimension === "cohort") return cohorts.map((cohort) => ({ id: cohort.id, name: cohort.title }));
    if (reportDimension === "project") return projects.map((project) => ({ id: project.id, name: project.title }));
    if (reportDimension === "intern") return interns.map((intern) => ({ id: intern.id, name: intern.full_name ?? intern.email ?? t("tracking.personUnavailable") }));
    if (reportDimension === "mentor") {
      const available = role === "ADMIN" ? mentors : role === "MENTOR" ? people.filter((person) => person.id === me) : [];
      return available.map((mentor) => ({ id: mentor.id, name: mentor.full_name ?? mentor.email ?? t("tracking.personUnavailable") }));
    }
    return [];
  }, [cohorts, interns, me, mentors, people, projects, reportDimension, role, t]);
  const displayPerson = (id: string) => {
    const person = people.find((item) => item.id === id);
    return person?.full_name ?? person?.email ?? t(role === "INTERN" ? "tracking.assignedMentor" : "tracking.personUnavailable");
  };
  const editableCheckIn = (checkIn: CheckIn) => role === "ADMIN"
    || (role === "MENTOR" && checkIn.mentor_id === me && interns.some((intern) => intern.id === checkIn.intern_id));

  const saveCheckIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const mentorId = role === "MENTOR" ? me : draft.mentor_id;
    const payload = {
      intern_id: draft.intern_id,
      mentor_id: mentorId,
      meeting_date: new Date(draft.meeting_date).toISOString(),
      duration: Number(draft.duration),
      summary: draft.summary.trim(),
      blockers: draft.blockers.trim() || null,
      next_actions: draft.next_actions.trim() || null,
    };
    const result = editing
      ? await supabase.from("check_ins").update(payload).eq("id", editing)
      : await supabase.from("check_ins").insert(payload);
    setBusy(false);
    if (result.error) {
      setError("saveError");
      return;
    }
    setDraft(emptyDraft());
    setEditing(null);
    setNotice("saved");
    await load();
  };

  const editCheckIn = (checkIn: CheckIn) => {
    setEditing(checkIn.id);
    setDraft({
      intern_id: checkIn.intern_id,
      mentor_id: checkIn.mentor_id,
      meeting_date: dateTimeLocalValue(checkIn.meeting_date),
      duration: String(checkIn.duration),
      summary: checkIn.summary,
      blockers: checkIn.blockers ?? "",
      next_actions: checkIn.next_actions ?? "",
    });
  };

  const generateReport = async () => {
    if (!selectedIntern || !weekStart) return;
    if (new Date(`${weekStart}T12:00:00Z`).getUTCDay() !== 1) {
      setError("weekStartMonday");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const today = new Date().toISOString().slice(0, 10);
    const assigned = () => supabase.from("tasks").select("id", { count: "exact", head: true }).eq("assigned_to", selectedIntern);
    const [total, done, inProgress, inReview, overdue] = await Promise.all([
      assigned().neq("status", "CANCELLED"),
      assigned().eq("status", "DONE"),
      assigned().eq("status", "IN_PROGRESS"),
      assigned().eq("status", "IN_REVIEW"),
      assigned().lt("due_date", today).not("status", "in", "(DONE,CANCELLED)"),
    ]);
    if ([total, done, inProgress, inReview, overdue].some((result) => result.error)) {
      setBusy(false);
      setError("loadError");
      return;
    }
    const totalTasks = total.count ?? 0;
    const doneTasks = done.count ?? 0;
    const snapshot: Snapshot = {
      total_tasks: totalTasks,
      done_tasks: doneTasks,
      in_progress_tasks: inProgress.count ?? 0,
      in_review_tasks: inReview.count ?? 0,
      overdue_tasks: overdue.count ?? 0,
      progress_pct: totalTasks ? Math.round((doneTasks * 100) / totalTasks) : 0,
    };
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setBusy(false);
      setError("loadError");
      return;
    }
    const { error: saveError } = await supabase.from("weekly_reports").upsert({
      intern_id: selectedIntern,
      week_start: weekStart,
      week_end: endOfWeek(weekStart),
      snapshot,
      generated_by: user.id,
    }, { onConflict: "intern_id,week_start" });
    setBusy(false);
    if (saveError) {
      setError("saveError");
      return;
    }
    setNotice("reportSaved");
    await load();
  };

  const runProgressReport = async () => {
    if (reportDimension !== "organization" && !reportTarget) {
      setError("selectReportTarget");
      return;
    }
    if (role !== "ADMIN" && reportDimension === "organization") {
      setError("loadError");
      return;
    }
    if (reportFrom && reportTo && reportFrom > reportTo) {
      setError("invalidDateRange");
      return;
    }
    setError("");
    const projectIds = reportDimension === "cohort"
      ? projects.filter((project) => project.cohort_id === reportTarget).map((project) => project.id)
      : [];
    const internIds = reportDimension === "mentor"
      ? [...new Set(mentorships.filter((assignment) => assignment.mentor_id === reportTarget).map((assignment) => assignment.intern_id))]
      : [];
    if ((reportDimension === "cohort" && !projectIds.length) || (reportDimension === "mentor" && !internIds.length)) {
      setReportSummary({ label: currentReportLabel(), total: 0, done: 0, inProgress: 0, inReview: 0, overdue: 0 });
      return;
    }
    setBusy(true);
    setError("");
    const today = new Date().toISOString().slice(0, 10);
    const countTasks = async (status?: string, overdueOnly = false) => {
      let query = supabase.from("tasks").select("id", { count: "exact", head: true });
      if (reportDimension === "cohort") query = query.in("project_id", projectIds);
      if (reportDimension === "project") query = query.eq("project_id", reportTarget);
      if (reportDimension === "intern") query = query.eq("assigned_to", reportTarget);
      if (reportDimension === "mentor") query = query.in("assigned_to", internIds);
      if (reportFrom) query = query.gte("due_date", reportFrom);
      if (reportTo) query = query.lte("due_date", reportTo);
      if (overdueOnly) query = query.lt("due_date", today).not("status", "in", "(DONE,CANCELLED)");
      else if (status) query = query.eq("status", status);
      else query = query.neq("status", "CANCELLED");
      return query;
    };
    const [total, done, inProgress, inReview, overdue] = await Promise.all([
      countTasks(),
      countTasks("DONE"),
      countTasks("IN_PROGRESS"),
      countTasks("IN_REVIEW"),
      countTasks(undefined, true),
    ]);
    setBusy(false);
    if ([total, done, inProgress, inReview, overdue].some((result) => result.error)) {
      setError("loadError");
      return;
    }
    setReportSummary({
      label: currentReportLabel(),
      total: total.count ?? 0,
      done: done.count ?? 0,
      inProgress: inProgress.count ?? 0,
      inReview: inReview.count ?? 0,
      overdue: overdue.count ?? 0,
    });
  };

  const currentReportLabel = () => reportDimension === "organization"
    ? `${t("tracking.dimension.organization")}${reportFrom || reportTo ? ` (${reportFrom || "…"} – ${reportTo || "…"})` : ""}`
    : `${reportTargets.find((target) => target.id === reportTarget)?.name ?? t("tracking.personUnavailable")}${reportFrom || reportTo ? ` (${reportFrom || "…"} – ${reportTo || "…"})` : ""}`;
  const exportSummaryCsv = () => {
    if (!reportSummary) return;
    const headers = [t("tracking.target"), t("tracking.dueFrom"), t("tracking.dueTo"), t("tracking.totalTasks"), t("tracking.doneTasks"), t("tracking.inProgressTasks"), t("tracking.inReviewTasks"), t("tracking.overdueTasks"), t("tracking.progress")];
    const total = reportSummary.total;
    const row = [reportSummary.label, reportFrom, reportTo, total, reportSummary.done, reportSummary.inProgress, reportSummary.inReview, reportSummary.overdue, `${total ? Math.round((reportSummary.done * 100) / total) : 0}%`];
    const url = URL.createObjectURL(new Blob(["\ufeff", [headers, row].map((cells) => cells.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "progress-report.csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportCsv = (kind: "checkins" | "reports") => {
    const rows = kind === "checkins"
      ? checkIns.map((row) => [displayPerson(row.intern_id), displayPerson(row.mentor_id), row.meeting_date, row.duration, row.summary, row.blockers, row.next_actions])
      : reports.map((row) => [displayPerson(row.intern_id), row.week_start, row.week_end, row.snapshot?.total_tasks, row.snapshot?.done_tasks, row.snapshot?.progress_pct, row.generated_at]);
    const headers = kind === "checkins"
      ? ["intern", "mentor", "meeting_date", "duration_minutes", "summary", "blockers", "next_actions"]
      : ["intern", "week_start", "week_end", "total_tasks", "done_tasks", "progress_pct", "generated_at"];
    const anchor = document.createElement("a");
    const url = URL.createObjectURL(new Blob(["\ufeff", [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }));
    anchor.href = url;
    anchor.download = `${kind}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (loading) return <State kind="loading" />;
  if (error === "loadError" && !role) return <State kind="loadError" />;
  if (!["ADMIN", "MENTOR", "INTERN"].includes(role ?? "")) return <p className="error-box">{t("forbidden")}</p>;

  return <div className="stack">
    <h1>{t("tracking.title")}</h1>
    <p className="card-subtitle">{t("tracking.description")}</p>
    <div className="toolbar">
      <button className="btn-small" aria-pressed={tab === "checkins"} onClick={() => setTab("checkins")}>{t("tracking.checkins")}</button>
      <button className="btn-small" aria-pressed={tab === "reports"} onClick={() => setTab("reports")}>{t("tracking.reports")}</button>
    </div>
    {error && <p role="alert" className="error-box">{t(error === "loadError" ? "loadError" : `tracking.${error}`)}</p>}
    {notice && <p role="status" className="success-box">{t(`tracking.${notice}`)}</p>}

    {tab === "checkins" && <>
      {isStaff && <form className="panel" onSubmit={saveCheckIn}>
        <h2>{t(editing ? "tracking.editCheckIn" : "tracking.newCheckIn")}</h2>
        <div className="forms">
          <label>{t("tracking.intern")}
            <select required value={draft.intern_id} onChange={(event) => setDraft({ ...draft, intern_id: event.target.value })}>
              <option value="">{t("tracking.selectIntern")}</option>
              {interns.map((intern) => <option key={intern.id} value={intern.id}>{intern.full_name ?? intern.email}</option>)}
            </select>
          </label>
          {role === "ADMIN" && <label>{t("tracking.mentor")}
            <select required value={draft.mentor_id} onChange={(event) => setDraft({ ...draft, mentor_id: event.target.value })}>
              <option value="">{t("tracking.selectMentor")}</option>
              {mentors.map((mentor) => <option key={mentor.id} value={mentor.id}>{mentor.full_name ?? mentor.email}</option>)}
            </select>
          </label>}
          <label>{t("tracking.meetingDate")}<input type="datetime-local" required value={draft.meeting_date} onChange={(event) => setDraft({ ...draft, meeting_date: event.target.value })} /></label>
          <label>{t("tracking.duration")}<input type="number" min={1} max={480} required value={draft.duration} onChange={(event) => setDraft({ ...draft, duration: event.target.value })} /></label>
          <label>{t("tracking.summary")}<textarea required minLength={1} value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} /></label>
          <label>{t("tracking.blockers")}<textarea value={draft.blockers} onChange={(event) => setDraft({ ...draft, blockers: event.target.value })} /></label>
          <label>{t("tracking.nextActions")}<textarea value={draft.next_actions} onChange={(event) => setDraft({ ...draft, next_actions: event.target.value })} /></label>
        </div>
        <div className="actions">
          <button className="btn btn-primary" disabled={busy || !interns.length}>{t(busy ? "loading" : "save")}</button>
          {editing && <button type="button" className="btn-small" onClick={() => { setEditing(null); setDraft(emptyDraft()); }}>{t("cancel")}</button>}
        </div>
      </form>}
      <section className="panel">
        <div className="toolbar"><h2>{t("tracking.checkins")}</h2><button className="btn-small" onClick={() => exportCsv("checkins")}>{t("tracking.exportCsv")}</button></div>
        {checkIns.length === 0 ? <p>{t("tracking.noCheckIns")}</p> : <div className="table-scroll"><table className="admin-table">
          <thead><tr><th>{t("tracking.intern")}</th><th>{t("tracking.mentor")}</th><th>{t("tracking.meetingDate")}</th><th>{t("tracking.duration")}</th><th>{t("tracking.summary")}</th><th>{t("tracking.blockers")}</th><th>{t("tracking.nextActions")}</th><th /></tr></thead>
          <tbody>{checkIns.map((item) => <tr key={item.id}>
            <td data-label={t("tracking.intern")}>{displayPerson(item.intern_id)}</td>
            <td data-label={t("tracking.mentor")}>{displayPerson(item.mentor_id)}</td>
            <td data-label={t("tracking.meetingDate")}>{new Date(item.meeting_date).toLocaleString(i18n.language)}</td>
            <td data-label={t("tracking.duration")}>{item.duration}</td>
            <td data-label={t("tracking.summary")}>{item.summary}</td>
            <td data-label={t("tracking.blockers")}>{item.blockers ?? "—"}</td>
            <td data-label={t("tracking.nextActions")}>{item.next_actions ?? "—"}</td>
            <td>{editableCheckIn(item) && <button className="btn-small" onClick={() => editCheckIn(item)}>{t("edit")}</button>}</td>
          </tr>)}</tbody>
        </table></div>}
      </section>
    </>}

    {tab === "reports" && <>
      <section className="panel">
        <h2>{t("tracking.progressReport")}</h2>
        <form className="toolbar" onSubmit={(event) => { event.preventDefault(); void runProgressReport(); }}>
          <label>{t("tracking.reportBy")}
            <select value={reportDimension} onChange={(event) => {
              const next = event.target.value as ReportDimension;
              setReportDimension(next);
              setReportTarget(next === "intern" && role === "INTERN" ? me : next === "mentor" && role === "MENTOR" ? me : "");
              setReportSummary(null);
            }}>
              {role === "ADMIN" && <option value="organization">{t("tracking.dimension.organization")}</option>}
              {["cohort", "project", "intern", ...(role !== "INTERN" ? ["mentor"] : [])].map((dimension) =>
                <option key={dimension} value={dimension}>{t(`tracking.dimension.${dimension}`)}</option>)}
            </select>
          </label>
          {reportDimension !== "organization" && <label>{t("tracking.target")}
            <select required value={reportTarget} onChange={(event) => { setReportTarget(event.target.value); setReportSummary(null); }}>
              <option value="">{t("tracking.selectTarget")}</option>
              {reportTargets.map((target) => <option key={target.id} value={target.id}>{target.name}</option>)}
            </select>
          </label>}
          <label>{t("tracking.dueFrom")}<input type="date" value={reportFrom} onChange={(event) => { setReportFrom(event.target.value); setReportSummary(null); }} /></label>
          <label>{t("tracking.dueTo")}<input type="date" value={reportTo} onChange={(event) => { setReportTo(event.target.value); setReportSummary(null); }} /></label>
          <button className="btn btn-primary" type="submit" disabled={busy || (reportDimension !== "organization" && !reportTarget)}>{t(busy ? "loading" : "tracking.runReport")}</button>
        </form>
        <p>{t("tracking.dueDateFilter")}</p>
        {reportSummary ? <div className="table-scroll">
          <table className="admin-table">
            <thead><tr><th>{t("tracking.target")}</th><th>{t("tracking.totalTasks")}</th><th>{t("tracking.doneTasks")}</th><th>{t("tracking.inProgressTasks")}</th><th>{t("tracking.inReviewTasks")}</th><th>{t("tracking.overdueTasks")}</th><th>{t("tracking.progress")}</th></tr></thead>
            <tbody><tr>
              <td data-label={t("tracking.target")}>{reportSummary.label}</td>
              <td data-label={t("tracking.totalTasks")}>{reportSummary.total}</td>
              <td data-label={t("tracking.doneTasks")}>{reportSummary.done}</td>
              <td data-label={t("tracking.inProgressTasks")}>{reportSummary.inProgress}</td>
              <td data-label={t("tracking.inReviewTasks")}>{reportSummary.inReview}</td>
              <td data-label={t("tracking.overdueTasks")}>{reportSummary.overdue}</td>
              <td data-label={t("tracking.progress")}>{reportSummary.total ? Math.round((reportSummary.done * 100) / reportSummary.total) : 0}%</td>
            </tr></tbody>
          </table>
          <button className="btn-small" onClick={exportSummaryCsv}>{t("tracking.exportCsv")}</button>
        </div> : <p>{t("tracking.noProgressReport")}</p>}
      </section>
      {isStaff && <section className="panel">
        <h2>{t("tracking.generateReport")}</h2>
        <div className="toolbar">
          <label>{t("tracking.intern")}
            <select value={selectedIntern} onChange={(event) => setSelectedIntern(event.target.value)}>
              <option value="">{t("tracking.selectIntern")}</option>
              {interns.map((intern) => <option key={intern.id} value={intern.id}>{intern.full_name ?? intern.email}</option>)}
            </select>
          </label>
          <label>{t("tracking.weekStart")}<input type="date" value={weekStart} onChange={(event) => setWeekStart(event.target.value)} /></label>
          <button className="btn btn-primary" disabled={busy || !selectedIntern || !weekStart} onClick={() => void generateReport()}>{t(busy ? "loading" : "tracking.generateReport")}</button>
        </div>
        <p>{t("tracking.snapshotNote")}</p>
      </section>}
      <section className="panel">
        <div className="toolbar"><h2>{t("tracking.reports")}</h2><button className="btn-small" onClick={() => exportCsv("reports")}>{t("tracking.exportCsv")}</button></div>
        {reports.length === 0 ? <p>{t("tracking.noReports")}</p> : <div className="table-scroll"><table className="admin-table">
          <thead><tr><th>{t("tracking.intern")}</th><th>{t("tracking.period")}</th><th>{t("tracking.totalTasks")}</th><th>{t("tracking.doneTasks")}</th><th>{t("tracking.inProgressTasks")}</th><th>{t("tracking.inReviewTasks")}</th><th>{t("tracking.overdueTasks")}</th><th>{t("tracking.progress")}</th><th>{t("tracking.generatedAt")}</th></tr></thead>
          <tbody>{reports.map((report) => <tr key={report.id}>
            <td data-label={t("tracking.intern")}>{displayPerson(report.intern_id)}</td>
            <td data-label={t("tracking.period")}>{report.week_start} – {report.week_end}</td>
            <td data-label={t("tracking.totalTasks")}>{report.snapshot?.total_tasks ?? "—"}</td>
            <td data-label={t("tracking.doneTasks")}>{report.snapshot?.done_tasks ?? "—"}</td>
            <td data-label={t("tracking.inProgressTasks")}>{report.snapshot?.in_progress_tasks ?? "—"}</td>
            <td data-label={t("tracking.inReviewTasks")}>{report.snapshot?.in_review_tasks ?? "—"}</td>
            <td data-label={t("tracking.overdueTasks")}>{report.snapshot?.overdue_tasks ?? "—"}</td>
            <td data-label={t("tracking.progress")}>{typeof report.snapshot?.progress_pct === "number" ? `${report.snapshot.progress_pct}%` : "—"}</td>
            <td data-label={t("tracking.generatedAt")}>{new Date(report.generated_at).toLocaleString(i18n.language)}</td>
          </tr>)}</tbody>
        </table></div>}
      </section>
    </>}
  </div>;
}
