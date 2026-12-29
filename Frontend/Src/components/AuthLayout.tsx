import LanguageSwitch from "./LanguageSwitch";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";

export default function AuthLayout() {
  const { t } = useTranslation();
  return (
    <div className="auth">
      <aside className="auth-brand">
        <div className="brand">Wonderful &amp; Co</div>
        <p>{t("tagline")}</p>
        <div><LanguageSwitch /></div>
      </aside>
      <main><Outlet /></main>
    </div>
  );
}
