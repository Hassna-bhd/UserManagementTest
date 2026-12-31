import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const localePath = (language) => new URL(`../locales/${language}.json`, import.meta.url);
const sourceRoot = fileURLToPath(new URL("../", import.meta.url));
const requiredOrgKeys = [
  "workspace", "cohorts", "tracks", "cohort_members", "mentorships", "projects",
  "project_members", "tasks", "notifications", "audit_logs", "add", "edit", "save",
  "cancel", "empty", "error", "saved", "progress", "overdue", "start", "versions",
  "comment", "submit", "approve", "PLANNED", "ACTIVE", "COMPLETED", "ARCHIVED",
  "ON_HOLD", "ENDED", "TODO", "IN_PROGRESS", "IN_REVIEW", "CHANGES_REQUESTED",
  "DONE", "CANCELLED", "APPROVED", "NEW_TASK", "NEW_SUBMISSION", "INSERT", "UPDATE",
  "LOW", "MEDIUM", "HIGH", "URGENT", "title",
  "description", "start_date", "end_date", "name", "is_active", "cohort_id",
  "intern_id", "track_id", "mentor_id", "starts_at", "ends_at", "project_id",
  "repository_url", "demo_url", "assigned_to", "acceptance_criteria", "priority",
  "due_date", "estimated_hours", "cancel_reason", "type", "created_at", "read_at",
  "actor_id", "action", "entity_type", "entity_id",
  "invalidDateRange", "exportCsv", "details", "members", "noMembers", "noAssignments",
  "closeDetails", "search", "filterStatus", "filterPriority", "allPriorities", "tableView",
  "kanbanView", "pagination", "markRead", "statusHistory", "created", "noStatusChanges",
  "noProjects", "projectTasks", "noTasks", "personUnavailable", "actorUnavailable", "resourceUnavailable",
  "changedFields", "otherFields", "statusTransition", "roleTransition", "otherStatus", "otherRole",
  "submissionRequired", "invalidLink", "fileTooLarge", "selectFile",
];
const requiredDashboardKeys = [
  "adminOverview", "mentorOverview", "internOverview", "activeUsers", "mentors",
  "interns", "activeCohorts", "activeProjects", "activeTasks", "completedTasks",
  "inProgressTasks", "reviewTasks", "overdueTasks", "assignedInterns", "checkIns",
  "myProjects", "mySubmissions", "weeklyReports", "taskList", "internList",
  "viewOrganisation", "noTasks", "noInterns", "progress",
];
const requiredTrackingKeys = [
  "title", "description", "checkins", "reports", "newCheckIn", "editCheckIn", "intern",
  "mentor", "selectIntern", "selectMentor", "meetingDate", "duration", "summary", "blockers",
  "nextActions", "noCheckIns", "generateReport", "weekStart", "weekStartMonday", "snapshotNote",
  "period", "totalTasks", "doneTasks", "inProgressTasks", "inReviewTasks", "overdueTasks",
  "progress", "generatedAt", "noReports", "exportCsv", "saved", "saveError", "reportSaved",
  "assignedMentor", "personUnavailable", "progressReport", "reportBy", "target", "selectTarget",
  "dueFrom", "dueTo", "dueDateFilter", "runReport", "noProgressReport", "invalidDateRange",
  "selectReportTarget", "myProjects", "mySubmissions", "weeklyReports",
];
const requiredReportDimensions = ["organization", "cohort", "project", "mentor", "intern"];
const requiredInternKeys = [
  "title", "adminDescription", "mentorDescription", "empty", "viewDetails", "personUnavailable",
  "backToList", "assignments", "noAssignments", "you",
];
const requiredNavKeys = [
  "cohorts", "tracks", "assignments", "projects", "tasks", "myProject", "myTasks",
  "submissions", "reviews", "audit",
];

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path);
    return Promise.resolve(/\.(ts|tsx|mjs)$/.test(entry.name) ? [path] : []);
  }));
  return nested.flat();
}

function getNestedValue(object, key) {
  return key.split(".").reduce((value, part) => value?.[part], object);
}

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
    for (const key of requiredTrackingKeys) {
      assert.equal(typeof locale.tracking[key], "string", `${language}: missing tracking.${key}`);
    }
    for (const key of requiredReportDimensions) {
      assert.equal(typeof locale.tracking.dimension[key], "string", `${language}: missing tracking.dimension.${key}`);
    }
    for (const key of requiredInternKeys) {
      assert.equal(typeof locale.interns[key], "string", `${language}: missing interns.${key}`);
    }
    for (const key of requiredNavKeys) {
      assert.equal(typeof locale.navItems[key], "string", `${language}: missing navItems.${key}`);
    }
  }
});

test("all literal frontend translation keys resolve in both languages", async () => {
  const files = await sourceFiles(sourceRoot);
  const keys = new Set();
  for (const path of files) {
    const source = await readFile(path, "utf8");
    for (const match of source.matchAll(/\bt\(\s*["']([^"']+)["']/g)) keys.add(match[1]);
  }
  for (const language of ["fr", "en"]) {
    const locale = JSON.parse(await readFile(fileURLToPath(localePath(language)), "utf8"));
    for (const key of keys) {
      assert.equal(typeof getNestedValue(locale, key), "string", `${language}: missing translation key ${key}`);
    }
  }
});
