import { FacetInput } from "@/app/_components/FacetInput";
import { createStudentStudyPlanAction, discoverBancaAction } from "@/app/(private)/plans/actions";
import type { StudyFacetOption } from "@/study/question-facets";

const weekdays = [
  { value: 1, label: "Seg" },
  { value: 2, label: "Ter" },
  { value: 3, label: "Qua" },
  { value: 4, label: "Qui" },
  { value: 5, label: "Sex" },
  { value: 6, label: "Sab" },
  { value: 0, label: "Dom" }
] as const;

export type PlanFormSearchState = {
  contest1?: string;
  contest2?: string;
  contest3?: string;
  cargo1?: string;
  cargo2?: string;
  cargo3?: string;
  banca1?: string;
  banca2?: string;
  banca3?: string;
  hoursPerDay?: string;
  targetDate?: string;
  knownWeaknesses?: string;
  prompt?: string;
  availableWeekdays?: string | string[];
  discoveryStatus?: string;
  discoveryPriority?: string;
};

export function PlanSetupForm({
  state,
  contestOptions,
  cargoOptions,
  bancaOptions
}: {
  state: PlanFormSearchState;
  contestOptions: StudyFacetOption[];
  cargoOptions: StudyFacetOption[];
  bancaOptions: StudyFacetOption[];
}) {
  const selectedWeekdays = readSelectedWeekdays(state.availableWeekdays);

  return (
    <section className="plan-setup-card">
      <div className="plan-section-heading">
        <div>
          <span className="status">Novo teste</span>
          <h2>Monte uma rotina ate a prova</h2>
          <p>O laboratorio usa concursos, cargo/orgao, disponibilidade e data alvo para avaliar a grade produzida pelo modelo.</p>
        </div>
      </div>
      <form action={createStudentStudyPlanAction} className="plan-setup-form">
        <div className="plan-contest-grid">
          <ContestFields priority={1} state={state} contestOptions={contestOptions} cargoOptions={cargoOptions} bancaOptions={bancaOptions} />
          <ContestFields priority={2} state={state} contestOptions={contestOptions} cargoOptions={cargoOptions} bancaOptions={bancaOptions} />
          <ContestFields priority={3} state={state} contestOptions={contestOptions} cargoOptions={cargoOptions} bancaOptions={bancaOptions} />
        </div>

        <fieldset className="plan-availability">
          <legend>Dias disponiveis</legend>
          <div className="weekday-selector">
            {weekdays.map((day) => (
              <label key={day.value}>
                <input name="availableWeekdays" type="checkbox" value={day.value} defaultChecked={selectedWeekdays.has(day.value)} />
                <span>{day.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="plan-fields-grid">
          <label>
            Horas por dia
            <input name="hoursPerDay" type="number" min="0.5" max="12" step="0.5" defaultValue={state.hoursPerDay || "2"} required />
          </label>
          <label>
            Data da prova
            <input name="targetDate" type="date" defaultValue={state.targetDate || ""} required />
          </label>
        </div>

        <label>
          Pontos fracos
          <textarea name="knownWeaknesses" rows={2} maxLength={1000} placeholder="Ex.: interpretacao de texto, seguranca da informacao" defaultValue={state.knownWeaknesses || ""} />
        </label>
        <label>
          Conte para a IA o que voce precisa
          <textarea name="prompt" rows={4} maxLength={2000} defaultValue={state.prompt || "Quero uma ordem didatica, com teoria antes das questoes, revisoes e prioridade para os assuntos mais cobrados."} />
        </label>
        <div className="plan-form-actions">
          <button className="button-small" type="submit">Gerar plano detalhado</button>
        </div>
      </form>
    </section>
  );
}

function ContestFields({
  priority,
  state,
  contestOptions,
  cargoOptions,
  bancaOptions
}: {
  priority: 1 | 2 | 3;
  state: PlanFormSearchState;
  contestOptions: StudyFacetOption[];
  cargoOptions: StudyFacetOption[];
  bancaOptions: StudyFacetOption[];
}) {
  const contest = state[`contest${priority}`] || (priority === 1 ? "INSS" : "");
  const cargo = state[`cargo${priority}`] || "";
  const banca = state[`banca${priority}`] || "";
  const discoveryForThisPriority = Number(state.discoveryPriority) === priority && state.discoveryStatus;

  return (
    <fieldset className="contest-priority-card">
      <legend>Prioridade {priority}</legend>
      <label htmlFor={`plan-contest-${priority}`}>Concurso ou orgao</label>
      <FacetInput
        facetKind="concurso"
        inputId={`plan-contest-${priority}`}
        name={`contest${priority}`}
        defaultValue={contest}
        options={contestOptions}
        placeholder={priority === 1 ? "INSS" : "Digite ou selecione"}
        required={priority === 1}
      />
      <label htmlFor={`plan-cargo-${priority}`}>Cargo, area ou especialidade</label>
      <FacetInput
        facetKind="cargo"
        inputId={`plan-cargo-${priority}`}
        name={`cargo${priority}`}
        defaultValue={cargo}
        options={cargoOptions}
        placeholder="Digite para buscar no corpus"
      />
      <label htmlFor={`plan-banca-${priority}`}>Banca</label>
      <div className="facet-input-action">
        <FacetInput
          facetKind="banca"
          inputId={`plan-banca-${priority}`}
          name={`banca${priority}`}
          defaultValue={banca}
          options={bancaOptions}
          placeholder="Digite ou selecione"
        />
        <button
          aria-label={`Buscar banca do concurso da prioridade ${priority}`}
          className="icon-button"
          formAction={discoverBancaAction.bind(null, priority)}
          formNoValidate
          title="Buscar banca no contexto cadastrado"
          type="submit"
        >
          <span aria-hidden="true">R</span>
        </button>
      </div>
      {discoveryForThisPriority && <small className="facet-status">Busca: {formatDiscoveryStatus(state.discoveryStatus)}</small>}
    </fieldset>
  );
}

function readSelectedWeekdays(value: string | string[] | undefined) {
  if (!value) return new Set([1, 2, 3, 4, 5]);
  const values = Array.isArray(value) ? value : [value];
  return new Set(values.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6));
}

function formatDiscoveryStatus(status: string | undefined) {
  const labels: Record<string, string> = {
    manual: "banca informada mantida",
    curated: "banca encontrada no indice",
    official: "fonte oficial",
    secondary_hint: "pista publica, requer revisao",
    needs_deep_search: "deep search pendente",
    not_found: "nao encontrada"
  };
  return status ? labels[status] || status : "";
}
