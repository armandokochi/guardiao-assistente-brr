import { compactar, LINHAS_POR_ARQUIVO_EXPORTADO, lerParte, partesCompactadas, partesExportacao, type LinhaSalva } from "./processamento-compacto";
import { preencherLayoutAsync, type FormatosData } from "./preencher-layout";
import type { AbaLayout } from "./layout-aneel";

import type { PoliticaSemValor, PoliticasSemValor } from "./sem-valor-roa";

export type Progresso = { etapa: string; feitas: number; total: number; inicio: number };

/** Compacta e envia as linhas em partes pelos endereços temporários; devolve a referência do envio. */
export async function enviarLinhas(linhas: LinhaSalva[], preparar: (n: number) => Promise<{ id: string; urls: string[] }>, progresso?: (feitas: number, total: number) => void) {
  const blocos = partesCompactadas(linhas);
  const { id, urls } = await preparar(blocos.length);
  for (let i = 0; i < blocos.length; i++) {
    const r = await fetch(urls[i]!, { method: "PUT", headers: { "content-type": "application/gzip", "x-upsert": "false" }, body: blocos[i] as BlobPart });
    if (!r.ok) throw new Error("Não foi possível enviar as linhas do processamento. Nada foi salvo.");
    progresso?.(i + 1, blocos.length);
  }
  return { id, partes: blocos.length };
}

/** Envia blocos já formados (uma parte por bloco, sem redividir), para o complemento em blocos. */
export async function enviarBlocos(blocos: (() => LinhaSalva[])[], preparar: (n: number) => Promise<{ id: string; urls: string[] }>, progresso?: (feitas: number, total: number) => void) {
  const { gzipSync, strToU8 } = await import("fflate");
  const { id, urls } = await preparar(blocos.length);
  for (let i = 0; i < blocos.length; i++) {
    const corpo = gzipSync(strToU8(JSON.stringify(compactar(blocos[i]!()))), { level: 6 });
    const r = await fetch(urls[i]!, { method: "PUT", headers: { "content-type": "application/gzip", "x-upsert": "false" }, body: corpo as BlobPart });
    if (!r.ok) throw new Error("Não foi possível enviar as linhas do processamento. Nada foi salvo.");
    progresso?.(i + 1, blocos.length);
  }
  return { id, partes: blocos.length };
}

/** Baixa as linhas de uma fonte salva: partes compactadas ou JSON antigo. */
export async function baixarLinhasFonte(f: { url: string; partes?: string[] }): Promise<LinhaSalva[]> {
  const ler = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error("Não foi possível ler um preenchimento salvo."); return new Uint8Array(await r.arrayBuffer()); };
  if (f.partes?.length) { const out: LinhaSalva[] = []; for (const p of f.partes) for (const l of lerParte(await ler(p))) out.push(l); return out; }
  return JSON.parse(new TextDecoder().decode(await ler(f.url))) as LinhaSalva[];
}

/** Gera um ou mais arquivos (até 400 mil linhas por aba em cada parte), com progresso. */
export async function gerarArquivosLayout(modelo: Uint8Array, layout: AbaLayout[], dados: Record<string, Record<string, unknown>[]>, nome: string, quadrosFixos: string[], progresso?: (feitas: number, total: number) => void, porArquivo?: number, formatosData?: FormatosData, politicasSemValor?: PoliticasSemValor) {
  const maior = Math.max(0, ...Object.values(dados).map((l) => l.length));
  const fatias = partesExportacao(Array.from({ length: Math.max(1, maior) }, (_, i) => i), nome, porArquivo);
  const total = Object.values(dados).reduce((t, l) => t + l.length, 0);
  let base = 0;
  const arquivos: { nome: string; bytes: Uint8Array }[] = [];
  for (const [k, f] of fatias.entries()) {
    const ini = k * (porArquivo ?? LINHAS_POR_ARQUIVO_EXPORTADO), fim = ini + f.linhas.length;
    const parte = Object.fromEntries(Object.entries(dados).map(([aba, l]) => [aba, l.slice(ini, fim)]));
    const linhasParte = Object.values(parte).reduce((t, l) => t + l.length, 0);
    const bytes = await preencherLayoutAsync(modelo, layout, parte, { quadrosFixos, formatosData, politicasSemValor, progresso: (p) => progresso?.(base + p.feitas, total) });
    base += linhasParte;
    arquivos.push({ nome: f.nome, bytes });
  }
  return arquivos;
}

/** Tempo restante estimado, em texto. */
export function tempoRestante(p: Progresso, agora = Date.now()): string {
  if (!p.feitas || p.feitas >= p.total) return "";
  const s = Math.round(((agora - p.inicio) / p.feitas) * (p.total - p.feitas) / 1000);
  return s < 60 ? `cerca de ${Math.max(1, s)} s restantes` : `cerca de ${Math.round(s / 60)} min restantes`;
}

type FonteSalvaLinks = { aba: string; url: string; partes?: string[]; politicaSemValor?: PoliticaSemValor };
export type ValidacaoFluxo = { aba: string; coluna?: string; valor?: string };

/**
 * Gera os arquivos lendo a aba grande parte a parte (até `porArquivo` linhas por vez em memória),
 * com o mesmo recorte e nomes de `gerarArquivosLayout`. Com `validar`, confere antes de liberar:
 * IDE contínuo 1..n e a mesma contagem e soma de VL_TOT entre a leitura de conferência e a de geração.
 */
export async function gerarArquivosPorFluxo(modelo: Uint8Array, layout: AbaLayout[], fontes: FonteSalvaLinks[], nome: string, quadrosFixos: string[], opcoes: { progresso?: (feitas: number, total: number) => void; porArquivo?: number; formatosData?: FormatosData; validar?: ValidacaoFluxo; buscar?: typeof fetch } = {}) {
  const politicasSemValor = Object.fromEntries(fontes.map(f => [f.aba, f.politicaSemValor ?? {}]));
  const buscar = opcoes.buscar ?? fetch;
  const porArquivo = opcoes.porArquivo ?? LINHAS_POR_ARQUIVO_EXPORTADO;
  const grande = [...fontes].filter((f) => f.partes?.length).sort((a, b) => (b.partes!.length - a.partes!.length))[0];
  const lerBytes = async (u: string) => { const r = await buscar(u); if (!r.ok) throw new Error("Não foi possível ler um preenchimento salvo."); return new Uint8Array(await r.arrayBuffer()); };
  const outras: Record<string, LinhaSalva[]> = {};
  for (const f of fontes) if (f !== grande) outras[f.aba] = await baixarLinhasFonte(f);
  if (!grande) return gerarArquivosLayout(modelo, layout, outras, nome, quadrosFixos, opcoes.progresso, porArquivo, opcoes.formatosData, politicasSemValor);
  const coluna = opcoes.validar?.coluna ?? "IDE_RO_ANALITICO", valor = opcoes.validar?.valor ?? "VL_TOT";
  const validar = opcoes.validar?.aba === grande.aba;
  // Passada 1: só conta (e confere), sem guardar linhas.
  let totalGrande = 0, soma1 = 0;
  for (const p of grande.partes!) for (const l of lerParte(await lerBytes(p))) {
    totalGrande++;
    if (validar) {
      if (Number(l[coluna]) !== totalGrande) throw new Error(`${coluna} não é contínuo: esperado ${totalGrande.toLocaleString("pt-BR")}, encontrado ${l[coluna] == null || l[coluna] === "" ? "vazio" : String(l[coluna])}. Download bloqueado.`);
      const n = Number(l[valor]); if (Number.isFinite(n)) soma1 += n;
    }
  }
  const maior = Math.max(totalGrande, ...Object.values(outras).map((l) => l.length));
  const nArquivos = Math.max(1, Math.ceil(maior / porArquivo));
  const base = nome.replace(/\.xlsx$/i, "");
  const total = totalGrande + Object.values(outras).reduce((t, l) => t + l.length, 0);
  const arquivos: { nome: string; bytes: Uint8Array }[] = [];
  let feitas = 0, emitidas = 0, soma2 = 0, k = 0;
  let buffer: LinhaSalva[] = [];
  const emitir = async () => {
    const ini = k * porArquivo, fim = ini + porArquivo;
    const parte: Record<string, LinhaSalva[]> = { [grande.aba]: buffer };
    for (const [aba, l] of Object.entries(outras)) parte[aba] = l.slice(ini, fim);
    const linhasParte = Object.values(parte).reduce((t, l) => t + l.length, 0);
    const bytes = await preencherLayoutAsync(modelo, layout, parte, { quadrosFixos, formatosData: opcoes.formatosData, politicasSemValor, progresso: (p) => opcoes.progresso?.(feitas + p.feitas, total) });
    feitas += linhasParte;
    arquivos.push({ nome: nArquivos === 1 ? `${base}.xlsx` : `${base}-pt${k + 1}.xlsx`, bytes });
    buffer = []; k++;
  };
  // Passada 2: gera cada arquivo com no máximo `porArquivo` linhas da aba grande em memória.
  for (const p of grande.partes!) for (const l of lerParte(await lerBytes(p))) {
    emitidas++;
    if (validar) { if (Number(l[coluna]) !== emitidas) throw new Error(`${coluna} mudou entre as leituras na linha ${emitidas.toLocaleString("pt-BR")}. Download bloqueado.`); const n = Number(l[valor]); if (Number.isFinite(n)) soma2 += n; }
    buffer.push(l);
    if (buffer.length === porArquivo) await emitir();
  }
  while (k < nArquivos) await emitir();
  if (emitidas !== totalGrande) throw new Error(`as partes somam ${emitidas.toLocaleString("pt-BR")} linhas, mas a conferência leu ${totalGrande.toLocaleString("pt-BR")}. Download bloqueado.`);
  if (validar && Math.abs(soma1 - soma2) > 0.005) throw new Error(`a soma de ${valor} das partes (${soma2.toFixed(2)}) difere da conferência (${soma1.toFixed(2)}). Download bloqueado.`);
  return arquivos;
}
