"use client";

import { useState } from "react";
import { ShellSidebar } from "@/app/_components/AdminShell/shell-sidebar";
import type { AdminShellSection } from "@/app/_components/AdminShell/types";
import type { BootstrapAdmin } from "@/lib/admin-auth";

type ShellDrawerProps = {
  active: AdminShellSection;
  admin: BootstrapAdmin;
};

export function ShellDrawer({ active, admin }: ShellDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);

  const closeDrawer = () => setIsOpen(false);
  const toggleDrawer = () => setIsOpen((current) => !current);

  return (
    <>
      <header className="admin-topbar">
        <button
          aria-controls="admin-navigation"
          aria-expanded={isOpen}
          aria-label={isOpen ? "Fechar menu administrativo" : "Abrir menu administrativo"}
          className="admin-menu-button"
          onClick={toggleDrawer}
          type="button"
        >
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </button>
        <span className="admin-topbar-title">IA Prova</span>
      </header>

      {isOpen && (
        <button
          aria-label="Fechar menu administrativo"
          className="admin-drawer-backdrop"
          onClick={closeDrawer}
          type="button"
        />
      )}

      <div className={isOpen ? "admin-drawer admin-drawer-open" : "admin-drawer"} id="admin-navigation">
        <ShellSidebar active={active} admin={admin} onNavigate={closeDrawer} />
      </div>
    </>
  );
}