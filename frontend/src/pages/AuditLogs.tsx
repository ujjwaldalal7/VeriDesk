import { RefreshCw, ScrollText } from "lucide-react";
import { useEffect, useState } from "react";

import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import { TableEmptyRow, TableLoadingRows } from "../components/ui/TableStates";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Select from "../components/ui/Select";
import { getAuditLogs } from "../services/auditApi";
import type { AuditLog } from "../services/auditApi";
import { getApiErrorMessage } from "../utils/apiError";

const actionTone = (action: string): "success" | "danger" | "warning" | "info" | "neutral" => {
  if (/DELETE|REVOKE|REJECT|DEACTIVATE|RESIGN/.test(action)) return "danger";
  if (/CREATE|COMPLETE|APPROVE|FINALIZE|PAY|HIRE/.test(action)) return "success";
  if (/UPDATE|ASSIGN|RETURN|RESET|CHANGE/.test(action)) return "warning";
  if (/LOGIN|SUBMIT|INVITE/.test(action)) return "info";
  return "neutral";
};

const AUDIT_ACTIONS = [
  { label: "Security", items: ["LOGIN", "PASSWORD_CHANGE", "PASSWORD_RESET"] },
  { label: "People", items: ["EMPLOYEE_CREATE", "EMPLOYEE_UPDATE", "EMPLOYEE_RESIGN", "MANAGER_ASSIGNMENT", "ONBOARDING_INVITE", "ONBOARDING_COMPLETE"] },
  { label: "Users & branding", items: ["USER_CREATE", "USER_ROLE_CHANGE", "USER_DISABLE", "USER_ENABLE", "BRANDING_UPDATE"] },
  { label: "Documents", items: ["DOCUMENT_CREATE", "DOCUMENT_VIEW", "DOCUMENT_DOWNLOAD", "DOCUMENT_REVOKE", "DOCUMENT_DELETE", "CLEARANCE_UPDATE"] },
  { label: "Approvals & leave", items: ["APPROVAL_SUBMIT", "APPROVAL_DECIDE", "APPROVAL_CANCEL", "APPROVAL_POLICY_UPDATE", "LEAVE_APPLY", "LEAVE_CANCEL", "LEAVE_TYPE_UPDATE", "HOLIDAY_UPDATE"] },
  { label: "Helpdesk & hiring", items: ["TICKET_CREATE", "TICKET_UPDATE", "JOB_UPDATE", "CANDIDATE_UPDATE", "CANDIDATE_HIRED"] },
  { label: "Assets, expenses & payroll", items: ["ASSET_UPDATE", "ASSET_ASSIGN", "ASSET_RETURN", "EXPENSE_SUBMIT", "EXPENSE_PAY", "CLEARANCE_APPROVER_UPDATE", "PAYROLL_RUN_CREATE", "PAYROLL_RUN_FINALIZE"] }
];

export default function AuditLogs() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] =
    useState<string | null>(null);

  const loadLogs = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await getAuditLogs({
        action: action || undefined,
        entityType: entityType || undefined,
        limit: 50
      });
      setLogs(response.data);
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to load audit logs."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadLogs(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Administration"
          title="Audit Logs"
          description="A tamper-evident trail of every sensitive action in your workspace: who did what, and when."
          actions={
            <Button variant="outline" onClick={loadLogs} loading={loading}>
              {!loading && <RefreshCw size={16} />}
              Refresh
            </Button>
          }
        />

        <Card className="mb-6 p-5">
          <div className="grid gap-4 md:grid-cols-3">
            <Select
              label="Action"
              value={action}
              onChange={(event) => setAction(event.target.value)}
            >
              <option value="">All actions</option>
              {AUDIT_ACTIONS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map((item) => (
                    <option key={item} value={item}>
                      {item.replace(/_/g, " ").toLowerCase()}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
            <Input
              label="Entity Type"
              value={entityType}
              onChange={(event) =>
                setEntityType(event.target.value)
              }
              placeholder="Employee"
            />
            <div className="flex items-end">
              <Button
                type="button"
                onClick={loadLogs}
                disabled={loading}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </Card>

        {error && (
          <div className="mb-6">
            <Alert>{error}</Alert>
          </div>
        )}

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Time
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Actor
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Action
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Entity
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading && <TableLoadingRows cols={4} />}
                {!loading && logs.length === 0 && (
                  <TableEmptyRow cols={4} icon={ScrollText} title="No audit entries" description="Nothing matches these filters yet." />
                )}
                {!loading &&
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {new Date(
                          log.createdAt
                        ).toLocaleString("en-IN")}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {log.actor?.email || "System"}
                      </td>
                      <td className="px-5 py-4">
                        <Badge variant={actionTone(log.action)}>
                          {log.action.replace(/_/g, " ").toLowerCase()}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {log.entityType}
                        {log.entityId && (
                          <span className="ml-1.5 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 dark:bg-slate-800">
                            {log.entityId.slice(0, 8)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
