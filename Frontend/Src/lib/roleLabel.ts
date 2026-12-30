import i18n from "./i18n";
import { getRoleLabel } from "./roleLabels.mjs";

export function roleLabel(role: string | null | undefined): string {
  return getRoleLabel(role, i18n.resolvedLanguage ?? i18n.language);
}
