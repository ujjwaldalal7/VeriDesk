import {
  Search,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  RefreshCw
} from "lucide-react";
import { useEffect, useState ,type ChangeEvent} from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Select from "../components/ui/Select";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";

import {
  useAppDispatch,
  useAppSelector
} from "../hooks/redux";

import {
  fetchEmployees,
  setSearch,
  setStatus,
  setDepartment,
  setPage
} from "../store/slices/employeeSlice";

import type {
  EmployeeStatus
} from "../types/employee";

import Modal from "../components/ui/Modal";
import { useToast } from "../components/ui/Toast";
import Alert from "../components/ui/Alert";
import Avatar from "../components/ui/Avatar";
import EmptyState from "../components/ui/EmptyState";
import PageHeader from "../components/ui/PageHeader";
import { createEmployee } from "../services/employeeApi";
import { getApiErrorMessage } from "../utils/apiError";
import { employeeStatusLabel } from "../utils/format";

const statusVariant = (
  status: EmployeeStatus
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

const formatDate = (date: string) => {
  return new Date(date).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }
  );
};

interface EmployeeForm {
  employeeCode: string;
  email: string;
  firstName: string;
  lastName: string;
  department: string;
  designation: string;
  joiningDate: string;
  basicSalary: string;
  hra: string;
  allowances: string;
  deductions: string;
  sendInvite: boolean;
}

const initialForm: EmployeeForm = {
  employeeCode: "",
  email: "",
  firstName: "",
  lastName: "",
  department: "",
  designation: "",
  joiningDate: "",
  basicSalary: "0",
  hra: "0",
  allowances: "0",
  deductions: "0",
  sendInvite: false
};


export default function Employees() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "HR_ADMIN";

  const {
    employees,
    page,
    total,
    totalPages,
    hasNextPage,
    hasPreviousPage,
    search,
    status,
    department,
    loading,
    error
  } = useAppSelector(
    (state) => state.employees
  );

  // Departments offered in the filter: the usual ones plus whatever the data contains.
  const departmentOptions = Array.from(
    new Set([
      "IT",
      "HR",
      "FINANCE",
      "SALES",
      "MARKETING",
      ...employees.map((e) => e.department),
      ...(department ? [department] : [])
    ])
  ).sort();

  useEffect(() => {
    dispatch(
      fetchEmployees({
        page,
        limit: 10,
        search: search || undefined,
        status: status || undefined,
        department:
          department || undefined
      })
    );
  }, [
    dispatch,
    page,
    search,
    status,
    department
  ]);

  const handleSearchChange = (
    value: string
  ) => {
    dispatch(setSearch(value));
    dispatch(setPage(1));
  };

  const handleStatusChange = (
    value: string
  ) => {
    dispatch(setStatus(value === "" ? "" : value as EmployeeStatus));
    dispatch(setPage(1));
  };

  const handleDepartmentChange = (
    value: string
  ) => {
    dispatch(setDepartment(value));
    dispatch(setPage(1));
  };

  const handleRefresh = () => {
    dispatch(
      fetchEmployees({
        page,
        limit: 10,
        search: search || undefined,
        status: status || undefined,
        department:
          department || undefined
      })
    );
  };

  const navigate = useNavigate();

  const toast = useToast();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [form, setForm] = useState<EmployeeForm>(initialForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);


  const handleFormChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const closeCreateModal = () => {
    if (creating) {
      return;
    }

    setCreateModalOpen(false);
    setForm(initialForm);
    setFormError(null);
  };

  const handleCreateEmployee = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setFormError(null);

    if (form.sendInvite && !form.email.trim()) {
      setFormError("Enter the employee's email to send the offer letter and onboarding link.");
      return;
    }

    if (
      !form.employeeCode ||
      !form.firstName ||
      !form.lastName ||
      !form.department ||
      !form.designation ||
      !form.joiningDate
    ) {
      setFormError(
        "Please fill in all required fields."
      );

      return;
    }

    try {
      setCreating(true);

      const result = await createEmployee({
        employeeCode: form.employeeCode.trim(),
        email: form.email.trim() || undefined,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        department: form.department,
        designation: form.designation.trim(),
        joiningDate: form.joiningDate,
        basicSalary: Number(form.basicSalary) || 0,
        hra: Number(form.hra) || 0,
        allowances:
          Number(form.allowances) || 0,
        deductions:
          Number(form.deductions) || 0,
        sendInvite: form.sendInvite
      });

      if (form.sendInvite) {
        if (result.invite) {
          toast.success(
            ["SENT", "QUEUED"].includes(result.invite.emailStatus)
              ? `Offer letter and onboarding link emailed to ${form.email.trim()}.`
              : "Offer letter and onboarding link saved in the Mailbox."
          );
        } else if (result.inviteError) {
          toast.error(`Employee created, but the invite failed: ${result.inviteError}`);
        }
      } else {
        toast.success("Employee saved. Send an invite from their profile when ready.");
      }

      setCreateModalOpen(false);
      setForm(initialForm);

      await dispatch(
        fetchEmployees({
          page,
          limit: 10,
          search: search || undefined,
          status: status || undefined,
          department:
            department || undefined
        })
      ).unwrap();
    } catch (error) {
      setFormError(getApiErrorMessage(error, "Unable to create employee."));
    } finally {
      setCreating(false);
    }
  };
  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="People"
          title="Employees"
          description="Everyone in your organisation: search, filter and open a profile."
          actions={
            isAdmin ? (
              <Button
                onClick={() => {
                  setFormError(null);
                  setForm(initialForm);
                  setCreateModalOpen(true);
                }}
              >
                <UserPlus size={18} />
                Add Employee
              </Button>
            ) : undefined
          }
        />

        {/* Filters */}
        <Card className="mb-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">

            <div className="md:col-span-2">
              <Input
                label="Search"
                placeholder="Search by name, code or department..."
                value={search}
                onChange={(event) =>
                  handleSearchChange(
                    event.target.value
                  )
                }
              />
            </div>

            <Select
              label="Status"
              value={status}
              onChange={(event) =>
                handleStatusChange(
                  event.target.value
                )
              }
            >
              <option value="">
                All statuses
              </option>

              <option value="INVITED">
                Not invited yet
              </option>

              <option value="ONBOARDING">
                Onboarding
              </option>

              <option value="ACTIVE">
                Active
              </option>

              <option value="RESIGNED">
                Resigned
              </option>

              <option value="OFFBOARDED">
                Offboarded
              </option>
            </Select>

            <Select
              label="Department"
              value={department}
              onChange={(event) =>
                handleDepartmentChange(
                  event.target.value
                )
              }
            >
              <option value="">
                All departments
              </option>

              {departmentOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        {/* Error */}
        {error && (
          <div className="mb-6 space-y-3">
            <Alert>
              <strong>Unable to load employees.</strong> {error}
            </Alert>
            <Button variant="outline" size="sm" onClick={handleRefresh}>
              <RefreshCw size={15} />
              Try Again
            </Button>
          </div>
        )}

        {/* Table */}
        <Card className="overflow-hidden">

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">

              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Employee
                  </th>

                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Department
                  </th>

                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Designation
                  </th>

                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Joining Date
                  </th>

                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Status
                  </th>

                  <th className="px-5 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">

                {loading &&
                  Array.from({ length: 5 }).map((_, row) => (
                    <tr key={`sk-${row}`}>
                      <td colSpan={6} className="px-5 py-4">
                        <div className="flex items-center gap-4">
                          <div className="skeleton h-9 w-9 shrink-0 !rounded-full" />
                          <div className="skeleton h-3.5 w-40" />
                          <div className="skeleton ml-auto h-3.5 w-1/2" />
                        </div>
                      </td>
                    </tr>
                  ))}

                {!loading &&
                  employees.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState
                          icon={Search}
                          title="No employees found"
                          description="Try changing your search or filters."
                        />
                      </td>
                    </tr>
                  )}

                {!loading &&
                  employees.map((employee) => (
                    <tr
                      key={employee.id}
                      className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar name={`${employee.firstName} ${employee.lastName}`} />
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {employee.firstName}{" "}
                              {employee.lastName}
                            </p>

                            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                              {employee.employeeCode}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {employee.department}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {employee.designation}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {formatDate(
                          employee.joiningDate
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <Badge
                          variant={statusVariant(
                            employee.status
                          )}
                        >
                          {employeeStatusLabel(employee.status)}
                        </Badge>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            navigate(`/employees/${employee.id}`)
                          }
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">

            <p className="text-sm text-slate-500 dark:text-slate-400">
              {total === 0
                ? "No employees"
                : `Showing page ${page} of ${totalPages} · ${total} employees`}
            </p>

            <div className="flex items-center gap-2">

              <Button
                variant="secondary"
                size="sm"
                disabled={
                  !hasPreviousPage ||
                  loading
                }
                onClick={() =>
                  dispatch(
                    setPage(page - 1)
                  )
                }
              >
                <ChevronLeft size={16} />
                Previous
              </Button>

              <span className="px-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                {page}
              </span>

              <Button
                variant="secondary"
                size="sm"
                disabled={
                  !hasNextPage ||
                  loading
                }
                onClick={() =>
                  dispatch(
                    setPage(page + 1)
                  )
                }
              >
                Next
                <ChevronRight size={16} />
              </Button>

            </div>
          </div>
        </Card>
      </div>

      <Modal
        open={createModalOpen}
        onClose={closeCreateModal}
        title="Add Employee"
        description="Create a new employee record for your organization."
        size="lg"
      >
        <form
          onSubmit={handleCreateEmployee}
          className="space-y-6"
        >
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400">
              {formError}
            </div>
          )}

          {/* Personal information */}
          <div>
            <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
              Personal Information
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="First Name *"
                name="firstName"
                value={form.firstName}
                onChange={handleFormChange}
                placeholder="John"
                required
              />

              <Input
                label="Last Name *"
                name="lastName"
                value={form.lastName}
                onChange={handleFormChange}
                placeholder="Doe"
                required
              />

              <Input
                label="Employee Code *"
                name="employeeCode"
                value={form.employeeCode}
                onChange={handleFormChange}
                placeholder="VS003"
                required
              />

              <Input
                label="Employee Email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleFormChange}
                placeholder="employee@company.com"
              />
            </div>

            <label className="mt-4 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 text-sm dark:border-blue-500/20 dark:bg-blue-500/5">
              <input
                type="checkbox"
                checked={form.sendInvite}
                onChange={(event) =>
                  setForm((current) => ({ ...current, sendInvite: event.target.checked }))
                }
                className="mt-0.5 h-4 w-4 accent-blue-600"
              />
              <span>
                <span className="font-medium text-slate-900 dark:text-white">
                  Email the offer letter and onboarding link now
                </span>
                <span className="mt-0.5 block text-slate-600 dark:text-slate-400">
                  Generates a verifiable offer letter from the details below and sends it with the
                  link where the employee sets their password. Leave unticked to save a draft and
                  invite later.
                </span>
              </span>
            </label>
          </div>

          {/* Employment information */}
          <div>
            <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
              Employment Information
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Department *"
                value={form.department}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    department:
                      event.target.value
                  }))
                }
                required
              >
                <option value="">
                  Select department
                </option>

                <option value="IT">
                  IT
                </option>

                <option value="HR">
                  HR
                </option>

                <option value="FINANCE">
                  Finance
                </option>

                <option value="SALES">
                  Sales
                </option>

                <option value="MARKETING">
                  Marketing
                </option>
              </Select>

              <Input
                label="Designation *"
                name="designation"
                value={form.designation}
                onChange={handleFormChange}
                placeholder="Software Engineer"
                required
              />

              <Input
                label="Joining Date *"
                name="joiningDate"
                type="date"
                value={form.joiningDate}
                onChange={handleFormChange}
                required
              />
            </div>
          </div>

          {/* Compensation */}
          <div>
            <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
              Compensation
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Basic Salary"
                name="basicSalary"
                type="number"
                min="0"
                step="0.01"
                value={form.basicSalary}
                onChange={handleFormChange}
              />

              <Input
                label="HRA"
                name="hra"
                type="number"
                min="0"
                step="0.01"
                value={form.hra}
                onChange={handleFormChange}
              />

              <Input
                label="Allowances"
                name="allowances"
                type="number"
                min="0"
                step="0.01"
                value={form.allowances}
                onChange={handleFormChange}
              />

              <Input
                label="Deductions"
                name="deductions"
                type="number"
                min="0"
                step="0.01"
                value={form.deductions}
                onChange={handleFormChange}
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={closeCreateModal}
              disabled={creating}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={creating}
            >
              {creating
                ? form.sendInvite
                  ? "Creating and emailing..."
                  : "Creating..."
                : form.sendInvite
                  ? "Create and send offer"
                  : "Save as draft"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
