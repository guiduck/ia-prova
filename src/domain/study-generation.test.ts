import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAgendaCapacityPlan,
  buildStudyGenerationJobKey,
  buildStudyRagScope,
  canReuseGeneratedStudyQuestion,
  canReuseStudyRetrieval,
  canRevealAnswerKey,
  rankAgendaSegments,
  resolveIncidenceSignal,
  resolveStudyProviderPolicy,
  transitionStudyGenerationJob
} from "@/domain/study-generation";

test("resolveStudyProviderPolicy keeps mock as default and real as explicit server-only mode", () => {
  const mock = resolveStudyProviderPolicy();
  assert.equal(mock.mode, "mock");
  assert.equal(mock.shouldPersistMockOutput, true);

  const real = resolveStudyProviderPolicy({ requestedMode: "real", hasServerSecret: true, model: "gpt-test" });
  assert.equal(real.mode, "real");
  assert.equal(real.provider, "openai");
  assert.equal(real.model, "gpt-test");
  assert.equal(real.shouldPersistMockOutput, false);
});

test("resolveStudyProviderPolicy blocks silent mock fallback in real mode unless explicit", () => {
  const missingSecret = resolveStudyProviderPolicy({ requestedMode: "real", hasServerSecret: false });
  assert.equal(missingSecret.mode, "real");
  assert.equal(missingSecret.status, "missing_configuration");
  assert.equal(missingSecret.shouldPersistMockOutput, false);

  const failed = resolveStudyProviderPolicy({ requestedMode: "real", hasServerSecret: true, providerFailed: true });
  assert.equal(failed.status, "provider_failed");
  assert.equal(failed.shouldPersistMockOutput, false);

  const explicitFallback = resolveStudyProviderPolicy({ requestedMode: "real", hasServerSecret: true, providerFailed: true, fallbackAllowed: true });
  assert.equal(explicitFallback.mode, "mock");
  assert.equal(explicitFallback.status, "fallback_to_mock");
  assert.equal(explicitFallback.shouldPersistMockOutput, true);
});

test("resolveIncidenceSignal preserves curated incidence before corpus and provider estimates", () => {
  assert.deepEqual(
    resolveIncidenceSignal({ curated: { source: "curated", value: 80 }, corpus: { source: "corpus", value: 20 } }),
    { source: "curated", value: 80 }
  );
  assert.equal(resolveIncidenceSignal({ corpus: { source: "corpus", value: 40 }, provider: { source: "provider", value: 90 } })?.source, "corpus");
  assert.equal(resolveIncidenceSignal({ provider: { source: "provider", value: 30 } })?.source, "provider");
});

test("rankAgendaSegments orders prerequisites, priority, common subtopics, incidence, weaknesses, and stable ties", () => {
  const ranked = rankAgendaSegments([
    { id: "tie-a", subject: "Portugues", contestPriority: 2, incidenceWeight: 20, estimatedMinutes: 30 },
    { id: "tie-b", subject: "Portugues", contestPriority: 2, incidenceWeight: 20, estimatedMinutes: 30 },
    { id: "dependent", subject: "Processo", contestPriority: 1, incidenceWeight: 100, estimatedMinutes: 30, prerequisites: ["base"] },
    { id: "base", subject: "Constitucional", contestPriority: 3, incidenceWeight: 10, estimatedMinutes: 30 },
    { id: "common", subject: "AFO", contestPriority: 1, incidenceWeight: 50, commonContestCount: 2, estimatedMinutes: 30 },
    { id: "weak", subject: "Administrativo", contestPriority: 1, incidenceWeight: 50, weaknessWeight: 10, estimatedMinutes: 30 }
  ]);

  assert.ok(ranked.findIndex((segment) => segment.id === "base") < ranked.findIndex((segment) => segment.id === "dependent"));
  assert.equal(ranked[0].id, "common");
  assert.equal(ranked[1].id, "weak");
  assert.ok(ranked.findIndex((segment) => segment.id === "tie-a") < ranked.findIndex((segment) => segment.id === "tie-b"));
});

test("buildAgendaCapacityPlan includes prioritized blocks and defers overflow with reasons", () => {
  const plan = buildAgendaCapacityPlan({
    availableMinutes: 60,
    segments: [
      { id: "low", subject: "Baixa", contestPriority: 3, incidenceWeight: 1, estimatedMinutes: 60 },
      { id: "high", subject: "Alta", contestPriority: 1, incidenceWeight: 90, estimatedMinutes: 45 },
      { id: "overflow", subject: "Media", contestPriority: 2, incidenceWeight: 50, estimatedMinutes: 30 }
    ]
  });

  assert.deepEqual(plan.included.map((segment) => segment.id), ["high"]);
  assert.deepEqual(plan.deferred.map((segment) => segment.id), ["overflow", "low"]);
  assert.match(plan.warning ?? "", /disponibilidade/);
  assert.match(plan.deferred[0].deferredReason, /Insufficient/);
});

test("buildStudyRagScope hashes study dimensions and retrieval reuse requires full equivalence", () => {
  const base = buildStudyRagScope({
    query: "Crase Cebraspe",
    filters: { concurso: " INSS ", banca: "Cebraspe", materia: "Portugues" },
    priority: 1,
    requestDate: "2026-07-13",
    examRecency: "2025-edital",
    sourceQuality: "approved_imported",
    requestedQuantity: 12
  });
  const same = buildStudyRagScope({
    query: "crase    cebraspe",
    filters: { materia: "Portugues", banca: "Cebraspe", concurso: "INSS" },
    priority: 1,
    requestDate: "2026-07-13",
    examRecency: "2025-edital",
    sourceQuality: "approved_imported",
    requestedQuantity: 12
  });
  const changed = buildStudyRagScope({ query: "Crase Cebraspe", filters: { concurso: "TRT" }, priority: 1, requestedQuantity: 12 });

  assert.equal(base.queryHash, same.queryHash);
  assert.equal(base.filterHash, same.filterHash);
  assert.equal(base.scopeHash, same.scopeHash);
  assert.notEqual(base.scopeHash, changed.scopeHash);
  assert.equal(canReuseStudyRetrieval({ useCase: "study_plan", corpusSignature: "a", ...base }, { useCase: "study_plan", corpusSignature: "a", ...same }), true);
  assert.equal(canReuseStudyRetrieval({ useCase: "study_plan", corpusSignature: "a", ...base }, { useCase: "study_plan", corpusSignature: "b", ...same }), false);
});

test("canReuseGeneratedStudyQuestion requires context match, promoted quality, freshness, no newer exam, and novelty", () => {
  const now = new Date("2026-07-13T00:00:00.000Z");
  assert.equal(canReuseGeneratedStudyQuestion({ originType: "imported", sameContext: false, now }), true);
  assert.equal(canReuseGeneratedStudyQuestion({ originType: "ai_generated", qualityState: "promoted", generatedAt: new Date("2026-01-01T00:00:00.000Z"), now, sameContext: true }), true);
  assert.equal(canReuseGeneratedStudyQuestion({ originType: "ai_generated", qualityState: "evaluating", generatedAt: now, now, sameContext: true }), false);
  assert.equal(canReuseGeneratedStudyQuestion({ originType: "ai_generated", qualityState: "promoted", generatedAt: new Date("2024-01-01T00:00:00.000Z"), now, sameContext: true }), false);
  assert.equal(canReuseGeneratedStudyQuestion({ originType: "ai_generated", qualityState: "promoted", generatedAt: now, now, sameContext: true, newerRelevantExamKnown: true }), false);
  assert.equal(canReuseGeneratedStudyQuestion({ originType: "ai_generated", qualityState: "promoted", generatedAt: now, now, sameContext: true, userHasSeen: true }), false);
});

test("canRevealAnswerKey hides active student answers until allowed by surface state", () => {
  assert.equal(canRevealAnswerKey({ viewerRole: "admin", surface: "simulation", attemptStatus: "active" }), true);
  assert.equal(canRevealAnswerKey({ viewerRole: "reviewer", surface: "caderno", attemptStatus: "active" }), true);
  assert.equal(canRevealAnswerKey({ viewerRole: "student", surface: "caderno", attemptStatus: "active" }), false);
  assert.equal(canRevealAnswerKey({ viewerRole: "student", surface: "caderno", attemptStatus: "active", hasAnswered: true }), true);
  assert.equal(canRevealAnswerKey({ viewerRole: "student", surface: "simulation", attemptStatus: "active", hasAnswered: true }), false);
  assert.equal(canRevealAnswerKey({ viewerRole: "student", surface: "simulation", attemptStatus: "completed" }), true);
  assert.equal(canRevealAnswerKey({ viewerRole: "student", surface: "simulation", attemptStatus: "active", isHistoryReview: true }), true);
});

test("study generation job keys are owner scoped and transitions are conservative", () => {
  const first = buildStudyGenerationJobKey({ ownerId: "u1", jobType: "notebook", artifactId: "a1", contextHash: "ctx" });
  const same = buildStudyGenerationJobKey({ ownerId: "u1", jobType: "notebook", artifactId: "a1", contextHash: "ctx" });
  const otherOwner = buildStudyGenerationJobKey({ ownerId: "u2", jobType: "notebook", artifactId: "a1", contextHash: "ctx" });

  assert.equal(first, same);
  assert.notEqual(first, otherOwner);
  assert.equal(transitionStudyGenerationJob("pending", "start"), "running");
  assert.equal(transitionStudyGenerationJob("running", "succeed"), "succeeded");
  assert.equal(transitionStudyGenerationJob("running", "fail"), "failed");
  assert.equal(transitionStudyGenerationJob("failed", "retry"), "pending");
  assert.equal(transitionStudyGenerationJob("succeeded", "retry"), "succeeded");
});
