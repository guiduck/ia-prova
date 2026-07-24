import assert from "node:assert/strict";
import test from "node:test";
import { createMockStudyGenerationProvider } from "@/study/generation";
import { generateStudyNotebook } from "@/study/notebooks";
import { generateStudyPlan } from "@/study/plans";
import { generateSimulation } from "@/study/simulations";

const QUESTION_ID = "11111111-1111-4111-8111-111111111111";

test("generateStudyPlan validates mocked output and persists plan subjects schedule and dependencies", async () => {
  const fake = createStudyFakeClient();
  const provider = createMockStudyGenerationProvider({
    study_plan_generation: {
      title: "Plano INSS",
      summary: "Comece pela base.",
      subjects: [
        {
          name: "Direito Constitucional",
          orderIndex: 1,
          priority: 95,
          reason: "Base para Administrativo"
        }
      ],
      schedule: [{ title: "Constitucional", durationMinutes: 90, weekday: 1 }],
      dependencies: [
        {
          sourceName: "Direito Constitucional",
          targetName: "Direito Administrativo",
          relationType: "prerequisite",
          source: "ai_inferred",
          confidence: 0.8,
          reason: "Principios constitucionais aparecem antes."
        }
      ],
      assumptions: ["Sem edital detalhado cadastrado."]
    }
  });

  const result = await generateStudyPlan({
    prisma: fake as never,
    provider,
    userId: "user-1",
    request: { targetContests: ["INSS"], availability: { hoursPerWeek: 10 }, prompt: "ordem didatica" }
  });

  assert.equal(result.plan.title, "Plano INSS");
  assert.equal(fake.logs[0].purpose, "study_plan_generation");
  assert.equal(fake.studyPlans[0].data.subjects.create[0].orderIndex, 1);
  assert.equal(fake.dependencies.length, 1);
});

test("generateStudyNotebook persists theory-first ordered sections and question links", async () => {
  const fake = createStudyFakeClient();
  const provider = createMockStudyGenerationProvider({
    study_notebook_generation: {
      title: "Caderno Constitucional",
      summary: "Teoria curta e questoes.",
      sections: [
        {
          title: "Principios",
          orderIndex: 1,
          objective: "Entender principios",
          dependencyReason: "Base do restante",
          theory: { content: "Principios sao ideias-base.", examples: ["legalidade"] },
          questions: [
            { questionId: QUESTION_ID, source: "existing", reason: "Questao aprovada" },
            {
              source: "generated",
              reason: "Questao gerada para cobrir lacuna",
              generationRequest: {
                statement: "Qual principio orienta a atuacao administrativa dentro da lei?",
                type: "multiple_choice",
                options: ["Legalidade", "Aleatoriedade", "Improviso", "Sigilo absoluto"],
                answer: "Legalidade",
                explanation: "A legalidade exige que a administracao atue conforme a lei.",
                tags: ["Direito Administrativo"]
              }
            }
          ]
        }
      ]
    }
  });

  const result = await generateStudyNotebook({
    prisma: fake as never,
    provider,
    userId: "user-1",
    request: { scope: { concurso: "INSS" }, questionCount: 5, prompt: "teoria antes" }
  });

  assert.equal(result.notebook.title, "Caderno Constitucional");
  assert.equal(fake.studyNotebooks[0].data.sections.create[0].theoryBlock.create.content, "Principios sao ideias-base.");
  assert.equal(fake.studyNotebooks[0].data.sections.create[0].questions.create[0].questionId, QUESTION_ID);
  assert.equal(fake.studyNotebooks[0].data.sections.create[0].questions.create[1].questionId, "generated-question-1");
  assert.equal(fake.questions[0].data.originType, "ai_generated");
  assert.equal(fake.generatedMetadata.length, 1);
});

test("generateSimulation persists stable ordered questions and timer metadata", async () => {
  const fake = createStudyFakeClient();
  const provider = createMockStudyGenerationProvider({
    simulation_generation: {
      title: "Simulado INSS",
      quantity: 1,
      durationMinutes: 60,
      questions: [{ questionId: QUESTION_ID, position: 1, source: "existing", points: 1 }]
    }
  });

  const result = await generateSimulation({
    prisma: fake as never,
    provider,
    userId: "user-1",
    request: { targetContest: "INSS", quantity: 1, durationMinutes: 60 }
  });

  assert.equal(result.simulation.title, "Simulado INSS");
  assert.equal(fake.simulations[0].data.durationMinutes, 60);
  assert.equal(fake.simulations[0].data.questions.create[0].position, 1);
});

function createStudyFakeClient() {
  const fake = {
    logs: [] as any[],
    studyPlans: [] as any[],
    dependencies: [] as any[],
    studyNotebooks: [] as any[],
    simulations: [] as any[],
    questions: [] as any[],
    generatedMetadata: [] as any[],
    explanations: [] as any[],
    aiGenerationLog: {
      create: async ({ data }: any) => {
        const log = { id: `log-${fake.logs.length + 1}`, ...data };
        fake.logs.push(log);
        return log;
      }
    },
    studyPlan: {
      create: async (input: any) => {
        fake.studyPlans.push(input);
        return { id: "plan-1", ...input.data, generationLog: fake.logs[0], subjects: input.data.subjects.create, scheduleItems: input.data.scheduleItems.create };
      }
    },
    subjectDependency: {
      upsert: async (input: any) => {
        fake.dependencies.push(input);
        return input.create;
      }
    },
    question: {
      findFirst: async () => null,
      create: async (input: any) => {
        const question = { id: `generated-question-${fake.questions.length + 1}`, ...input };
        fake.questions.push(input);
        return question;
      }
    },
    generatedQuestionMetadata: {
      create: async (input: any) => {
        fake.generatedMetadata.push(input);
        return input.data;
      }
    },
    questionExplanation: {
      create: async (input: any) => {
        fake.explanations.push(input);
        return input.data;
      }
    },    studyNotebook: {
      create: async (input: any) => {
        fake.studyNotebooks.push(input);
        return { id: "notebook-1", ...input.data, generationLog: fake.logs[0], sections: input.data.sections.create };
      }
    },
    simulation: {
      create: async (input: any) => {
        fake.simulations.push(input);
        return { id: "simulation-1", ...input.data, generationLog: fake.logs[0], questions: input.data.questions.create };
      }
    }
  };

  return fake;
}