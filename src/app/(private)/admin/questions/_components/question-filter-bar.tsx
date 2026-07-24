import { QUESTION_PAGE_SIZE_OPTIONS, statusOptions } from "@/app/(private)/admin/questions/constants";
import type { QuestionsQueryState } from "@/app/(private)/admin/questions/types";

type QuestionFilterBarProps = {
  queryState: QuestionsQueryState;
};

export function QuestionFilterBar({ queryState }: QuestionFilterBarProps) {
  const filters = queryState.filters;

  return (
    <form className="filter-bar">
      <input type="hidden" name="questionsPage" value="1" />
      <label>
        Materia/topico
        <input name="materia" placeholder="Direito Previdenciario" defaultValue={filters.materia} />
      </label>
      <label>
        Banca
        <input name="banca" placeholder="Cebraspe, Cesgranrio..." defaultValue={filters.banca} />
      </label>
      <label>
        Concurso opcional
        <input name="concurso" placeholder="PETROBRAS, Pref Boa Vista..." defaultValue={filters.concurso} />
      </label>
      <label>
        Cargo diagnostico
        <input name="cargo" placeholder="Facet bruto, ex.: PPNS" defaultValue={filters.cargo} />
      </label>
      <label>
        Ano
        <input name="ano" inputMode="numeric" placeholder="2024" defaultValue={filters.ano} />
      </label>
      <label>
        Status
        <select name="status" defaultValue={filters.status}>
          <option value="">Todos</option>
          {statusOptions.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </label>
      <label>
        Imagens
        <select name="hasImages" defaultValue={filters.hasImages}>
          <option value="">Todas</option>
          <option value="true">Com imagem</option>
        </select>
      </label>
      <label>
        Por pagina
        <select name="questionsPageSize" defaultValue={queryState.questionsPageSize}>
          {QUESTION_PAGE_SIZE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
      <button className="button-small" type="submit">
        Filtrar
      </button>
    </form>
  );
}