
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTranslation } from "react-i18next";
import Field from "../components/Field";
import { supabase } from "../lib/supabase";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

const schema = z.object({
  email: z.string().trim().min(1, "required").email("badEmail"),
  password: z.string().min(1, "required"),
});

type Values = z.infer<typeof schema>;

export default function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
  });

  const submit = async (values: Values) => {
    setError("");

    const { data, error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) return setError("badLogin");

    const { data: profile, error: profileError } = await supabase
      .from("Profiles")
      .select("status, role")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileError || profile?.status === "SUSPENDED") {
      await supabase.auth.signOut();
      return setError(profileError ? "genericError" : "suspended");
    }

    navigate(profile?.role === "ADMIN" ? "/admin" : "/dashboard");
  };

  return (
    <div className="auth">

      {/* BLUE SECTION */}
      <div className="auth-brand">

        {/* Floating particles only in blue section */}
        <div className="login-particles" aria-hidden="true">
          {Array.from({ length: 22 }).map((_, i) => (
            <span
              key={i}
              className="login-particle"
              style={{
                left: `${(i * 37 + 11) % 100}%`,
                top: `${(i * 53 + 7) % 100}%`,
                animationDelay: `${-(i % 8) * 0.8}s`,
                animationDuration: `${6 + (i % 5)}s`,
              }}
            />
          ))}
        </div>

        {/* Keep your existing blue section content here */}

      </div>

      {/* WHITE SECTION */}
      <div className="page-center">
        <div className="card">
          <h1>{t("login")}</h1>

          <form onSubmit={handleSubmit(submit)} noValidate>
            <Field
              label={t("email")}
              type="email"
              autoComplete="email"
              error={errors.email?.message}
              {...register("email")}
            />

            <Field
              label={t("password")}
              type="password"
              autoComplete="current-password"
              error={errors.password?.message}
              {...register("password")}
            />

            {error && (
              <div className="error-box" role="alert">
                {t(error)}
              </div>
            )}

            <button className="btn btn-primary" disabled={isSubmitting}>
              {t(isSubmitting ? "loading" : "signin")}
            </button>
          </form>

          <p className="text-center mt-15">
            <Link className="link" to="/forgot-password">
              {t("forgot")}
            </Link>
          </p>

          <p className="text-center mt-15">
            {t("noAccount")}{" "}
            <Link className="link" to="/register">
              {t("signup")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
