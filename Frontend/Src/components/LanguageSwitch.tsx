import { useTranslation } from "react-i18next";

export default function LanguageSwitch() {
  const { i18n } = useTranslation();
  return (
    <button type="button" className="btn" onClick={() => i18n.changeLanguage(i18n.language === "fr" ? "en" : "fr")}>
      {i18n.language === "fr" ? "EN" : "FR"}
    </button>
  );
}
