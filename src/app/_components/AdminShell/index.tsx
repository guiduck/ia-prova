import { ShellContent } from "@/app/_components/AdminShell/shell-content";
import { ShellDrawer } from "@/app/_components/AdminShell/shell-drawer";
import { ShellSidebar } from "@/app/_components/AdminShell/shell-sidebar";
import type { AdminShellProps } from "@/app/_components/AdminShell/types";
import { requireAdmin } from "@/lib/admin-auth";

export async function AdminShell({ active, children }: AdminShellProps) {
  const admin = await requireAdmin();

  return (
    <main className="shell">
      <ShellDrawer active={active} admin={admin} />
      <ShellContent>{children}</ShellContent>
    </main>
  );
}

export { AdminShellError } from "@/app/_components/AdminShell/error";
export { AdminShellSkeleton } from "@/app/_components/AdminShell/skeleton";
export { ShellContent } from "@/app/_components/AdminShell/shell-content";
export { ShellDrawer } from "@/app/_components/AdminShell/shell-drawer";
export { ShellSidebar } from "@/app/_components/AdminShell/shell-sidebar";
export type { AdminShellProps, AdminShellSection } from "@/app/_components/AdminShell/types";