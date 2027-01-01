import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import LanguageSwitch from "./LanguageSwitch";
import { supabase } from "../lib/supabase";
import { roleLabel } from "../lib/roleLabel";

const TITLES: Record<string, string> = { "/organisation": "org.workspace",
  "/dashboard": "dashboard",
  "/profile": "profile",
  "/admin": "users",
  "/tracking": "tracking.title",
  "/interns": "interns.title",
  "/cohorts": "navItems.cohorts",
  "/tracks": "navItems.tracks",
  "/assignments": "navItems.assignments",
  "/projects": "navItems.projects",
  "/tasks": "navItems.tasks",
  "/my-project": "navItems.myProject",
  "/my-tasks": "navItems.myTasks",
  "/my-submissions": "navItems.submissions",
  "/reviews": "navItems.reviews",
  "/audit": "navItems.audit",
  "/cohort-members": "org.cohort_members",
  "/project-members": "org.project_members",
  "/notifications": "org.notifications",
};

export default function AppShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email ?? "");
      const { data } = await supabase.from("Profiles").select("role, preferred_language").eq("id", user.id).maybeSingle();
      if (data?.preferred_language) await i18n.changeLanguage(data.preferred_language);
      setRole(data?.role ?? "USER");
    };
    load();
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  // Drawer: close with Escape and stop the page behind from scrolling.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  const logout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  const links = role === "ADMIN"
    ? ["/dashboard", "/admin", "/cohorts", "/cohort-members", "/tracks", "/assignments", "/projects", "/project-members", "/tasks", "/tracking", "/notifications", "/audit", "/profile"]
    : role === "MENTOR"
      ? ["/dashboard", "/interns", "/projects", "/tasks", "/reviews", "/tracking", "/notifications", "/profile"]
      : role === "INTERN"
        ? ["/dashboard", "/my-project", "/my-tasks", "/my-submissions", "/tracking", "/notifications", "/profile"]
        : ["/dashboard", "/profile", "/organisation"];
  const titleKey = pathname.startsWith("/interns/") ? "interns.title" : TITLES[pathname] ?? "notFound";

  return (
    <div className="shell">
      <nav id="menu" className={open ? "side open" : "side"} aria-label={t("nav")}>
        <div className="brand">Wonderful &amp; Co</div>
        {links.map((to) => <NavLink key={to} to={to} onClick={() => setOpen(false)}>{t(TITLES[to])}</NavLink>)}
        <div className="spacer" />
        <div className="who"><b>{email}</b><br />{role && roleLabel(role)}</div>
        <button className="nav" onClick={logout}>{t("logout")}</button>
      </nav>
      {open && <button className="scrim" aria-label={t("close")} onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="top">
          <button className="btn menu-btn" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(true)}>{t("menu")}</button>
          <span>{t(titleKey)}</span>
          <LanguageSwitch />
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
