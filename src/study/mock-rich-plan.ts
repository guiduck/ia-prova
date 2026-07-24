type ContestPriority = { name: string; priority: 1 | 2 | 3; banca?: string };
type Availability = { hoursPerWeek?: number; hoursPerDay?: number; daysPerWeek?: number; availableWeekdays?: number[] };

type SegmentTemplate = {
  subject: string;
  subtopic: string;
  priority: number;
  targetScore: number;
  incidence: number;
  estimatedMinutes: number;
  reason: string;
  prerequisite?: string;
};

const INSS_SEGMENTS: SegmentTemplate[] = [
  { subject: "Direito Previdenciario", subtopic: "Segurados do RGPS", priority: 100, targetScore: 90, incidence: 94, estimatedMinutes: 240, reason: "Nucleo da prova do INSS e base para beneficios e custeio." },
  { subject: "Direito Previdenciario", subtopic: "Beneficios previdenciarios", priority: 99, targetScore: 90, incidence: 92, estimatedMinutes: 300, reason: "Tema de alta cobranca e forte impacto na pontuacao.", prerequisite: "Segurados do RGPS" },
  { subject: "Direito Previdenciario", subtopic: "Custeio e financiamento", priority: 96, targetScore: 88, incidence: 87, estimatedMinutes: 240, reason: "Complementa o dominio do RGPS e costuma aparecer em casos praticos.", prerequisite: "Segurados do RGPS" },
  { subject: "Lingua Portuguesa", subtopic: "Interpretacao de textos", priority: 94, targetScore: 85, incidence: 90, estimatedMinutes: 240, reason: "Materia transversal que melhora a leitura de toda a prova." },
  { subject: "Lingua Portuguesa", subtopic: "Sintaxe e pontuacao", priority: 91, targetScore: 85, incidence: 82, estimatedMinutes: 240, reason: "Recorrente em provas objetivas e importante para evitar erros por detalhe.", prerequisite: "Interpretacao de textos" },
  { subject: "Raciocinio Logico", subtopic: "Proposicoes e conectivos", priority: 87, targetScore: 80, incidence: 76, estimatedMinutes: 210, reason: "Base para equivalencias, argumentos e problemas logicos." },
  { subject: "Direito Constitucional", subtopic: "Direitos e garantias fundamentais", priority: 86, targetScore: 82, incidence: 78, estimatedMinutes: 240, reason: "Fundamento juridico recorrente nos concursos federais." },
  { subject: "Direito Constitucional", subtopic: "Administracao Publica na Constituicao", priority: 84, targetScore: 82, incidence: 74, estimatedMinutes: 180, reason: "Liga Constitucional ao estudo administrativo.", prerequisite: "Direitos e garantias fundamentais" },
  { subject: "Direito Administrativo", subtopic: "Principios e atos administrativos", priority: 83, targetScore: 80, incidence: 76, estimatedMinutes: 240, reason: "Tema juridico frequente e cumulativo.", prerequisite: "Administracao Publica na Constituicao" },
  { subject: "Informatica", subtopic: "Seguranca da informacao", priority: 79, targetScore: 78, incidence: 68, estimatedMinutes: 180, reason: "Conteudo operacional com boa relacao entre tempo e pontos." },
  { subject: "Etica no Servico Publico", subtopic: "Deveres, vedacoes e conduta", priority: 76, targetScore: 80, incidence: 64, estimatedMinutes: 150, reason: "Bloco menor que pode garantir pontos com revisao objetiva." }
];

const DEFAULT_SEGMENTS: SegmentTemplate[] = [
  { subject: "Lingua Portuguesa", subtopic: "Interpretacao de textos", priority: 96, targetScore: 85, incidence: 88, estimatedMinutes: 240, reason: "Base transversal para compreender enunciados e alternativas." },
  { subject: "Lingua Portuguesa", subtopic: "Gramatica aplicada", priority: 90, targetScore: 82, incidence: 78, estimatedMinutes: 240, reason: "Consolida pontos recorrentes da prova.", prerequisite: "Interpretacao de textos" },
  { subject: "Raciocinio Logico", subtopic: "Fundamentos e proposicoes", priority: 88, targetScore: 80, incidence: 76, estimatedMinutes: 240, reason: "Cria a base para problemas quantitativos e logicos." },
  { subject: "Direito Constitucional", subtopic: "Principios e direitos fundamentais", priority: 86, targetScore: 82, incidence: 74, estimatedMinutes: 240, reason: "Fundamento para as demais disciplinas juridicas." },
  { subject: "Direito Administrativo", subtopic: "Principios e atos administrativos", priority: 84, targetScore: 80, incidence: 72, estimatedMinutes: 240, reason: "Aproveita a base constitucional e aparece em muitos editais.", prerequisite: "Principios e direitos fundamentais" },
  { subject: "Informatica", subtopic: "Ferramentas e seguranca", priority: 78, targetScore: 78, incidence: 65, estimatedMinutes: 180, reason: "Conteudo objetivo com boa conversao de estudo em pontos." }
];

export function buildRichMockPlanOutput(input: {
  contests: ContestPriority[];
  availability: Availability;
  deadline?: string;
  prompt?: string;
  now?: Date;
}) {
  const now = startOfDay(input.now ?? new Date());
  const deadline = parseDeadline(input.deadline, now);
  const weekdays = resolveWeekdays(input.availability);
  const hoursPerDay = resolveHoursPerDay(input.availability, weekdays.length);
  const studySlots = buildStudySlots(now, deadline, weekdays, hoursPerDay);
  const baseSegments = input.contests.some((contest) => /inss|seguro social/i.test(contest.name)) ? INSS_SEGMENTS : DEFAULT_SEGMENTS;
  const contestNames = input.contests.map((contest) => contest.name);
  const context = input.contests.map((contest) => `${contest.priority}. ${contest.name}${contest.banca ? ` (${contest.banca})` : ""}`).join(" | ");
  const schedule: Array<Record<string, unknown>> = [];
  let slotIndex = 0;
  const subjects = baseSegments.map((segment, index) => {
    let remaining = segment.estimatedMinutes;
    const firstSlotIndex = slotIndex;

    while (remaining > 0 && slotIndex < studySlots.length) {
      const slot = studySlots[slotIndex];
      const durationMinutes = Math.min(slot.durationMinutes, remaining);
      schedule.push({
        title: `${segment.subject} :: ${segment.subtopic}`,
        subjectName: `${segment.subject} :: ${segment.subtopic}`,
        subtopic: segment.subtopic,
        scheduledFor: slot.date.toISOString(),
        weekday: slot.date.getDay(),
        durationMinutes,
        incidenceSource: "provider",
        incidenceWeight: segment.incidence,
        contestRelevance: contestNames,
        capacityStatus: "included",
        prerequisiteNote: segment.prerequisite,
        notes: "Teoria objetiva, exemplos e questoes de fixacao."
      });
      remaining -= durationMinutes;
      slotIndex += 1;
    }

    const deferred = remaining > 0;
    return {
      name: `${segment.subject} :: ${segment.subtopic}`,
      orderIndex: index + 1,
      priority: segment.priority,
      targetScore: segment.targetScore,
      reason: segment.reason,
      dependencyNotes: segment.prerequisite ? `Estude antes: ${segment.prerequisite}.` : undefined,
      estimatedMinutes: segment.estimatedMinutes,
      status: deferred && firstSlotIndex === slotIndex ? "skipped" as const : "pending" as const
    };
  });
  const deferredCount = subjects.filter((subject) => subject.status === "skipped").length;
  const assumptions = [
    `Agenda distribuida em ${weekdays.length} dia(s) por semana, com ate ${hoursPerDay} hora(s) por dia, ate ${formatDate(deadline)}.`,
    "Incidencias do modo mock sao estimativas iniciais e devem ser substituidas por edital ou estatisticas do corpus quando disponiveis.",
    input.prompt ? `Pedido livre considerado: ${input.prompt.slice(0, 240)}.` : "Sem pedido livre adicional."
  ];

  if (deferredCount > 0) {
    assumptions.push(`Plano limitado pela disponibilidade: ${deferredCount} topico(s) ficaram adiados e devem ser recalculados.`);
  }

  return {
    title: `Plano ${input.contests[0]?.name ?? "de Estudos"}`,
    summary: `Trilha detalhada para ${context}, organizada por incidencia, pre-requisitos e disponibilidade ate a prova.`,
    subjects,
    schedule,
    dependencies: buildDependencies(baseSegments),
    assumptions
  };
}

function resolveWeekdays(availability: Availability) {
  if (availability.availableWeekdays?.length) {
    return [...new Set(availability.availableWeekdays)].sort();
  }

  const count = Math.max(1, Math.min(7, availability.daysPerWeek ?? 5));
  return [1, 2, 3, 4, 5, 6, 0].slice(0, count).sort();
}

function resolveHoursPerDay(availability: Availability, dayCount: number) {
  if (availability.hoursPerDay) return Math.max(0.5, Math.min(12, availability.hoursPerDay));
  if (availability.hoursPerWeek) return Math.max(0.5, Math.min(12, availability.hoursPerWeek / dayCount));
  return 2;
}

function buildStudySlots(start: Date, deadline: Date, weekdays: number[], hoursPerDay: number) {
  const slots: Array<{ date: Date; durationMinutes: number }> = [];
  const wholeBlocks = Math.floor(hoursPerDay);
  const remainderMinutes = Math.round((hoursPerDay - wholeBlocks) * 60);

  for (let date = new Date(start); date <= deadline && slots.length < 365; date = addDays(date, 1)) {
    if (!weekdays.includes(date.getDay())) continue;

    for (let block = 0; block < wholeBlocks && slots.length < 365; block += 1) {
      slots.push({ date: withHour(date, 18 + block), durationMinutes: 60 });
    }

    if (remainderMinutes >= 30 && slots.length < 365) {
      slots.push({ date: withHour(date, 18 + wholeBlocks), durationMinutes: remainderMinutes });
    }
  }

  return slots;
}

function buildDependencies(segments: SegmentTemplate[]) {
  return segments.flatMap((segment) => segment.prerequisite ? [{
    sourceName: segment.prerequisite,
    targetName: segment.subtopic,
    relationType: "prerequisite" as const,
    source: "ai_inferred" as const,
    confidence: 0.82,
    reason: `${segment.prerequisite} prepara a base para ${segment.subtopic}.`
  }] : []);
}

function parseDeadline(value: string | undefined, now: Date) {
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime()) && parsed >= now) return parsed;
  }
  return addDays(now, 56);
}

function startOfDay(value: Date) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(value: Date, days: number) {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

function withHour(value: Date, hour: number) {
  const date = new Date(value);
  date.setHours(Math.min(hour, 23), 0, 0, 0);
  return date;
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("pt-BR").format(value);
}