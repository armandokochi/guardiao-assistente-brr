import { useEffect, useRef, useSyncExternalStore } from "react";

/** Preferência de tela (só neste navegador): distribuidora · entrega · mês · aba. Não altera dados nem regras. */
export type ContextoTrabalho = { distribuidora: string; entregaId: string; referencia: string; tipoLaudo: string; aba: string; passo?: number; periodo?: string };
export const CONTEXTO_VAZIO: ContextoTrabalho = { distribuidora: "", entregaId: "", referencia: "", tipoLaudo: "", aba: "" };
const CHAVE = "guardiao-contexto-trabalho";
const EVENTO = "guardiao-contexto-trabalho";
let cache: ContextoTrabalho | null = null;

export function lerContexto(): ContextoTrabalho {
  if (typeof window === "undefined") return CONTEXTO_VAZIO;
  if (cache) return cache;
  try { cache = { ...CONTEXTO_VAZIO, ...(JSON.parse(window.localStorage.getItem(CHAVE) ?? "{}") as Partial<ContextoTrabalho>) }; }
  catch { cache = CONTEXTO_VAZIO; }
  return cache;
}

export function mudarContexto(parcial: Partial<ContextoTrabalho>) {
  if (typeof window === "undefined") return;
  const atual = lerContexto();
  const novo = { ...atual, ...parcial };
  if (Object.keys(novo).every((k) => novo[k as keyof ContextoTrabalho] === atual[k as keyof ContextoTrabalho])) return;
  cache = novo;
  try { window.localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* armazenamento indisponível: vale só nesta aba */ }
  window.dispatchEvent(new Event(EVENTO));
}

function assinar(cb: () => void) {
  const aoArmazenar = (e: StorageEvent) => { if (e.key === CHAVE) { cache = null; cb(); } };
  window.addEventListener(EVENTO, cb); window.addEventListener("storage", aoArmazenar);
  return () => { window.removeEventListener(EVENTO, cb); window.removeEventListener("storage", aoArmazenar); };
}

export function useContextoTrabalho(): ContextoTrabalho {
  return useSyncExternalStore(assinar, lerContexto, () => CONTEXTO_VAZIO);
}

export const mesReferencia = (ref: string) => (/^\d{4}-\d{2}/.test(ref) ? `${ref.slice(5, 7)}/${ref.slice(0, 4)}` : ref);
export function resumoContexto(c: ContextoTrabalho): string {
  const partes = [c.distribuidora, c.entregaId ? (c.periodo ? `Entrega ${c.periodo}` : `Entrega ${c.tipoLaudo || ""}`.trim()) : "", c.entregaId && c.periodo ? "" : c.referencia ? mesReferencia(c.referencia) : "", c.aba].filter(Boolean);
  return partes.length ? partes.join(" · ") : "Nenhum contexto escolhido";
}

/** Espelha no contexto o que a tela escolheu (pula a primeira execução, para não apagar o contexto antes de aplicá-lo). */
export function useEspelharContexto(parcial: Partial<ContextoTrabalho>, ativo = true) {
  const primeira = useRef(true);
  const chave = JSON.stringify(parcial);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    if (ativo) mudarContexto(parcial);
  }, [chave, ativo]);
}

/** Guarda opcional registrada por uma tela com trabalho não salvo; devolve o aviso a confirmar antes de trocar o contexto. */
let guarda: ((novo: ContextoTrabalho) => string | null) | null = null;
export function definirGuardaTroca(fn: ((novo: ContextoTrabalho) => string | null) | null) { guarda = fn; }
export function podeTrocarContexto(novo: ContextoTrabalho, confirmar: (msg: string) => boolean = (m) => window.confirm(m)): boolean {
  const aviso = guarda?.(novo);
  return !aviso || confirmar(aviso);
}
