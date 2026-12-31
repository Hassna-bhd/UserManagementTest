import { useTranslation } from "react-i18next";
import { supabase } from "../lib/supabase";

export default function LanguageSwitch() {
  const { i18n } = useTranslation();
  const toggle = async () => {
    const next = i18n.language === "fr" ? "en" : "fr";
    await i18n.changeLanguage(next);
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.from("Profiles").update({ preferred_language: next }).eq("id", data.session.user.id);
  };
  return <button type="button" className="btn" onClick={toggle}>{i18n.language === "fr" ? "EN" : "FR"}</button>;
}
