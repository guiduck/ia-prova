import { questionsJsonSchema, type QuestionsJson } from "@/domain/schemas";

export function parseQuestionsJson(input: unknown): QuestionsJson {
  return questionsJsonSchema.parse(input);
}

export function parseQuestionsJsonText(text: string): QuestionsJson {
  return parseQuestionsJson(JSON.parse(text));
}
