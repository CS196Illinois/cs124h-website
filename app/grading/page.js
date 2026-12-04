import { getSessionUser } from "../../lib/session";
import SprintChecks from "./SprintChecks";
import styles from "./Grading.module.css";

export const metadata = { title: "Sprint checks" };

export default async function SprintChecksPage() {
  const { role } = await getSessionUser();
  return (
    <section id="manage-sprints" className={styles.tool} aria-label="Sprint checks">
      <p className={styles.toolLede}>
        {role === "course_lead"
          ? "Create and edit sprints, their goals, and understanding check questions. Open and grade checks for any group."
          : role === "head_pm"
            ? "Edit sprints and grade any group's understanding checks."
            : "Open your group's understanding check during your weekly meeting, then grade it. You can add your own questions."}
      </p>
      <SprintChecks role={role} />
    </section>
  );
}
