"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type StudentAppShellProps = {
  children: ReactNode;
  userLabel: string;
  showAdmin: boolean;
};

const studentNavItems = [
  { href: "/plans", label: "Plano de Estudos", icon: "✦" },
  { href: "/cadernos", label: "Cadernos de Estudo", icon: "▤" },
  { href: "/simulados", label: "Simulados", icon: "◫" }
] as const;

export function StudentAppShell({ children, userLabel, showAdmin }: StudentAppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (pathname.startsWith("/admin")) {
    return children;
  }

  const closeMobile = () => setMobileOpen(false);
  const sidebarClassName = [
    "student-sidebar",
    collapsed ? "student-sidebar-collapsed" : "",
    mobileOpen ? "student-sidebar-mobile-open" : ""
  ].filter(Boolean).join(" ");

  return (
    <div className={collapsed ? "student-app student-app-collapsed" : "student-app"}>
      <button className="student-mobile-menu" type="button" aria-label="Abrir menu" onClick={() => setMobileOpen(true)}>≡</button>
      {mobileOpen && <button className="student-sidebar-backdrop" type="button" aria-label="Fechar menu" onClick={closeMobile} />}
      <aside className={sidebarClassName}>
        <div className="student-sidebar-header">
          <Link className="student-brand" href="/plans" onClick={closeMobile} aria-label="IA Prova">
            <span className="student-brand-mark" aria-hidden="true">IA</span>
            {!collapsed && <span>IA Prova Lab</span>}
          </Link>
          <button className="student-collapse-button" type="button" aria-label={collapsed ? "Expandir menu" : "Recolher menu"} onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? ">" : "<"}
          </button>
        </div>
        <nav className="student-nav" aria-label="Navegacao do laboratorio">
          {studentNavItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link className={active ? "student-nav-link student-nav-link-active" : "student-nav-link"} href={item.href} key={item.href} onClick={closeMobile} title={collapsed ? item.label : undefined}>
                <span className="student-nav-icon" aria-hidden="true">{item.icon}</span>
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
          {showAdmin && (
            <Link className="student-nav-link" href="/admin" onClick={closeMobile} title={collapsed ? "Admin" : undefined}>
              <span className="student-nav-icon" aria-hidden="true">◇</span>
              {!collapsed && <span>Admin</span>}
            </Link>
          )}
        </nav>
        {!collapsed && (
          <div className="student-sidebar-footer">
            <span className="student-avatar" aria-hidden="true">{userLabel.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{userLabel}</strong>
              <span>Operador do lab</span>
            </div>
          </div>
        )}
      </aside>
      <div className="student-app-main">{children}</div>
    </div>
  );
}