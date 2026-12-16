import {
  Banknote,
  Boxes,
  CalendarDays,
  Receipt,
  ClipboardCheck,
  FileText,
  GitBranch,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Network,
  Settings,
  ScrollText,
  Timer,
  UserCircle,
  UserSearch,
  Users,
  WalletCards,
  ShieldCheck,
  type LucideIcon
} from "lucide-react";

export interface NavigationItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: string[];
}

export interface NavigationGroup {
  title: string;
  items: NavigationItem[];
}

const ALL = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"];
const STAFF = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER"];
const ADMINS = ["SUPER_ADMIN", "HR_ADMIN"];

export const navigationGroups: NavigationGroup[] = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard, roles: STAFF },
      { label: "My Space", path: "/me", icon: UserCircle, roles: ["EMPLOYEE"] }
    ]
  },
  {
    title: "People",
    items: [
      { label: "Employees", path: "/employees", icon: Users, roles: STAFF },
      { label: "Org Chart", path: "/org-chart", icon: Network, roles: ALL },
      { label: "Recruitment", path: "/recruitment", icon: UserSearch, roles: ADMINS }
    ]
  },
  {
    title: "Work",
    items: [
      { label: "Leave", path: "/leave", icon: CalendarDays, roles: ALL },
      { label: "Attendance", path: "/attendance", icon: Timer, roles: ALL },
      { label: "Approvals", path: "/approvals", icon: GitBranch, roles: STAFF },
      { label: "Helpdesk", path: "/helpdesk", icon: LifeBuoy, roles: ALL },
      { label: "Expenses", path: "/expenses", icon: Receipt, roles: ALL },
      { label: "Assets", path: "/assets", icon: Boxes, roles: ADMINS }
    ]
  },
  {
    title: "Finance & Docs",
    items: [
      { label: "Payroll", path: "/payroll", icon: Banknote, roles: ADMINS },
      { label: "Payslips", path: "/payslips", icon: WalletCards, roles: ALL },
      { label: "Documents", path: "/documents", icon: FileText, roles: ALL },
      { label: "Clearances", path: "/clearances", icon: ClipboardCheck, roles: STAFF }
    ]
  },
  {
    title: "Administration",
    items: [
      { label: "Users & Access", path: "/users", icon: ShieldCheck, roles: ["SUPER_ADMIN"] },
      { label: "Mailbox", path: "/mailbox", icon: Mail, roles: ADMINS },
      { label: "Audit Logs", path: "/audit-logs", icon: ScrollText, roles: ADMINS },
      { label: "Settings", path: "/settings", icon: Settings, roles: ADMINS }
    ]
  }
];
