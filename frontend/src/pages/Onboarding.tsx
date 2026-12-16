import { useEffect, useState } from "react";
import type {
  ChangeEvent,
  FormEvent
} from "react";
import { CheckCircle2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Alert from "../components/ui/Alert";
import { Spinner } from "../components/ui/Loaders";
import Logo from "../components/ui/Logo";
import Input from "../components/ui/Input";
import {
  completeOnboarding,
  validateOnboardingInvite
} from "../services/onboardingApi";
import type { AuthTenant } from "../types/auth";
import { getApiErrorMessage } from "../utils/apiError";

interface OnboardingForm {
  firstName: string;
  lastName: string;
  bankAccountNo: string;
  bankIfsc: string;
  panCard: string;
  password: string;
  confirmPassword: string;
}

const initialForm: OnboardingForm = {
  firstName: "",
  lastName: "",
  bankAccountNo: "",
  bankIfsc: "",
  panCard: "",
  password: "",
  confirmPassword: ""
};

export default function Onboarding() {
  const { token } = useParams<{ token: string }>();
  const [tenant, setTenant] =
    useState<AuthTenant | null>(null);
  const [email, setEmail] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [form, setForm] =
    useState<OnboardingForm>(initialForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    const validate = async () => {
      if (!token) {
        setError("Onboarding token is missing.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const response =
          await validateOnboardingInvite(token);
        setTenant(response.data.tenant);
        setEmail(response.data.email);
        setExpiresAt(response.data.expiresAt);
      } catch (err: unknown) {
        setError(
          getApiErrorMessage(
            err,
            "Invitation is invalid or expired."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    void validate();
  }, [token]);

  const handleChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!token) {
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      await completeOnboarding(token, {
        ...form,
        bankIfsc: form.bankIfsc.toUpperCase(),
        panCard: form.panCard.toUpperCase()
      });

      setCompleted(true);
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to complete onboarding."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent_60%)]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{ background: "radial-gradient(55% 100% at 50% 0%, color-mix(in oklab, var(--brand) 20%, transparent), transparent)" }}
      />
      <div className="relative mx-auto max-w-3xl animate-fade-up">
        <div className="mb-6 flex justify-center">
          <Logo size="md" linkTo="" logoUrl={tenant?.logoUrl} name={tenant?.name || "VeriDesk"} />
        </div>
        <Card className="overflow-hidden p-6 shadow-lift sm:p-9">
          {tenant && (
            <div className="mb-8">
              <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-700 dark:text-blue-300">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-600" /> Employee onboarding
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Welcome to {tenant.name}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Confirm your details and set a password to activate your account.
              </p>
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center gap-3 py-10 text-sm font-medium text-slate-500">
              <Spinner size={20} className="text-blue-600" /> Validating your invitation
            </div>
          )}

          {!loading && error && !tenant && (
            <Alert>{error}</Alert>
          )}

          {completed && (
            <div className="animate-pop py-4 text-center">
              <span className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-500">
                <span className="absolute inset-0 animate-ping-soft rounded-full bg-emerald-500/20" />
                <CheckCircle2 size={44} className="relative" />
              </span>
              <h2 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white">
                Onboarding completed
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Your employee account is active. You can now
                sign in with your email and password.
              </p>
              <Link
                to="/login"
                className="mt-7 inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-blue-500 to-blue-700 px-6 py-3 text-sm font-bold text-white shadow-glow ring-1 ring-inset ring-white/20 transition hover:brightness-110 active:scale-[0.97]"
              >
                Go to Login
              </Link>
            </div>
          )}

          {!loading && tenant && !completed && (
            <form
              onSubmit={handleSubmit}
              className="space-y-5"
            >
              <div className="rounded-2xl border border-blue-500/20 bg-blue-500/8 p-4 text-sm text-slate-700 dark:text-slate-300">
                Invitation for <strong>{email}</strong>
                {expiresAt &&
                  `, expires ${new Date(
                    expiresAt
                  ).toLocaleString("en-IN")}`}
              </div>

              {error && <Alert>{error}</Alert>}

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  name="firstName"
                  label="First Name"
                  value={form.firstName}
                  onChange={handleChange}
                  required
                />
                <Input
                  name="lastName"
                  label="Last Name"
                  value={form.lastName}
                  onChange={handleChange}
                  required
                />
                <Input
                  name="bankAccountNo"
                  label="Bank Account Number"
                  value={form.bankAccountNo}
                  onChange={handleChange}
                  required
                />
                <Input
                  name="bankIfsc"
                  label="IFSC"
                  value={form.bankIfsc}
                  onChange={handleChange}
                  required
                />
                <Input
                  name="panCard"
                  label="PAN"
                  value={form.panCard}
                  onChange={handleChange}
                  required
                />
                <Input
                  name="password"
                  type="password"
                  label="Password"
                  minLength={8}
                  value={form.password}
                  onChange={handleChange}
                  required
                />
                <div className="sm:col-span-2">
                  <Input
                    name="confirmPassword"
                    type="password"
                    label="Confirm Password"
                    minLength={8}
                    value={form.confirmPassword}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                loading={submitting}
                className="w-full sm:w-auto"
              >
                {submitting
                  ? "Completing..."
                  : "Complete Onboarding"}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
