const labels = {
  USER: { en: "User", fr: "Utilisateur" },
  ADMIN: { en: "Administrator", fr: "Administrateur" },
  MENTOR: { en: "Mentor", fr: "Mentor" },
  INTERN: { en: "Intern", fr: "Stagiaire" },
};

export function getRoleLabel(role, language) {
  const locale = language?.toLowerCase().startsWith("fr") ? "fr" : "en";
  return labels[role]?.[locale] ?? (locale === "fr" ? "Rôle inconnu" : "Unknown role");
}
