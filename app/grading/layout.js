import { getSessionUser } from "../../lib/session";
import GradingTabs from "./GradingTabs";

export const metadata = { title: "Grading" };

/** Which Grading sub-pages a role sees. MPs are course-wide, so leads only. */
function gradingTabs(role) {
  const allGroups = role === "course_lead" || role === "head_pm";
  return [
    { href: "/grading", label: "Sprint checks" },
    { href: "/grading/gradebook", label: "Gradebook" },
    { href: "/grading/final-grades", label: "Final grades" },
    ...(allGroups ? [{ href: "/grading/mps", label: "MPs" }] : []),
  ];
}

// PMs, head PMs and course leads (middleware.js). PMs work with their own
// group; head PMs and course leads with every group. The APIs enforce this.
export default async function GradingLayout({ children }) {
  const { role } = await getSessionUser();
  return (
    <main className="page">
      <header className="pageHeading">
        <h1>Grading</h1>
        <p>{role === "pm" ? "Your group's understanding checks, sprint grades, and final grades." : "Understanding checks, sprint grades, final grades, and MPs for every group."}</p>
      </header>
      <GradingTabs tabs={gradingTabs(role)} />
      {children}
    </main>
  );
}
