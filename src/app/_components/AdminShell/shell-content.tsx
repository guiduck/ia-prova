import type { ReactNode } from "react";

type ShellContentProps = {
  children: ReactNode;
};

export function ShellContent({ children }: ShellContentProps) {
  return <section className="content">{children}</section>;
}
