import {
  AlertTriangle,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Handshake,
  PartyPopper,
  XCircle
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { LoaderDots } from "../components/ui/Loaders";
import Logo from "../components/ui/Logo";
import Textarea from "../components/ui/Textarea";
import api from "../services/api";
import {
  acceptPublicOffer,
  declinePublicOffer,
  getPublicOffer,
  type PublicOffer
} from "../services/recruitmentApi";
import { getApiErrorMessage } from "../utils/apiError";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
      <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
        <Icon size={13} /> {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}

export default function OfferResponse() {
  const { token } = useParams<{ token: string }>();
  const [offer, setOffer] = useState<PublicOffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setOffer(await getPublicOffer(token));
    } catch (e) {
      setLoadError(getApiErrorMessage(e, "This offer link is not valid."));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const respond = async (kind: "accept" | "decline") => {
    if (!token) return;
    try {
      setBusy(kind);
      setActionError(null);
      if (kind === "accept") await acceptPublicOffer(token);
      else await declinePublicOffer(token, reason.trim() || undefined);
      await load();
    } catch (e) {
      setActionError(getApiErrorMessage(e, "Something went wrong. Please try again."));
      await load();
    } finally {
      setBusy(null);
    }
  };

  const pdfHref = token ? `${api.defaults.baseURL}/offers/${token}/pdf` : "#";

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent_60%)]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{ background: "radial-gradient(55% 100% at 50% 0%, color-mix(in oklab, var(--brand) 20%, transparent), transparent)" }}
      />

      <div className="relative mx-auto max-w-2xl animate-fade-up">
        <div className="mb-6 flex justify-center">
          <Logo size="md" linkTo="/" />
        </div>

        <Card className="overflow-hidden p-6 shadow-lift sm:p-9">
          {loading && (
            <div className="flex flex-col items-center gap-3 py-14 text-sm font-medium text-slate-500">
              <span className="flex items-center gap-1.5">Opening your offer <LoaderDots /></span>
            </div>
          )}

          {!loading && loadError && (
            <div className="animate-pop py-6 text-center">
              <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-rose-500/12 text-rose-500">
                <AlertTriangle size={40} />
              </span>
              <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">Offer not found</h1>
              <p className="mt-2 text-sm text-slate-500">{loadError}</p>
            </div>
          )}

          {!loading && offer && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                {offer.company.logoUrl && (
                  <img src={offer.company.logoUrl} alt="" className="h-10 w-10 rounded-lg object-contain" />
                )}
                <Badge variant="info">{offer.company.name}</Badge>
              </div>

              {offer.status === "SENT" && (
                <>
                  <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Congratulations, {offer.candidateName.split(/\s+/)[0]}!
                  </h1>
                  <p className="mt-2 text-slate-600 dark:text-slate-400">
                    {offer.company.name} would like you to join as <strong className="text-slate-900 dark:text-white">{offer.designation}</strong>.
                    Review the details, then let them know your decision.
                  </p>
                </>
              )}

              {offer.status === "ACCEPTED" && (
                <div className="animate-pop py-4 text-center">
                  <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-500">
                    <PartyPopper size={40} />
                  </span>
                  <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">You have accepted the offer</h1>
                  <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
                    Welcome to {offer.company.name}! The HR team has been notified and will email your onboarding link, where
                    you will confirm your details and set up your account.
                  </p>
                </div>
              )}

              {offer.status === "DECLINED" && (
                <div className="animate-pop py-4 text-center">
                  <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-slate-500/12 text-slate-500">
                    <Handshake size={40} />
                  </span>
                  <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">You declined this offer</h1>
                  <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
                    Thank you for letting {offer.company.name} know. We wish you all the best.
                  </p>
                </div>
              )}

              {(offer.status === "WITHDRAWN" || offer.status === "EXPIRED") && (
                <div className="animate-pop py-4 text-center">
                  <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-500/12 text-amber-500">
                    <Clock size={40} />
                  </span>
                  <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">
                    {offer.status === "EXPIRED" ? "This offer has expired" : "This offer was withdrawn"}
                  </h1>
                  <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
                    Please contact {offer.company.name} if you are still interested in the role.
                  </p>
                </div>
              )}

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <Fact icon={BadgeCheck} label="Position" value={offer.designation} />
                <Fact icon={Handshake} label="Department" value={offer.department} />
                <Fact icon={CalendarDays} label="Joining date" value={longDate(offer.joiningDate)} />
                <Fact
                  icon={Clock}
                  label={offer.status === "SENT" ? "Respond by" : "Offer validity"}
                  value={longDate(offer.expiresAt)}
                />
              </div>

              <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 text-sm dark:border-slate-800">
                <div className="bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/60">
                  Monthly compensation
                </div>
                {[
                  ["Basic salary", offer.basicSalary],
                  ["House rent allowance", offer.hra],
                  ["Other allowances", offer.allowances]
                ].map(([label, value]) => (
                  <div key={label as string} className="flex justify-between border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">{label}</span>
                    <span className="font-medium text-slate-900 dark:text-white">{inr(value as number)}</span>
                  </div>
                ))}
                {offer.deductions > 0 && (
                  <div className="flex justify-between border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">Deductions</span>
                    <span className="font-medium text-rose-600">− {inr(offer.deductions)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/40">
                  <span className="font-semibold text-slate-900 dark:text-white">Net per month</span>
                  <span className="font-display text-lg font-semibold text-slate-900 dark:text-white">{inr(offer.netMonthly)}</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <a href={pdfHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-blue-600 hover:underline dark:text-blue-400">
                  <Download size={15} /> Download offer letter (PDF)
                </a>
                <Link to={`/verify-doc/${offer.verificationHash}`} className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                  <CheckCircle2 size={15} /> Verify this letter
                </Link>
              </div>

              {actionError && <div className="mt-5"><Alert>{actionError}</Alert></div>}

              {offer.status === "SENT" && (
                <div className="mt-6 space-y-3">
                  {!declining ? (
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <Button className="flex-1" loading={busy === "accept"} disabled={busy !== null} onClick={() => void respond("accept")}>
                        <CheckCircle2 size={17} /> Accept offer
                      </Button>
                      <Button variant="outline" className="flex-1" disabled={busy !== null} onClick={() => setDeclining(true)}>
                        <XCircle size={17} /> Decline
                      </Button>
                    </div>
                  ) : (
                    <div className="animate-pop space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                      <Textarea
                        label="Reason (optional)"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        rows={3}
                        placeholder="Let the team know why, if you would like to."
                      />
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" disabled={busy !== null} onClick={() => setDeclining(false)}>Go back</Button>
                        <Button variant="danger" loading={busy === "decline"} onClick={() => void respond("decline")}>
                          Confirm decline
                        </Button>
                      </div>
                    </div>
                  )}
                  <p className="text-center text-xs text-slate-500">
                    By accepting you confirm the position, compensation and joining date shown above.
                  </p>
                </div>
              )}
            </>
          )}
        </Card>

        <p className="mt-6 text-center text-xs text-slate-500">Secured by VeriDesk · this link is private to you</p>
      </div>
    </div>
  );
}
