import { StatusBadge, type StatusBadgeTone } from "@/app/_components/StatusBadge";
import { resumeImportJob } from "@/app/(private)/admin/import-jobs/actions";
import type { ImportJobListItem } from "@/app/(private)/admin/import-jobs/types";
import { formatCompactError, formatCompactPath, formatShortDateTime } from "@/utils/formatters";

type ImportJobRowProps = {
  job: ImportJobListItem;
};

export function ImportJobRow({ job }: ImportJobRowProps) {
  const isResumable = job.status === "failed" || job.status === "paused" || job.status === "pending";
  const hasNotes = Boolean(job.notes);
  const hasLastError = Boolean(job.lastError);

  return (
    <tr>
      <td>
        <StatusBadge tone={getImportJobTone(job.status)}>{job.status}</StatusBadge>
      </td>
      <td className="path-cell">
        <strong>{formatCompactPath(job.inputPath)}</strong>
        {hasNotes && <span className="muted-line">{job.notes}</span>}
        {hasLastError && <span className="warning-text">{formatCompactError(job.lastError || "")}</span>}
      </td>
      <td>{formatShortDateTime(job.createdAt)}</td>
      <td>
        {job.processedFiles}/{job.totalFiles}
      </td>
      <td>{job.insertedCount + job.updatedCount}</td>
      <td>{job.reviewCount}</td>
      <td>{job.imageCount}</td>
      <td>
        {isResumable && (
          <form action={resumeImportJob}>
            <input type="hidden" name="jobId" value={job.id} />
            <button className="button-small" type="submit">
              Retomar
            </button>
          </form>
        )}
        {!isResumable && <span className="muted-line">-</span>}
      </td>
    </tr>
  );
}

function getImportJobTone(status: string): StatusBadgeTone {
  if (status === "completed") {
    return "good";
  }

  if (status === "failed") {
    return "warn";
  }

  return "neutral";
}
