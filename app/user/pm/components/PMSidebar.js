import RoleSidebar from "../../components/RoleSidebar";

const links = [
  { href: "/",             label: "Dashboard"    },
  { href: "/students",     label: "My Students"  },
  { href: "/gradebook",    label: "Gradebook"    },
  { href: "/final_grades", label: "Final Grades" },
  { href: "/events",       label: "Events"       },
  { href: "/sprints",      label: "Sprints"      },
  { href: "/guide",        label: "PM Guide"     },
  { href: "/user/checkin", label: "Attendance", absolute: true },
];

export default function PMSidebar() {
  return (
    <RoleSidebar
      links={links}
      base="/user/pm"
      roleTitle="PM"
      ownRole="pm"
    />
  );
}
