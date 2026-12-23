import { Briefcase, CheckCircle2, Clock, Copy, ExternalLink, FileText, MapPin, Plus, RotateCw, Send, Star, UserPlus, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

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
import Tabs from "../components/ui/Tabs";
import Textarea from "../components/ui/Textarea";
import { useToast } from "../components/ui/Toast";
import {
  STAGES,
  addCandidateNote,
  createCandidate,
  createJob,
  getCandidate,
  getNextEmployeeCode,
  hireCandidate,
  listCandidates,
  listJobs,
  moveCandidate,
  openOfferPdf,
  resendOffer,
  sendOffer,
  updateCandidate,
  updateJob,
  withdrawOffer,
  type Candidate,
  type CandidateDetail,
  type CandidateStage,
  type Job,
  type JobOffer,
  type JobStatus,
  type OfferStatus
} from "../services/recruitmentApi";
import { getApiErrorMessage } from "../utils/apiError";
import { fmtDateTime, timeAgo } from "../utils/format";

const stageLabel = (s: CandidateStage | null) => STAGES.find((x) => x.id === s)?.label ?? "";

function Stars({ value, onChange }: { value: number | null; onChange?: (v: number) => void }) {
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          aria-label={`${n} star`}
          className="disabled:cursor-default"
        >
          <Star size={15} className={n <= (value ?? 0) ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600"} />
        </button>
      ))}
    </span>
  );
}

/* ------------------------------ modals ----------------------------------- */

function JobModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ title: "", department: "", location: "", employmentType: "Full-time", openings: 1, description: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string | number) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      await createJob(f);
      toast.success("Job created");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to create job."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="New job opening" size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Title" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Backend Engineer" required />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Department" value={f.department} onChange={(e) => set("department", e.target.value)} required />
          <Input label="Location" value={f.location} onChange={(e) => set("location", e.target.value)} />
          <Select label="Type" value={f.employmentType} onChange={(e) => set("employmentType", e.target.value)}>
            {["Full-time", "Part-time", "Contract", "Internship"].map((t) => <option key={t}>{t}</option>)}
          </Select>
          <Input label="Openings" type="number" min={1} value={f.openings} onChange={(e) => set("openings", Number(e.target.value))} />
        </div>
        <Textarea label="Description" value={f.description} onChange={(e) => set("description", e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy}>Create job</Button>
        </div>
      </form>
    </Modal>
  );
}

function CandidateModal({ open, jobs, onClose, onSaved }: { open: boolean; jobs: Job[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const openJobs = jobs.filter((j) => j.status === "OPEN");
  const [f, setF] = useState({ jobId: "", name: "", email: "", phone: "", source: "", resumeUrl: "", expectedSalary: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      await createCandidate({
        jobId: f.jobId || openJobs[0]!.id,
        name: f.name,
        email: f.email,
        phone: f.phone || undefined,
        source: f.source || undefined,
        resumeUrl: f.resumeUrl || undefined,
        expectedSalary: f.expectedSalary ? Number(f.expectedSalary) : undefined
      });
      toast.success("Candidate added");
      setF({ jobId: "", name: "", email: "", phone: "", source: "", resumeUrl: "", expectedSalary: "" });
      onSaved();
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to add candidate."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="Add candidate" size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Select label="Job" value={f.jobId || openJobs[0]?.id || ""} onChange={(e) => set("jobId", e.target.value)}>
          {openJobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Name" value={f.name} onChange={(e) => set("name", e.target.value)} required />
          <Input label="Email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required />
          <Input label="Phone" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
          <Input label="Source" value={f.source} onChange={(e) => set("source", e.target.value)} placeholder="LinkedIn, referral…" />
          <Input label="Expected salary (₹/mo)" type="number" min={0} value={f.expectedSalary} onChange={(e) => set("expectedSalary", e.target.value)} />
          <Input label="Resume link" type="url" value={f.resumeUrl} onChange={(e) => set("resumeUrl", e.target.value)} placeholder="https://…" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy}>Add to pipeline</Button>
        </div>
      </form>
    </Modal>
  );
}

const OFFER_TONE: Record<OfferStatus, { label: string; variant: "success" | "warning" | "danger" | "neutral" }> = {
  SENT: { label: "Awaiting reply", variant: "warning" },
  ACCEPTED: { label: "Accepted", variant: "success" },
  DECLINED: { label: "Declined", variant: "danger" },
  WITHDRAWN: { label: "Withdrawn", variant: "neutral" },
  EXPIRED: { label: "Expired", variant: "danger" }
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function OfferModal({
  candidate,
  onClose,
  onSent
}: {
  candidate: Candidate | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    designation: "",
    department: "",
    joiningDate: "",
    basicSalary: "",
    hra: "",
    allowances: "",
    deductions: "",
    validDays: "7"
  });

  useEffect(() => {
    if (!candidate) return;
    const joining = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const timer = window.setTimeout(
      () =>
        setF({
          designation: candidate.job.title,
          department: candidate.job.department,
          joiningDate: joining,
          basicSalary: candidate.expectedSalary ? String(candidate.expectedSalary) : "",
          hra: "",
          allowances: "",
          deductions: "",
          validDays: "7"
        }),
      0
    );
    return () => window.clearTimeout(timer);
  }, [candidate]);

  const num = (v: string) => (v ? Number(v) : 0);
  const net = num(f.basicSalary) + num(f.hra) + num(f.allowances) - num(f.deductions);
  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidate) return;
    try {
      setBusy(true);
      const result = await sendOffer(candidate.id, {
        designation: f.designation.trim(),
        department: f.department.trim(),
        joiningDate: f.joiningDate,
        basicSalary: num(f.basicSalary),
        hra: num(f.hra),
        allowances: num(f.allowances),
        deductions: num(f.deductions),
        validDays: Number(f.validDays)
      });
      toast.success(
        ["SENT", "QUEUED"].includes(result.emailStatus)
          ? `Offer letter emailed to ${candidate.email}.`
          : "Offer letter generated and saved in the Mailbox."
      );
      onSent();
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to send the offer."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(candidate)}
      onClose={() => !busy && onClose()}
      title={`Send offer to ${candidate?.name ?? ""}`}
      description="Generates a verifiable offer letter PDF and emails it with a secure link to accept or decline."
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Designation" value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} required />
          <Input label="Department" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} required />
          <Input label="Joining date" type="date" min={today} value={f.joiningDate} onChange={(e) => setF({ ...f, joiningDate: e.target.value })} required />
          <Select label="Offer valid for" value={f.validDays} onChange={(e) => setF({ ...f, validDays: e.target.value })}>
            <option value="3">3 days</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="30">30 days</option>
          </Select>
          <Input label="Basic (₹ / month)" type="number" min={1} value={f.basicSalary} onChange={(e) => setF({ ...f, basicSalary: e.target.value })} required />
          <Input label="HRA (₹)" type="number" min={0} value={f.hra} onChange={(e) => setF({ ...f, hra: e.target.value })} />
          <Input label="Allowances (₹)" type="number" min={0} value={f.allowances} onChange={(e) => setF({ ...f, allowances: e.target.value })} />
          <Input label="Deductions (₹)" type="number" min={0} value={f.deductions} onChange={(e) => setF({ ...f, deductions: e.target.value })} />
        </div>

        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/60">
          <span className="text-slate-500">Net monthly compensation</span>
          <span className="font-display text-lg font-semibold text-slate-900 dark:text-white">{inr(Math.max(net, 0))}</span>
        </div>
        {candidate?.expectedSalary ? (
          <p className="text-xs text-slate-500">Candidate expects {inr(candidate.expectedSalary)} per month.</p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy}><Send size={16} /> Send offer</Button>
        </div>
      </form>
    </Modal>
  );
}

function HireModal({ candidate, onClose, onHired }: { candidate: Candidate | null; onClose: () => void; onHired: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ employeeCode: "", sendInvite: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!candidate) return;
    getNextEmployeeCode().then((code) => setF((s) => ({ ...s, employeeCode: code }))).catch(() => undefined);
  }, [candidate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!candidate) return;
    try {
      setBusy(true);
      const result = await hireCandidate(candidate.id, { employeeCode: f.employeeCode, sendInvite: f.sendInvite });
      toast.success(
        result.invite
          ? `${candidate.name} hired. Onboarding link ${["SENT", "QUEUED"].includes(result.invite.emailStatus) ? "emailed" : "saved in the Mailbox"}.`
          : result.inviteError
            ? `${candidate.name} hired, but the invite failed: ${result.inviteError}`
            : `${candidate.name} hired as ${result.employeeCode}.`
      );
      onHired();
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to hire candidate."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(candidate)}
      onClose={() => !busy && onClose()}
      title={`Hire ${candidate?.name ?? ""}`}
      description="Creates the employee from the accepted offer. Position, joining date and salary come from the offer letter."
      size="sm"
    >
      <form onSubmit={submit} className="space-y-4">
        <Input label="Employee code" value={f.employeeCode} onChange={(e) => setF({ ...f, employeeCode: e.target.value })} required />
        <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input type="checkbox" checked={f.sendInvite} onChange={(e) => setF({ ...f, sendInvite: e.target.checked })} className="mt-0.5 h-4 w-4 accent-blue-600" />
          <span>Email the onboarding link to {candidate?.email} so they can set a password and complete their details</span>
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy}><UserPlus size={16} /> Hire</Button>
        </div>
      </form>
    </Modal>
  );
}

function OfferCard({
  offer,
  busy,
  onWithdraw,
  onResend
}: {
  offer: JobOffer;
  busy: boolean;
  onWithdraw: () => void;
  onResend: () => void;
}) {
  const toast = useToast();
  const tone = OFFER_TONE[offer.status];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(offer.offerUrl);
      toast.success("Offer link copied");
    } catch {
      toast.error("Could not copy the link");
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
          <FileText size={15} className="text-blue-600" /> Offer letter
        </span>
        <Badge variant={tone.variant}>{tone.label}</Badge>
      </div>

      <div className="space-y-1.5 text-slate-600 dark:text-slate-400">
        <div className="flex justify-between gap-3"><span>Role</span><span className="text-right text-slate-800 dark:text-slate-200">{offer.designation}</span></div>
        <div className="flex justify-between gap-3"><span>Joining</span><span className="text-slate-800 dark:text-slate-200">{new Date(offer.joiningDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })}</span></div>
        <div className="flex justify-between gap-3"><span>Net / month</span><span className="text-slate-800 dark:text-slate-200">{inr(offer.netMonthly)}</span></div>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        {offer.status === "SENT" && <><Clock size={13} /> Expires {fmtDateTime(offer.expiresAt)}</>}
        {offer.status === "ACCEPTED" && <><CheckCircle2 size={13} className="text-emerald-600" /> Accepted {offer.respondedAt ? fmtDateTime(offer.respondedAt) : ""}</>}
        {offer.status === "DECLINED" && <><XCircle size={13} className="text-rose-500" /> {offer.declineReason ? `Declined: ${offer.declineReason}` : "Declined by candidate"}</>}
        {offer.status === "WITHDRAWN" && <>Withdrawn by HR</>}
        {offer.status === "EXPIRED" && <>Expired {fmtDateTime(offer.expiresAt)}</>}
      </p>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void openOfferPdf(offer.id).catch(() => toast.error("Unable to open the letter."))}>
          <ExternalLink size={14} /> View letter
        </Button>
        {offer.status === "SENT" && (
          <>
            <Button size="sm" variant="outline" disabled={busy} onClick={onResend}><RotateCw size={14} /> Resend</Button>
            <Button size="sm" variant="outline" onClick={() => void copy()}><Copy size={14} /> Copy link</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={onWithdraw}>Withdraw</Button>
          </>
        )}
      </div>
    </div>
  );
}

function CandidateDrawer({
  id,
  onClose,
  onChanged,
  onHire,
  onSendOffer
}: {
  id: string | null;
  onClose: () => void;
  onChanged: () => void;
  onHire: (c: Candidate) => void;
  onSendOffer: (c: Candidate) => void;
}) {
  const toast = useToast();
  const [c, setC] = useState<CandidateDetail | null>(null);
  const [note, setNote] = useState("");
  const [offerBusy, setOfferBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setC(await getCandidate(id));
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load candidate."));
      onClose();
    }
  }, [id, onClose, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setC(null);
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const addNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!c || !note.trim()) return;
    try {
      await addCandidateNote(c.id, note.trim());
      setNote("");
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to add note."));
    }
  };

  const offerAction = async (action: "withdraw" | "resend", offerId: string) => {
    try {
      setOfferBusy(true);
      if (action === "withdraw") {
        await withdrawOffer(offerId);
        toast.success("Offer withdrawn");
      } else {
        const result = await resendOffer(offerId);
        toast.success(["SENT", "QUEUED"].includes(result.emailStatus) ? "Offer email resent" : "Offer email saved in the Mailbox");
      }
      await load();
      onChanged();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Unable to update the offer."));
    } finally {
      setOfferBusy(false);
    }
  };

  const rate = async (n: number) => {
    if (!c) return;
    await updateCandidate(c.id, { rating: n });
    await load();
    onChanged();
  };

  return (
    <Modal open={Boolean(id)} onClose={onClose} title={c?.name ?? "Loading…"} description={c ? `${c.job.title} · ${c.email}` : undefined} size="lg">
      {!c ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_260px]">
          <div>
            <form onSubmit={addNote} className="space-y-2">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Add interview feedback or a note…" />
              <div className="flex justify-end"><Button type="submit" size="sm" disabled={!note.trim()}>Add note</Button></div>
            </form>

            <ol className="mt-5 space-y-4 border-l border-slate-200 pl-5 dark:border-slate-700">
              {c.events.map((ev) => (
                <li key={ev.id} className="relative">
                  <span className={`absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-slate-900 ${ev.type === "NOTE" ? "bg-amber-400" : "bg-blue-500"}`} />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {ev.type === "NOTE"
                      ? "Note"
                      : ev.fromStage
                        ? `${stageLabel(ev.fromStage)} → ${stageLabel(ev.toStage)}`
                        : `Added as ${stageLabel(ev.toStage)}`}
                  </p>
                  {ev.body && <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-400">{ev.body}</p>}
                  <p className="mt-0.5 text-xs text-slate-400">
                    {ev.actor ? [ev.actor.firstName, ev.actor.lastName].filter(Boolean).join(" ") || ev.actor.email : "System"} · {fmtDateTime(ev.createdAt)}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          <aside className="space-y-4 text-sm">
            <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between"><span className="text-slate-500">Stage</span><Badge variant={c.stage === "HIRED" ? "success" : c.stage === "REJECTED" ? "danger" : "info"}>{stageLabel(c.stage)}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-slate-500">Rating</span><Stars value={c.rating} onChange={c.stage === "HIRED" ? undefined : rate} /></div>
              {c.phone && <div className="flex justify-between"><span className="text-slate-500">Phone</span><span>{c.phone}</span></div>}
              {c.source && <div className="flex justify-between"><span className="text-slate-500">Source</span><span>{c.source}</span></div>}
              {c.expectedSalary !== null && <div className="flex justify-between"><span className="text-slate-500">Expects</span><span>₹{c.expectedSalary.toLocaleString("en-IN")}</span></div>}
              {c.resumeUrl && <a href={c.resumeUrl} target="_blank" rel="noreferrer" className="block text-blue-600 hover:underline dark:text-blue-400">Open resume ↗</a>}
            </div>

            {c.offers[0] && (
              <OfferCard
                offer={c.offers[0]}
                busy={offerBusy}
                onWithdraw={() => void offerAction("withdraw", c.offers[0].id)}
                onResend={() => void offerAction("resend", c.offers[0].id)}
              />
            )}

            {c.stage === "OFFER" && c.offers[0]?.status === "ACCEPTED" && (
              <Button className="w-full" onClick={() => { onHire(c); onClose(); }}>
                <UserPlus size={16} /> Hire & onboard
              </Button>
            )}
            {c.stage === "OFFER" && (!c.offers[0] || ["DECLINED", "WITHDRAWN", "EXPIRED"].includes(c.offers[0].status)) && (
              <Button className="w-full" onClick={() => { onSendOffer(c); onClose(); }}>
                <Send size={16} /> {c.offers[0] ? "Send a new offer" : "Send offer"}
              </Button>
            )}
            {c.stage === "HIRED" && c.hiredEmployeeId && (
              <Link to={`/employees/${c.hiredEmployeeId}`} className="block rounded-xl bg-emerald-50 px-4 py-3 text-center font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300">
                View employee profile →
              </Link>
            )}
          </aside>
        </div>
      )}
    </Modal>
  );
}

/* -------------------------------- page ----------------------------------- */

export default function Recruitment() {
  const toast = useToast();
  const [tab, setTab] = useState("pipeline");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [jobFilter, setJobFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const [jobOpen, setJobOpen] = useState(false);
  const [candOpen, setCandOpen] = useState(false);
  const [viewId, setViewId] = useState<string | null>(null);
  const [hiring, setHiring] = useState<Candidate | null>(null);
  const [offering, setOffering] = useState<Candidate | null>(null);
  const [rejecting, setRejecting] = useState<Candidate | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<CandidateStage | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [j, c] = await Promise.all([listJobs(), listCandidates(jobFilter || undefined)]);
      setJobs(j);
      setCandidates(c);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to load recruitment data."));
    } finally {
      setLoading(false);
    }
  }, [jobFilter, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const byStage = useMemo(() => {
    const map = new Map<CandidateStage, Candidate[]>();
    STAGES.forEach((s) => map.set(s.id, []));
    candidates.forEach((c) => map.get(c.stage)?.push(c));
    return map;
  }, [candidates]);

  const drop = async (stage: CandidateStage) => {
    const candidate = candidates.find((c) => c.id === dragId);
    setDragId(null);
    setOverStage(null);
    if (!candidate || candidate.stage === stage) return;

    if (stage === "HIRED") {
      if (candidate.stage !== "OFFER") toast.info("Move the candidate to Offer first, send the offer, then hire.");
      else if (candidate.offerStatus === "ACCEPTED") setHiring(candidate);
      else toast.info("Send an offer and wait for the candidate to accept it before hiring.");
      return;
    }
    if (candidate.stage === "HIRED") {
      toast.info("Hired candidates can't be moved back.");
      return;
    }
    if (stage === "REJECTED") {
      setRejecting(candidate);
      return;
    }

    setCandidates((all) => all.map((c) => (c.id === candidate.id ? { ...c, stage } : c))); // optimistic
    try {
      await moveCandidate(candidate.id, stage);
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to move candidate."));
    }
    void load();
  };

  const confirmReject = async () => {
    if (!rejecting) return;
    try {
      await moveCandidate(rejecting.id, "REJECTED", rejectNote);
      toast.success("Candidate rejected");
      setRejecting(null);
      setRejectNote("");
      void load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to reject candidate."));
    }
  };

  const setJobStatus = async (job: Job, status: JobStatus) => {
    try {
      await updateJob(job.id, { status });
      void load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, "Unable to update job."));
    }
  };

  const hasOpenJob = jobs.some((j) => j.status === "OPEN");

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        <PageHeader
          eyebrow="People"
          title="Recruitment"
          description="Track candidates from first contact to a signed hire, then onboard them in one click."
          actions={
            <>
              <Button variant="outline" onClick={() => setJobOpen(true)}><Briefcase size={16} /> New job</Button>
              <Button onClick={() => setCandOpen(true)} disabled={!hasOpenJob}><Plus size={16} /> Add candidate</Button>
            </>
          }
        />

        <Tabs tabs={[{ id: "pipeline", label: "Pipeline" }, { id: "jobs", label: "Jobs", count: jobs.filter((j) => j.status === "OPEN").length }]} value={tab} onChange={setTab} />

        {loading && jobs.length === 0 ? (
          <Skeleton className="h-96" />
        ) : tab === "jobs" ? (
          jobs.length === 0 ? (
            <Card><EmptyState icon={Briefcase} title="No jobs yet" description="Create your first opening to start collecting candidates." action={<Button onClick={() => setJobOpen(true)}>New job</Button>} /></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {jobs.map((job) => (
                <Card key={job.id} interactive className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-slate-900 dark:text-white">{job.title}</h3>
                      <p className="text-xs text-slate-500">{job.department} · {job.employmentType}</p>
                    </div>
                    <Badge variant={job.status === "OPEN" ? "success" : job.status === "ON_HOLD" ? "warning" : "neutral"}>{job.status.replace("_", " ")}</Badge>
                  </div>
                  {job.location && <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-500"><MapPin size={14} /> {job.location}</p>}
                  <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
                    {STAGES.filter((s) => job.byStage[s.id]).map((s) => (
                      <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                        <span className={`h-2 w-2 rounded-full ${s.tone}`} /> {s.label} {job.byStage[s.id]}
                      </span>
                    ))}
                    {job.candidateCount === 0 && <span className="text-slate-400">No candidates yet</span>}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
                    <span className="text-slate-500">{job.openings} opening{job.openings > 1 ? "s" : ""}</span>
                    <Select value={job.status} onChange={(e) => setJobStatus(job, e.target.value as JobStatus)} className="!h-8 !w-auto !text-xs">
                      <option value="OPEN">Open</option>
                      <option value="ON_HOLD">On hold</option>
                      <option value="CLOSED">Closed</option>
                    </Select>
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : (
          <>
            <div className="mb-4 max-w-xs">
              <Select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
                <option value="">All jobs</option>
                {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
              </Select>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-4">
              {STAGES.map((stage) => {
                const items = byStage.get(stage.id) ?? [];
                return (
                  <div
                    key={stage.id}
                    onDragOver={(e) => { e.preventDefault(); setOverStage(stage.id); }}
                    onDragLeave={() => setOverStage((s) => (s === stage.id ? null : s))}
                    onDrop={() => void drop(stage.id)}
                    className={[
                      "w-72 shrink-0 rounded-2xl border p-3 transition",
                      overStage === stage.id ? "border-blue-400 bg-blue-50/60 dark:bg-blue-500/5" : "border-slate-200 bg-slate-100/60 dark:border-slate-800 dark:bg-slate-900/50",
                      stage.id === "REJECTED" ? "opacity-80" : ""
                    ].join(" ")}
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                        <span className={`h-2.5 w-2.5 rounded-full ${stage.tone}`} /> {stage.label}
                      </p>
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-500 shadow-soft dark:bg-slate-800">{items.length}</span>
                    </div>

                    <div className="min-h-24 space-y-2.5">
                      {items.map((c) => (
                        <div
                          key={c.id}
                          draggable={c.stage !== "HIRED"}
                          onDragStart={() => setDragId(c.id)}
                          onDragEnd={() => { setDragId(null); setOverStage(null); }}
                          onClick={() => setViewId(c.id)}
                          className={[
                            "cursor-pointer rounded-xl border border-slate-200 bg-white p-3 shadow-soft transition hover:shadow-lift dark:border-slate-700 dark:bg-slate-900",
                            dragId === c.id ? "opacity-40" : ""
                          ].join(" ")}
                        >
                          <div className="flex items-center gap-2.5">
                            <Avatar name={c.name} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{c.name}</p>
                              <p className="truncate text-xs text-slate-500">{c.job.title}</p>
                            </div>
                          </div>
                          {c.stage === "OFFER" && (
                            <div className="mt-2.5">
                              <Badge variant={c.offerStatus ? OFFER_TONE[c.offerStatus].variant : "neutral"}>
                                {c.offerStatus ? `Offer: ${OFFER_TONE[c.offerStatus].label.toLowerCase()}` : "No offer sent yet"}
                              </Badge>
                            </div>
                          )}
                          <div className="mt-2.5 flex items-center justify-between">
                            <Stars value={c.rating} />
                            <span className="text-[11px] text-slate-400">{timeAgo(c.updatedAt)}</span>
                          </div>
                        </div>
                      ))}
                      {items.length === 0 && <p className="py-6 text-center text-xs text-slate-400">Drop candidates here</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <JobModal open={jobOpen} onClose={() => setJobOpen(false)} onSaved={load} />
      <CandidateModal open={candOpen} jobs={jobs} onClose={() => setCandOpen(false)} onSaved={load} />
      <HireModal candidate={hiring} onClose={() => setHiring(null)} onHired={load} />
      <OfferModal candidate={offering} onClose={() => setOffering(null)} onSent={load} />
      <CandidateDrawer id={viewId} onClose={() => setViewId(null)} onChanged={load} onHire={setHiring} onSendOffer={setOffering} />

      <Modal open={Boolean(rejecting)} onClose={() => setRejecting(null)} title={`Reject ${rejecting?.name ?? ""}`} size="sm">
        <div className="space-y-4">
          <Textarea label="Reason (kept in the candidate's history)" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="danger" disabled={!rejectNote.trim()} onClick={confirmReject}>Reject</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
