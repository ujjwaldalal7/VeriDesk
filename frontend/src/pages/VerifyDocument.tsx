import {
  AlertTriangle,
  ScanSearch,
  ShieldCheck,
  ShieldX
} from "lucide-react";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import Alert from "../components/ui/Alert";
import Badge from "../components/ui/Badge";
import Card from "../components/ui/Card";
import { LoaderDots } from "../components/ui/Loaders";
import Logo from "../components/ui/Logo";
import { verifyDocumentHash } from "../services/verificationApi";
import type { VerificationResponse } from "../services/verificationApi";
import { getApiErrorMessage } from "../utils/apiError";

export default function VerifyDocument() {
  const { hash } = useParams<{ hash: string }>();
  const [data, setData] = useState<
    VerificationResponse["data"] | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    const verify = async () => {
      if (!hash) {
        setError("Verification hash is missing.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const response = await verifyDocumentHash(hash);
        setData(response.data);
      } catch (err: unknown) {
        setError(
          getApiErrorMessage(
            err,
            "Document not found or verification hash is invalid."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    void verify();
  }, [hash]);

  const revoked = data?.status === "REVOKED";

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent_60%)]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{ background: `radial-gradient(55% 100% at 50% 0%, ${revoked ? "rgb(244 63 94 / 0.18)" : "color-mix(in oklab, var(--brand) 20%, transparent)"}, transparent)` }}
      />
      <div className="relative mx-auto max-w-3xl animate-fade-up">
        <div className="mb-6 flex justify-center">
          <Logo size="md" linkTo="/" />
        </div>
        <Card className="overflow-hidden p-6 shadow-lift sm:p-9">
          {loading && (
            <div className="flex flex-col items-center gap-4 py-14">
              <div className="relative flex h-20 w-20 items-center justify-center">
                <span className="absolute inset-0 animate-orbit rounded-full border-2 border-transparent border-t-blue-600" />
                <span className="absolute inset-0 rounded-full border-2 border-blue-600/15" />
                <ScanSearch size={30} className="text-blue-600" />
              </div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-slate-500">
                Checking the record <LoaderDots />
              </p>
            </div>
          )}

          {!loading && error && (
            <div className="animate-pop py-6 text-center">
              <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-rose-500/12 text-rose-500">
                <AlertTriangle size={40} />
              </span>
              <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">
                Verification Failed
              </h1>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {error}
              </p>
            </div>
          )}

          {!loading && data && (
            <div>
              <div className="mb-8 flex flex-col items-center text-center">
                <span
                  className={`relative flex h-20 w-20 animate-pop items-center justify-center rounded-full ${
                    revoked ? "bg-rose-500/12 text-rose-500" : "bg-emerald-500/12 text-emerald-500"
                  }`}
                >
                  <span className={`absolute inset-0 animate-ping-soft rounded-full ${revoked ? "bg-rose-500/20" : "bg-emerald-500/20"}`} />
                  {revoked ? <ShieldX size={40} className="relative" /> : <ShieldCheck size={40} className="relative" />}
                </span>
                <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {revoked ? "This document was revoked" : "Authentic document"}
                </h1>
                <p className="mt-1.5 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  {data.company.logoUrl && (
                    <img src={data.company.logoUrl} alt="" className="h-5 max-w-20 object-contain" />
                  )}
                  Issued by <strong className="text-slate-700 dark:text-slate-200">{data.company.name}</strong>
                </p>
              </div>

              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-6 dark:border-slate-700 dark:bg-slate-800/30">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Document Status
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <Badge
                        variant={
                          revoked ? "danger" : "success"
                        }
                      >
                        {data.status}
                      </Badge>
                    </div>
                  </div>

                  <p className="text-right font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {data.documentNumber}
                  </p>
                </div>

                <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-slate-400">
                      Document Type
                    </dt>
                    <dd className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                      {data.documentType}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-slate-400">
                      Issued
                    </dt>
                    <dd className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                      {new Date(
                        data.issuedAt
                      ).toLocaleDateString("en-IN")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-slate-400">
                      Employee
                    </dt>
                    <dd className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                      {data.employee.firstName}{" "}
                      {data.employee.lastName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wider text-slate-400">
                      Designation
                    </dt>
                    <dd className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                      {data.employee.designation}
                    </dd>
                  </div>
                </dl>

                {revoked && data.revokedAt && (
                  <div className="mt-6">
                    <Alert>
                      This document was revoked on {new Date(data.revokedAt).toLocaleString("en-IN")}.
                    </Alert>
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
