import type { AssetAssociationStatus, LicenseStatus, QuestionAvailabilityStatus } from "@/domain/constants";

export type ImportAvailabilityInput = {
  licenseStatus: LicenseStatus;
  statement?: string | null;
  options?: string[] | null;
  answer?: unknown;
  parseWarnings?: string[] | null;
  assetAssociationStatuses?: AssetAssociationStatus[] | null;
  duplicateUncertainty?: boolean;
};

export function decideImportAvailability(input: ImportAvailabilityInput): QuestionAvailabilityStatus {
  if (input.licenseStatus === "blocked") {
    return "blocked";
  }

  if (!input.statement?.trim() || input.answer === undefined || input.answer === null) {
    return "needs_review";
  }

  if (input.options && input.options.length > 0 && new Set(input.options.map((option) => option.trim())).size < input.options.length) {
    return "needs_review";
  }

  if (input.licenseStatus === "pending_review") {
    return "needs_review";
  }

  if ((input.parseWarnings || []).length > 0) {
    return "needs_review";
  }

  return "approved";
}
