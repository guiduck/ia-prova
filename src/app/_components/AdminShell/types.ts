import type { ReactNode } from "react";

export type AdminShellSection = "overview" | "imports" | "review" | "questions" | "rag" | "study" | "generated";

export type AdminNavItem = {
  key: AdminShellSection;
  href: string;
  label: string;
};

export type AdminShellProps = {
  active: AdminShellSection;
  children: ReactNode;
};
