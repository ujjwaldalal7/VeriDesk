import { Copy, ExternalLink, Inbox, Mail, RefreshCw, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import {
  getMail,
  listMail,
  type MailDetail,
  type MailListResponse,
  type MailSummary
} from "../services/mailApi";
import { getApiErrorMessage } from "../utils/apiError";

const statusBadge = (status: MailSummary["status"]) =>
  status === "SENT" ? (
    <Badge variant="success">Delivered</Badge>
  ) : status === "FAILED" ? (
    <Badge variant="danger">Failed</Badge>
  ) : (
    <Badge variant="info">Captured</Badge>
  );

const timeAgo = (iso: string) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleDateString();
};

export default function Mailbox() {
  const toast = useToast();

  const [messages, setMessages] = useState<MailSummary[]>([]);
  const [delivery, setDelivery] =
    useState<MailListResponse["data"]["delivery"] | null>(null);
  const [selected, setSelected] = useState<MailDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await listMail();
      setMessages(response.data.messages);
      setDelivery(response.data.delivery);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to load mailbox."));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const open = async (id: string) => {
    try {
      const response = await getMail(id);
      setSelected(response.data);
      setMessages((current) =>
        current.map((m) =>
          m.id === id ? { ...m, readAt: m.readAt ?? new Date().toISOString() } : m
        )
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Unable to open email."));
    }
  };

  const copyLink = async (link: string) => {
    await navigator.clipboard.writeText(link);
    toast.success("Link copied");
  };

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Administration"
          title="Mailbox"
          description="Every email VeriDesk sends is recorded here, so you can review exactly what employees receive."
          actions={
            <Button variant="outline" onClick={load} disabled={loading}>
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </Button>
          }
        />

        {delivery && (
          <Card className="mb-5 flex items-start gap-3 p-4">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
              <Send size={17} />
            </span>
            <div className="text-sm">
              {delivery.mode === "smtp" ? (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Live delivery is on
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Emails are sent through your SMTP provider
                    {delivery.redirectTo
                      ? ` and redirected to ${delivery.redirectTo} (demo mode).`
                      : "."}{" "}
                    A copy is always kept here.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Demo mailbox mode
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    No SMTP server is configured, so emails are captured here
                    instead of being sent. Open any message to see the exact
                    email and its secure link.
                  </p>
                </>
              )}
            </div>
          </Card>
        )}

        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* List */}
          <Card className="overflow-hidden">
            {loading && messages.length === 0 ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : messages.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="No emails yet"
                description="Issue an onboarding invite from an employee profile and it will show up here."
              />
            ) : (
              <ul className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {messages.map((message) => (
                  <li key={message.id}>
                    <button
                      type="button"
                      onClick={() => open(message.id)}
                      className={[
                        "w-full px-4 py-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50",
                        selected?.id === message.id
                          ? "bg-blue-50/60 dark:bg-blue-500/5"
                          : ""
                      ].join(" ")}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-sm ${
                            message.readAt
                              ? "font-medium text-slate-700 dark:text-slate-300"
                              : "font-semibold text-slate-900 dark:text-white"
                          }`}
                        >
                          {message.toEmail}
                        </p>
                        <span className="shrink-0 text-xs text-slate-400">
                          {timeAgo(message.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-sm text-slate-600 dark:text-slate-400">
                        {message.subject}
                      </p>
                      <div className="mt-2">{statusBadge(message.status)}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Preview */}
          <Card className="min-h-[420px] overflow-hidden">
            {!selected ? (
              <EmptyState
                icon={Mail}
                title="Select an email"
                description="Choose a message on the left to preview it exactly as the recipient sees it."
              />
            ) : (
              <div className="flex h-full flex-col">
                <div className="border-b border-slate-100 p-5 dark:border-slate-800">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">
                        {selected.subject}
                      </h2>
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        To {selected.toEmail} ·{" "}
                        {new Date(selected.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {statusBadge(selected.status)}
                  </div>

                  {selected.error && (
                    <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
                      Delivery error: {selected.error}
                    </p>
                  )}

                  {selected.link && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => copyLink(selected.link!)}>
                        <Copy size={14} /> Copy link
                      </Button>
                      <a
                        href={selected.link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-soft transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ExternalLink size={14} /> Open link
                      </a>
                    </div>
                  )}
                </div>

                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={selected.html}
                  className="min-h-[520px] w-full flex-1 bg-slate-100"
                />
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
