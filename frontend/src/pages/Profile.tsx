import { useEffect, useState } from "react";
import type {
  ChangeEvent,
  FormEvent
} from "react";
import { Save } from "lucide-react";
import { useNavigate } from "react-router-dom";

import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import Alert from "../components/ui/Alert";
import Avatar from "../components/ui/Avatar";
import PageHeader from "../components/ui/PageHeader";
import Input from "../components/ui/Input";
import {
  getMyProfile,
  updateMyProfile
} from "../services/employeeApi";
import { useAppDispatch, useAppSelector } from "../hooks/redux";
import { logout } from "../store/slices/authSlice";
import type { Employee } from "../types/employee";
import { getApiErrorMessage } from "../utils/apiError";
import { changePassword } from "../services/passwordApi";

interface ProfileForm {
  firstName: string;
  lastName: string;
  bankAccountNo: string;
  bankIfsc: string;
  panCard: string;
}

const toForm = (
  employee: Employee | null
): ProfileForm => ({
  firstName: employee?.firstName || "",
  lastName: employee?.lastName || "",
  bankAccountNo: employee?.bankAccountNo || "",
  bankIfsc: employee?.bankIfsc || "",
  panCard: employee?.panCard || ""
});

export default function Profile() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector(
    (state) => state.auth.user
  );
  const tenant = useAppSelector(
    (state) => state.tenant.current
  );
  const [employee, setEmployee] =
    useState<Employee | null>(null);
  const [form, setForm] =
    useState<ProfileForm>(() => toForm(null));
  const [loading, setLoading] =
    useState(user?.role === "EMPLOYEE");
  const [saving, setSaving] = useState(false);
  const [error, setError] =
    useState<string | null>(null);
  const [message, setMessage] =
    useState<string | null>(null);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [passwordSaving, setPasswordSaving] = useState(false);

  useEffect(() => {
    const loadProfile = async () => {
      if (user?.role !== "EMPLOYEE") {
        return;
      }

      try {
        setLoading(true);
        setError(null);
        const response = await getMyProfile();
        setEmployee(response.data);
        setForm(toForm(response.data));
      } catch (err: unknown) {
        setError(
          getApiErrorMessage(
            err,
            "Unable to load employee profile."
          )
        );
      } finally {
        setLoading(false);
      }
    };

    void loadProfile();
  }, [user?.role]);

  const handleChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const handlePasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      setPasswordSaving(true);
      setError(null);
      await changePassword(passwordForm);
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setMessage("Password changed. Please sign in again.");
      window.setTimeout(() => {
        dispatch(logout());
        navigate("/login", { replace: true });
      }, 700);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "Unable to change password."));
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError(null);
      setMessage(null);
      const response = await updateMyProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        bankAccountNo:
          form.bankAccountNo.trim() || null,
        bankIfsc:
          form.bankIfsc.trim().toUpperCase() || null,
        panCard:
          form.panCard.trim().toUpperCase() || null
      });
      setEmployee(response.data);
      setMessage("Profile updated.");
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to update profile."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Account" title="Your profile" description="Personal details, bank information and password." />

        <Card className="mb-6 flex items-center gap-5 p-6">
          <Avatar name={user?.email || "User"} size="xl" />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-bold text-slate-900 dark:text-white">{user?.email}</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {user?.role?.replace("_", " ")} at {tenant?.name || "your workspace"}
            </p>
          </div>
        </Card>

        {user?.employeeStatus === "OFFBOARDED" && (
          <div className="mb-6">
            <Alert tone="warning">
              Your employment has ended. You can continue accessing your profile, payslips and employment documents.
            </Alert>
          </div>
        )}

        {(error || message) && (
          <div className="mb-6">
            <Alert tone={error ? "error" : "success"}>{error || message}</Alert>
          </div>
        )}

        {user?.role !== "EMPLOYEE" ? (
          <Card className="p-6">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wider text-slate-400">
                  Role
                </dt>
                <dd className="mt-1 text-sm text-slate-900 dark:text-white">
                  {user?.role}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-slate-400">
                  Tenant
                </dt>
                <dd className="mt-1 text-sm text-slate-900 dark:text-white">
                  {tenant?.name || "Workspace"}
                </dd>
              </div>
            </dl>
          </Card>
        ) : loading ? (
          <Card className="space-y-4 p-6">
            <div className="skeleton h-11 w-full" />
            <div className="skeleton h-11 w-full" />
            <div className="skeleton h-11 w-2/3" />
          </Card>
        ) : (
          <Card className="p-6">
            <form
              onSubmit={handleSubmit}
              className="space-y-5"
            >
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
                />
                <Input
                  name="bankIfsc"
                  label="IFSC"
                  value={form.bankIfsc}
                  onChange={handleChange}
                />
                <Input
                  name="panCard"
                  label="PAN"
                  value={form.panCard}
                  onChange={handleChange}
                />
                <Input
                  label="Employee Code"
                  value={employee?.employeeCode || ""}
                  disabled
                />
              </div>

              <Button type="submit" loading={saving}>
                {!saving && <Save size={17} />}
                {saving ? "Saving..." : "Save Profile"}
              </Button>
            </form>
          </Card>
        )}

        <Card className="mt-6 p-6"><h2 className="text-lg font-bold text-slate-900 dark:text-white">Change password</h2><form onSubmit={handlePasswordChange} className="mt-4 grid gap-4 sm:grid-cols-3"><Input label="Current Password" type="password" required value={passwordForm.currentPassword} onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })} /><Input label="New Password" type="password" minLength={8} required value={passwordForm.newPassword} onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })} /><Input label="Confirm Password" type="password" minLength={8} required value={passwordForm.confirmPassword} onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })} /><div className="sm:col-span-3"><Button type="submit" loading={passwordSaving}>{passwordSaving ? "Changing..." : "Change Password"}</Button></div></form></Card>
      </div>
    </div>
  );
}
