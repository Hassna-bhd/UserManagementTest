import assert from "node:assert/strict";
import test from "node:test";
import { getRoleLabel } from "./roleLabels.mjs";

test("known roles render translated labels, never their technical keys", () => {
  const labels = {
    fr: {
      ADMIN: "Administrateur",
      MENTOR: "Mentor",
      INTERN: "Stagiaire",
    },
    en: {
      ADMIN: "Administrator",
      MENTOR: "Mentor",
      INTERN: "Intern",
    },
  };

  for (const [language, roles] of Object.entries(labels)) {
    for (const [role, expectedLabel] of Object.entries(roles)) {
      const actualLabel = getRoleLabel(role, language);
      assert.equal(actualLabel, expectedLabel);
      assert.notEqual(actualLabel, `role_${role}`);
    }
  }
});
