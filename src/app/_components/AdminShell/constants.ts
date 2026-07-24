import type { AdminNavItem } from "@/app/_components/AdminShell/types";

export const adminNavItems: readonly AdminNavItem[] = [
  { key: "overview", href: "/admin", label: "Visao geral" },
  { key: "imports", href: "/admin/import-jobs", label: "Importacoes" },
  { key: "review", href: "/admin/review", label: "Revisao" },
  { key: "questions", href: "/admin/questions", label: "Questoes" },
  { key: "rag", href: "/admin/rag", label: "RAG Lab" },
  { key: "study", href: "/admin/study-lab", label: "Study Lab" },
  { key: "generated", href: "/admin/generated-quality", label: "Geradas" }
];
