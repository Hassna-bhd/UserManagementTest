import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import Field from "../components/Field";
import { supabase } from "../lib/supabase";
import { useState } from "react";
import { Link } from "react-router-dom";

const schema = z.object({ email: z.string().trim().min(1, "required").email("badEmail") });
type Values = z.infer<typeof schema>;

export default function ForgotPassword() {
  const { t } = useTranslation();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema) });

  const submit = async (v: Values) => {
    setError("");
    const { error } = await supabase.auth.resetPasswordForEmail(v.email, { redirectTo: window.location.origin + "/reset-password" });
    if (error) setError("genericError");
    else setSent(true);
  };

  return (
    <div className="page-center"><div className="card">
      <h1>{t(sent ? "checkMail" : "forgot")}</h1>
      {sent ? <p className="success-box">{t("resetSent")}</p> : (
        <form onSubmit={handleSubmit(submit)} noValidate>
          <Field label={t("email")} type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
          {error && <div className="error-box" role="alert">{t(error)}</div>}
          <button className="btn btn-primary" disabled={isSubmitting}>{t(isSubmitting ? "loading" : "send")}</button>
        </form>
      )}
      <p className="text-center mt-15"><Link className="link" to="/login">{t("back")}</Link></p>
    </div></div>
  );
}
