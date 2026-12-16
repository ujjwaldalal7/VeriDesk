import { lazy, Suspense, useEffect, type ReactElement } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes
} from "react-router-dom";

import ProtectedRoute from "./components/auth/ProtectedRoute";
import RoleRoute from "./components/auth/RoleRoute";
import AppShell from "./layouts/AppShell";
import { useAppDispatch, useAppSelector } from "./hooks/redux";
import { validateSession } from "./store/slices/authSlice";
import type { UserRole } from "./types/auth";
import { PageLoader } from "./components/ui/Loaders";

const Landing = lazy(() => import("./pages/Landing"));
const Login = lazy(() => import("./pages/Login"));
const RegisterOrganization = lazy(() => import("./pages/RegisterOrganization"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const VerifyDocument = lazy(() => import("./pages/VerifyDocument"));
const OfferResponse = lazy(() => import("./pages/OfferResponse"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Employees = lazy(() => import("./pages/Employees"));
const EmployeeDetails = lazy(() => import("./pages/EmployeeDetails"));
const Documents = lazy(() => import("./pages/Documents"));
const Payslips = lazy(() => import("./pages/Payslips"));
const Clearances = lazy(() => import("./pages/Clearances"));
const AuditLogs = lazy(() => import("./pages/AuditLogs"));
const Settings = lazy(() => import("./pages/Settings"));
const Profile = lazy(() => import("./pages/Profile"));
const UsersAccess = lazy(() => import("./pages/UsersAccess"));
const Mailbox = lazy(() => import("./pages/Mailbox"));
const Approvals = lazy(() => import("./pages/Approvals"));
const Leave = lazy(() => import("./pages/Leave"));
const Attendance = lazy(() => import("./pages/Attendance"));
const Helpdesk = lazy(() => import("./pages/Helpdesk"));
const Recruitment = lazy(() => import("./pages/Recruitment"));
const OrgChart = lazy(() => import("./pages/OrgChart"));
const MySpace = lazy(() => import("./pages/MySpace"));
const Assets = lazy(() => import("./pages/Assets"));
const Expenses = lazy(() => import("./pages/Expenses"));
const Payroll = lazy(() => import("./pages/Payroll"));
const PayrollRun = lazy(() => import("./pages/PayrollRun"));

const ALL: UserRole[] = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"];
const STAFF: UserRole[] = ["SUPER_ADMIN", "HR_ADMIN", "MANAGER"];
const ADMINS: UserRole[] = ["SUPER_ADMIN", "HR_ADMIN"];

/** Authenticated page: session check + app shell + role guard. */
const guarded = (roles: UserRole[], element: ReactElement) => (
  <ProtectedRoute>
    <AppShell>
      <RoleRoute roles={roles}>{element}</RoleRoute>
    </AppShell>
  </ProtectedRoute>
);

function App() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.token);
  const loading = useAppSelector((state) => state.auth.loading);

  useEffect(() => {
    if (token) void dispatch(validateSession());
  }, [dispatch, token]);

  return (
    <BrowserRouter>
      {loading && token ? (
        <PageLoader fullscreen label="Checking your session" />
      ) : (
        <Suspense fallback={<PageLoader fullscreen />}>
        <Routes>
          {/* Public */}
          <Route path="/" element={<Landing />} />
          <Route path="/register" element={<RegisterOrganization />} />
          <Route path="/login" element={<Login />} />
          <Route path="/onboarding/:token" element={<Onboarding />} />
          <Route path="/verify-doc/:hash" element={<VerifyDocument />} />
          <Route path="/offer/:token" element={<OfferResponse />} />

          {/* Application */}
          <Route
            path="/app"
            element={guarded(STAFF, <Navigate to="/dashboard" replace />)}
          />
          <Route path="/dashboard" element={guarded(STAFF, <Dashboard />)} />
          <Route path="/employees" element={guarded(STAFF, <Employees />)} />
          <Route path="/employees/:id" element={guarded(ALL, <EmployeeDetails />)} />
          <Route path="/documents" element={guarded(ALL, <Documents />)} />
          <Route path="/payslips" element={guarded(["SUPER_ADMIN", "HR_ADMIN", "EMPLOYEE"], <Payslips />)} />
          <Route path="/clearances" element={guarded(ALL, <Clearances />)} />
          <Route path="/assets" element={guarded(ALL, <Assets />)} />
          <Route path="/expenses" element={guarded(ALL, <Expenses />)} />
          <Route path="/payroll" element={guarded(ADMINS, <Payroll />)} />
          <Route path="/payroll/:id" element={guarded(ADMINS, <PayrollRun />)} />
          <Route path="/users" element={guarded(["SUPER_ADMIN"], <UsersAccess />)} />
          <Route path="/approvals" element={guarded(STAFF, <Approvals />)} />
          <Route path="/attendance" element={guarded(ALL, <Attendance />)} />
          <Route path="/helpdesk" element={guarded(ALL, <Helpdesk />)} />
          <Route path="/recruitment" element={guarded(ADMINS, <Recruitment />)} />
          <Route path="/org-chart" element={guarded(ALL, <OrgChart />)} />
          <Route path="/me" element={guarded(["EMPLOYEE"], <MySpace />)} />
          <Route path="/leave" element={guarded(ALL, <Leave />)} />
          <Route path="/mailbox" element={guarded(ADMINS, <Mailbox />)} />
          <Route path="/audit-logs" element={guarded(ADMINS, <AuditLogs />)} />
          <Route path="/settings" element={guarded(ADMINS, <Settings />)} />
          <Route path="/profile" element={<ProtectedRoute><AppShell><Profile /></AppShell></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      )}
    </BrowserRouter>
  );
}

export default App;
