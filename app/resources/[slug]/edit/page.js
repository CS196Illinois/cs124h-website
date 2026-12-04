import { notFound } from "next/navigation";
import WalkthroughEditor from "../../WalkthroughEditor";
import { getViewer } from "../../../../lib/courseData";
import { loadWalkthroughBySlug } from "../../../../lib/walkthroughStore";
import { canEditWalkthrough, WALKTHROUGH_REVIEW_ROLES } from "../../../../lib/walkthroughs";

export const metadata = { title: "Edit walkthrough" };
export const dynamic = "force-dynamic";

export default async function EditWalkthroughPage({ params }) {
  const [w, viewer] = await Promise.all([loadWalkthroughBySlug((await params).slug), getViewer()]);
  if (!w || !canEditWalkthrough(w, viewer)) notFound();
  return (
    <main className="page">
      <header className="pageHeading">
        <h1>Edit walkthrough</h1>
        <p>{w.title}</p>
      </header>
      <WalkthroughEditor initial={w} reviewer={WALKTHROUGH_REVIEW_ROLES.includes(viewer.role)} />
    </main>
  );
}
