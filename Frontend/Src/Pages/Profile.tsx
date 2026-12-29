import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import { isStrongPassword } from "../lib/password";
import Field from "../components/Field";
import State from "../components/State";

const nameSchema = z.object({ name: z.string().trim().min(1, "required") });
const passSchema = z.object({ currentPassword: z.string().min(1, "required"), password: z.string().refine(isStrongPassword, "weak"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "mismatch" });

export default function Profile() {
  const { t } = useTranslation();
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [exists, setExists] = useState(true);
  const [notice, setNotice] = useState<{ key: string; ok: boolean } | null>(null);
  const profile = useForm<z.infer<typeof nameSchema>>({ resolver: zodResolver(nameSchema) });
  const pass = useForm<z.infer<typeof passSchema>>({ resolver: zodResolver(passSchema) });

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return setFailed(true);
      const { data, error } = await supabase.from("Profiles").select("full_name").eq("id", user.id).maybeSingle();
      if (error) return setFailed(true);
      setExists(!!data);
      profile.reset({ name: data?.full_name ?? "" });
      setUser({ id: user.id, email: user.email ?? "" });
    };
    load();
  }, []);

  if (failed) return <State kind="loadError" />;
  if (!user) return <State kind="loading" />;

  const saveName = async ({ name }: z.infer<typeof nameSchema>) => {
    const query = exists
      ? supabase.from("Profiles").update({ full_name: name }).eq("id", user.id)
      : supabase.from("Profiles").insert({ id: user.id, full_name: name, email: user.email, role: "USER", status: "ACTIVE" });
    const { data, error } = await query.select();
    if (error || data?.length !== 1) return setNotice({ key: "genericError", ok: false });
    setExists(true);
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
          {field(profile, "name", "name")}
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
