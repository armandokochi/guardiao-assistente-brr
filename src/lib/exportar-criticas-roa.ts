import * as XLSX from "xlsx";
import type { ResultadoCriticasRoa } from "./criticas-roa";
import type { Linha } from "./planilha";

export type ContextoCriticas = { contexto: string; linhas: Linha[] };
const MAX_LINHAS = 1_048_575; // One row remains available for the header.

/** Export the complete computed snapshot; no filtering, inference or writes. */
export async function prepararExcelCriticas(
  resultado: ResultadoCriticasRoa,
  contexto: ContextoCriticas,
  op: { limiteLinhas?: number; data?: Date } = {},
): Promise<Uint8Array> {
  const limite = Math.max(1, Math.min(MAX_LINHAS, Math.floor(op.limiteLinhas ?? MAX_LINHAS)));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ["Informação", "Valor"],
    ["Contexto", contexto.contexto],
    ["Gerado em (UTC)", (op.data ?? new Date()).toISOString()],
    ["Linhas do resultado ROA", contexto.linhas.length],
    ["Achados", resultado.achados.length],
    ["Severidade alta", resultado.achados.filter(a => a.severidade === "Alta").length],
    ["Obras", resultado.obras.length],
    ["Obras conciliadas", resultado.obras.filter(o => o.fechada).length],
    ["Críticas não executadas", resultado.naoExecutadas.length],
    ["Referência de linha", "Linha do resultado ROA, começando em 1; não é o registro original do DE."],
    ["Escopo", "Todos os resultados, independentemente da página e dos filtros. Consulta/exportação não aprova nem salva."],
  ]), "Resumo");

  async function tabela(nome: string, cabecalho: string[], total: number, obter: (i: number) => unknown[]) {
    const partes = Math.max(1, Math.ceil(total / limite));
    for (let parte = 0; parte < partes; parte++) {
      const ws = XLSX.utils.aoa_to_sheet([cabecalho]);
      const inicio = parte * limite, fim = Math.min(total, inicio + limite);
      for (let i = inicio; i < fim; i += 10_000) {
        const lote = Array.from({ length: Math.min(10_000, fim - i) }, (_, k) => obter(i + k));
        XLSX.utils.sheet_add_aoa(ws, lote, { origin: -1 });
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
      ws["!autofilter"] = { ref: ws["!ref"] ?? "A1" };
      ws["!cols"] = cabecalho.map(c => ({ wch: c === "Comentário" || c === "Motivo" ? 75 : 24 }));
      XLSX.utils.book_append_sheet(wb, ws, partes === 1 ? nome : `${nome} ${parte + 1}`);
    }
  }
  await tabela("Achados", ["Regra", "Severidade", "Linha do resultado ROA", "TXT_DOC", "Campo", "Valor original", "Comentário"], resultado.achados.length, i => {
    const a = resultado.achados[i]!;
    return [a.regra_codigo, a.severidade, a.linha + 1, contexto.linhas[a.linha]?.["TXT_DOC"] ?? null, a.coluna, a.valor_original, a.comentario];
  });
  await tabela("Conciliação", ["Obra", "ROA", "Origem-65", "Diferença", "Saldo com nat. 9", "Situação"], resultado.obras.length, i => {
    const o = resultado.obras[i]!;
    return [o.obra, o.roa, o.origem, o.diferenca, o.saldo, o.fechada ? "Fecha" : "Diferença"];
  });
  await tabela("Não executadas", ["Regra", "Motivo"], resultado.naoExecutadas.length, i => {
    const n = resultado.naoExecutadas[i]!;
    return [n.codigo, n.motivo];
  });
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as Uint8Array;
}

/** Run synchronously on the second click, retaining browser user activation. */
export function baixarExcelCriticas(bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "criticas-roa.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}