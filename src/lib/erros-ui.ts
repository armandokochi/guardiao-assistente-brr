import { useSyncExternalStore } from "react";

/** Erro explicado para a pessoa: causa provável + ação. Nunca descarta arquivos ou configuração. */
export type ErroExplicado = { causa: string; acao: string };
export const PRESERVADO = "Os arquivos e as configurações carregados foram mantidos.";

const texto = (e: unknown): string => (e instanceof Error ? e.message : typeof e === "string" ? e : "Falha inesperada.");

export function explicarErro(e: unknown, acaoPadrao?: string): ErroExplicado {
  const m = texto(e).trim() || "Falha inesperada.";
  if (/cr[eé]ditos.*(esgot|insuf)|payment.required|\b402\b/i.test(m))
    return { causa: m, acao: `Adicione créditos de IA antes de uma nova solicitação. Não houve repetição automática. ${PRESERVADO}` };
  if (/IA|gateway|JSON|sugest[aã]o/i.test(m))
    return { causa: m, acao: /tempo|timeout|incerto|network/i.test(m) ? `Confira os registros da IA antes de solicitar novamente: a chamada pode ter sido cobrada. ${PRESERVADO}` : `Revise os campos recuperados e os motivos dos pendentes; configure-os manualmente ou solicite uma nova sugestão. ${PRESERVADO}` };
  if (/failed to fetch|networkerror|network request|load failed|err_network|offline/i.test(m))
    return { causa: "Sem conexão com o servidor (falha de rede).", acao: `Verifique a internet e tente de novo. ${PRESERVADO}` };
  if (/unauthori[sz]ed|\b401\b|sess[aã]o expirad|n[aã]o autenticad/i.test(m))
    return { causa: "Sua sessão expirou ou não está autenticada.", acao: `Entre novamente e repita a ação. ${PRESERVADO}` };
  if (/cabe[cç]alho|header/i.test(m))
    return { causa: m, acao: `Confira se o arquivo é o esperado e se o cabeçalho segue o modelo; corrija e envie de novo. ${PRESERVADO}` };
  if (/vers[aã]o|conflito|outra pessoa|desatualizad/i.test(m))
    return { causa: m, acao: `Recarregue os dados mais recentes e repita a alteração. ${PRESERVADO}` };
  if (/tempo|timeout|demorou/i.test(m))
    return { causa: m, acao: `Tente de novo em instantes ou com um volume menor. ${PRESERVADO}` };
  if (acaoPadrao) return { causa: m, acao: `${acaoPadrao} ${PRESERVADO}` };
  if (/((ler|leitura|abrir|importar|corromp|inv[aá]lid).*(arquivo|extra[cç][aã]o))|((arquivo|extra[cç][aã]o).*(inv[aá]lid|corromp|formato|leitura))/i.test(m))
    return { causa: m, acao: `Verifique o arquivo (formato .xlsx, .xls, .xlsb, .csv ou .txt, não vazio) e envie de novo. ${PRESERVADO}` };
  return { causa: m, acao: `${acaoPadrao ?? "Revise os dados indicados e tente de novo."} ${PRESERVADO}` };
}

export type Alerta = ErroExplicado & { id: number; quando: number; detalhes?: string };
let alertas: Alerta[] = [];
let seq = 0;
const ouvintes = new Set<() => void>();
const emitir = () => ouvintes.forEach((f) => f());

/** Mostra um alerta persistente (não some sozinho). Repetir a mesma causa não duplica. */
export function avisarErro(e: unknown, acao?: string, detalhes?: string) {
  const x = explicarErro(e, acao);
  alertas = [{ ...x, id: ++seq, quando: Date.now(), ...(detalhes ? { detalhes } : {}) }, ...alertas.filter((a) => a.causa !== x.causa)].slice(0, 5);
  emitir();
}
export function dispensarAlerta(id: number) { alertas = alertas.filter((a) => a.id !== id); emitir(); }
export function limparAlertas() { alertas = []; emitir(); }
export function useAlertas(): Alerta[] {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => alertas, () => alertas);
}
