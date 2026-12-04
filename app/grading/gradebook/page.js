import { getSessionUser } from "../../../lib/session";
import GradebookAll from "../../../components/staff/GradebookAll";
import GradebookGroup from "../../../components/staff/GradebookGroup";

export const metadata = { title: "Gradebook" };

export default async function GradebookPage() {
  const { role } = await getSessionUser();
  return role === "pm" ? <GradebookGroup /> : <GradebookAll />;
}
