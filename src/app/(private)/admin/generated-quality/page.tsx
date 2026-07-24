import { AdminShell } from "@/app/_components/AdminShell";
import { EmptyState } from "@/app/_components/EmptyState";
import { StatusBadge, type StatusBadgeTone } from "@/app/_components/StatusBadge";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function GeneratedQualityPage() {
  const items = await prisma.generatedQuestionMetadata.findMany({
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: {
      question: true
    }
  });
  const hasItems = items.length > 0;

  return (
    <AdminShell active="generated">
      <span className="status">Questoes geradas</span>
      <h1 className="page-title">Qualidade gerada</h1>
      <p className="lead">
        Acompanhe questoes `ai_generated`, votos positivos/negativos e estado de qualidade para decidir reutilizacao.
      </p>

      {!hasItems && <EmptyState title="Nenhuma questao gerada" body="Use o RAG Lab para gerar a primeira questao auditavel." />}
      {hasItems && (
        <div className="question-list">
          {items.map((item) => (
            <article className="question-card" key={item.id}>
              <div className="question-card-header">
                <StatusBadge tone={toneForQuality(item.qualityState)}>{item.qualityState}</StatusBadge>
                <span>
                  +{item.positiveVotes} / -{item.negativeVotes}
                </span>
              </div>
              <h2>{item.question.statement}</h2>
              <p className="muted-line">
                Modelo {item.model} - validacao {item.validationStatus} - similaridade {item.similarityStatus || "nao registrada"}
              </p>
            </article>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

function toneForQuality(state: string): StatusBadgeTone {
  if (state === "promoted") {
    return "good";
  }

  if (state === "retired" || state === "blocked") {
    return "warn";
  }

  return "neutral";
}
