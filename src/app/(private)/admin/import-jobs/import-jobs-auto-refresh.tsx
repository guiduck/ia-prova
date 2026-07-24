"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

type ImportJobsAutoRefreshProps = {
  enabled: boolean;
};

export function ImportJobsAutoRefresh({ enabled }: ImportJobsAutoRefreshProps) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const interval = window.setInterval(() => {
      router.refresh();
    }, 5000);

    return () => window.clearInterval(interval);
  }, [enabled, router]);

  return null;
}
