import { ChevronDown, ChevronRight, LogOut, Menu, Search, UserCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useAppDispatch, useAppSelector } from "../../hooks/redux";
import { logout } from "../../store/slices/authSlice";
import Avatar from "../ui/Avatar";
import ThemeToggle from "../ui/ThemeToggle";
import NotificationBell from "./NotificationBell";
import { navigationGroups } from "./navigation";

interface NavbarProps {
  onMenuClick: () => void;
  onSearchClick: () => void;
}

export default function Navbar({ onMenuClick, onSearchClick }: NavbarProps) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const menuRef = useRef<HTMLDivElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const user = useAppSelector((state) => state.auth.user);
  const tenant = useAppSelector((state) => state.tenant.current);

  const match = navigationGroups
    .flatMap((group) => group.items.map((item) => ({ ...item, group: group.title })))
    .find((item) => location.pathname.startsWith(item.path));

  const isProfile = location.pathname.startsWith("/profile");

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  const handleLogout = () => {
    dispatch(logout());
    navigate("/login");
  };

  return (
    <header className="glass sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-slate-200/60 px-4 sm:px-8 dark:border-white/5">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Open navigation"
        >
          <Menu size={20} />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden max-w-40 truncate font-medium text-slate-500 sm:inline dark:text-slate-400">
            {tenant?.name ?? "Workspace"}
          </span>
          <ChevronRight size={14} className="hidden text-slate-300 sm:block dark:text-slate-600" />
          {match?.group && (
            <>
              <span className="hidden text-slate-500 md:inline dark:text-slate-400">{match.group}</span>
              <ChevronRight size={14} className="hidden text-slate-300 md:block dark:text-slate-600" />
            </>
          )}
          <span className="truncate font-display text-[15px] font-bold text-slate-900 dark:text-white">
            {isProfile ? "Profile" : match?.label ?? "Workspace"}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onSearchClick}
          className="hidden h-10 items-center gap-3 rounded-xl border border-slate-200/80 bg-white/70 px-3.5 text-sm text-slate-500 transition hover:border-slate-300 hover:bg-white md:flex dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:border-slate-600"
          aria-label="Open command palette"
        >
          <Search size={15} />
          <span className="pr-6">Search or jump to...</span>
          <span className="kbd">Ctrl K</span>
        </button>
        <button
          type="button"
          onClick={onSearchClick}
          className="rounded-xl p-2.5 text-slate-500 hover:bg-slate-100 md:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Search"
        >
          <Search size={19} />
        </button>

        <NotificationBell />
        <ThemeToggle />

        <div ref={menuRef} className="relative ml-1">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 rounded-2xl p-1 pr-2 transition hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Avatar name={user?.email || "User"} />
            <ChevronDown size={14} className={`hidden text-slate-400 transition-transform sm:block ${menuOpen ? "rotate-180" : ""}`} />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-14 z-50 w-64 animate-pop overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-lift dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="px-3 py-2.5">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{user?.email}</p>
                <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {user?.role?.replace("_", " ")}
                </p>
              </div>
              <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
              <Link
                to="/profile"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <UserCircle size={17} /> Your profile
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <LogOut size={17} /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
