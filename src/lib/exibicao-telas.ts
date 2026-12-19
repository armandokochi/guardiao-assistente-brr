import { z } from "zod";
import { GRUPOS_MENU, itemAtivo, type GrupoMenu, type ItemMenu } from "./navegacao";

/**
 * Exibição de telas: ocultar só tira a tela do menu e dos atalhos do Painel e mostra um aviso
 * quando ela é aberta diretamente. Nenhuma regra, cálculo, crítica ou dado da tela é desligado.
 */

/** Painel, Entregas e a própria configuração nunca podem ser ocultados (acesso garantido). */
export const TELAS_SEMPRE_VISIVEIS: readonly string[] = ["/", "/entregas", "/exibicao-telas"];

/** Chave estável de uma tela do menu: rota e, quando houver, a seção. */
export function chaveTela(item: { to: string; search?: Record<string, string> }): string {
  const secao = item.search?.["secao"];
  return secao ? `${item.to}?secao=${secao}` : item.to;
}

export type EventoExibicao = { versao: number; passosOcultos?: number[]; ocultas: string[]; autor: string; quando: string };
export type ExibicaoTelas = { passosOcultos?: number[]; ocultas: string[]; versao: number; atualizadoPor: string | null; atualizadoEm: string | null; eventos: EventoExibicao[] };

export type TelaConfiguravel = { chave: string; label: string; grupo: string };

/** Telas que podem ser ocultadas, na ordem do menu. */
export function telasConfiguraveis(grupos: GrupoMenu[] = GRUPOS_MENU): TelaConfiguravel[] {
  return grupos.flatMap((g) => g.itens.map((i) => ({ chave: chaveTela(i), label: i.label, grupo: g.label }))).filter((t) => !TELAS_SEMPRE_VISIVEIS.includes(t.chave));
}

export const exibicaoSchema = z.object({ ocultas: z.array(z.string().max(200)).max(100), versao: z.number().int().min(0), passosOcultos: z.array(z.number().int()).max(4).optional() });

/** Recusa telas desconhecidas e as sempre visíveis; remove repetições mantendo a ordem do menu. */
export function validarOcultas(ocultas: string[], grupos: GrupoMenu[] = GRUPOS_MENU): string[] {
  const telas = telasConfiguraveis(grupos);
  for (const c of ocultas) {
    if (TELAS_SEMPRE_VISIVEIS.includes(c)) throw new Error("O Painel, Entregas Aneel e Exibição de telas ficam sempre visíveis.");
    if (!telas.some((t) => t.chave === c)) throw new Error("Tela desconhecida na seleção de exibição.");
  }
  const marcadas = new Set(ocultas);
  return telas.filter((t) => marcadas.has(t.chave)).map((t) => t.chave);
}

/** Guardado no banco pode ter telas que saíram do menu; elas são ignoradas na leitura. */
export function ocultasConhecidas(ocultas: readonly string[] | null | undefined, grupos: GrupoMenu[] = GRUPOS_MENU): string[] {
  const conhecidas = new Set(telasConfiguraveis(grupos).map((t) => t.chave));
  return [...new Set(ocultas ?? [])].filter((c) => conhecidas.has(c));
}

export function telaVisivel(item: { to: string; search?: Record<string, string> }, ocultas: readonly string[]): boolean {
  const chave = chaveTela(item);
  return TELAS_SEMPRE_VISIVEIS.includes(chave) || !ocultas.includes(chave);
}

/** Menu sem as telas ocultas; grupos que ficam vazios somem. */
export function filtrarMenu(grupos: GrupoMenu[], ocultas: readonly string[]): GrupoMenu[] {
  if (!ocultas.length) return grupos;
  return grupos.map((g) => ({ ...g, itens: g.itens.filter((i) => telaVisivel(i, ocultas)) })).filter((g) => g.itens.length);
}

/** Tela do menu aberta agora quando ela está oculta; undefined quando pode ser exibida. */
export function telaOcultaAtual(caminho: string, secao: string | undefined, ocultas: readonly string[], grupos: GrupoMenu[] = GRUPOS_MENU): ItemMenu | undefined {
  if (!ocultas.length) return undefined;
  const item = grupos.flatMap((g) => g.itens).find((i) => itemAtivo(i, caminho, secao));
  return item && !telaVisivel(item, ocultas) ? item : undefined;
}

/** Números originais: os passos de operação 2, 5 e 7 nunca são ocultados. */
export const PASSOS_OCULTAVEIS = [1, 3, 4, 6] as const;
export function validarPassosOcultos(passos: readonly number[]): number[] {
  if (passos.some(p => !(PASSOS_OCULTAVEIS as readonly number[]).includes(p))) throw new Error("Somente os passos 1, 3, 4 e 6 podem ser ocultados. Os passos 2, 5 e 7 ficam sempre visíveis.");
  return PASSOS_OCULTAVEIS.filter(p => passos.includes(p));
}
