const labels = {
  PENDING: { en: "Pending", fr: "En attente" },
  ACTIVE: { en: "Active", fr: "Actif" },
  SUSPENDED: { en: "Suspended", fr: "Suspendu" },
  INACTIVE: { en: "Inactive", fr: "Inactif" },
};

export function getStatusLabel(status, language) {
  const locale = language?.toLowerCase().startsWith("fr") ? "fr" : "en";
  const normalizedStatus = typeof status === "string" ? status.trim().toUpperCase() : "";
  return labels[normalizedStatus]?.[locale] ??
    (locale === "fr" ? "Statut inconnu" : "Unknown status");
}
