import type { StatusBadgeProps } from "@/app/_components/StatusBadge/types";

export function StatusBadge({ tone = "neutral", children }: StatusBadgeProps) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export type { StatusBadgeProps, StatusBadgeTone } from "@/app/_components/StatusBadge/types";
