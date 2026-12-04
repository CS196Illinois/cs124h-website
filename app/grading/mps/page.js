import { notFound } from "next/navigation";
import { getSessionUser } from "../../../lib/session";
import MpManager from "../MpManager";

export const metadata = { title: "MPs" };

// Course leads and head PMs only; /api/mps enforces the same.
export default async function MpsPage() {
  const { role } = await getSessionUser();
  if (role !== "course_lead" && role !== "head_pm") notFound();
  return <MpManager />;
}
