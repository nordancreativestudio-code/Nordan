// Helpers do pipeline de vendas (leads com valor). Sem dependências de React.

export const FASES_ABERTAS = ["Qualificação", "Proposta", "Negociação", "Fecho"] as const;
export const FASE_GANHO = "Ganho";
export const FASE_PERDIDO = "Perdido";
export type FaseAberta = (typeof FASES_ABERTAS)[number];

/** Probabilidade por omissão quando a lead não tem uma definida. */
export const PROB_FASE: Record<string, number> = { Qualificação: 20, Proposta: 45, Negociação: 70, Fecho: 90 };
/** Cor de cada fase (variáveis do tema). */
export const COR_FASE: Record<string, string> = {
  Qualificação: "var(--amber)", Proposta: "var(--sky)", Negociação: "var(--coral)", Fecho: "var(--lime)",
};

export type DealBase = {
  fase: string | null; estado: string; valor: number | null; probabilidade: number | null;
  fecho_previsto: string | null; fechado_em: string | null;
};

export const aberta = (l: DealBase) => l.fase !== FASE_GANHO && l.fase !== FASE_PERDIDO && l.estado !== "Perdido" && l.estado !== "Ganho";
export const ganha = (l: DealBase) => l.fase === FASE_GANHO;
export const perdida = (l: DealBase) => l.fase === FASE_PERDIDO;
export const valorDe = (l: DealBase) => Number(l.valor ?? 0);
export const probDe = (l: DealBase) => l.probabilidade ?? PROB_FASE[l.fase ?? ""] ?? 0;
export const ponderado = (l: DealBase) => (valorDe(l) * probDe(l)) / 100;

export const eur = (n: number, curto = false) => {
  if (curto && Math.abs(n) >= 1000) return (n / 1000).toLocaleString("pt-PT", { maximumFractionDigits: 1 }) + " mil €";
  return n.toLocaleString("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
};

export const mesChave = (d: string) => d.slice(0, 7); // "2026-11"
export const primeiroDia = (ano: number, mes0: number) => `${ano}-${String(mes0 + 1).padStart(2, "0")}-01`;

/** Últimos n meses terminados no mês de `ref` (YYYY-MM-DD), do mais antigo para o mais recente. */
export function ultimosMeses(ref: string, n: number): string[] {
  const [a, m] = ref.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(a, m - 1 - (n - 1 - i), 1);
    return primeiroDia(d.getFullYear(), d.getMonth());
  });
}

/** Meta efetiva de um mês: a do próprio mês ou a última definida antes dele. */
export function metaDoMes(metas: { mes: string; valor: number }[], mes: string): number | null {
  const ant = metas.filter((m) => m.mes <= mes).sort((x, y) => (x.mes < y.mes ? 1 : -1))[0];
  return ant ? Number(ant.valor) : null;
}

export const rotuloMes = (mes: string) =>
  new Date(mes + "T00:00:00").toLocaleDateString("pt-PT", { month: "short" }).replace(".", "");
