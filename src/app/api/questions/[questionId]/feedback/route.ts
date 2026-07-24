import { NextResponse, type NextRequest } from "next/server";
import { requireCurrentUserId } from "@/lib/current-user";
import { logError } from "@/lib/logger";
import { recordGeneratedQuestionFeedback } from "@/rag/generated-feedback-service";

type RouteContext = {
  params: Promise<{ questionId: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { questionId } = await context.params;
    const body = await request.json();
    const userId = await requireCurrentUserId();
    const result = await recordGeneratedQuestionFeedback({
      questionId,
      userId,
      exposureId: body.exposureId,
      vote: body.vote,
      reason: body.reason
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    logError("api.questions.feedback", error, { event: "question_feedback_failed" });
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}