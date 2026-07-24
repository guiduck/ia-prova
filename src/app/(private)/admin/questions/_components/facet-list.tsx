import { buildFacetHref, buildQueryHref } from "@/app/(private)/admin/questions/query-params";
import type { FacetField, FacetPage, QuestionsQueryState } from "@/app/(private)/admin/questions/types";

type FacetListProps = {
  facet: FacetPage;
  queryState: QuestionsQueryState;
};

export function FacetList({ facet, queryState }: FacetListProps) {
  const firstItemNumber = facet.total === 0 ? 0 : (facet.page - 1) * facet.pageSize + 1;
  const lastItemNumber = Math.min(facet.page * facet.pageSize, facet.total);
  const hasItems = facet.items.length > 0;
  const hasPreviousPage = facet.page > 1;
  const hasNextPage = facet.page < facet.totalPages;
  const previousHref = `/admin/questions?${buildQueryHref(queryState, { [facet.pageParam]: facet.page - 1 })}`;
  const nextHref = `/admin/questions?${buildQueryHref(queryState, { [facet.pageParam]: facet.page + 1 })}`;

  return (
    <article className="facet-card">
      <div className="facet-card-header">
        <h2>{facet.title}</h2>
        <span>
          {firstItemNumber.toLocaleString("pt-BR")}-{lastItemNumber.toLocaleString("pt-BR")} de {facet.total.toLocaleString("pt-BR")}
        </span>
      </div>
      <form className="facet-search-form" action="/admin/questions">
        <HiddenQueryState queryState={queryState} currentFacet={facet.field} />
        <input type="hidden" name={facet.pageParam} value="1" />
        <label>
          Buscar em {facet.title.toLowerCase()}
          <input name={facet.searchParam} placeholder="Digite parte do nome" defaultValue={facet.search} />
        </label>
        <button className="button-small" type="submit">Buscar</button>
      </form>
      {facet.search && (
        <a className="facet-clear-link" href={`/admin/questions?${buildQueryHref(queryState, { [facet.searchParam]: "", [facet.pageParam]: 1 })}`}>
          Limpar busca "{facet.search}"
        </a>
      )}
      {!hasItems && <p className="muted-line">Nenhum facet encontrado para esta busca.</p>}
      {hasItems && (
        <div className="facet-list">
          {facet.items.map((item) => (
            <a href={`/admin/questions?${buildFacetHref(queryState, facet.field, item.label)}`} key={item.label}>
              <span>{item.label}</span>
              <strong>{item.count.toLocaleString("pt-BR")}</strong>
            </a>
          ))}
        </div>
      )}
      <div className="pagination-row">
        <a aria-disabled={!hasPreviousPage} href={hasPreviousPage ? previousHref : undefined}>
          Anterior
        </a>
        <span>
          Pagina {facet.page.toLocaleString("pt-BR")} de {facet.totalPages.toLocaleString("pt-BR")}
        </span>
        <a aria-disabled={!hasNextPage} href={hasNextPage ? nextHref : undefined}>
          Proxima
        </a>
      </div>
    </article>
  );
}

function HiddenQueryState({ queryState, currentFacet }: { queryState: QuestionsQueryState; currentFacet: FacetField }) {
  return (
    <>
      <input type="hidden" name="questionsPage" value="1" />
      <input type="hidden" name="questionsPageSize" value={queryState.questionsPageSize} />
      {Object.entries(queryState.filters).map(([key, value]) => value ? <input type="hidden" name={key} value={value} key={key} /> : null)}
      {Object.entries(queryState.facetPages).map(([key, value]) => (
        <input type="hidden" name={`${key}Page`} value={key === currentFacet ? 1 : value} key={`${key}Page`} />
      ))}
      {Object.entries(queryState.facetSearches).map(([key, value]) => {
        if (!value || key === currentFacet) return null;
        return <input type="hidden" name={`${key}Facet`} value={value} key={`${key}Facet`} />;
      })}
    </>
  );
}