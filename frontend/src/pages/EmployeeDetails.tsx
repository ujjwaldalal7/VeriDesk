import {
  ArrowLeft,
  CalendarDays,
  CreditCard,
  Mail,
  UserRound,
  Send
} from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { getEmployee, updateEmployee } from "../services/employeeApi";
import { createOnboardingInvite } from "../services/onboardingApi";
import { resignEmployeeWithClearances } from "../services/clearanceApi";

import type {
  Employee
} from "../types/employee";

import Card from "../components/ui/Card";
import Alert from "../components/ui/Alert";
import Avatar from "../components/ui/Avatar";
import { PageLoader } from "../components/ui/Loaders";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import Modal from "../components/ui/Modal";
import { EmployeeAssets, EmployeeLeaveBalances } from "../components/employee/EmployeeLeaveAssets";
import { getApiErrorMessage } from "../utils/apiError";
import { useAppSelector } from "../hooks/redux";
import { employeeStatusLabel } from "../utils/format";

const statusVariant = (
  status: Employee["status"]
) => {
  switch (status) {
    case "ACTIVE":
      return "success" as const;

    case "ONBOARDING":
      return "info" as const;

    case "INVITED":
      return "warning" as const;

    case "RESIGNED":
      return "danger" as const;

    case "OFFBOARDED":
      return "neutral" as const;

    default:
      return "neutral" as const;
  }
};

const formatDate = (date: string | null) => {
  if (!date) {
    return "—";
  }

  return new Date(date).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }
  );
};

const formatCurrency = (value: string | number) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value));
};

export default function EmployeeDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  const [employee, setEmployee] =
    useState<Employee | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [inviteMessage, setInviteMessage] =
    useState<string | null>(null);
  const [inviteError, setInviteError] =
    useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [offboardingOpen, setOffboardingOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [offboardingForm, setOffboardingForm] = useState({
    resignationDate: "",
    lastWorkingDay: ""
  });

  useEffect(() => {
    const fetchEmployee = async () => {
      if (!id) {
        setError("Employee ID is missing.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const response = await getEmployee(id);

        setEmployee(response.data);
      } catch (err: unknown) {
        setError(
          getApiErrorMessage(
            err,
            "Unable to load employee."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    const timer = window.setTimeout(() => void fetchEmployee(), 0);
    return () => window.clearTimeout(timer);
  }, [id]);

  const handleInvite = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!employee) {
      return;
    }

    try {
      setInviteLoading(true);
      setInviteError(null);
      setInviteMessage(null);

      const response = await createOnboardingInvite({
        employeeId: employee.id,
        email: inviteEmail.trim().toLowerCase()
      });

      const inviteUrl = `${window.location.origin}/onboarding/${response.data.token}`;

      try {
        await navigator.clipboard.writeText(inviteUrl);
      } catch {
        /* clipboard may be unavailable; the link is still shown below */
      }

      const mail = response.data.email;
      setInviteLink(inviteUrl);
      setInviteMessage(
        mail.status === "SENT"
          ? `Invitation emailed to ${inviteEmail.trim().toLowerCase()}. Link copied to clipboard.`
          : mail.status === "FAILED"
            ? "Invite created, but the email could not be delivered. Share the link below manually."
            : "Invite created. The email is saved in the Mailbox (no SMTP server configured) and the link is copied to your clipboard."
      );
    } catch (err: unknown) {
      setInviteError(
        getApiErrorMessage(
          err,
          "Unable to create onboarding invite."
        )
      );
    } finally {
      setInviteLoading(false);
    }
  };

  const openEdit = () => {
    if (!employee) {
      return;
    }

    setEditForm({
      employeeCode: employee.employeeCode,
      firstName: employee.firstName,
      lastName: employee.lastName,
      department: employee.department,
      designation: employee.designation,
      joiningDate: employee.joiningDate.slice(0, 10),
      basicSalary: String(employee.basicSalary),
      hra: String(employee.hra),
      allowances: String(employee.allowances),
      deductions: String(employee.deductions)
    });
    setActionError(null);
    setEditOpen(true);
  };

  const handleEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!employee) {
      return;
    }

    try {
      setActionLoading(true);
      setActionError(null);
      const response = await updateEmployee(employee.id, {
        ...editForm,
        basicSalary: Number(editForm.basicSalary),
        hra: Number(editForm.hra),
        allowances: Number(editForm.allowances),
        deductions: Number(editForm.deductions)
      });
      setEmployee(response.data);
      setEditOpen(false);
    } catch (err: unknown) {
      setActionError(getApiErrorMessage(err, "Unable to update employee."));
    } finally {
      setActionLoading(false);
    }
  };

  const handleOffboarding = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!employee) {
      return;
    }

    try {
      setActionLoading(true);
      setActionError(null);
      const response = await resignEmployeeWithClearances(employee.id, offboardingForm);
      setEmployee(response.data.employee);
      setOffboardingOpen(false);
    } catch (err: unknown) {
      setActionError(getApiErrorMessage(err, "Unable to start offboarding."));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <PageLoader label="Loading employee" />
    );
  }

  if (error || !employee) {
    return (
      <div className="px-4 py-8">
        <div className="mx-auto max-w-3xl">
          <Button
            variant="ghost"
            onClick={() => navigate("/employees")}
          >
            <ArrowLeft size={18} />
            Back to Employees
          </Button>

          <div className="mt-6">
            <Alert>
              <strong>Unable to load employee.</strong> {error || "Employee not found."}
            </Alert>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">

        {/* Back */}
        <Link
          to="/employees"
          className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft size={17} />
          Back to Employees
        </Link>

        {/* Header */}
        <Card className="overflow-hidden">
          <div
            aria-hidden="true"
            className="h-24 w-full"
            style={{ background: "linear-gradient(120deg, var(--brand), var(--brand-2))" }}
          />
          <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-end sm:justify-between">

            <div className="flex items-end gap-4">
              <Avatar name={`${employee.firstName} ${employee.lastName}`} size="xl" className="-mt-10 !h-20 !w-20 !text-2xl !ring-4" />

              <div className="pb-1">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {employee.firstName}{" "}
                  {employee.lastName}
                </h1>

                <p className="mt-0.5 font-mono text-sm text-slate-500 dark:text-slate-400">
                  {employee.employeeCode}
                </p>
              </div>
            </div>

            <Badge
              variant={statusVariant(
                employee.status
              )}
            >
              {employeeStatusLabel(employee.status)}
            </Badge>

            <div className="flex flex-wrap gap-2">
            {isAdmin && <Button type="button" variant="secondary" onClick={openEdit}>
              Edit Employee
            </Button>}
            {isAdmin && employee.status === "ACTIVE" && (
              <Button type="button" variant="danger" onClick={() => {
                setActionError(null);
                setOffboardingForm({ resignationDate: "", lastWorkingDay: "" });
                setOffboardingOpen(true);
              }}>
                Start Offboarding
              </Button>
            )}
            {isAdmin && !employee.userId && (
              <Button
                type="button"
                onClick={() => {
                  setInviteOpen(true);
                  setInviteEmail(employee.email || "");
                  setInviteError(null);
                  setInviteMessage(null);
                  setInviteLink(null);
                }}
              >
                <Send size={17} />
                Issue Invite
              </Button>
            )}
            </div>
          </div>
        </Card>

        {/* Basic information */}
        <section className="mt-6">
          <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
            Employee Information
          </h2>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-start gap-3">
                <UserRound
                  size={19}
                  className="mt-0.5 text-slate-400"
                />

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Employee Code
                  </p>

                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                    {employee.employeeCode}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-start gap-3">
                <Mail
                  size={19}
                  className="mt-0.5 text-slate-400"
                />

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Account
                  </p>

                  <p className="mt-1 break-all text-sm font-medium text-slate-900 dark:text-white">
                    {employee.user?.email ||
                      "No employee account yet"}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-start gap-3">
                <UserRound
                  size={19}
                  className="mt-0.5 text-slate-400"
                />

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Department
                  </p>

                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                    {employee.department}
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-start gap-3">
                <UserRound
                  size={19}
                  className="mt-0.5 text-slate-400"
                />

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Designation
                  </p>

                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                    {employee.designation}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* Employment dates */}
        <section className="mt-8">
          <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
            Employment Timeline
          </h2>

          <Card className="p-5">
            <div className="grid gap-6 sm:grid-cols-3">

              <div className="flex gap-3">
                <CalendarDays
                  size={19}
                  className="mt-0.5 text-slate-400"
                />

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Joining Date
                  </p>

                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                    {formatDate(
                      employee.joiningDate
                    )}
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <CalendarDays
                  size={19}
                  className="mt-0.5 text-slate-400"
                />

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Resignation Date
                  </p>

                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                    {formatDate(
                      employee.resignationDate
                    )}
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <CalendarDays
                  size={19}
                  className="mt-0.5 text-slate-400"
                />

                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Last Working Day
                  </p>

                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                    {formatDate(
                      employee.lastWorkingDay
                    )}
                  </p>
                </div>
              </div>

            </div>
          </Card>
        </section>

        {/* Salary */}
        <section className="mt-8">
          <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
            Compensation
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Basic Salary
              </p>

              <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                {formatCurrency(
                  employee.basicSalary
                )}
              </p>
            </Card>

            <Card className="p-5">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                HRA
              </p>

              <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                {formatCurrency(employee.hra)}
              </p>
            </Card>

            <Card className="p-5">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Allowances
              </p>

              <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                {formatCurrency(
                  employee.allowances
                )}
              </p>
            </Card>

            <Card className="p-5">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Deductions
              </p>

              <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                {formatCurrency(
                  employee.deductions
                )}
              </p>
            </Card>
          </div>
        </section>

        {["ACTIVE", "RESIGNED", "OFFBOARDED"].includes(employee.status) && (
          <EmployeeLeaveBalances employeeId={employee.id} />
        )}

        {!["INVITED", "ONBOARDING"].includes(employee.status) && (
          <EmployeeAssets employeeId={employee.id} exiting={employee.status === "RESIGNED"} />
        )}

        {/* Sensitive information */}
        <section className="mt-8">
          <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
            Additional Information
          </h2>

          <Card className="p-5">
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">

              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Bank Account
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <CreditCard
                    size={17}
                    className="text-slate-400"
                  />

                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    {employee.bankAccountNo ||
                      "Not provided"}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  IFSC
                </p>

                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                  {employee.bankIfsc ||
                    "Not provided"}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  PAN
                </p>

                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                  {employee.panCard ||
                    "Not provided"}
                </p>
              </div>

            </div>
          </Card>
        </section>

      </div>

      <Modal
        open={inviteOpen}
        onClose={() => {
          if (!inviteLoading) {
            setInviteOpen(false);
          }
        }}
        title="Issue Onboarding Invite"
        description="Enter the employee email once to create a public onboarding link."
      >
        <form
          onSubmit={handleInvite}
          className="space-y-5"
        >
          {(inviteError || inviteMessage) && (
            <div
              className={[
                "rounded-lg border px-4 py-3 text-sm",
                inviteError
                  ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300"
              ].join(" ")}
            >
              {inviteError || inviteMessage}
            </div>
          )}

          {inviteLink && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="break-all font-mono text-xs text-slate-600 dark:text-slate-300">
                {inviteLink}
              </p>
              <Link
                to="/mailbox"
                className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                View this email in the Mailbox
              </Link>
            </div>
          )}

          <Input
            label="Employee Email"
            type="email"
            value={inviteEmail}
            onChange={(event) =>
              setInviteEmail(event.target.value)
            }
            placeholder="employee@company.com"
            required
          />

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setInviteOpen(false)}
              disabled={inviteLoading}
            >
              Close
            </Button>
            <Button
              type="submit"
              disabled={inviteLoading}
            >
              <Send size={17} />
              {inviteLoading
                ? "Creating..."
                : "Create Invite"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={editOpen} onClose={() => !actionLoading && setEditOpen(false)} title="Edit Employee">
        <form onSubmit={handleEdit} className="grid gap-4 sm:grid-cols-2">
          {actionError && <p className="sm:col-span-2 text-sm text-red-600">{actionError}</p>}
          {[["employeeCode", "Employee Code"], ["firstName", "First Name"], ["lastName", "Last Name"], ["department", "Department"], ["designation", "Designation"], ["joiningDate", "Joining Date"], ["basicSalary", "Basic Salary"], ["hra", "HRA"], ["allowances", "Allowances"], ["deductions", "Deductions"]].map(([key, label]) => <Input key={key} label={label} type={key === "joiningDate" ? "date" : ["basicSalary", "hra", "allowances", "deductions"].includes(key) ? "number" : "text"} min={["basicSalary", "hra", "allowances", "deductions"].includes(key) ? 0 : undefined} step={["basicSalary", "hra", "allowances", "deductions"].includes(key) ? "0.01" : undefined} value={editForm[key] ?? ""} onChange={(event) => setEditForm((current) => ({ ...current, [key]: event.target.value }))} required />)}
          <div className="sm:col-span-2 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setEditOpen(false)} disabled={actionLoading}>Cancel</Button><Button type="submit" disabled={actionLoading}>{actionLoading ? "Saving..." : "Save Changes"}</Button></div>
        </form>
      </Modal>

      <Modal open={offboardingOpen} onClose={() => !actionLoading && setOffboardingOpen(false)} title="Start Offboarding" description="This will mark the employee as RESIGNED and start the IT, Finance and HR clearance process.">
        <form onSubmit={handleOffboarding} className="space-y-4">
          {actionError && <p className="text-sm text-red-600">{actionError}</p>}
          <Input label="Resignation Date" type="date" min={employee.joiningDate.slice(0, 10)} value={offboardingForm.resignationDate} onChange={(event) => setOffboardingForm((current) => ({ ...current, resignationDate: event.target.value }))} required />
          <Input label="Last Working Day" type="date" min={offboardingForm.resignationDate || employee.joiningDate.slice(0, 10)} value={offboardingForm.lastWorkingDay} onChange={(event) => setOffboardingForm((current) => ({ ...current, lastWorkingDay: event.target.value }))} required />
          <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setOffboardingOpen(false)} disabled={actionLoading}>Cancel</Button><Button type="submit" variant="danger" disabled={actionLoading}>{actionLoading ? "Starting..." : "Confirm Offboarding"}</Button></div>
        </form>
      </Modal>
    </div>
  );
}
