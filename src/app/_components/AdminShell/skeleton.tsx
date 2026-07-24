export function AdminShellSkeleton() {
  return (
    <main className="shell">
      <aside className="sidebar" aria-hidden="true">
        <div className="brand">IA Prova</div>
        <div className="nav">
          <span className="active">Carregando</span>
        </div>
      </aside>
      <section className="content">
        <span className="status">Carregando</span>
        <div className="panel" />
      </section>
    </main>
  );
}
