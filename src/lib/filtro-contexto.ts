import type { ContextoTrabalho } from "./contexto-trabalho";

/** Filtro de navegação pelo contexto de trabalho. Não altera dados; só decide o que cada lista mostra. */
export type ItemContexto = { distribuidora?: string | null; entrega_id?: string | null; aba?: string };

/** Com entrega no contexto: só a entrega; sem entrega: a distribuidora; aba filtra quando pedida. Sem contexto: tudo. */
export function filtrarPorContexto<T extends ItemContexto>(lista: T[], ctx: ContextoTrabalho, opcoes: { porAba?: boolean } = {}): T[] {
  return lista.filter((p) => {
    if (ctx.entregaId) { if (p.entrega_id !== ctx.entregaId) return false; }
    else if (ctx.distribuidora && p.distribuidora !== ctx.distribuidora) return false;
    if (opcoes.porAba && ctx.aba && p.aba !== ctx.aba) return false;
    return true;
  });
}

/** Entregas da distribuidora do contexto (ou todas, sem distribuidora ou com "Ver todas"). */
export function entregasDoContexto<T extends { distribuidora: string }>(lista: T[], ctx: ContextoTrabalho, verTodas = false): T[] {
  return verTodas || !ctx.distribuidora ? lista : lista.filter((e) => e.distribuidora === ctx.distribuidora);
}

/** Telas que pedem o contexto ao entrar; Painel, Entregas e Configuração administrativa ficam livres. */
export const TELAS_COM_CONTEXTO = ["/formatacao", "/configuracao-de-para", "/analise", "/comparar-gabarito", "/processamentos", "/conformidade-roa", "/relatorios"];
export const exigeContexto = (caminho: string) => TELAS_COM_CONTEXTO.includes(caminho.replace(/\/+$/, "") || "/");
export const semContexto = (ctx: ContextoTrabalho) => !ctx.distribuidora && !ctx.entregaId;
