import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import { isStrongPassword } from "../lib/password";
import Field from "../components/Field";
import State from "../components/State";

const nameSchema = z.object({
  name: z.string().trim().min(1, "required"),
  phone: z.string().trim().regex(/^(\+?[0-9 ().-]{6,20})?$/, "badPhone"),
  language: z.enum(["fr", "en"]),
});
const passSchema = z.object({ currentPassword: z.string().min(1, "required"), password: z.string().refine(isStrongPassword, "weak"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "mismatch" });

export default function Profile() {
  const { t, i18n } = useTranslation();
  const [avatar, setAvatar] = useState({ path: "", url: "" });
  const [uploading, setUploading] = useState(false);
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<{ key: string; ok: boolean } | null>(null);
  const profile = useForm<z.infer<typeof nameSchema>>({ resolver: zodResolver(nameSchema) });
  const pass = useForm<z.infer<typeof passSchema>>({ resolver: zodResolver(passSchema) });

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setFailed(true);
      const { data, error } = await supabase.from("Profiles").select("full_name, phone, avatar_url, preferred_language").eq("id", user.id).maybeSingle();
      if (error) return setFailed(true);
      profile.reset({ name: data?.full_name ?? "", phone: data?.phone ?? "", language: data?.preferred_language === "en" ? "en" : "fr" });
      if (data?.avatar_url) {
        const signed = await supabase.storage.from("avatars").createSignedUrl(data.avatar_url, 3600);
        setAvatar({ path: data.avatar_url, url: signed.data?.signedUrl ?? "" });
      }
      setUser({ id: user.id, email: user.email ?? "" });
    };
    load();
  }, []);

  if (failed) return <State kind="loadError" />;
  if (!user) return <State kind="loading" />;

  const saveName = async ({ name, phone, language }: z.infer<typeof nameSchema>) => {
    // The profile row is created by the signup trigger; the browser only updates it.
    const query = supabase.from("Profiles").update({ full_name: name, phone: phone || null, preferred_language: language }).eq("id", user.id);
    const { data, error } = await query.select();
    if (error || data?.length !== 1) return setNotice({ key: "genericError", ok: false });
    await i18n.changeLanguage(language);
    setNotice({ key: "saved_ok", ok: true });
  };

  const saveAvatar = async (file?: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) return setNotice({ key: "badImage", ok: false });
    setUploading(true);
    const path = `${user.id}/avatar-${Date.now()}`;
    const bucket = supabase.storage.from("avatars");
    const upload = await bucket.upload(path, file, { contentType: file.type });
    const saved = upload.error ? null : await supabase.from("Profiles").update({ avatar_url: path }).eq("id", user.id).select("id");
    if (!saved || saved.error || saved.data?.length !== 1) {
      setUploading(false);
      return setNotice({ key: "genericError", ok: false });
    }
    if (avatar.path) await bucket.remove([avatar.path]);
    const signed = await bucket.createSignedUrl(path, 3600);
    setAvatar({ path, url: signed.data?.signedUrl ?? "" });
    setUploading(false);
    setNotice({ key: "saved_ok", ok: true });
  };

  const savePassword = async (v: z.infer<typeof passSchema>) => {
    const check = await supabase.auth.signInWithPassword({ email: user.email, password: v.currentPassword });
    if (check.error) return setNotice({ key: "badCurrent", ok: false });
    const { error } = await supabase.auth.updateUser({ password: v.password });
    if (error) return setNotice({ key: "genericError", ok: false });
    pass.reset();
    setNotice({ key: "saved_ok", ok: true });
  };

  const field = (form: any, key: string, label: string, type = "text") => (
    <Field label={t(label)} type={type} error={form.formState.errors[key]?.message} {...form.register(key)} />
  );

  return (
    <div className="stack">
      <h1>{t("profile")}</h1>
      <p className="card-subtitle">{user.email}</p>
      {notice && <div className={notice.ok ? "success-box" : "error-box"} role="status">{t(notice.key)}</div>}
      <div className="forms">
        <form className="panel" noValidate onSubmit={profile.handleSubmit(saveName)}>
          {avatar.url && <img src={avatar.url} alt={t("avatar")} width={96} height={96} style={{ borderRadius: "50%", objectFit: "cover", marginBottom: 12 }} />}
          <label className="label" htmlFor="avatar">{t("avatar")}</label>
          <input id="avatar" className="input" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(e) => saveAvatar(e.target.files?.[0])} />
          {field(profile, "name", "name")}
          {field(profile, "phone", "phone", "tel")}
          <label className="label" htmlFor="language">{t("language")}</label>
          <select id="language" className="input" {...profile.register("language")}>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
          <button className="btn btn-primary" disabled={profile.formState.isSubmitting}>{t("save")}</button>
        </form>
        <form className="panel" noValidate onSubmit={pass.handleSubmit(savePassword)}>
          <h3>{t("changePassword")}</h3>
          {field(pass, "currentPassword", "currentPassword", "password")}
          {field(pass, "password", "newPassword", "password")}
          {field(pass, "confirm", "confirm", "password")}
          <button className="btn btn-primary" disabled={pass.formState.isSubmitting}>{t("save")}</button>
        </form>
      </div>
    </div>
  );
}
