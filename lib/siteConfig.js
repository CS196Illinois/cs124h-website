/**
 * Course-wide facts and links, in one place. Nothing here changes each
 * semester: the current term, its first day of classes, and when Register
 * shows are worked out from the date (lib/term.js).
 */
export const SITE = {
  courseName: "CS 124 Honors",
  shortName: "CS 124H",
  tagline: "Illinois' premier freshman honors class, run by students, for students.",
  motto: "You get what you put in.",
  // Course time zone: dates and deadlines are shown in Chicago time.
  timeZone: "America/Chicago",
  // Course Explorer lists section 124 and its CRN for the current term.
  courseExplorer: { subject: "CS", number: "199" },
  links: {
    syllabus: "https://docs.google.com/document/d/1Ntqjf5bQSoQJixR7SjGQp51i3ACZR5M7C1evNctvolM/edit?tab=t.0#heading=h.4jjz7jor04lz",
    discord: "https://discord.gg/HBZ2thqde",
    enrollmentForm: "https://forms.gle/mqTVoWHZyCsHbCT58",
    googleAppsSetup: "https://answers.uillinois.edu/illinois/page.php?id=47599",
    calendar: "https://calendar.google.com/calendar/embed?src=cs124honors%40gmail.com&ctz=America%2FChicago",
    resourceVault: "https://typhoon-lifter-1e1.notion.site/CS124H-Resource-Vault-1adbec204dee8026a3ccd51e7e260f04",
    overviewVideo: "https://www.youtube.com/embed/QcWdjkM-utQ",
  },
};

/**
 * Main navigation, in display order. `core` items stay in the top bar at
 * every width; the rest move into the menu on smaller screens. `short` is
 * the label used on the narrowest phones.
 */
export const NAV_ITEMS = [
  { href: "/", label: "Home", core: true },
  { href: "/schedule", label: "Schedule", core: true },
  { href: "/assignments", label: "Assignments", core: true },
  { href: "/resources", label: "Resources" },
  { href: "/course_staff", label: "Staff" },
  { href: "/hall_of_fame", label: "Hall of Fame" },
  { href: "/course_info", label: "Course Info", short: "Info", core: true },
];

/** Display names for the signed-in roles. */
export const ROLE_NAMES = {
  course_lead: "Course Lead",
  head_pm: "Head PM",
  lead_web_dev: "Lead Web Developer",
  pm: "PM",
  student: "Student",
};

/**
 * Extra top-bar tabs for each signed-in role, after the public pages. Events are run
 * from the Schedule and sprints and grades from Assignments, so this stays
 * short. Access is enforced by middleware.js and the APIs, not by this list.
 */
const CHECK_IN = { href: "/checkin", label: "Check in" };
const EVENTS = { href: "/events", label: "Events" };
const GRADING = { href: "/grading", label: "Grading" };
export const ROLE_TOOLS = {
  student: [CHECK_IN],
  pm: [CHECK_IN, { href: "/my-group", label: "My group" }, EVENTS, GRADING],
  head_pm: [CHECK_IN, { href: "/people", label: "People" }, EVENTS, GRADING],
  course_lead: [CHECK_IN, { href: "/people", label: "People" }, EVENTS, GRADING],
  lead_web_dev: [CHECK_IN, EVENTS, { href: "/support/tickets", label: "Support tickets" }],
};
