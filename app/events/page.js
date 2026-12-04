import EventsPanel from "../../components/staff/EventsPanel";

export const metadata = { title: "Events" };

// Staff only (middleware.js). Course leads see every event; others see the
// events they created, host, or are in the audience for (enforced by the API).
export default function EventsPage() {
  return (
    <main className="page">
      <header className="pageHeading">
        <h1>Events</h1>
        <p>Add events, open check-in and show the code, see who attended, and change an event&apos;s audience or hosts.</p>
      </header>
      <section data-tour="manage-events">
        <EventsPanel />
      </section>
    </main>
  );
}
