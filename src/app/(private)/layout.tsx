import type { ReactNode } from "react";
import { StudentAppShell } from "@/app/_components/StudentAppShell";
import { getAdminFromServerContext } from "@/lib/admin-auth";
import { getCurrentUserId } from "@/lib/current-user";

export default async function PrivateLayout({ children }: { children: ReactNode }) {
  const [userId, admin] = await Promise.all([getCurrentUserId(), getAdminFromServerContext()]);
  const userLabel = admin?.email ?? userId ?? "Aluno";

  return <StudentAppShell userLabel={userLabel} showAdmin={Boolean(admin)}>{children}</StudentAppShell>;
}