import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBoundedStudyContext,
  buildDidacticOrder,
  buildSimulationRequestSummary,
  canReuseGeneratedQuestion,
  normalizeContestPriorities,
  resolveBancaDiscovery,
  scoreSimulationAttempt,
  scoreStudyContextMatch,
  buildStudyPlanRequestSummary,
  preferExistingQuestions
} from "@/domain/study-orchestration";
import {
  simulationGenerationRequestSchema,
  simulationOutputSchema,
  studyNotebookOutputSchema,
  studyPlanGenerationRequestSchema,
  studyPlanOutputSchema
} from "@/domain/schemas";

test("buildDidacticOrder places prerequisites before dependent subjects", () => {
  const result = buildDidacticOrder(["Direito Constitucional", "Direito Administrativo"], [
    {
      sourceName: "Direito Constitucional",
      targetName: "Direito Administrativo",
      reason: "Administrativo usa principios constitucionais."
    }
  ]);

  assert.deepEqual(result.items.map((item) => item.name), ["Direito Constitucional", "Direito Administrativo"]);
  assert.match(result.items[1].dependencyNotes ?? "", /principios constitucionais/);
});

test("buildDidacticOrder records assumptions when dependency data is missing", () => {
  const result = buildDidacticOrder(["AFO", "Portugues"]);

  assert.deepEqual(result.items.map((item) => item.name), ["AFO", "Portugues"]);
  assert.equal(result.assumptions.length, 1);
});

test("request summaries avoid raw prompt text while preserving constraints", () => {
  const planRequest = studyPlanGenerationRequestSchema.parse({
    targetContests: ["INSS"],
    availability: { hoursPerWeek: 10 },
    prompt: "Tenho dificuldade em constitucional"
  });
  const simulationRequest = simulationGenerationRequestSchema.parse({ quantity: 20, durationMinutes: 90, prompt: "simulado dificil" });

  assert.equal(buildStudyPlanRequestSummary(planRequest).promptLength, 35);
  assert.equal(buildSimulationRequestSummary(simulationRequest).promptLength, 16);
});

test("buildBoundedStudyContext caps and truncates context", () => {
  const context = buildBoundedStudyContext({
    maxQuestions: 1,
    questions: [
      { id: "q1", originType: "imported", statement: "a".repeat(600), materiaAssunto: "Direito" },
      { id: "q2", originType: "ai_generated", statement: "curta" }
    ]
  });

  assert.equal(context.length, 1);
  assert.equal(context[0].statement.length, 503);
});

test("preferExistingQuestions orders imported or curated questions before generated ones", () => {
  const sorted = preferExistingQuestions([
    { id: "generated", originType: "ai_generated" },
    { id: "imported", originType: "imported" }
  ]);

  assert.equal(sorted[0].id, "imported");
});

test("study orchestration schemas require structured plan, notebook, and simulation output", () => {
  assert.throws(() => studyPlanOutputSchema.parse({ title: "Plano" }));

  const plan = studyPlanOutputSchema.parse({
    title: "Plano INSS",
    summary: "Resumo",
    subjects: [{ name: "Portugues", orderIndex: 1, priority: 90, reason: "Base" }]
  });
  assert.equal(plan.subjects[0].status, "pending");

  const notebook = studyNotebookOutputSchema.parse({
    title: "Caderno",
    summary: "Resumo",
    sections: [
      {
        title: "Base",
        orderIndex: 1,
        objective: "Aprender",
        theory: { content: "Teoria curta" }
      }
    ]
  });
  assert.equal(notebook.sections[0].theory.qualityStatus, "generated");

  const simulation = simulationOutputSchema.parse({
    title: "Simulado",
    quantity: 1,
    durationMinutes: 60,
    questions: [{ questionId: "11111111-1111-4111-8111-111111111111", position: 1 }]
  });
  assert.equal(simulation.attemptStatus, "not_started");
});
test("normalizeContestPriorities keeps up to three unique contests in priority order", () => {
  const result = normalizeContestPriorities([
    { name: "INSS", priority: 2, banca: "Cebraspe", cargo: "Ana (INSS)" },
    { name: "TRT", priority: 1 },
    { name: "INSS", priority: 3 },
    { name: "Receita", priority: 3 },
    { name: "PF", priority: 3 }
  ]);

  assert.deepEqual(result.map((contest) => `${contest.priority}:${contest.name}`), ["1:TRT", "2:INSS", "3:Receita"]);
  assert.equal(result[1].banca, "Cebraspe");
  assert.equal(result[1].cargo, "Ana (INSS)");
});

test("resolveBancaDiscovery prioritizes manual, curated, official, then secondary hints", () => {
  assert.deepEqual(resolveBancaDiscovery({ contestName: "INSS", manualBanca: "Cebraspe", curatedBanca: "FGV" }), {
    status: "manual",
    banca: "Cebraspe",
    source: "student",
    requiresReview: false
  });
  assert.equal(resolveBancaDiscovery({ contestName: "INSS", curatedBanca: "Cebraspe" }).source, "curated_cache");
  assert.equal(resolveBancaDiscovery({ contestName: "INSS", officialBanca: "FGV" }).source, "official_source");
  assert.equal(resolveBancaDiscovery({ contestName: "INSS", secondaryHint: "Cesgranrio" }).requiresReview, true);
  assert.equal(resolveBancaDiscovery({ contestName: "INSS", deepSearchRequested: true }).status, "needs_deep_search");
});

test("scoreStudyContextMatch rewards materia, contest, banca, segment, and difficulty", () => {
  const high = scoreStudyContextMatch(
    { materia: "Direito", concurso: "INSS", banca: "Cebraspe", segment: "fundamentos", difficulty: "intro" },
    { id: "q1", materia: "Direito Constitucional", concurso: "INSS", banca: "Cebraspe", segment: "fundamentos", difficulty: "intro" }
  );
  const low = scoreStudyContextMatch(
    { materia: "Direito", concurso: "INSS", banca: "Cebraspe" },
    { id: "q2", materia: "Matematica", concurso: "TRT", banca: "FGV" }
  );

  assert.equal(high, 100);
  assert.equal(low, 0);
});

test("canReuseGeneratedQuestion rejects stale or unpromoted generated questions", () => {
  const now = new Date("2026-07-13T00:00:00.000Z");

  assert.equal(canReuseGeneratedQuestion({ originType: "imported", updatedAt: "2020-01-01T00:00:00.000Z", now }), true);
  assert.equal(canReuseGeneratedQuestion({ originType: "ai_generated", qualityState: "evaluating", now }), false);
  assert.equal(canReuseGeneratedQuestion({ originType: "ai_generated", qualityState: "promoted", updatedAt: "2026-07-01T00:00:00.000Z", now }), true);
  assert.equal(canReuseGeneratedQuestion({ originType: "ai_generated", qualityState: "promoted", updatedAt: "2025-01-01T00:00:00.000Z", now }), false);
});

test("scoreSimulationAttempt computes answered count, correctness, and percent score", () => {
  const result = scoreSimulationAttempt({
    questions: [
      { id: "q1", points: 2, answer: "A" },
      { id: "q2", points: 1, answer: { label: "B" } },
      { id: "q3", points: 1, answer: "C" }
    ],
    answers: [
      { questionId: "q1", selectedAnswer: "A" },
      { questionId: "q2", selectedAnswer: "C" }
    ]
  });

  assert.equal(result.answeredCount, 2);
  assert.equal(result.correctCount, 1);
  assert.equal(result.score, 50);
  assert.equal(result.complete, false);
});
