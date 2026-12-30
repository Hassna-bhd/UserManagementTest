import { useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";

export default function TaskActions({ task, me, reviewer, done }: { task: any; me: string; reviewer: boolean; done: () => void }) {
  const { t } = useTranslation();
  const [versions, setVersions] = useState<any[] | null>(null);
  const [note, setNote] = useState(""); const [link, setLink] = useState(""); const [score, setScore] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [failed, setFailed] = useState(false);
  const mine = task.assigned_to === me;

  const open = async () => {
    const { data, error } = await supabase.from("submissions").select("*, submission_files(*), feedback(*)").eq("task_id", task.id).order("version_no", { ascending: false });
    setFailed(!!error); setVersions(data ?? []);
  };
  const run = async (action: () => PromiseLike<{ error: unknown }>) => {
    setBusy(true);
    const { error } = await action();
    setBusy(false); setFailed(!!error);
    if (!error) { setVersions(null); done(); }
  };
  const submit = () => run(async () => {
    let path: string | null = null;
    if (file) {
      path = `${me}/${task.id}/${crypto.randomUUID()}`;
      const up = await supabase.storage.from("submissions").upload(path, file);
      if (up.error) return up;
    }
    return supabase.rpc("submit_task", { t: task.id, note, link, path, fname: file?.name ?? null });
  });
  const review = (approve: boolean) => run(() => supabase.rpc("review_task", { s: versions![0].id, approve, note, score: score ? Number(score) : null }));
  const download = async (path: string) => {
    const { data } = await supabase.storage.from("submissions").createSignedUrl(path, 60, { download: true });
    if (data) window.location.assign(data.signedUrl); else setFailed(true);
  };

  return <div>
    {mine && ["TODO", "CHANGES_REQUESTED"].includes(task.status) && <button className="btn-small" disabled={busy} onClick={() => run(() => supabase.rpc("start_task", { t: task.id }))}>{t("org.start")}</button>}
    <button className="btn-small" onClick={() => (versions ? setVersions(null) : open())}>{t("org.versions")}</button>
    {failed && <p className="error-box">{t("org.error")}</p>}
    {versions?.map((v) => <p key={v.id}>v{v.version_no}: {v.comment} {v.links}
      {v.submission_files.map((f: any) => <button key={f.id} className="btn-small" onClick={() => download(f.storage_path)}>{f.file_name}</button>)}
      {[v.feedback].flat().filter(Boolean).map((f: any) => <em key={f.id}> {t(`org.${f.decision}`)} {f.rating && `${f.rating}/5`} {f.comment}</em>)}</p>)}
    {versions && ((mine && task.status === "IN_PROGRESS") || (reviewer && task.status === "IN_REVIEW" && versions.length > 0)) && <div>
      <textarea aria-label={t("org.comment")} placeholder={t("org.comment")} value={note} onChange={(e) => setNote(e.target.value)} />
      {mine ? <>
        <input type="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
        <input type="file" accept=".pdf,.zip,.png,.jpg,.jpeg,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button className="btn-small" disabled={busy} onClick={submit}>{t("org.submit")}</button>
      </> : <>
        <input type="number" min={1} max={5} placeholder="1-5" value={score} onChange={(e) => setScore(e.target.value)} />
        <button className="btn-small" disabled={busy} onClick={() => review(true)}>{t("org.approve")}</button>
        <button className="btn-small" disabled={busy || !note.trim()} onClick={() => review(false)}>{t("org.CHANGES_REQUESTED")}</button>
      </>}
    </div>}
  </div>;
}
