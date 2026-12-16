import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

import CommandPalette from "../components/layout/CommandPalette";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import { PageLoader, TopProgress } from "../components/ui/Loaders";
import { fetchTenant } from "../store/slices/tenantSlice";
import { useAppDispatch, useAppSelector } from "../hooks/redux";

interface AppShellProps {
  children: ReactNode;
}

const COLLAPSE_KEY = "veridesk_sidebar_collapsed";

export default function AppShell({ children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");

  const dispatch = useAppDispatch();
  const location = useLocation();
  const tenant = useAppSelector((state) => state.tenant.current);
  const tenantLoading = useAppSelector((state) => state.tenant.loading);
  const tenantError = useAppSelector((state) => state.tenant.error);

  useEffect(() => {
    if (!tenant && !tenantLoading && !tenantError) {
      dispatch(fetchTenant());
    }
  }, [dispatch, tenant, tenantLoading, tenantError]);

  // Ctrl/Cmd + K opens the command palette from anywhere in the app.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMobileOpen(false));
    return () => cancelAnimationFrame(frame);
  }, [location.pathname]);

  const toggleCollapsed = () =>
    setCollapsed((value) => {
      localStorage.setItem(COLLAPSE_KEY, value ? "0" : "1");
      return !value;
    });

  return (
    <div className="relative min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <TopProgress routeKey={location.pathname} />

      {/* ambient brand wash + dotted canvas */}
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent_55%)]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-70 dark:opacity-40"
        style={{
          background:
            "radial-gradient(55% 100% at 85% 0%, color-mix(in oklab, var(--brand) 16%, transparent), transparent), radial-gradient(40% 80% at 20% 0%, color-mix(in oklab, var(--brand-2) 12%, transparent), transparent)"
        }}
      />

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 animate-fade-in bg-slate-950/55 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <Sidebar
        mobileOpen={mobileOpen}
        collapsed={collapsed}
        onMobileClose={() => setMobileOpen(false)}
        onToggleCollapsed={toggleCollapsed}
      />

      <div className={`relative transition-[padding] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${collapsed ? "lg:pl-[76px]" : "lg:pl-72"}`}>
        <Navbar onMenuClick={() => setMobileOpen(true)} onSearchClick={() => setPaletteOpen(true)} />

        <main key={location.pathname} className="page-enter min-h-[calc(100vh-68px)]">
          <Suspense fallback={<PageLoader />}>{children}</Suspense>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
