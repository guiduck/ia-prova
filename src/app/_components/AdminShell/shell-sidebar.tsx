import { Fragment } from "react";
import Link from "next/link";
import { logoutAdmin } from "@/app/(public)/login/actions";
import { adminNavItems } from "@/app/_components/AdminShell/constants";
import type { AdminShellSection } from "@/app/_components/AdminShell/types";
import type { BootstrapAdmin } from "@/lib/admin-auth";

type ShellSidebarProps = {
  active: AdminShellSection;
  admin: BootstrapAdmin;
  onNavigate?: () => void;
};

export function ShellSidebar({ active, admin, onNavigate }: ShellSidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">IA Prova</div>
      <nav className="nav" aria-label="Admin">
        {adminNavItems.map((item) => {
          const isActive = item.key === active;

          return (
            <Fragment key={item.key}>
              {isActive && <span className="active">{item.label}</span>}
              {!isActive && (
                <Link href={item.href} onClick={onNavigate}>
                  {item.label}
                </Link>
              )}
            </Fragment>
          );
        })}
      </nav>
      <div className="sidebar-meta">
        <span>Admin</span>
        <strong>{admin.email}</strong>
        <form action={logoutAdmin}>
          <button className="sidebar-link-button" type="submit">
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}