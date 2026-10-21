import { createServerFn } from "@tanstack/react-start";

async function exigirUsuario() {
  const { getSessionUser } = await import("./auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Acesso restrito à equipe interna.");
  return user;
}

const LIMITE = 60000;

export const analisarPlanilhaIA = createServerFn({ method: "POST" })
  .inputValidator((d: { tipo: string; distribuidora: string; resumo: string; regras: string }) => d)
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { perguntarIA } = await import("./ai.server");
    const prompt = `Analise a extração do tipo "${data.tipo}" da distribuidora "${data.distribuidora}".
Regras de negócio a verificar:
${data.regras || "(nenhuma regra cadastrada)"}

Resumo estatístico e amostra dos dados:
${data.resumo.slice(0, LIMITE)}

Entregue: 1) Visão geral; 2) Inconsistências encontradas (tabela: Problema | Coluna | Linhas/Exemplos | Severidade Alta/Média/Baixa);
3) Resultado de cada regra (Atende / Não atende / Não verificável); 4) Riscos de glosa; 5) Ações recomendadas.`;
    return { texto: await perguntarIA([{ role: "user", content: prompt }]) };
  });

export const chatAssistenteIA = createServerFn({ method: "POST" })
  .inputValidator((d: { mensagens: Array<{ role: "user" | "assistant"; content: string }> }) => d)
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { perguntarIA } = await import("./ai.server");
    return { texto: await perguntarIA(data.mensagens.slice(-30)) };
  });

export const relatorioRiscoIA = createServerFn({ method: "POST" })
  .inputValidator((d: { distribuidora: string; analises: string }) => d)
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { perguntarIA } = await import("./ai.server");
    const prompt = `Gere um relatório executivo de risco de glosa da BRR para "${data.distribuidora}" com base nas análises abaixo.
Estrutura: Sumário executivo; Classificação geral de risco (Alto/Médio/Baixo) com justificativa; Principais achados por tipo de extração;
Plano de ação priorizado (tabela: Ação | Responsável sugerido | Prazo sugerido | Impacto).

Análises:
${data.analises.slice(0, LIMITE)}`;
    return { texto: await perguntarIA([{ role: "user", content: prompt }]) };
  });
