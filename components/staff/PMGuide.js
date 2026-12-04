import guide from "./Guide.module.css";

function Screenshot({ src, alt, width, height }) {
  return (
    <figure className={guide.figure}>
      <img src={src} alt={alt} width={width} height={height} loading="lazy" />
    </figure>
  );
}

export default function PMGuide() {
  return (
    <div className={guide.page}>
      <div className={guide.content}>
        <header className={guide.header}>
          <h2>PM guide</h2>
          <p>What to do each week, and where to do it.</p>
        </header>

        <div className={guide.panel}>
          <p className={guide.note}>
            <strong>Your scope:</strong> You manage your assigned group. Ask a Course Lead to fix missing students, group assignments, or permissions; don’t create duplicate accounts.
          </p>

          <section className={guide.section}>
            <h2>1. Before the meeting</h2>
            <p>Open <strong>My group</strong> in the top bar and check that your roster is right. Under <strong>Grading</strong>, on <strong>Sprint checks</strong>, pick the current sprint and use <strong>Edit questions</strong> to add questions for your group. The course’s shared questions are always included.</p>
          </section>

          <section className={guide.section}>
            <h2>2. Run the understanding check</h2>
            <p>Under <strong>Grading</strong>, click <strong>Open Understanding Check</strong> when the meeting starts. Students answer on their own Assignments page. Click <strong>Close Understanding Check</strong> when everyone is done.</p>
            <p>Each submission shows <strong>Ready to grade</strong>. Click <strong>Grade</strong> to enter a score (0 up to the maximum) and optional feedback. Students see both on their Assignments page.</p>
            <Screenshot src="/guide/pm-understanding-check.png" alt="Understanding Check panel with the check open, one graded and one ready-to-grade submission" width={1036} height={508} />
          </section>

          <section className={guide.section}>
            <h2>3. Take attendance</h2>
            <p>On the <strong>Schedule</strong>, click <strong>Add event</strong> (or click a day), set the time, and choose who it’s for. Weekly meetings can repeat. Then, on <strong>Events</strong> in the top bar, only that audience can check in: click <strong>Open check-in</strong> and show the code; use the magnifier to enlarge it or show a QR code. The code changes every 30 seconds.</p>
            <p>Use <strong>Attendees</strong> to see who checked in, add someone who was there but couldn’t check in, or remove a mistake. Click <strong>Close check-in</strong> afterward; it also closes on its own an hour after the event ends.</p>
            <Screenshot src="/guide/pm-events.png" alt="Events table with check-in open and the rotating six-digit code" width={1036} height={245} />
          </section>

          <section className={guide.section}>
            <h2>4. Track progress</h2>
            <p>In <strong>My group</strong>, choose the sprint and click a student’s <strong>Pending</strong> button to mark their sprint <strong>Done</strong> (click again to undo). <strong>Export CSV</strong> downloads the list. The <strong>Gradebook</strong> under Grading shows each student’s check scores and feedback over time.</p>
            <Screenshot src="/guide/pm-students.png" alt="My group roster with one student marked Done for Sprint 4" width={1036} height={361} />
          </section>

          <section className={guide.section}>
            <h2>5. End of the semester: final grades</h2>
            <p>Once the last sprint ends, open <strong>Grading</strong> and then <strong>Final grades</strong>. Click <strong>S</strong> or <strong>U</strong> for each student in your group; each click saves. A U also needs the student’s percent grade, under 70. Click the selected grade again to clear it. Your home page shows how many are left.</p>
            <Screenshot src="/guide/pm-final-grades.png" alt="Final grades table with one S, one U at 58%, and two students not graded yet" width={994} height={283} />
          </section>

          <section className={guide.section}>
            <h2>Write a walkthrough</h2>
            <p>When your group needs to learn something, like setting up Supabase or calling an API, write it up once for everyone. On <strong>Resources</strong>, click <strong>Write a walkthrough</strong>. It starts with an outline; add steps, code blocks, and a YouTube video if you have one, and check it under <strong>Preview</strong>.</p>
            <p>Your group can open the draft link right away. Click <strong>Submit for review</strong> when it’s ready, and a course lead or head PM publishes it on Resources for everyone, or sends it back with a note.</p>
          </section>

          <section className={guide.section}>
            <h2>Good to know</h2>
            <ul>
              <li>Future sprints stay hidden until their start date.</li>
              <li>Students can only answer while your group’s check is open.</li>
              <li>Everything you see and grade is limited to your own group.</li>
            </ul>
          </section>

          <section className={guide.section}>
            <h2>Something wrong?</h2>
            <p>Read the alert, refresh, and try once more. If it still fails, send a Course Lead the page, the student or record involved, the time, and the exact error. You can also use <strong>Support</strong> in the top bar.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
