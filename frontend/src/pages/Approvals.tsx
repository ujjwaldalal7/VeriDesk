import { CheckCircle2, GitBranch, Inbox, Plus, Save, Trash2, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import StepTimeline from "../components/approvals/StepTimeline";
import Avatar from "../components/ui/Avatar";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import PageHeader from "../components/ui/PageHeader";
import Select from "../components/ui/Select";
import Skeleton from "../components/ui/Skeleton";
import StatusBadge from "../components/ui/StatusBadge";
import Tabs from "../components/ui/Tabs";
import Textarea from "../components/ui/Textarea";
import Input from "../components/ui/Input";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import {
  cancelApproval,
  decideApproval,
  getApprovalPolicies,
  listApprovals,
  updateApprovalPolicy,
  type ApprovalPolicy,
  type ApprovalRequest,
  type ApprovalScope,
  type PolicyStep,
  type StepRole
} from "../services/approvalApi";
import { getApiErrorMessage } from "../utils/apiError";
import { timeAgo } from "../utils/format";

function RequestCard({
  request,
  onApprove,
  onReject,
  onCancel
}: {
  request: ApprovalRequest;
  onApprove: (r: ApprovalRequest) => void;
  onReject: (r: ApprovalRequest) => void;
  onCancel: (r: ApprovalRequest) => void;
}) {
  const name = `${request.requesterEmployee.firstName} ${request.requesterEmployee.lastName}`;
  const payload = request.payload as { reason?: string | null } | null;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={name} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900 dark:text-white">{name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {request.requesterEmployee.employeeCode} · {request.requesterEmployee.department} ·{" "}
              {timeAgo(request.createdAt)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {request.typeLabel}
          </span>
          <StatusBadge status={request.status} />
        </div>
      </div>

      <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">{request.summary}</p>
      {payload?.reason && (
        <p className="mt-1 text-sm italic text-slate-500">Reason: “{payload.reason}”</p>
      )}

      <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/40">
        <StepTimeline steps={request.steps} />
      </div>

      {(request.canAct || request.canCancel) && (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {request.canCancel && !request.canAct && (
            <Button variant="outline" size="sm" onClick={() => onCancel(request)}>
              Cancel request
            </Button>
          )}
          {request.canAct && (
            <>
              <Button variant="outline" size="sm" onClick={() => onReject(request)}>
                <XCircle size={15} /> Reject
              </Button>
              <Button size="sm" onClick={() => onApprove(request)}>
                <CheckCircle2 size={15} /> Approve
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function WorkflowEditor() {
  const toast = useToast();
  const [policies, setPolicies] = useState<ApprovalPolicy[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    getApprovalPolicies()
      .then(setPolicies)
      .catch((e) => toast.error(getApiErrorMessage(e, "Unable to load workflows.")));
  }, [toast]);

  const patch = (type: ApprovalPolicy["type"], steps: PolicyStep[]) =>
    setPolicies((all) => all.map((p) => (p.type === type ? { ...p, steps } : p)));

  const save = async (policy: ApprovalPolicy) => {
    try {
      setSaving(policy.type);
      await updateApprovalPolicy(policy.type, policy.steps);
      toast.success(`${policy.label} workflow saved`);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to save workflow."));
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {policies.map((policy) => (
        <Card key={policy.type} className="p-5">
          <h3 className="font-semibold text-slate-900 dark:text-white">{policy.label}</h3>
          <p className="mt-1 text-xs text-slate-500">
            Steps run in order. A manager step falls back to HR when the employee has no manager.
          </p>

          <ol className="mt-4 space-y-3">
            {policy.steps.map((step, index) => (
              <li key={index} className="flex items-end gap-2">
                <span className="mb-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                  {index + 1}
                </span>
                <Select
                  label={index === 0 ? "Approver" : undefined}
                  value={step.role}
                  onChange={(e) =>
                    patch(
                      policy.type,
                      policy.steps.map((s, i) => (i === index ? { ...s, role: e.target.value as StepRole } : s))
                    )
                  }
                >
                  <option value="MANAGER">Reporting manager</option>
                  <option value="HR_ADMIN">HR admin</option>
                  <option value="SUPER_ADMIN">Super admin</option>
                </Select>
                {policy.type === "LEAVE" && (
                  <Input
                    label={index === 0 ? "Only if ≥ days" : undefined}
                    type="number"
                    min={1}
                    placeholder="Always"
                    value={step.minDays ?? ""}
                    onChange={(e) =>
                      patch(
                        policy.type,
                        policy.steps.map((s, i) =>
                          i === index
                            ? { ...s, minDays: e.target.value ? Number(e.target.value) : undefined }
                            : s
                        )
                      )
                    }
                    className="w-32"
                  />
                )}
                {policy.type === "EXPENSE" && (
                  <Input
                    label={index === 0 ? "Only if ≥ ₹" : undefined}
                    type="number"
                    min={1}
                    placeholder="Always"
                    value={step.minAmount ?? ""}
                    onChange={(e) =>
                      patch(
                        policy.type,
                        policy.steps.map((s, i) =>
                          i === index
                            ? { ...s, minAmount: e.target.value ? Number(e.target.value) : undefined }
                            : s
                        )
                      )
                    }
                    className="w-32"
                  />
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="mb-1"
                  disabled={policy.steps.length === 1}
                  onClick={() => patch(policy.type, policy.steps.filter((_, i) => i !== index))}
                  aria-label="Remove step"
                >
                  <Trash2 size={16} />
                </Button>
              </li>
            ))}
          </ol>

          <div className="mt-5 flex justify-between">
            <Button
              variant="outline"
              size="sm"
              disabled={policy.steps.length >= 4}
              onClick={() => patch(policy.type, [...policy.steps, { role: "HR_ADMIN" }])}
            >
              <Plus size={15} /> Add step
            </Button>
            <Button size="sm" loading={saving === policy.type} onClick={() => save(policy)}>
              <Save size={15} /> Save
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

export default function Approvals() {
  const toast = useToast();
  const role = useAppSelector((s) => s.auth.user?.role);
  const isAdmin = role === "SUPER_ADMIN" || role === "HR_ADMIN";

  const [tab, setTab] = useState<string>("inbox");
  const [items, setItems] = useState<ApprovalRequest[]>([]);
  const [inboxCount, setInboxCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [rejecting, setRejecting] = useState<ApprovalRequest | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const scope: ApprovalScope | null =
    tab === "workflows" ? null : (tab as ApprovalScope);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const inbox = await listApprovals("inbox");
      setInboxCount(inbox.length);
      if (scope) {
        setItems(scope === "inbox" ? inbox : await listApprovals(scope));
      }
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load approvals."));
    } finally {
      setLoading(false);
    }
  }, [scope, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const tabs = useMemo(
    () => [
      { id: "inbox", label: "Needs my decision", count: inboxCount },
      { id: "mine", label: "My requests" },
      { id: isAdmin ? "all" : "team", label: isAdmin ? "All requests" : "Team history" },
      ...(isAdmin ? [{ id: "workflows", label: "Workflows" }] : [])
    ],
    [inboxCount, isAdmin]
  );

  const approve = async (request: ApprovalRequest) => {
    try {
      await decideApproval(request.id, "APPROVED");
      toast.success("Approved");
      void load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to approve."));
    }
  };

  const reject = async () => {
    if (!rejecting) return;
    try {
      setBusy(true);
      await decideApproval(rejecting.id, "REJECTED", comment);
      toast.success("Rejected");
      setRejecting(null);
      setComment("");
      void load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to reject."));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (request: ApprovalRequest) => {
    try {
      await cancelApproval(request.id);
      toast.success("Request cancelled");
      void load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to cancel."));
    }
  };

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Work"
          title="Approvals"
          description="Requests that need a decision, plus the workflows that route them."
        />

        <Tabs tabs={tabs} value={tab} onChange={setTab} />

        {tab === "workflows" ? (
          <WorkflowEditor />
        ) : loading ? (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-44" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card>
            <EmptyState
              icon={tab === "inbox" ? Inbox : GitBranch}
              title={tab === "inbox" ? "Nothing waiting on you" : "No requests here yet"}
              description={
                tab === "inbox"
                  ? "When an employee submits a request that needs your decision, it will appear here."
                  : "Requests will show up with their full approval trail."
              }
            />
          </Card>
        ) : (
          <div className="space-y-4">
            {items.map((request) => (
              <RequestCard
                key={request.id}
                request={request}
                onApprove={approve}
                onReject={setRejecting}
                onCancel={cancel}
              />
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(rejecting)}
        onClose={() => !busy && setRejecting(null)}
        title="Reject request"
        description={rejecting?.summary}
        size="sm"
      >
        <div className="space-y-4">
          <Textarea
            label="Reason (required)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Tell the employee why this was rejected"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={reject} disabled={comment.trim().length < 3}>
              Reject request
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
