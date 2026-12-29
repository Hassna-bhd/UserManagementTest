import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import Field from "../components/Field";
import { isStrongPassword } from "../lib/password";
import { useEffect, useState } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { Link, useNavigate } from "react-router-dom";

const schema = z.object({ password: z.string().refine(isStrongPassword, "weak"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "mismatch" });
type Values = z.infer<typeof schema>;

export default function ResetPassword({ invite = false }: { invite?: boolean }) {
  const [checked, setChecked] = useState(false);
  const { t } = useTranslation();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema) });
  const [ready, setReady] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [done, setDone] = useState<boolean>(false);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (data.session) setReady(true);
      setChecked(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const submit = async (v: Values) => {
    setError("");
    const { error } = await supabase.auth.updateUser({ password: v.password });
    if (error) return setError("genericError");
    await supabase.auth.signOut();
    setDone(true);
    setTimeout(() => navigate("/login"), 2000);
  };

  if (!checked) return <p className="text-center">{t("loading")}</p>;

  return (
    <div className="page-center"><div className="card">
      <h1>{t(done ? "saved" : ready ? (invite ? "acceptInvite" : "newPassword") : "invalidLink")}</h1>
      {!done && !ready && (invite ? <p>{t("askAdmin")}</p> : <Link className="link" to="/forgot-password">{t("newLink")}</Link>)}
      {!done && ready && (
        <form onSubmit={handleSubmit(submit)} noValidate>
          <Field label={t("newPassword")} type="password" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
          <Field label={t("confirm")} type="password" autoComplete="new-password" error={errors.confirm?.message} {...register("confirm")} />
          {error && <div className="error-box" role="alert">{t(error)}</div>}
          <button className="btn btn-primary" disabled={isSubmitting}>{t(isSubmitting ? "loading" : "save")}</button>
        </form>
      )}
    </div></div>
  );
}
