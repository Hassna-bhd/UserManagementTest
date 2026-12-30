import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import State from "../components/State";
import { supabase } from "../lib/supabase";
import type { Profile } from "../types/profile";
import { getStatusLabel } from "../lib/statusLabels.mjs";

export default function Dashboard() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const { t, i18n } = useTranslation();
  const [since, setSince] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const load = async (): Promise<void> => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate("/login");
        return;
      }
      setSince(user.created_at);

      let { data, error } = await supabase.from("Profiles").select("*").eq("id", user.id).maybeSingle<Profile>();

      if (!data && !error) {
        ({ data, error } = await supabase
          .from("Profiles")
          .insert({
            id: user.id,
            full_name: user.user_metadata?.full_name || "",
            email: user.email,
            role: "USER",
            status: "ACTIVE",
          })
          .select()
          .single<Profile>());
      }

      if (error || !data) setError("loadError");
      else setProfile(data);
    };
    load();
  }, [navigate]);

  if (error) return <State kind="loadError" />;
  if (!profile) return <State kind="loading" />;

  const nom = profile.full_name || (profile.email ?? "").split("@")[0];

  return (
    <>
      <h1>{t("welcome", { name: nom })}</h1>
      <p className="card-subtitle">{t("overview")}</p>
      <div className="stats">
        <div className="panel"><span>{t("role")}</span><b>{t(`role_${profile.role}`)}</b></div>
        <div className="panel"><span>{t("status")}</span><b>{getStatusLabel(profile.status, i18n.resolvedLanguage ?? i18n.language)}</b></div>
        <div className="panel"><span>{t("since")}</span><b>{new Date(since).toLocaleDateString(i18n.language, { dateStyle: "medium" })}</b></div>
      </div>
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
