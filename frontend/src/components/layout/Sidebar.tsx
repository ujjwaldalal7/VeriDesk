import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";

import { useAppSelector } from "../../hooks/redux";
import Avatar from "../ui/Avatar";
import Logo, { LogoMark } from "../ui/Logo";
import { navigationGroups } from "./navigation";

interface SidebarProps {
  mobileOpen: boolean;
  collapsed: boolean;
  onMobileClose: () => void;
  onToggleCollapsed: () => void;
}

export default function Sidebar({
  mobileOpen,
  collapsed,
  onMobileClose,
  onToggleCollapsed
}: SidebarProps) {
  const user = useAppSelector((state) => state.auth.user);
  const { pathname } = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const tenant = useAppSelector((state) => state.tenant.current);

  const offboarded = user?.employeeStatus === "OFFBOARDED";

  const groups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          user?.role &&
          item.roles.includes(user.role) &&
          !(offboarded && !["/documents", "/payslips"].includes(item.path))
      )
    }))
    .filter((group) => group.items.length > 0);

  // Keep the current page visible when the menu is longer than the screen.
  useEffect(() => {
    navRef.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  // On desktop the rail can collapse; on mobile the drawer is always full width.
  const rail = collapsed;

  return (
    <aside
      className={[
        "fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden",
        "bg-slate-950 text-slate-300 dark:border-r dark:border-white/5 dark:bg-[#0a0a09]",
        "transition-[transform,width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]",
        rail ? "w-72 lg:w-[76px]" : "w-72",
        mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      ].join(" ")}
    >
      {/* ambient brand glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-48 opacity-70"
        style={{
          background:
            "radial-gradient(80% 100% at 0% 0%, color-mix(in oklab, var(--brand) 38%, transparent), transparent)"
        }}
      />

      <div className="relative flex h-[68px] shrink-0 items-center justify-between px-5">
        {rail ? (
          <>
            <span className="hidden lg:block">
              <LogoMark size={34} />
            </span>
            <span className="lg:hidden">
              <Logo variant="full" size="sm" linkTo="/dashboard" logoUrl={tenant?.logoUrl} name={tenant?.name || "VeriDesk"} onDark />
            </span>
          </>
        ) : (
          <Logo variant="full" size="sm" linkTo="/dashboard" logoUrl={tenant?.logoUrl} name={tenant?.name || "VeriDesk"} onDark />
        )}

        <button
          type="button"
          onClick={onMobileClose}
          className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X size={20} />
        </button>
      </div>

      <nav ref={navRef} className="relative flex-1 space-y-5 overflow-y-auto overflow-x-hidden px-3 pb-4 pt-2">
        {groups.map((group) => (
          <div key={group.title}>
            <p
              className={[
                "mb-2 px-3 text-[10.5px] font-bold uppercase tracking-[0.16em] text-slate-500 transition-opacity",
                rail ? "lg:hidden" : ""
              ].join(" ")}
            >
              {group.title}
            </p>
            {rail && <div className="mx-3 mb-2 hidden h-px bg-white/10 lg:block" />}

            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onMobileClose}
                    title={rail ? item.label : undefined}
                    className={({ isActive }) =>
                      [
                        "group/item relative flex items-center gap-3 rounded-xl px-3 py-2.5",
                        "text-[13.5px] font-semibold transition-all duration-200",
                        rail ? "lg:justify-center lg:px-0" : "",
                        isActive
                          ? "bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]"
                          : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
                      ].join(" ")
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={[
                            "absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full transition-all duration-300",
                            isActive ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0"
                          ].join(" ")}
                          style={{ background: "linear-gradient(var(--brand-2), var(--brand))" }}
                        />
                        <span
                          className={[
                            "icon-duo flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200",
                            isActive
                              ? "text-white shadow-glow"
                              : "group-hover/item:scale-110 group-hover/item:text-white"
                          ].join(" ")}
                          style={isActive ? { background: "linear-gradient(135deg, var(--brand), color-mix(in oklab, var(--brand) 60%, var(--brand-2)))" } : undefined}
                        >
                          <Icon size={17} strokeWidth={isActive ? 2.1 : 1.8} />
                        </span>
                        <span className={`truncate ${rail ? "lg:hidden" : ""}`}>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative shrink-0 border-t border-white/10 p-3">
        <NavLink
          to="/profile"
          onClick={onMobileClose}
          title={rail ? "Profile" : undefined}
          className={`flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/[0.06] ${rail ? "lg:justify-center" : ""}`}
        >
          <Avatar name={user?.email || "User"} className="!ring-slate-950" />
          <div className={`min-w-0 ${rail ? "lg:hidden" : ""}`}>
            <p className="truncate text-[13px] font-semibold text-white">{user?.email}</p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              {user?.role?.replace("_", " ")}
            </p>
          </div>
        </NavLink>

        <button
          type="button"
          onClick={onToggleCollapsed}
          className={`mt-2 hidden w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold text-slate-500 transition hover:bg-white/[0.05] hover:text-white lg:flex ${rail ? "justify-center px-0" : ""}`}
          aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
          title={rail ? "Expand sidebar" : "Collapse sidebar"}
        >
          {rail ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          {!rail && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
