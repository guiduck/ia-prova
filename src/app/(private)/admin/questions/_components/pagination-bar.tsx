type PaginationBarProps = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  previousHref: string;
  nextHref: string;
};

export function PaginationBar({ page, pageSize, total, totalPages, previousHref, nextHref }: PaginationBarProps) {
  const hasPreviousPage = page > 1;
  const hasNextPage = page < totalPages;

  return (
    <nav className="pagination-bar" aria-label="Paginacao de questoes">
      <a aria-disabled={!hasPreviousPage} href={hasPreviousPage ? `/admin/questions?${previousHref}` : undefined}>
        Anterior
      </a>
      <span>
        Pagina {page.toLocaleString("pt-BR")} de {totalPages.toLocaleString("pt-BR")} - {pageSize.toLocaleString("pt-BR")} por pagina - {total.toLocaleString("pt-BR")} questoes
      </span>
      <a aria-disabled={!hasNextPage} href={hasNextPage ? `/admin/questions?${nextHref}` : undefined}>
        Proxima
      </a>
    </nav>
  );
}
