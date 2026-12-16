import {
  Download,
  Eye,
  FilePlus2,
  RefreshCw, ChevronLeft, ChevronRight,
  WalletCards
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import { TableEmptyRow, TableLoadingRows } from "../components/ui/TableStates";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import Select from "../components/ui/Select";
import {
  createPayslip,
  generatePayslipDocument,
  getMyPayslips,
  getPayslips
} from "../services/payslipApi";
import {
  downloadDocument,
  revokeDocument,
  viewDocument
} from "../services/documentApi";
import { getEmployees } from "../services/employeeApi";
import type { Employee } from "../types/employee";
import { useAppSelector } from "../hooks/redux";
import { getApiErrorMessage } from "../utils/apiError";

interface Payslip {
  id: string;
  employeeId: string;
  month: number;
  year: number;
  grossSalary: string | number;
  netSalary: string | number;
  createdAt: string;
  employee?: Employee;
  generatedDocument?: {
    id: string;
    docNumber: string;
    status: string;
    verificationHash: string;
    createdAt: string;
  } | null;
}

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

const formatMoney = (value: string | number) =>
  Number(value).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR"
  });

export default function Payslips() {
  const user = useAppSelector(
    (state) => state.auth.user
  );
  const isAdmin =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "HR_ADMIN";
  const canBrowseTenantPayslips = isAdmin || user?.role === "MANAGER";

  const [payslips, setPayslips] = useState<Payslip[]>(
    []
  );
  const [employees, setEmployees] = useState<Employee[]>(
    []
  );
  const [employeeId, setEmployeeId] = useState("");
  const [month, setMonth] = useState(
    String(new Date().getMonth() + 1)
  );
  const [year, setYear] = useState(
    String(new Date().getFullYear())
  );
  const [basicSalary, setBasicSalary] = useState("0");
  const [hra, setHra] = useState("0");
  const [allowances, setAllowances] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] =
    useState<string | null>(null);
  const [error, setError] =
    useState<string | null>(null);
  const [message, setMessage] =
    useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterMonth, setFilterMonth] = useState("");
  const [filterYear, setFilterYear] = useState("");

  const employeeOptions = useMemo(
    () =>
      employees.map((employee) => ({
        id: employee.id,
        label: `${employee.firstName} ${employee.lastName} (${employee.employeeCode})`
      })),
    [employees]
  );

  const loadPayslips = async () => {
    try {
      setLoading(true);
      setError(null);

      if (canBrowseTenantPayslips) {
        const [payslipResponse, employeeResponse] =
          await Promise.all([
            getPayslips({ page, limit: 20, month: filterMonth ? Number(filterMonth) : undefined, year: filterYear ? Number(filterYear) : undefined }),
            getEmployees({ limit: 100 })
          ]);
        setPayslips(payslipResponse.data);
        setTotalPages(payslipResponse.pagination?.totalPages || 1);
        setEmployees(employeeResponse.data);
      } else {
        const response = await getMyPayslips();
        setPayslips(response.data.payslips);
      }
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to load payslips."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPayslips(), 0);
    return () => window.clearTimeout(timer);
  }, [canBrowseTenantPayslips, page, filterMonth, filterYear]);

  const handleEmployeeChange = (id: string) => {
    setEmployeeId(id);
    const employee = employees.find((item) => item.id === id);
    if (!employee) return;
    setBasicSalary(String(employee.basicSalary ?? 0));
    setHra(String(employee.hra ?? 0));
    setAllowances(String(employee.allowances ?? 0));
    setDeductions(String(employee.deductions ?? 0));
  };

  const handleCreate = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!employeeId) {
      setError("Select an employee first.");
      return;
    }

    try {
      setWorking("create");
      setError(null);
      setMessage(null);
      await createPayslip({
        employeeId,
        month: Number(month),
        year: Number(year),
        basicSalary: Number(basicSalary),
        hra: Number(hra),
        allowances: Number(allowances),
        deductions: Number(deductions)
      });
      setMessage("Payslip created.");
      await loadPayslips();
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to create payslip."
        )
      );
    } finally {
      setWorking(null);
    }
  };

  const handleDocument = async (
    documentId: string,
    action: "view" | "download"
  ) => {
    try {
      setWorking(documentId);
      const blob = action === "view"
        ? await viewDocument(documentId)
        : await downloadDocument(documentId);
      const url = URL.createObjectURL(blob);
      if (action === "view") {
        window.open(url, "_blank", "noopener,noreferrer");
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = "payslip.pdf";
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "Unable to access payslip document."));
    } finally {
      setWorking(null);
    }
  };

  const handleGenerate = async (id: string) => {
    try {
      setWorking(id);
      setError(null);
      setMessage(null);
      await generatePayslipDocument(id);
      setMessage("Payslip document generated.");
      await loadPayslips();
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to generate payslip document."
        )
      );
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Finance & Docs"
          title="Payslips"
          description={isAdmin ? "Create monthly salary snapshots and generate verifiable payslip PDFs." : "Your monthly payslips. Each PDF carries a QR code anyone can verify."}
          actions={
            <Button variant="outline" onClick={loadPayslips} loading={loading}>
              {!loading && <RefreshCw size={16} />}
              Refresh
            </Button>
          }
        />

        {(error || message) && (
          <div className="mb-6">
            <Alert tone={error ? "error" : "success"}>{error || message}</Alert>
          </div>
        )}

        {isAdmin && (
          <Card className="mb-6 p-5">
            <form
              onSubmit={handleCreate}
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
            >
              <Select
                label="Employee"
                value={employeeId}
                onChange={(event) =>
                  handleEmployeeChange(event.target.value)
                }
              >
                <option value="">Select employee</option>
                {employeeOptions.map((employee) => (
                  <option
                    key={employee.id}
                    value={employee.id}
                  >
                    {employee.label}
                  </option>
                ))}
              </Select>

              <Select
                label="Month"
                value={month}
                onChange={(event) =>
                  setMonth(event.target.value)
                }
              >
                {monthNames.map((name, index) => (
                  <option
                    key={name}
                    value={index + 1}
                  >
                    {name}
                  </option>
                ))}
              </Select>

              <Input
                label="Year"
                type="number"
                min={2000}
                max={2100}
                value={year}
                onChange={(event) =>
                  setYear(event.target.value)
                }
              />

              <Input label="Basic Salary" type="number" min={0} step="0.01" value={basicSalary} onChange={(event) => setBasicSalary(event.target.value)} required />
              <Input label="HRA" type="number" min={0} step="0.01" value={hra} onChange={(event) => setHra(event.target.value)} required />
              <Input label="Allowances" type="number" min={0} step="0.01" value={allowances} onChange={(event) => setAllowances(event.target.value)} required />
              <Input label="Deductions" type="number" min={0} step="0.01" value={deductions} onChange={(event) => setDeductions(event.target.value)} required />

              <div className="flex items-end">
                <Button
                  type="submit"
                  disabled={working === "create"}
                >
                  <FilePlus2 size={17} />
                  {working === "create"
                    ? "Creating..."
                    : "Create"}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {canBrowseTenantPayslips && <Card className="mb-6 p-4"><div className="grid gap-4 sm:grid-cols-2"><Select label="Filter month" value={filterMonth} onChange={(event) => { setFilterMonth(event.target.value); setPage(1); }}><option value="">All months</option>{monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</Select><Input label="Filter year" type="number" min={2000} max={2100} value={filterYear} onChange={(event) => { setFilterYear(event.target.value); setPage(1); }} /></div></Card>}

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Employee
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Period
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Gross
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Net
                  </th>
                  <th className="px-5 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Document
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading && <TableLoadingRows cols={5} />}
                {!loading && payslips.length === 0 && (
                  <TableEmptyRow
                    cols={5}
                    icon={WalletCards}
                    title="No payslips yet"
                    description={isAdmin ? "Finalise a payroll run or create a snapshot above." : "Your payslips will appear here once HR issues them."}
                  />
                )}
                {!loading &&
                  payslips.map((payslip) => (
                    <tr key={payslip.id}>
                      <td className="px-5 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {payslip.employee
                          ? `${payslip.employee.firstName} ${payslip.employee.lastName}`
                          : "My payslip"}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {monthNames[payslip.month - 1]}{" "}
                        {payslip.year}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-700 dark:text-slate-300">
                        {formatMoney(payslip.grossSalary)}
                      </td>
                      <td className="px-5 py-4 text-sm font-medium text-slate-900 dark:text-white">
                        {formatMoney(payslip.netSalary)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        {payslip.generatedDocument ? (
                          <div className="flex justify-end gap-2">
                            <span className="text-sm text-slate-600 dark:text-slate-300">{payslip.generatedDocument.docNumber}</span>
                            {payslip.generatedDocument.status === "VALID" && <Button size="sm" variant="secondary" onClick={() => void handleDocument(payslip.generatedDocument!.id, "view")} disabled={working === payslip.generatedDocument.id}><Eye size={15} />View</Button>}
                            {payslip.generatedDocument.status === "VALID" && <Button size="sm" variant="secondary" onClick={() => void handleDocument(payslip.generatedDocument!.id, "download")} disabled={working === payslip.generatedDocument.id}><Download size={15} />Download</Button>}
                            <a href={`/verify-doc/${payslip.generatedDocument.verificationHash}`} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary">Verify</Button></a>
                            {isAdmin && payslip.generatedDocument.status === "VALID" && <Button size="sm" variant="danger" onClick={() => void revokeDocument(payslip.generatedDocument!.id).then(loadPayslips)}>Revoke</Button>}
                          </div>
                        ) : isAdmin ? (
                          <Button
                            size="sm"
                            onClick={() =>
                              void handleGenerate(payslip.id)
                            }
                            disabled={working === payslip.id}
                          >
                            Generate PDF
                          </Button>
                        ) : (
                          <span className="text-sm text-slate-500">
                            Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
        {canBrowseTenantPayslips && totalPages > 1 && <div className="mt-4 flex items-center justify-end gap-2"><Button size="sm" variant="secondary" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page === 1}><ChevronLeft size={15} />Previous</Button><span className="text-sm text-slate-500">Page {page} of {totalPages}</span><Button size="sm" variant="secondary" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page === totalPages}>Next<ChevronRight size={15} /></Button></div>}
      </div>
    </div>
  );
}
