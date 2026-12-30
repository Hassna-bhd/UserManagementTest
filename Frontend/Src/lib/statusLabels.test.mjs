import assert from "node:assert/strict";
import test from "node:test";
import { getStatusLabel } from "./statusLabels.mjs";

test("user statuses render localized labels for uppercase and lowercase values", () => {
  const statuses = {
    PENDING: { fr: "En attente", en: "Pending" },
    ACTIVE: { fr: "Actif", en: "Active" },
    SUSPENDED: { fr: "Suspendu", en: "Suspended" },
    INACTIVE: { fr: "Inactif", en: "Inactive" },
  };

  for (const [status, translations] of Object.entries(statuses)) {
    for (const [language, expectedLabel] of Object.entries(translations)) {
      for (const value of [status, status.toLowerCase()]) {
        const label = getStatusLabel(value, language);
        assert.equal(label, expectedLabel);
        assert.notEqual(label, `st_${value}`);
      }
    }
  }
});

test("unknown statuses do not expose generated translation keys", () => {
  assert.equal(getStatusLabel("ARCHIVED", "fr"), "Statut inconnu");
  assert.equal(getStatusLabel("ARCHIVED", "en"), "Unknown status");
});
