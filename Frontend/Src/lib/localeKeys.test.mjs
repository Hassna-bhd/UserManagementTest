import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const localePath = (language) => new URL(`../locales/${language}.json`, import.meta.url);
const requiredOrgKeys = [
  "workspace", "cohorts", "tracks", "cohort_members", "mentorships", "projects",
  "project_members", "tasks", "notifications", "audit_logs", "add", "edit", "save",
  "cancel", "empty", "error", "saved", "progress", "overdue", "start", "versions",
  "comment", "submit", "approve", "PLANNED", "ACTIVE", "COMPLETED", "ARCHIVED",
  "ON_HOLD", "ENDED", "TODO", "IN_PROGRESS", "IN_REVIEW", "CHANGES_REQUESTED",
  "DONE", "CANCELLED", "APPROVED", "LOW", "MEDIUM", "HIGH", "URGENT", "title",
  "description", "start_date", "end_date", "name", "is_active", "cohort_id",
  "intern_id", "track_id", "mentor_id", "starts_at", "ends_at", "project_id",
  "repository_url", "demo_url", "assigned_to", "acceptance_criteria", "priority",
  "due_date", "estimated_hours", "cancel_reason", "type", "created_at", "read_at",
  "actor_id", "action", "entity_type", "entity_id",
];
const requiredDashboardKeys = [
  "adminOverview", "mentorOverview", "internOverview", "activeUsers", "mentors",
  "interns", "activeCohorts", "activeProjects", "activeTasks", "completedTasks",
  "inProgressTasks", "reviewTasks", "overdueTasks", "assignedInterns", "checkIns",
  "myProjects", "mySubmissions", "weeklyReports", "taskList", "internList",
  "viewOrganisation", "noTasks", "noInterns", "progress",
];

test("French and English cover every organisation and dashboard label", async () => {
  for (const language of ["fr", "en"]) {
    const locale = JSON.parse(await readFile(fileURLToPath(localePath(language)), "utf8"));
    for (const key of requiredOrgKeys) {
      assert.equal(typeof locale.org[key], "string", `${language}: missing org.${key}`);
      assert.notEqual(locale.org[key], `org.${key}`, `${language}: untranslated org.${key}`);
    }
    for (const key of requiredDashboardKeys) {
      assert.equal(typeof locale.dashboardMetrics[key], "string", `${language}: missing dashboardMetrics.${key}`);
    }
  }
});
