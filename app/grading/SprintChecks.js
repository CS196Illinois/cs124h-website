"use client";

import SprintsManager from "../../components/SprintsManager";
import UnderstandingCheckPanel from "../../components/UnderstandingCheckPanel";

/** Sprints and their understanding checks (client: the panels render per sprint). */
export default function SprintChecks({ role }) {
  const allGroups = role === "course_lead" || role === "head_pm";
  return (
    <SprintsManager
      canManage={allGroups}
      canManageQuestions={allGroups || role === "pm"}
      canManageQuestionBank={role === "course_lead"}
      renderExtra={(sprint) => <UnderstandingCheckPanel sprint={sprint} scope={allGroups ? "all-groups" : "my-group"} />}
    />
  );
}
