export const fmtDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(
    "en-IN",
    { day: "2-digit", month: "short", year: "numeric" }
  );

export const fmtDateRange = (start: string, end: string) =>
  start.slice(0, 10) === end.slice(0, 10)
    ? fmtDate(start.slice(0, 10))
    : `${fmtDate(start.slice(0, 10))} → ${fmtDate(end.slice(0, 10))}`;

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });

export const timeAgo = (iso: string) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 30 ? `${days}d ago` : fmtDate(iso);
};

export const roleLabel = (role: string) =>
  ({
    MANAGER: "Manager",
    HR_ADMIN: "HR",
    SUPER_ADMIN: "Super admin",
    EMPLOYEE: "Employee"
  })[role] ?? role;

export const initialsOf = (name: string) =>
  name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("") || "?";

export const fmtMoney = (value: number | string) =>
  `₹${Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/** "priya.nair@acme.com" -> "Priya": a friendly first name for greetings. */
export const friendlyName = (email?: string | null) => {
  const first = (email ?? "").split("@")[0].split(/[._-]/)[0];
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : "there";
};

/** "INVITED" really means "record created, no invite sent yet", so say that. */
export const employeeStatusLabel = (status: string): string =>
  status === "INVITED" ? "Not invited yet" : status.charAt(0) + status.slice(1).toLowerCase();
