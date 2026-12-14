import { compactar, LINHAS_POR_ARQUIVO_EXPORTADO, lerParte, partesCompactadas, partesExportacao, type LinhaSalva } from "./processamento-compacto";
import { preencherLayoutAsync, type FormatosData } from "./preencher-layout";
import type { AbaLayout } from "./layout-aneel";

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
export async function gerarArquivosLayout(modelo: Uint8Array, layout: AbaLayout[], dados: Record<string, Record<string, unknown>[]>, nome: string, quadrosFixos: string[], progresso?: (feitas: number, total: number) => void, porArquivo?: number, formatosData?: FormatosData) {
  const maior = Math.max(0, ...Object.values(dados).map((l) => l.length));
  const fatias = partesExportacao(Array.from({ length: Math.max(1, maior) }, (_, i) => i), nome, porArquivo);
  const total = Object.values(dados).reduce((t, l) => t + l.length, 0);
  let base = 0;
  const arquivos: { nome: string; bytes: Uint8Array }[] = [];
  for (const [k, f] of fatias.entries()) {
    const ini = k * (porArquivo ?? LINHAS_POR_ARQUIVO_EXPORTADO), fim = ini + f.linhas.length;
    const parte = Object.fromEntries(Object.entries(dados).map(([aba, l]) => [aba, l.slice(ini, fim)]));
    const linhasParte = Object.values(parte).reduce((t, l) => t + l.length, 0);
    const bytes = await preencherLayoutAsync(modelo, layout, parte, { quadrosFixos, formatosData, progresso: (p) => progresso?.(base + p.feitas, total) });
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
