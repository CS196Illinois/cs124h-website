import RoleSidebar from "../../components/RoleSidebar";

const links = [
  { href: "/",             label: "Dashboard"    },
  { href: "/people",       label: "People"       },
  { href: "/gradebook",    label: "Gradebook"    },
  { href: "/final_grades", label: "Final Grades" },
  { href: "/events",       label: "Events"       },
  { href: "/sprints",      label: "Sprints"      },
  { href: "/user/checkin", label: "Attendance", absolute: true },
];

export default function HeadSidebar() {
  return (
    <RoleSidebar
      links={links}
      base="/user/head_pm"
      roleTitle="Head PM"
      ownRole="head_pm"
    />
  );
}
