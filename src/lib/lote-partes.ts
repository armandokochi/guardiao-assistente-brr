import type { Fonte } from "./formatacao";

/** Limite seguro de linhas por grupo (fixas + partes do movimento), o mesmo do lote. */
export const LIMITE_LINHAS_GRUPO = 1_500_000;
/** Linhas por arquivo Excel no ROA fracionado: padrão 500.000, configurável até 1.000.000 (`linhasPorArquivo`). */
export const LINHAS_POR_ARQUIVO_FRACIONADO = 500_000;

export type StatusGrupo = "pendente" | "processando" | "aprovado" | "erro";
export type ParteArquivo = { arquivo: string; registros: number; tamanho?: number; assinatura?: string };
export type GrupoLote = { indice: number; partes: string[]; linhas: number; status: StatusGrupo; processamentoId?: string | null; erro?: string | null; somasC1?: Record<string, number> | null };
export type PlanoLote = { movimento: string; fixas: number; partes: ParteArquivo[]; grupos: GrupoLote[] };

/** Agrupa as partes do movimento em ordem, sem dividir parte; as demais fontes ficam fixas em todos os grupos. */
export function planejarGrupos(fontes: Pick<Fonte, "id" | "linhas" | "partes">[], limite = LIMITE_LINHAS_GRUPO): { plano: PlanoLote | null; erro: string | null } {
  const mov = fontes.filter((f) => (f.partes?.length ?? 0) >= 2).sort((a, b) => b.linhas.length - a.linhas.length)[0];
  if (!mov) return { plano: null, erro: "Nenhum arquivo em partes (movimento) foi encontrado para fracionar." };
  const fixas = fontes.filter((f) => f !== mov).reduce((t, f) => t + f.linhas.length, 0);
  const orcamento = limite - fixas;
  const grandes = mov.partes!.filter((p) => p.registros > orcamento);
  if (orcamento <= 0 || grandes.length) return { plano: null, erro: `Grupo não cabe no limite seguro de ${limite.toLocaleString("pt-BR")} linhas: as fontes fixas somam ${fixas.toLocaleString("pt-BR")}${grandes.length ? ` e ${grandes.map((p) => `${p.arquivo} (${p.registros.toLocaleString("pt-BR")})`).join(", ")} não cabe(m) sozinha(s)` : ""}. Nada foi processado.` };
  const grupos: GrupoLote[] = [];
  let atual: GrupoLote | null = null;
  for (const p of mov.partes!) {
    if (!atual || atual.linhas + p.registros > orcamento) { atual = { indice: grupos.length, partes: [], linhas: 0, status: "pendente" }; grupos.push(atual); }
    atual.partes.push(p.arquivo); atual.linhas += p.registros;
  }
  return { plano: { movimento: mov.id, fixas, partes: mov.partes!.map((p) => ({ ...p })), grupos }, erro: null };
}

/** Fontes de um grupo: a origem do movimento é recortada às suas partes (mesmo id, sem copiar linhas); as fixas ficam iguais. */
export function fontesDoGrupo(fontes: Fonte[], plano: PlanoLote, indice: number): Fonte[] {
  const g = plano.grupos[indice]; if (!g) throw new Error("Grupo inexistente.");
  return fontes.map((f) => {
    if (f.id !== plano.movimento || !f.partes) return f;
    let ini = 0; const linhas: Fonte["linhas"] = [], excel: number[] = [];
    for (const p of f.partes) {
      if (g.partes.includes(p.arquivo)) { for (let k = ini; k < ini + p.registros; k++) { linhas.push(f.linhas[k]!); if (f.linhasExcel) excel.push(f.linhasExcel[k]!); } }
      ini += p.registros;
    }
    return { ...f, linhas, ...(f.linhasExcel ? { linhasExcel: excel } : {}), partes: f.partes.filter((p) => g.partes.includes(p.arquivo)) };
  });
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
/** Assinatura do conteúdo: SHA-256 do tamanho, do primeiro e do último 1 MB do arquivo. */
export async function assinaturaArquivo(f: Blob & { name?: string }): Promise<string> {
  const MB = 1 << 20;
  const ini = new Uint8Array(await f.slice(0, MB).arrayBuffer());
  const fim = new Uint8Array(await f.slice(Math.max(0, f.size - MB)).arrayBuffer());
  const cab = new TextEncoder().encode(`${f.size}|`);
  const tudo = new Uint8Array(cab.length + ini.length + fim.length); tudo.set(cab); tudo.set(ini, cab.length); tudo.set(fim, cab.length + ini.length);
  return hex(await crypto.subtle.digest("SHA-256", tudo));
}

/** Retomada: cada parte do plano precisa voltar com o mesmo nome, tamanho e assinatura. */
export function conferirRetomada(plano: PlanoLote, atuais: { arquivo: string; tamanho: number; assinatura: string }[]): string[] {
  const problemas: string[] = [];
  for (const p of plano.partes) {
    const a = atuais.find((x) => x.arquivo === p.arquivo);
    if (!a) problemas.push(`${p.arquivo}: não foi enviado de novo.`);
    else if ((p.tamanho != null && a.tamanho !== p.tamanho) || (p.assinatura && a.assinatura !== p.assinatura)) problemas.push(`${p.arquivo}: o arquivo mudou (tamanho ou conteúdo diferente do plano).`);
  }
  return problemas;
}

/** Próximo grupo a processar: o primeiro que não está aprovado. */
export const proximoGrupo = (plano: PlanoLote): number | null => { const g = plano.grupos.find((x) => x.status !== "aprovado"); return g ? g.indice : null; };
export const ehUltimoGrupo = (plano: PlanoLote, indice: number) => plano.grupos.every((g) => g.indice === indice || g.status === "aprovado") && indice === plano.grupos.length - 1;

/** Soma das somas C1 por sub-obra dos grupos aprovados (exceto o informado). */
export function somasC1Anteriores(plano: PlanoLote, exceto: number): Record<string, number> {
  const s: Record<string, number> = {};
  for (const g of plano.grupos) if (g.indice !== exceto && g.status === "aprovado") for (const [k, v] of Object.entries(g.somasC1 ?? {})) s[k] = (s[k] ?? 0) + v;
  return s;
}

/** IDE contínuo 1..n entre todos os arquivos de saída, conferido antes do download. */
export function validarIdeContinuo(partes: { linhas: Record<string, unknown>[] }[], coluna = "IDE_RO_ANALITICO"): string | null {
  let esperado = 1;
  for (const [i, p] of partes.entries()) for (const l of p.linhas) {
    const n = Number(l[coluna]);
    if (n !== esperado) return `${coluna} não é contínuo: na parte ${i + 1} esperado ${esperado.toLocaleString("pt-BR")}, encontrado ${l[coluna] == null || l[coluna] === "" ? "vazio" : String(l[coluna])}. Download bloqueado.`;
    esperado++;
  }
  return null;
}

/** Progresso total do lote. */
export function progressoLote(plano: PlanoLote) {
  const total = plano.grupos.reduce((t, g) => t + g.linhas, 0), feitas = plano.grupos.filter((g) => g.status === "aprovado").reduce((t, g) => t + g.linhas, 0);
  return { total, feitas, aprovados: plano.grupos.filter((g) => g.status === "aprovado").length, grupos: plano.grupos.length };
}

/** Antes de liberar o download: soma de linhas e de VL_TOT das partes igual ao total salvo. */
export function validarSomaPartes(partes: { linhas: Record<string, unknown>[] }[], esperado: { linhas: number; vlTot?: number }, coluna = "VL_TOT"): string | null {
  const linhas = partes.reduce((t, p) => t + p.linhas.length, 0);
  if (linhas !== esperado.linhas) return `as partes somam ${linhas.toLocaleString("pt-BR")} linhas, mas o processamento salvo tem ${esperado.linhas.toLocaleString("pt-BR")}.`;
  if (esperado.vlTot !== undefined) {
    let soma = 0; for (const p of partes) for (const l of p.linhas) { const n = Number(l[coluna]); if (Number.isFinite(n)) soma += n; }
    if (Math.abs(soma - esperado.vlTot) > 0.005 * Math.max(1, partes.length)) return `a soma de ${coluna} das partes (${soma.toFixed(2)}) difere do total (${esperado.vlTot.toFixed(2)}).`;
  }
  return null;
}

/** O movimento em memória já tem todas as partes do grupo (pode recortar sem ler de novo). */
export function temPartesDoGrupo(fontes: Fonte[], plano: PlanoLote, indice: number): boolean {
  const g = plano.grupos[indice]; const mov = fontes.find((f) => f.id === plano.movimento);
  return !!g && !!mov?.partes && g.partes.every((p) => mov.partes!.some((x) => x.arquivo === p));
}

/**
 * Monta o movimento só com as partes do grupo a partir dos arquivos relidos, mantendo o id e as
 * colunas do movimento do plano. Cada parte precisa voltar com a mesma quantidade de registros.
 */
export function montarMovimentoDoGrupo(mov: Fonte, lidas: Fonte[], plano: PlanoLote, indice: number): Fonte {
  const g = plano.grupos[indice]; if (!g) throw new Error("Grupo inexistente.");
  const linhas: Fonte["linhas"] = [], excel: number[] = []; const partes: NonNullable<Fonte["partes"]> = [];
  for (const nome of g.partes) {
    const f = lidas.find((x) => x.aba === mov.aba && (x.arquivo === nome || x.partes?.some((p) => p.arquivo === nome)));
    if (!f) throw new Error(`${nome}: a aba ${mov.aba} não foi encontrada na releitura. Nada foi processado.`);
    let ini = 0, qtd = f.linhas.length;
    if (f.partes) { for (const p of f.partes) { if (p.arquivo === nome) { qtd = p.registros; break; } ini += p.registros; } }
    const esperado = plano.partes.find((p) => p.arquivo === nome)?.registros;
    if (esperado != null && esperado !== qtd) throw new Error(`${nome}: tem ${qtd.toLocaleString("pt-BR")} registros, mas o plano registrou ${esperado.toLocaleString("pt-BR")}. O arquivo mudou; nada foi processado.`);
    if (f.colunas.join("\u0001") !== (mov.colunasOriginais ?? mov.colunas).join("\u0001")) throw new Error(`${nome}: cabeçalho diferente do movimento do plano. Nada foi processado.`);
    for (let k = ini; k < ini + qtd; k++) { linhas.push(f.linhas[k]!); if (f.linhasExcel) excel.push(f.linhasExcel[k]!); }
    partes.push({ arquivo: nome, registros: qtd });
  }
  return { ...mov, linhas, ...(mov.linhasExcel ? { linhasExcel: excel } : {}), partes };
}

/** Colunas citadas pela configuração (junção, mapa, críticas, perfil): todo texto encontrado conta como possível coluna. */
export function colunasReferenciadas(...configs: unknown[]): Set<string> {
  const out = new Set<string>(["chave_primaria", "dsccpm_his_lct", "codreg_ano", "codobra", "codas", "codcps"]);
  const andar = (v: unknown): void => {
    if (typeof v === "string") { out.add(v); for (const p of v.split(/[\s,;|]+/)) if (p) out.add(p); }
    else if (Array.isArray(v)) v.forEach(andar);
    else if (v && typeof v === "object") Object.values(v).forEach(andar);
  };
  configs.forEach(andar);
  return out;
}
/** Mantém na memória só as colunas usadas; o cabeçalho completo fica em `colunasOriginais` para conferir a releitura. */
export function podarFonte(f: Fonte, manter: Set<string>): Fonte {
  const colunas = f.colunas.filter((c) => manter.has(c));
  if (colunas.length === f.colunas.length) return f;
  // Object.fromEntries gera objetos compactos (bem menores que montar campo a campo).
  const linhas = f.linhas.map((l) => Object.fromEntries(colunas.filter((c) => c in l).map((c) => [c, l[c]])) as Fonte["linhas"][number]);
  return { ...f, colunas, linhas, colunasOriginais: f.colunasOriginais ?? f.colunas };
}
/** Memória antes de aplicar: avisa quando o uso atual mais o estimado passa de 85% do limite da aba (só no Chrome). */
export function memoriaParaAplicar(linhasBase: number, usado: number | null, limite: number | null): { cabe: boolean; usadoMB: number | null; limiteMB: number | null } {
  const mb = (b: number) => Math.round(b / 1048576);
  if (!usado || !limite) return { cabe: true, usadoMB: usado ? mb(usado) : null, limiteMB: limite ? mb(limite) : null };
  return { cabe: usado + linhasBase * 120 + 200 * 1048576 < limite * 0.85, usadoMB: mb(usado), limiteMB: mb(limite) };
}
