import { formatosDataExportacao } from "./criticas-config";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ultimaAplicacaoAnalise } from "./analise-rodadas.server";
import { lerAbasAtivas } from "./configuracao-administrativa.server";
import { lerFrentesModelo, link, linksLinhas } from "./formatacao.server";

/** Read-only snapshot of the selected processing, never the delivery's other tabs. */
export async function prepararDownloadAnalise(id: string) {
  const rodada = await ultimaAplicacaoAnalise(id);
  if (!rodada) throw new Error("Aplique as regras e trate as críticas antes de baixar.");
  if (rodada.status !== "concluida") throw new Error("A última aplicação não foi concluída. Reaplique as regras antes de baixar.");
  // Exact count in Cloud, not the UI's bounded or filtered list of findings.
  const { count, error: erroPendentes } = await supabaseAdmin.from("analise_achados")
    .select("id", { count: "exact", head: true }).eq("processamento_id", id).eq("rodada", rodada.rodada).eq("status", "pendente");
  if (erroPendentes || count === null) throw new Error("Não foi possível conferir as críticas pendentes.");
  if (count > 0) throw new Error("Trate todas as críticas da última aplicação antes de baixar.");

  const { data: proc, error: erroProc } = await supabaseAdmin.from("processamentos_aneel")
    .select("id,nome,aba,layout_id,dados_path").eq("id", id).single();
  if (erroProc || !proc?.dados_path) throw new Error("Processamento não encontrado.");
  if (!proc.layout_id) throw new Error("Este processamento não possui um layout original vinculado.");
  const ativa = (await lerAbasAtivas(proc.layout_id)).find(a => a.aba === proc.aba);
  if (!ativa) throw new Error("Aba desabilitada no painel administrativo.");
  const { data: modelo, error: erroModelo } = await supabaseAdmin.from("layouts_aneel")
    .select("arquivo_path,quadros_fixos,criticas_config").eq("id", proc.layout_id).single();
  if (erroModelo || !modelo?.arquivo_path) throw new Error("O arquivo de layout original não está disponível.");
  const frentes = await lerFrentesModelo(modelo.arquivo_path, [ativa]);
  const layout = [{ ...ativa, colunas: frentes[proc.aba]?.[0]?.colunas ?? ativa.colunas }];
  return {
    layout,
    url: await link(modelo.arquivo_path),
    fonte: { aba: proc.aba, ...(await linksLinhas(proc.dados_path)) },
    nome: `${proc.nome}_ANEEL_PARCIAL`.replace(/[^\w-]+/g, "_"),
    quadrosFixos: modelo.quadros_fixos ?? ["5A"],
    formatosData: formatosDataExportacao(modelo.criticas_config, layout),
  };
}