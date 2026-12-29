import { useTranslation } from "react-i18next";

export default function State({ kind }: { kind: "loading" | "empty" | "loadError" }) {
  const { t } = useTranslation();
  return <p className={kind === "loadError" ? "error-box" : "panel text-center"} role="status">{t(kind)}</p>;
}
