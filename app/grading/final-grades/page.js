import { getSessionUser } from "../../../lib/session";
import FinalGrades from "../../../components/staff/FinalGrades";

export const metadata = { title: "Final grades" };

// PMs grade their own group; head PMs and course leads see everyone
// (enforced by /api/final-grades).
export default async function FinalGradesPage() {
  const { role } = await getSessionUser();
  return <FinalGrades scope={role === "pm" ? "group" : "all"} />;
}
