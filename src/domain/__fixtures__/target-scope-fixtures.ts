import type { HarvestSnapshot, RawTargetScopeFacetInput } from "@/domain/target-scope";

export const sanitizedHarvestSnapshotFixture: HarvestSnapshot = {
  schemaVersion: 1,
  runId: "fixture-run",
  capturedAt: "2026-07-17T12:00:00.000Z",
  sourceUrl: "https://www.tecconcursos.com.br/questoes/filtrar",
  baseUrl: "https://www.tecconcursos.com.br",
  effectiveBounds: {
    maxTerms: 8,
    maxNodesPerFamilyTerm: 25,
    maxDepth: 3,
    delayMs: 300,
    totalNodeLimit: 200
  },
  filterFamilies: ["Orgao e cargo", "Materia e assunto", "Banca"],
  searchTerms: ["petrobras", "analista", "cesgranrio", "empty"],
  nodes: [
    {
      filterKind: "Orgao e cargo",
      rawLabel: "Petrobras / Analista de Sistemas",
      normalizedLabel: "petrobras analista de sistemas",
      path: ["Orgao e cargo", "Petrobras", "Analista de Sistemas"],
      parentPath: ["Orgao e cargo", "Petrobras"],
      count: 128,
      searchTerm: "petrobras",
      sourceUrl: "https://www.tecconcursos.com.br/questoes/filtrar",
      uiKey: "orgao-cargo:petrobras:analista-sistemas",
      capturedAt: "2026-07-17T12:01:00.000Z",
      diagnostics: { selector: "fixture", duplicateLabel: false }
    },
    {
      filterKind: "Orgao e cargo",
      rawLabel: "AJ - Analista Judiciario",
      normalizedLabel: "aj analista judiciario",
      path: ["Orgao e cargo", "Tribunais", "AJ - Analista Judiciario"],
      parentPath: ["Orgao e cargo", "Tribunais"],
      searchTerm: "analista",
      sourceUrl: "https://www.tecconcursos.com.br/questoes/filtrar",
      capturedAt: "2026-07-17T12:02:00.000Z",
      diagnostics: { missingCount: true }
    },
    {
      filterKind: "Materia e assunto",
      rawLabel: "Sistemas Operacionais",
      normalizedLabel: "sistemas operacionais",
      path: ["Materia e assunto", "Tecnologia da Informacao", "Sistemas Operacionais"],
      parentPath: ["Materia e assunto", "Tecnologia da Informacao"],
      count: 77,
      searchTerm: "sistemas operacionais",
      sourceUrl: "https://www.tecconcursos.com.br/questoes/filtrar",
      uiKey: "materia:sistemas-operacionais",
      capturedAt: "2026-07-17T12:03:00.000Z"
    },
    {
      filterKind: "Banca",
      rawLabel: "CESGRANRIO",
      normalizedLabel: "cesgranrio",
      path: ["Banca", "CESGRANRIO"],
      parentPath: ["Banca"],
      count: 501,
      searchTerm: "cesgranrio",
      sourceUrl: "https://www.tecconcursos.com.br/questoes/filtrar",
      uiKey: "banca:cesgranrio",
      capturedAt: "2026-07-17T12:04:00.000Z"
    },
    {
      filterKind: "Orgao e cargo",
      rawLabel: "Analista",
      normalizedLabel: "analista",
      path: ["Orgao e cargo", "Petrobras", "Analista"],
      parentPath: ["Orgao e cargo", "Petrobras"],
      count: 42,
      searchTerm: "analista",
      sourceUrl: "https://www.tecconcursos.com.br/questoes/filtrar",
      uiKey: "orgao-cargo:petrobras:analista",
      capturedAt: "2026-07-17T12:05:00.000Z"
    },
    {
      filterKind: "Orgao e cargo",
      rawLabel: "Analista",
      normalizedLabel: "analista",
      path: ["Orgao e cargo", "Banco Central", "Analista"],
      parentPath: ["Orgao e cargo", "Banco Central"],
      count: 91,
      searchTerm: "analista",
      sourceUrl: "https://www.tecconcursos.com.br/questoes/filtrar",
      uiKey: "orgao-cargo:bacen:analista",
      capturedAt: "2026-07-17T12:06:00.000Z",
      diagnostics: { duplicateLabel: true }
    }
  ],
  warnings: ["search_term_empty_returned_no_nodes"],
  diagnostics: {
    emptySearchResults: [{ family: "Orgao e cargo", searchTerm: "empty" }]
  }
};

export const rawTargetScopeFacetFixtures: RawTargetScopeFacetInput[] = [
  {
    questionId: "q-ana-001",
    orgao: "Ag\u00EAncia Nacional de \u00C1guas",
    cargo: "Ana",
    concurso: "Ag\u00EAncia Nacional de \u00C1guas / Analista Administrativo",
    areaEspecialidade: "Administra\u00E7\u00E3o",
    materiaAssunto: "Direito Administrativo / Atos Administrativos",
    banca: "CEBRASPE (CESPE)",
    count: 13
  },
  {
    questionId: "q-tec-001",
    orgao: "Petrobras",
    cargo: "Tec",
    concurso: "Petrobras / T\u00E9cnico de Opera\u00E7\u00E3o J\u00FAnior",
    areaEspecialidade: "PPNS / Engenharia de Equipamentos",
    materiaAssunto: "Conhecimentos Espec\u00EDficos",
    banca: "CESGRANRIO",
    count: 21
  },
  {
    questionId: "q-aj-001",
    orgao: "Tribunal Superior do Trabalho",
    cargo: "AJ",
    concurso: "TST / AJ - Analista Judici\u00E1rio",
    areaEspecialidade: "Area Judici\u00E1ria",
    materiaAssunto: "Portugu\u00EAs / Interpreta\u00E7\u00E3o de Texto",
    banca: "FCC",
    count: 34
  },
  {
    questionId: "q-mojibake-001",
    orgao: "Banco Central do Brasil",
    cargo: "Analista",
    concurso: "Banco Central / Analista",
    areaEspecialidade: "Tecnologia da Informa\u00E7\u00E3o / Sistemas Operacionais",
    materiaAssunto: "Inform\u00C3\u00A1tica / Sistemas Operacionais",
    banca: "CESPE",
    count: 5
  }
];
