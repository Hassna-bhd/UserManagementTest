import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";
import type { Profile } from "../types/profile";

interface ProtectedRouteProps {
  children: ReactNode;
  needAdmin?: boolean;
}

export default function ProtectedRoute({ children, needAdmin = false }: ProtectedRouteProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState<boolean>(true);
  const [allowed, setAllowed] = useState<boolean>(false);
  const [suspended, setSuspended] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);
  const [signedIn, setSignedIn] = useState<boolean>(false);
  useEffect(() => {
    const check = async (): Promise<void> => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setSignedIn(true);
      const { data: profile, error } = await supabase
        .from("Profiles")
        .select("role, status")
        .eq("id", user.id)
        .maybeSingle<Pick<Profile, "role" | "status">>();

      // Si le statut ne peut pas être vérifié, on refuse l'accès.
      if (error) {
        setFailed(true);
        setLoading(false);
        return;
      }

      if (profile?.status === "SUSPENDED") {
        await supabase.auth.signOut();
        setSuspended(true);
        setLoading(false);
        return;
      }

      if (!needAdmin) {
        setAllowed(true);
        setLoading(false);
        return;
      }
      if (profile?.role === "ADMIN") {
        setAllowed(true);
      }
      setLoading(false);
    };
    check();
  }, [needAdmin]);
  if (loading) return <p className="text-center mt-15">{t("loading")}</p>;
  if (failed) {
    return <p className="text-center mt-15">{t("loadError")}</p>;
  }
  if (suspended) {
    return (
      <div className="page-center">
        <div className="card">
          <h1>{t("suspendedTitle")}</h1>
          <p className="card-subtitle">
            {t("suspended")}
          </p>
          <Link className="link" to="/login">{t("back")}</Link>
        </div>
      </div>
    );
  }
  if (!allowed && needAdmin && signedIn) {
    return (
      <div className="page-center">
        <div className="card">
          <h1>{t("forbidden")}</h1>
          <Link className="link" to="/dashboard">{t("dashboard")}</Link>
        </div>
      </div>
    );
  }
  if (!allowed) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
