import Badge from "./Badge";

const map: Record<string, { variant: Parameters<typeof Badge>[0]["variant"]; label: string }> = {
  PENDING: { variant: "warning", label: "Pending" },
  WAITING: { variant: "neutral", label: "Waiting" },
  APPROVED: { variant: "success", label: "Approved" },
  REJECTED: { variant: "danger", label: "Rejected" },
  CANCELLED: { variant: "neutral", label: "Cancelled" },
  SKIPPED: { variant: "neutral", label: "Skipped" }
};

export default function StatusBadge({ status }: { status: string }) {
  const entry = map[status] ?? { variant: "neutral" as const, label: status };
  return <Badge variant={entry.variant}>{entry.label}</Badge>;
}
