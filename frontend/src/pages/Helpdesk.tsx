import { Clock, LifeBuoy, Lock, Plus, Search, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";

import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Input from "../components/ui/Input";
import Modal from "../components/ui/Modal";
import PageHeader from "../components/ui/PageHeader";
import Select from "../components/ui/Select";
import Skeleton from "../components/ui/Skeleton";
import StatCard from "../components/ui/StatCard";
import Tabs from "../components/ui/Tabs";
import Textarea from "../components/ui/Textarea";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  addTicketComment,
  createTicket,
  getAssignees,
  getTicket,
  getTicketStats,
  listTickets,
  updateTicket,
  type SlaState,
  type Ticket,
  type TicketCategory,
  type TicketDetail,
  type TicketPriority,
  type TicketStats,
  type TicketStatus,
  type UserBrief
} from "../services/helpdeskApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDateTime, timeAgo } from "../utils/format";

const priorityVariant = (p: TicketPriority) =>
  p === "URGENT" ? "danger" : p === "HIGH" ? "warning" : p === "MEDIUM" ? "info" : "neutral";

const statusVariant = (s: TicketStatus) =>
  s === "OPEN" ? "info" : s === "IN_PROGRESS" ? "purple" : s === "WAITING_ON_EMPLOYEE" ? "warning" : s === "RESOLVED" ? "success" : "neutral";

const slaBadge = (sla: SlaState) =>
  sla === "BREACHED" ? <Badge variant="danger">SLA breached</Badge>
  : sla === "AT_RISK" ? <Badge variant="warning">SLA at risk</Badge>
  : sla === "MET" ? <Badge variant="success">SLA met</Badge>
  : <Badge variant="neutral">On track</Badge>;

const nameOf = (u: UserBrief | null) =>
  u ? [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email : "Unassigned";

function NewTicketModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (t: Ticket) => void }) {
  const toast = useToast();
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TicketCategory>("OTHER");
  const [priority, setPriority] = useState<TicketPriority>("MEDIUM");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const ticket = await createTicket({ subject, description, category, priority });
      toast.success(`Ticket #${ticket.number} created`);
      setSubject("");
      setDescription("");
      onCreated(ticket);
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to create ticket."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="New ticket" description="Tell HR what you need. You will be notified of every update." size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Need a salary certificate" minLength={5} required />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as TicketCategory)}>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
          <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)}>
            <option value="LOW">Low (3 days)</option>
            <option value="MEDIUM">Medium (1 day)</option>
            <option value="HIGH">High (8 hours)</option>
            <option value="URGENT">Urgent (4 hours)</option>
          </Select>
        </div>
        <Textarea label="Details" value={description} onChange={(e) => setDescription(e.target.value)} rows={5} minLength={10} required />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy}>Create ticket</Button>
        </div>
      </form>
    </Modal>
  );
}

function TicketDrawer({
  id,
  isHr,
  assignees,
  onClose,
  onChanged
}: {
  id: string | null;
  isHr: boolean;
  assignees: UserBrief[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setTicket(await getTicket(id));
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load ticket."));
      onClose();
    }
  }, [id, onClose, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTicket(null);
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticket || !reply.trim()) return;
    try {
      setBusy(true);
      await addTicketComment(ticket.id, reply.trim(), internal);
      setReply("");
      setInternal(false);
      await load();
      onChanged();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to send reply."));
    } finally {
      setBusy(false);
    }
  };

  const patch = async (data: Parameters<typeof updateTicket>[1]) => {
    if (!ticket) return;
    try {
      await updateTicket(ticket.id, data);
      await load();
      onChanged();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to update ticket."));
    }
  };

  return (
    <Modal open={Boolean(id)} onClose={onClose} title={ticket ? `#${ticket.number} · ${ticket.subject}` : "Loading…"} size="lg">
      {!ticket ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_240px]">
          <div className="min-w-0">
            <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
              <div className="mb-2 flex items-center gap-2 text-xs text-slate-500">
                <Avatar name={nameOf(ticket.requester)} size="sm" />
                <span className="font-medium">{nameOf(ticket.requester)}</span> · {fmtDateTime(ticket.createdAt)}
              </div>
              <p className="whitespace-pre-wrap">{ticket.description}</p>
            </div>

            <ul className="mt-5 space-y-4">
              {ticket.comments.map((c) => {
                const staff = c.author.role === "HR_ADMIN" || c.author.role === "SUPER_ADMIN";
                return (
                  <li key={c.id} className="flex gap-3">
                    <Avatar name={nameOf(c.author)} size="sm" />
                    <div
                      className={[
                        "min-w-0 flex-1 rounded-xl px-4 py-3 text-sm",
                        c.isInternal
                          ? "border border-dashed border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10"
                          : staff
                            ? "bg-blue-50 dark:bg-blue-500/10"
                            : "bg-slate-50 dark:bg-slate-800/50"
                      ].join(" ")}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{nameOf(c.author)}</span>
                        {staff && <Badge variant="info" dot={false}>HR</Badge>}
                        {c.isInternal && (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                            <Lock size={11} /> Internal note
                          </span>
                        )}
                        <span>{timeAgo(c.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">{c.body}</p>
                    </div>
                  </li>
                );
              })}
            </ul>

            {ticket.status === "CLOSED" ? (
              <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800/50">
                This ticket is closed.
                <Button size="sm" variant="outline" onClick={() => patch({ status: "OPEN" })}>Reopen</Button>
              </div>
            ) : (
              <form onSubmit={send} className="mt-5 space-y-3">
                <Textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} placeholder="Write a reply…" />
                <div className="flex items-center justify-between">
                  {isHr ? (
                    <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                      <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="h-4 w-4 accent-amber-500" />
                      Internal note (hidden from employee)
                    </label>
                  ) : <span />}
                  <Button type="submit" loading={busy} disabled={!reply.trim()}>
                    <Send size={15} /> Send
                  </Button>
                </div>
              </form>
            )}
          </div>

          <aside className="space-y-4 text-sm">
            <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between"><span className="text-slate-500">Status</span><Badge variant={statusVariant(ticket.status)}>{STATUS_LABELS[ticket.status]}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-slate-500">Priority</span><Badge variant={priorityVariant(ticket.priority)}>{ticket.priority}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-slate-500">Category</span><span>{CATEGORY_LABELS[ticket.category]}</span></div>
              <div className="flex items-center justify-between"><span className="text-slate-500">SLA</span>{slaBadge(ticket.sla)}</div>
              <p className="flex items-center gap-1.5 text-xs text-slate-500"><Clock size={12} /> Due {fmtDateTime(ticket.slaDueAt)}</p>
            </div>

            {isHr ? (
              <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <Select label="Status" value={ticket.status} onChange={(e) => patch({ status: e.target.value as TicketStatus })}>
                  {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </Select>
                <Select label="Priority" value={ticket.priority} onChange={(e) => patch({ priority: e.target.value as TicketPriority })}>
                  {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{p}</option>)}
                </Select>
                <Select label="Assignee" value={ticket.assignee?.id ?? ""} onChange={(e) => patch({ assigneeId: e.target.value || null })}>
                  <option value="">Unassigned</option>
                  {assignees.map((a) => <option key={a.id} value={a.id}>{nameOf(a)}</option>)}
                </Select>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-slate-500">Assigned to</p>
                <p className="font-medium text-slate-800 dark:text-slate-200">{nameOf(ticket.assignee)}</p>
                {ticket.status === "RESOLVED" && (
                  <Button size="sm" className="mt-2 w-full" onClick={() => patch({ status: "CLOSED" })}>Looks good, close it</Button>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </Modal>
  );
}

export default function Helpdesk() {
  const toast = useToast();
  const role = useAppSelector((s) => s.auth.user?.role);
  const isHr = role === "SUPER_ADMIN" || role === "HR_ADMIN";
  const [params, setParams] = useSearchParams();

  const [tab, setTab] = useState(isHr ? "all" : "mine");
  const [status, setStatus] = useState<TicketStatus | "">("");
  const [priority, setPriority] = useState<TicketPriority | "">("");
  const [search, setSearch] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [stats, setStats] = useState<TicketStats | null>(null);
  const [assignees, setAssignees] = useState<UserBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [newOpen, setNewOpen] = useState(false);

  const openId = params.get("ticket");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setTickets(
        await listTickets({
          scope: tab === "all" ? "all" : "mine",
          status: status || undefined,
          priority: priority || undefined,
          search: search.trim() || undefined
        })
      );
      if (isHr) setStats(await getTicketStats());
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load tickets."));
    } finally {
      setLoading(false);
    }
  }, [tab, status, priority, search, isHr, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  useEffect(() => {
    if (isHr) getAssignees().then(setAssignees).catch(() => undefined);
  }, [isHr]);

  const tabs = useMemo(
    () => [
      ...(isHr ? [{ id: "all", label: "All tickets" }] : []),
      { id: "mine", label: "My tickets" }
    ],
    [isHr]
  );

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Work"
          title="Helpdesk"
          description="Ask HR anything. Every ticket has an owner, an SLA and a full history."
          actions={<Button onClick={() => setNewOpen(true)}><Plus size={17} /> New ticket</Button>}
        />

        {isHr && stats && (
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Open tickets" value={stats.open} icon={LifeBuoy} tone="brand" />
            <StatCard label="SLA breached" value={stats.breached} icon={Clock} tone="rose" />
            <StatCard label="SLA compliance" value={stats.slaCompliancePct === null ? "—" : `${stats.slaCompliancePct}%`} icon={Clock} tone="emerald" hint={`${stats.resolved} resolved`} />
            <StatCard label="Avg. resolution" value={stats.avgResolutionHours === null ? "—" : `${stats.avgResolutionHours}h`} icon={Clock} tone="violet" hint={stats.avgFirstResponseHours === null ? undefined : `First reply ${stats.avgFirstResponseHours}h`} />
          </div>
        )}

        <Tabs tabs={tabs} value={tab} onChange={setTab} />

        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_180px_160px]">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subject or #number" className="pl-10" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value as TicketStatus | "")}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority | "")}>
            <option value="">All priorities</option>
            {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </div>

        {loading && tickets.length === 0 ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        ) : tickets.length === 0 ? (
          <Card>
            <EmptyState icon={LifeBuoy} title="No tickets found" description="Create a ticket and HR will pick it up." action={<Button onClick={() => setNewOpen(true)}><Plus size={16} /> New ticket</Button>} />
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {tickets.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setParams({ ticket: t.id })} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <span className="w-14 shrink-0 font-mono text-xs text-slate-400">#{t.number}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900 dark:text-white">{t.subject}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {CATEGORY_LABELS[t.category]} · {nameOf(t.requester)} · updated {timeAgo(t.updatedAt)} · {t._count.comments} repl{t._count.comments === 1 ? "y" : "ies"}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge variant={priorityVariant(t.priority)}>{t.priority}</Badge>
                      <Badge variant={statusVariant(t.status)}>{STATUS_LABELS[t.status]}</Badge>
                      {t.status !== "CLOSED" && t.status !== "RESOLVED" && slaBadge(t.sla)}
                    </span>
                    {t.assignee && <Avatar name={nameOf(t.assignee)} size="sm" />}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <NewTicketModal open={newOpen} onClose={() => setNewOpen(false)} onCreated={(t) => { setParams({ ticket: t.id }); void load(); }} />
      <TicketDrawer id={openId} isHr={isHr} assignees={assignees} onClose={() => setParams({})} onChanged={load} />
    </div>
  );
}
