import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import Field from "../components/Field";
import { supabase } from "../lib/supabase";
import { useState } from "react";
import { Link } from "react-router-dom";
import { isStrongPassword } from "../lib/password";

const schema = z.object({
  name: z.string().trim().min(1, "required"),
  email: z.string().trim().min(1, "required").email("badEmail"),
  password: z.string().refine(isStrongPassword, "weak"),
  confirm: z.string(),
  accept: z.boolean().refine(Boolean, "mustAccept"),
}).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "mismatch" });
type Values = z.infer<typeof schema>;

export default function Register() {
  const { t } = useTranslation();
  const [message, setMessage] = useState({ key: "", ok: false });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema) });

  const submit = async (v: Values) => {
    setMessage({ key: "", ok: false });
    const { data, error } = await supabase.auth.signUp({ email: v.email, password: v.password, options: { data: { full_name: v.name } } });
    if (error) return setMessage({ key: "genericError", ok: false });
    setMessage({ key: data.session ? "created" : "confirmMail", ok: true });
  };

  return (
    <div className="page-center"><div className="card">
      <h1>{t("createAccount")}</h1>
      {message.key && <div className={message.ok ? "success-box" : "error-box"} role="status">{t(message.key)}</div>}
      <form onSubmit={handleSubmit(submit)} noValidate>
        <Field label={t("name")} type="text" autoComplete="name" error={errors.name?.message} {...register("name")} />
        <Field label={t("email")} type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Field label={t("password")} type="password" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
        <Field label={t("confirm")} type="password" autoComplete="new-password" error={errors.confirm?.message} {...register("confirm")} />
        <p><label><input type="checkbox" {...register("accept")} /> {t("accept")}</label></p>
        {errors.accept && <p className="error-box">{t("mustAccept")}</p>}
        <p className="mt-15"><button className="btn btn-primary" disabled={isSubmitting}>{t(isSubmitting ? "loading" : "signup")}</button></p>
      </form>
      <p className="text-center mt-15">{t("haveAccount")} <Link className="link" to="/login">{t("signin")}</Link></p>
    </div></div>
  );
}
