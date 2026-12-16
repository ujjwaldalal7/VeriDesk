import {
  Download,
  Eye,
  FilePlus2,
  FileText,
  RefreshCw,
  ShieldX
  ,ChevronLeft, ChevronRight
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import Alert from "../components/ui/Alert";
import Card from "../components/ui/Card";
import PageHeader from "../components/ui/PageHeader";
import { TableEmptyRow, TableLoadingRows } from "../components/ui/TableStates";
import Select from "../components/ui/Select";
import Input from "../components/ui/Input";
import {
  createDocument,
  downloadDocument,
  getDocuments,
  getMyDocuments,
  revokeDocument,
  viewDocument
} from "../services/documentApi";
import { getEmployees } from "../services/employeeApi";
import type {
  DocumentType,
  GeneratedDocument
} from "../types/document";
import type { Employee } from "../types/employee";
import { useAppSelector } from "../hooks/redux";
import { getApiErrorMessage } from "../utils/apiError";

const documentTypes: DocumentType[] = [
  "OFFER_LETTER",
  "RELIEVING_LETTER",
  "EXPERIENCE_LETTER"
];

const formatLabel = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export default function Documents() {
  const user = useAppSelector(
    (state) => state.auth.user
  );

  const isAdmin =
    user?.role === "SUPER_ADMIN" ||
    user?.role === "HR_ADMIN";
  const canBrowseTenantDocuments = isAdmin || user?.role === "MANAGER";

  const [documents, setDocuments] = useState<
    GeneratedDocument[]
  >([]);
  const [employees, setEmployees] = useState<Employee[]>(
    []
  );
  const [employeeId, setEmployeeId] = useState("");
  const [docType, setDocType] =
    useState<DocumentType>("OFFER_LETTER");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] =
    useState<string | null>(null);
  const [error, setError] =
    useState<string | null>(null);
  const [message, setMessage] =
    useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "VALID" | "REVOKED">("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const employeeOptions = useMemo(
    () =>
      employees.map((employee) => ({
        id: employee.id,
        label: `${employee.firstName} ${employee.lastName} (${employee.employeeCode})`
      })),
    [employees]
  );

  const loadDocuments = async () => {
    try {
      setLoading(true);
      setError(null);

      if (canBrowseTenantDocuments) {
        const [documentResponse, employeeResponse] =
          await Promise.all([
            getDocuments({ page, limit: 20, search: search || undefined, status: statusFilter || undefined }),
            getEmployees({ limit: 100 })
          ]);

        setDocuments(documentResponse.data);
        setTotalPages(documentResponse.pagination?.totalPages || 1);
        setEmployees(employeeResponse.data);
      } else {
        const response = await getMyDocuments();
        setDocuments(response.data.documents);
      }
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to load documents."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadDocuments(), 0);
    return () => window.clearTimeout(timer);
  }, [canBrowseTenantDocuments, page, search, statusFilter]);

  const handleGenerate = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!employeeId) {
      setError("Select an employee first.");
      return;
    }

    try {
      setWorking("generate");
      setError(null);
      setMessage(null);

      await createDocument({
        employeeId,
        docType
      });

      setMessage("Document generated successfully.");
      await loadDocuments();
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to generate document."
        )
      );
    } finally {
      setWorking(null);
    }
  };

  const handleDownload = async (
    document: GeneratedDocument
  ) => {
    try {
      setWorking(document.id);
      const blob = await downloadDocument(document.id);
      saveBlob(blob, `${document.docNumber}.pdf`);
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to download document."
        )
      );
    } finally {
      setWorking(null);
    }
  };

  const handleRevoke = async (
    documentId: string
  ) => {
    if (
      !window.confirm(
        "Revoke this document? Public verification will show it as revoked."
      )
    ) {
      return;
    }

    try {
      setWorking(documentId);
      setError(null);
      await revokeDocument(documentId);
      setMessage("Document revoked.");
      await loadDocuments();
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to revoke document."
        )
      );
    } finally {
      setWorking(null);
    }
  };

  const handleView = async (document: GeneratedDocument) => {
    try {
      setWorking(document.id);
      const blob = await viewDocument(document.id);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, "Unable to open document."));
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Finance & Docs"
          title="Documents"
          description="Generate, download and verify offer, relieving and experience letters."
          actions={
            <Button variant="outline" onClick={loadDocuments} loading={loading}>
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
              onSubmit={handleGenerate}
              className="grid gap-4 lg:grid-cols-[1fr_240px_auto]"
            >
              <Select
                label="Employee"
                value={employeeId}
                onChange={(event) =>
                  setEmployeeId(event.target.value)
                }
                required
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
                label="Document Type"
                value={docType}
                onChange={(event) =>
                  setDocType(
                    event.target.value as DocumentType
                  )
                }
              >
                {documentTypes.map((type) => (
                  <option key={type} value={type}>
                    {formatLabel(type)}
                  </option>
                ))}
              </Select>

              <div className="flex items-end">
                <Button
                  type="submit"
                  disabled={working === "generate"}
                >
                  <FilePlus2 size={17} />
                  {working === "generate"
                    ? "Generating..."
                    : "Generate"}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {canBrowseTenantDocuments && <Card className="mb-6 p-4"><div className="grid gap-4 sm:grid-cols-[1fr_180px]"><Input label="Search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Document number or employee" /><Select label="Status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value as "" | "VALID" | "REVOKED"); setPage(1); }}><option value="">All statuses</option><option value="VALID">Valid</option><option value="REVOKED">Revoked</option></Select></div></Card>}

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Number
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Type
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Status
                  </th>
                  <th className="px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Issued
                  </th>
                  <th className="px-5 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loading && <TableLoadingRows cols={5} />}

                {!loading && documents.length === 0 && (
                  <TableEmptyRow
                    cols={5}
                    icon={FileText}
                    title="No documents yet"
                    description={isAdmin ? "Pick an employee above and generate their first letter." : "Documents issued to you will appear here."}
                  />
                )}

                {!loading &&
                  documents.map((document) => (
                    <tr
                      key={document.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-4 text-sm font-medium text-slate-900 dark:text-white">
                        {document.docNumber}
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {formatLabel(document.docType)}
                      </td>
                      <td className="px-5 py-4">
                        <Badge
                          variant={
                            document.status === "VALID"
                              ? "success"
                              : "danger"
                          }
                        >
                          {document.status}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
                        {new Date(
                          document.createdAt
                        ).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          {document.status === "VALID" && (
                            <Button size="sm" variant="secondary" onClick={() => void handleView(document)} disabled={working === document.id}>
                              <Eye size={15} />
                              View
                            </Button>
                          )}
                          <a href={`/verify-doc/${document.verificationHash}`} target="_blank" rel="noreferrer">
                            <Button size="sm" variant="secondary">Verify</Button>
                          </a>
                          {document.status === "VALID" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              void handleDownload(document)
                            }
                            disabled={working === document.id}
                          >
                            <Download size={15} />
                            Download
                          </Button>
                          )}

                          {isAdmin &&
                            document.status === "VALID" && (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() =>
                                  void handleRevoke(
                                    document.id
                                  )
                                }
                                disabled={
                                  working === document.id
                                }
                              >
                                <ShieldX size={15} />
                                Revoke
                              </Button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>
        {canBrowseTenantDocuments && totalPages > 1 && <div className="mt-4 flex items-center justify-end gap-2"><Button size="sm" variant="secondary" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page === 1}><ChevronLeft size={15} />Previous</Button><span className="text-sm text-slate-500">Page {page} of {totalPages}</span><Button size="sm" variant="secondary" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page === totalPages}>Next<ChevronRight size={15} /></Button></div>}
      </div>
    </div>
  );
}
