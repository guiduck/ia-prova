import type { Prisma } from "@prisma/client";

export type ImportJobListItem = Prisma.QuestionImportJobGetPayload<{
  include: {
    files: true;
  };
}>;
