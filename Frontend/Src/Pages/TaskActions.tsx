import { useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";

export default function TaskActions({ task, me, reviewer, done }: { task: any; me: string; reviewer: boolean; done: () => void }) {
  const { t, i18n } = useTranslation();
  const [versions, setVersions] = useState<any[] | null>(null);
  const [history, setHistory] = useState<any[] | null>(null);
  const [note, setNote] = useState(""); const [link, setLink] = useState(""); const [score, setScore] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [opening, setOpening] = useState(false); const [failed, setFailed] = useState(false);
  const [validationError, setValidationError] = useState("");
  const mine = task.assigned_to === me;

  const open = async () => {
    setOpening(true);
    try {
      const [submissionResult, historyResult] = await Promise.all([
        supabase.from("submissions").select("*, submission_files(*), feedback(*)").eq("task_id", task.id).order("version_no", { ascending: false }),
        supabase.from("task_status_history").select("from_status,to_status,changed_by,changed_at").eq("task_id", task.id).order("changed_at", { ascending: false }),
      ]);
      setFailed(!!submissionResult.error || !!historyResult.error);
      if (!submissionResult.error) setVersions(submissionResult.data ?? []);
      if (!historyResult.error) setHistory(historyResult.data ?? []);
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  };
  const run = async (action: () => PromiseLike<{ error: unknown }>) => {
    setBusy(true);
    try {
      const { error } = await action();
      setFailed(!!error);
      if (!error) { setVersions(null); setHistory(null); done(); }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    setValidationError("");
    if (!note.trim() && !link.trim() && !file) {
      setValidationError("org.submissionRequired");
      return;
    }
    if (link.trim()) {
      try {
        const url = new URL(link);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error("invalid");
      } catch {
        setValidationError("org.invalidLink");
        return;
      }
    }
    if (file && file.size > 10 * 1024 * 1024) {
      setValidationError("org.fileTooLarge");
      return;
    }
    return run(async () => {
    let path: string | null = null;
    if (file) {
      path = `${me}/${task.id}/${crypto.randomUUID()}`;
      const up = await supabase.storage.from("submissions").upload(path, file);
      if (up.error) return up;
    }
    const result = await supabase.rpc("submit_task", { t: task.id, note, link, path, fname: file?.name ?? null });
    if (result.error && path) {
      const { error: cleanupError } = await supabase.storage.from("submissions").remove([path]);
      if (cleanupError) return { error: cleanupError };
    }
    return result;
    });
  };
  const review = (approve: boolean) => run(() => supabase.rpc("review_task", { s: versions![0].id, approve, note, score: score ? Number(score) : null }));
  const download = async (path: string) => {
    const { data } = await supabase.storage.from("submissions").createSignedUrl(path, 60, { download: true });
    if (data) window.location.assign(data.signedUrl); else setFailed(true);
  };

  return <div className="task-actions">
    {mine && ["TODO", "CHANGES_REQUESTED"].includes(task.status) && <button className="btn-small" disabled={busy} onClick={() => run(() => supabase.rpc("start_task", { t: task.id }))}>{t("org.start")}</button>}
    <button className="btn-small" disabled={opening} onClick={() => {
      if (versions) { setVersions(null); setHistory(null); }
      else void open();
    }}>{opening ? t("loading") : t("org.versions")}</button>
    {failed && <p className="error-box">{t("org.error")}</p>}
    {versions?.map((v) => <p key={v.id}>v{v.version_no}: {v.comment} {v.links}
      {v.submission_files.map((f: any) => <button key={f.id} className="btn-small" onClick={() => download(f.storage_path)}>{f.file_name}</button>)}
      {[v.feedback].flat().filter(Boolean).map((f: any) => <em key={f.id}> {t(`org.${f.decision}`)} {f.rating && `${f.rating}/5`} {f.comment}</em>)}</p>)}
    {history && <section><h4>{t("org.statusHistory")}</h4>
      {history.length ? <ul>{history.map((event, index) => <li key={`${event.changed_at}-${index}`}>
        {event.from_status ? t(`org.${event.from_status}`) : t("org.created")} → {t(`org.${event.to_status}`)} · {new Date(event.changed_at).toLocaleString(i18n.language)}
      </li>)}</ul> : <p>{t("org.noStatusChanges")}</p>}
    </section>}
    {versions && ((mine && task.status === "IN_PROGRESS") || (reviewer && task.status === "IN_REVIEW" && versions.length > 0)) && <div>
      <textarea aria-label={t("org.comment")} placeholder={t("org.comment")} value={note} onChange={(e) => setNote(e.target.value)} />
      {mine ? <>
        <input type="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
        <label>{t("org.selectFile")}<input type="file" accept=".pdf,.zip,.png,.jpg,.jpeg,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        {validationError && <p role="alert" className="error-box">{t(validationError)}</p>}
        <button className="btn-small" disabled={busy} onClick={() => void submit()}>{t("org.submit")}</button>
      </> : <>
        <input type="number" min={1} max={5} placeholder="1-5" value={score} onChange={(e) => setScore(e.target.value)} />
        <button className="btn-small" disabled={busy || (!!score && (!Number.isInteger(Number(score)) || Number(score) < 1 || Number(score) > 5))} onClick={() => review(true)}>{t("org.approve")}</button>
        <button className="btn-small" disabled={busy || !note.trim() || (!!score && (!Number.isInteger(Number(score)) || Number(score) < 1 || Number(score) > 5))} onClick={() => review(false)}>{t("org.CHANGES_REQUESTED")}</button>
      </>}
    </div>}
  </div>;
}
