/** Funções de apresentação das telas de resultado (sem regras de negócio). */
import type { Diferenca } from "./comparar-gabarito";

type AchadoVista = { id: string; regra_codigo: string; coluna: string; severidade: "Alta" | "Média" | "Baixa"; status: string; valor_sugerido: unknown; linha: number };

export function resumoSeveridade(lista: AchadoVista[]) {
  const r = { Alta: 0, Média: 0, Baixa: 0, pendentes: 0 };
  for (const a of lista) { r[a.severidade]++; if (a.status === "pendente") r.pendentes++; }
  return r;
}

/** Códigos de crítica presentes, ordenados (números antes, depois C1, C4…). */
export function codigosCriticas(lista: AchadoVista[]): string[] {
  const n = (c: string) => (/^\d+$/.test(c) ? Number(c) : 1e6 + (Number(c.replace(/\D/g, "")) || 0));
  return [...new Set(lista.map((a) => a.regra_codigo))].sort((a, b) => n(a) - n(b) || a.localeCompare(b));
}

/** Padrão = mesma regra + coluna + valor sugerido; só pendentes, só grupos com 2 ou mais. */
export const chavePadrao = (a: AchadoVista) => `${a.regra_codigo}|${a.coluna}|${JSON.stringify(a.valor_sugerido ?? null)}`;
export function padroesRepetidos<T extends AchadoVista>(lista: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const a of lista) if (a.status === "pendente") m.set(chavePadrao(a), [...(m.get(chavePadrao(a)) ?? []), a]);
  return new Map([...m].filter(([, v]) => v.length > 1));
}

export function filtrarDiferencas(lista: Diferenca[], coluna: string, busca: string): Diferenca[] {
  const q = busca.trim().toLowerCase();
  return lista.filter((d) => (!coluna || d.coluna === coluna) && (!q || `${d.chave} ${String(d.gerado ?? "")} ${String(d.esperado ?? "")}`.toLowerCase().includes(q)));
}

export type EtapaLinhaTempo = { nome: string; situacao: "Concluído" | "Atenção" | "Pendente"; detalhe: string };
export function etapasProcessamento(p: { arquivos: number; camposMapeados: number; totalCampos: number; linhas: number; achados: number; pendentes: number; aprovadoEm: string | null }): EtapaLinhaTempo[] {
  return [
    { nome: "Arquivos (DE)", situacao: p.arquivos ? "Concluído" : "Pendente", detalhe: `${p.arquivos} arquivo(s)` },
    { nome: "Configuração (DE × PARA)", situacao: !p.camposMapeados ? "Pendente" : p.camposMapeados < p.totalCampos ? "Atenção" : "Concluído", detalhe: `${p.camposMapeados} de ${p.totalCampos} campos` },
    { nome: "Prévia", situacao: p.linhas ? "Concluído" : "Pendente", detalhe: `${p.linhas} linha(s)` },
    { nome: "Críticas", situacao: !p.achados ? "Pendente" : p.pendentes ? "Atenção" : "Concluído", detalhe: p.achados ? `${p.achados} achado(s), ${p.pendentes} pendente(s)` : "Análise ainda não aplicada" },
    { nome: "Aprovação", situacao: p.aprovadoEm ? "Concluído" : "Pendente", detalhe: p.aprovadoEm ? new Date(p.aprovadoEm).toLocaleString("pt-BR") : "—" },
  ];
}
