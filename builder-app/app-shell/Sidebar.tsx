import {
  BookOpen,
  Building2,
  ExternalLink,
  Files,
  FolderCog,
  History,
  Image,
  Inbox,
  LayoutDashboard,
  Newspaper,
  PanelLeft,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { mergeClassNames } from "../builder-ui/class-names";

interface SidebarLink {
  href: string;
  label: string;
  icon: LucideIcon;
  external?: boolean;
}

type SidebarMode =
  | {
      kind: "root";
      /** Members: for people who may manage them. */
      showMembers: boolean;
      /** Master Files: for admins. */
      showMasterFiles: boolean;
    }
  | {
      kind: "site";
      siteId: string;
      displayName: string;
      /** Where the site is visited; null while it has no known address. */
      liveSiteAddress: string | null;
    };

const COLLAPSED_STORAGE_KEY = "builder.sidebar.collapsed";

/** This LessWordPress's documentation, which its repository keeps. */
const DOCUMENTATION_ADDRESS = "https://github.com/jononovo/lesswordpress/blob/main/docs/pages/index.md";

function rootNavLinks(showMembers: boolean, showMasterFiles: boolean): SidebarLink[] {
  return [
    { href: "/dashboard", label: "Sites", icon: Building2 },
    { href: "/submissions", label: "Submissions", icon: Inbox },
    ...(showMembers ? [{ href: "/members", label: "Members", icon: Users }] : []),
    ...(showMasterFiles ? [{ href: "/master-files", label: "Master Files", icon: FolderCog }] : []),
    { href: DOCUMENTATION_ADDRESS, label: "Documentation", icon: BookOpen, external: true },
  ];
}

function siteNavLinks(siteId: string, liveSiteAddress: string | null): SidebarLink[] {
  return [
    { href: `/sites/${siteId}/dashboard`, label: "Dashboard", icon: LayoutDashboard },
    { href: `/sites/${siteId}/files`, label: "Files", icon: Files },
    { href: `/sites/${siteId}/news`, label: "News", icon: Newspaper },
    { href: `/sites/${siteId}/versions`, label: "Versions", icon: History },
    { href: `/sites/${siteId}/images`, label: "Images", icon: Image },
    ...(liveSiteAddress ? [{ href: liveSiteAddress, label: "View site", icon: ExternalLink, external: true }] : []),
  ];
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}

function readCollapsedPreference(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Hosted's sidebar: the builder's screens, collapsible on wide screens (the
 * choice is remembered) and a drawer on phones.
 */
export function Sidebar({ mode }: { mode: SidebarMode }) {
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsedPreference);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  const setCollapsedPersisted = (nextCollapsed: boolean) => {
    setCollapsed(nextCollapsed);
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, nextCollapsed ? "1" : "0");
    } catch {
      // The choice just isn't remembered.
    }
  };

  const handleHeaderToggle = () => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      setCollapsedPersisted(!collapsed);
    } else {
      setMobileOpen(false);
    }
  };

  const links = mode.kind === "root" ? rootNavLinks(mode.showMembers, mode.showMasterFiles) : siteNavLinks(mode.siteId, mode.liveSiteAddress);

  return (
    <>
      {/* Mobile: floating open button when drawer is closed */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open menu"
        className={mergeClassNames(
          "fixed left-3 top-3 z-30 inline-flex items-center justify-center rounded-md border border-neutral-200 bg-white p-2 text-neutral-700 shadow-sm md:hidden",
          mobileOpen && "hidden",
        )}
      >
        <PanelLeft className="h-4 w-4" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <aside
        className={mergeClassNames(
          "z-40 flex h-full shrink-0 flex-col border-r border-neutral-200 bg-white transition-[width,transform] duration-150",
          // Mobile: fixed off-canvas drawer at full sidebar width
          "fixed inset-y-0 left-0 w-60",
          mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full",
          // Desktop: inline column with collapsible width
          "md:relative md:translate-x-0 md:shadow-none",
          collapsed ? "md:w-14" : "md:w-60",
        )}
      >
        <div
          className={mergeClassNames(
            "flex items-center justify-between gap-2 border-b border-neutral-200 px-3 py-4",
            collapsed && "md:justify-center md:px-2",
          )}
        >
          {collapsed ? (
            // Desktop-collapsed: no brand, just the toggle button. The mobile drawer is always full width, so it still shows the brand.
            <div className="flex flex-1 md:hidden">
              <SidebarBrand onNavigate={() => setMobileOpen(false)} />
            </div>
          ) : (
            <SidebarBrand onNavigate={() => setMobileOpen(false)} />
          )}
          <button
            type="button"
            onClick={handleHeaderToggle}
            className="inline-flex items-center justify-center rounded-md p-1.5 text-neutral-600 hover:bg-neutral-100"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-4 text-sm">
          {mode.kind === "site" && (
            <p className={mergeClassNames("mb-2 truncate px-3 text-xs font-semibold uppercase tracking-wide text-neutral-400", collapsed && "md:hidden")}>
              {mode.displayName}
            </p>
          )}
          <ul className="space-y-1">
            {links.map((link) => (
              <NavItem
                key={link.href}
                link={link}
                active={isActive(pathname, link.href)}
                collapsed={collapsed}
                onNavigate={() => setMobileOpen(false)}
              />
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}

/** The product's name at the top of the sidebar, linking to the dashboard. The lightning bolt is the logo. */
function SidebarBrand({ onNavigate }: { onNavigate: () => void }) {
  return (
    <Link to="/dashboard" className="flex min-w-0 flex-col" aria-label="LessWordPress home" onClick={onNavigate}>
      <span className="flex items-center gap-1.5 whitespace-nowrap text-lg font-semibold tracking-tight">
        <Zap aria-hidden="true" className="h-5 w-5 shrink-0" />
        LessWordPress
      </span>
      <span className="text-xs text-neutral-500">Site builder</span>
    </Link>
  );
}

function NavItem({ link, active, collapsed, onNavigate }: { link: SidebarLink; active: boolean; collapsed: boolean; onNavigate: () => void }) {
  const Icon = link.icon;
  const inner = (
    <span
      className={mergeClassNames(
        "flex items-center gap-2 rounded-md px-3 py-2",
        collapsed && "md:justify-center md:px-2",
        active ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-100",
      )}
      title={collapsed ? link.label : undefined}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className={mergeClassNames(collapsed && "md:hidden")}>{link.label}</span>
    </span>
  );
  return (
    <li>
      {link.external ? (
        <a href={link.href} target="_blank" rel="noreferrer" onClick={onNavigate}>
          {inner}
        </a>
      ) : (
        <Link to={link.href} onClick={onNavigate}>
          {inner}
        </Link>
      )}
    </li>
  );
}
