import type { EmptyStateProps } from "@/app/_components/EmptyState/types";

export function EmptyState({ title, body }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      <p>{body}</p>
    </div>
  );
}

export type { EmptyStateProps } from "@/app/_components/EmptyState/types";
