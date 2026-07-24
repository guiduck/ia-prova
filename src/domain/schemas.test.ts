import assert from "node:assert/strict";
import test from "node:test";
import {
  aiGeneratedQuestionOutputSchema,
  generatedQuestionFeedbackSchema,
  imageSidecarSchema,
  importJobPayloadSchema,
  planSetupSchema,
  bancaDeepSearchResultSchema,
  notebookAnswerSubmissionSchema,
  providerDiagnosticsSchema,
  generatedQuestionContextMetadataSchema,
  richAgendaOutputSchema,
  richAgendaRequestSchema,
  richTheoryBlockSchema,
  richTheoryPageSchema,
  studyGenerationJobPayloadSchema,
  studyRagContextResultSchema,
  studyRagContextRequestSchema,
  simulationAttemptAnswerSchema,
  questionsJsonSchema,
  ragSearchRequestSchema
} from "@/domain/schemas";

test("questionsJsonSchema accepts current extractor shape", () => {
  const parsed = questionsJsonSchema.parse({
    source: { file_name: "sample.questions.json" },
    stats: { question_count: 1 },
    assets: {
      images: [
        {
          id: "img-1",
          data_file_path: "sample.assets/img-1.image.json"
        }
      ]
    },
    questions: [
      {
        pergunta: "Qual alternativa esta correta?",
        tipo: "multiple_choice",
        opcoes: [
          { label: "a", text: "Alternativa A" },
          { label: "b", text: "Alternativa B" }
        ],
        gabarito: "A",
        imagens: [{ id: "img-1" }]
      }
    ]
  });

  assert.equal(parsed.questions.length, 1);
  assert.equal(parsed.assets.images.length, 1);
  assert.equal(typeof parsed.questions[0]?.opcoes?.[0], "object");
});

test("questionsJsonSchema accepts blank question text for review instead of failing the whole file", () => {
  const parsed = questionsJsonSchema.parse({
    questions: [
      {
        pergunta: "",
        opcoes: [{ label: "a", text: "" }],
        gabarito: "A"
      }
    ]
  });

  assert.equal(parsed.questions[0].pergunta, "");
  assert.deepEqual(parsed.questions[0].opcoes, [{ label: "a", text: "" }]);
});

test("questionsJsonSchema accepts null optional numeric metadata from extracted files", () => {
  const parsed = questionsJsonSchema.parse({
    assets: {
      images: [
        {
          id: "img-1",
          page_number: null,
          byte_size: null,
          width: null,
          height: null
        }
      ]
    },
    questions: [
      {
        ano: null,
        page_number: null,
        local_number: null,
        source_number: null,
        pergunta: "Questao com metadados numericos ausentes",
        opcoes: [{ label: "a", text: "Alternativa" }],
        gabarito: "A",
        imagens: [{ id: "img-1", page_number: null }]
      }
    ]
  });

  assert.equal(parsed.questions[0].ano, undefined);
  assert.equal(parsed.questions[0].page_number, undefined);
  assert.equal(parsed.assets.images[0].byte_size, undefined);
});

test("questionsJsonSchema accepts null answer for review instead of failing the whole file", () => {
  const parsed = questionsJsonSchema.parse({
    questions: [
      {
        pergunta: "Questao sem gabarito extraido",
        opcoes: [{ label: "a", text: "Alternativa" }],
        gabarito: null
      }
    ]
  });

  assert.equal(parsed.questions[0].gabarito, undefined);
});

test("questionsJsonSchema rejects files without questions", () => {
  assert.throws(() => questionsJsonSchema.parse({ questions: [] }));
});

test("imageSidecarSchema requires base64 transport metadata", () => {
  const parsed = imageSidecarSchema.parse({
    data_encoding: "base64",
    mime_type: "image/png",
    byte_size: 10,
    sha256: "a".repeat(64),
    data: "Zm9v"
  });

  assert.equal(parsed.mime_type, "image/png");
});

test("importJobPayloadSchema requires source and license metadata", () => {
  assert.throws(() => importJobPayloadSchema.parse({ inputPath: "data/questions-json" }));

  const parsed = importJobPayloadSchema.parse({
    inputPath: "data/questions-json",
    sourceName: "TecConcursos",
    sourceType: "licensed_partner",
    licenseStatus: "permitted"
  });

  assert.equal(parsed.sourceName, "TecConcursos");
});

test("ragSearchRequestSchema applies safe defaults", () => {
  const parsed = ragSearchRequestSchema.parse({ query: "crase cebraspe" });

  assert.equal(parsed.useCase, "lab_search");
  assert.equal(parsed.requestedQuantity, 10);
});

test("aiGeneratedQuestionOutputSchema validates generated question shape", () => {
  assert.throws(() => aiGeneratedQuestionOutputSchema.parse({ statement: "x" }));

  const parsed = aiGeneratedQuestionOutputSchema.parse({
    statement: "Julgue o item.",
    type: "true_false",
    answer: "Certo",
    explanation: "A afirmacao esta correta."
  });

  assert.equal(parsed.type, "true_false");
});

test("generatedQuestionFeedbackSchema validates positive or negative votes", () => {
  const parsed = generatedQuestionFeedbackSchema.parse({
    questionId: "11111111-1111-4111-8111-111111111111",
    vote: "positive"
  });

  assert.equal(parsed.vote, "positive");
  assert.throws(() =>
    generatedQuestionFeedbackSchema.parse({
      questionId: "11111111-1111-4111-8111-111111111111",
      vote: "maybe"
    })
  );
});
test("student study experience schemas validate setup, notebook answers, simulations, and diagnostics", () => {
  const uuid = "11111111-1111-4111-8111-111111111111";
  const setup = planSetupSchema.parse({
    contests: [{ name: "INSS", priority: 1, banca: "Cebraspe", cargo: "Ana (INSS)" }],
    availability: { hoursPerWeek: 8 }
  });
  const banca = bancaDeepSearchResultSchema.parse({
    contestName: "INSS",
    status: "curated",
    banca: "Cebraspe",
    source: "curated_cache",
    requiresReview: false
  });
  const notebookAnswer = notebookAnswerSubmissionSchema.parse({
    notebookId: uuid,
    notebookAttemptId: uuid,
    studyNotebookQuestionId: uuid,
    selectedAnswer: "A"
  });
  const simulationAnswer = simulationAttemptAnswerSchema.parse({
    simulationId: uuid,
    attemptId: uuid,
    simulationQuestionId: uuid,
    selectedAnswer: ["A"],
    elapsedMs: 1000
  });
  const diagnostics = providerDiagnosticsSchema.parse({
    mode: "mock",
    provider: "mock",
    model: "mock-study-generator",
    hasServerSecret: false
  });

  assert.equal(setup.contests[0].priority, 1);
  assert.equal(setup.contests[0].cargo, "Ana (INSS)");
  assert.equal(banca.source, "curated_cache");
  assert.equal(notebookAnswer.elapsedMs, 0);
  assert.deepEqual(simulationAnswer.selectedAnswer, ["A"]);
  assert.equal(diagnostics.mode, "mock");
  assert.throws(() => planSetupSchema.parse({ contests: [] }));
});
test("rich study generation schemas validate diagnostics, RAG context, agenda, theory, freshness metadata, and jobs", () => {
  const hash = "a".repeat(64);
  const uuid = "11111111-1111-4111-8111-111111111111";

  const diagnostics = providerDiagnosticsSchema.parse({
    mode: "real",
    provider: "openai",
    model: "gpt-test",
    hasServerSecret: true,
    status: "ready",
    canUseRealProvider: true,
    shouldPersistMockOutput: false
  });
  const ragRequest = studyRagContextRequestSchema.parse({ query: "Crase Cebraspe", filters: { banca: "Cebraspe" } });
  const rag = studyRagContextResultSchema.parse({
    queryHash: hash,
    filterHash: hash,
    scopeHash: hash,
    corpusSignature: hash,
    selectedQuestionIds: [uuid],
    lowContextWarning: "Pouco contexto aprovado encontrado."
  });
  const agendaRequest = richAgendaRequestSchema.parse({ contests: [{ name: "INSS", priority: 1 }] });
  const agenda = richAgendaOutputSchema.parse({
    segments: [
      {
        id: "portugues-crase",
        subject: "Portugues",
        contestPriority: 1,
        incidenceSource: "curated",
        incidenceWeight: 80,
        estimatedMinutes: 45
      }
    ],
    includedSegmentIds: ["portugues-crase"]
  });
  const theory = richTheoryBlockSchema.parse({
    kind: "concept",
    content: "Crase combina preposicao e artigo."
  });
  const page = richTheoryPageSchema.parse({ title: "Crase", orderIndex: 1, blocks: [theory] });
  const metadata = generatedQuestionContextMetadataSchema.parse({
    contextHash: hash,
    qualityState: "promoted",
    generatedAt: "2026-07-13T00:00:00.000Z"
  });
  const job = studyGenerationJobPayloadSchema.parse({
    ownerId: "user-1",
    jobType: "notebook",
    idempotencyKey: hash,
    contextHash: hash
  });

  assert.equal(diagnostics.fallbackAllowed, false);
  assert.equal(ragRequest.requestedQuantity, 10);
  assert.equal(rag.selectedQuestionIds[0], uuid);
  assert.equal(agendaRequest.availability.hoursPerWeek, undefined);
  assert.equal(agenda.segments[0].commonContestCount, 0);
  assert.deepEqual(theory.relatedQuestionIds, []);
  assert.equal(page.blocks.length, 1);
  assert.equal(metadata.newerRelevantExamKnown, false);
  assert.equal(job.status, "pending");
  assert.equal(job.progress, 0);
});
