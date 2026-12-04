import { notFound } from "next/navigation";
import WalkthroughEditor from "../WalkthroughEditor";
import { getViewer } from "../../../lib/courseData";
import { WALKTHROUGH_AUTHOR_ROLES, WALKTHROUGH_REVIEW_ROLES } from "../../../lib/walkthroughs";

export const metadata = { title: "Write a walkthrough" };
export const dynamic = "force-dynamic";

export default async function WriteWalkthroughPage() {
  const viewer = await getViewer();
  if (!WALKTHROUGH_AUTHOR_ROLES.includes(viewer?.role)) notFound();
  return (
    <main className="page">
      <header className="pageHeading">
        <h1>Write a walkthrough</h1>
        <p>A step-by-step guide that helps with your group&apos;s project. Once published, anyone can read it on Resources.</p>
      </header>
      <WalkthroughEditor initial={null} reviewer={WALKTHROUGH_REVIEW_ROLES.includes(viewer.role)} />
    </main>
  );
}
