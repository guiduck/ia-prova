import type { QuestionAvailabilityStatus } from "@prisma/client";

export const statusOptions: QuestionAvailabilityStatus[] = ["approved", "needs_review", "blocked", "draft", "retired", "deleted"];

export const FACET_PAGE_SIZE = 20;

export const QUESTION_PAGE_SIZE_OPTIONS = [30, 50, 100];
