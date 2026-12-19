import type { z } from "zod";
import { exibicaoSchema, ocultasConhecidas, validarOcultas, validarPassosOcultos, type ExibicaoTelas } from "./exibicao-telas";
import { exigirEquipe } from "./configuracao-de-para.server";


/** Escolha única da equipe; sem registro, nada fica oculto. */
export async function lerExibicao(): Promise<ExibicaoTelas> {
  await exigirEquipe();
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data, error } = await db.from("exibicao_telas").select("telas_ocultas,passos_ocultos,versao,atualizado_por,updated_at").eq("id", true).maybeSingle();
  if (error) throw new Error("Não foi possível ler a exibição de telas.");
  const { data: ev, error: erroEv } = await db.from("exibicao_telas_eventos").select("versao,telas_ocultas,passos_ocultos,autor,created_at").order("created_at", { ascending: false }).order("versao", { ascending: false }).limit(10);
  if (erroEv) throw new Error("Não foi possível ler o histórico da exibição de telas.");
  return {
    ocultas: ocultasConhecidas(data?.telas_ocultas),
    passosOcultos: validarPassosOcultos(data?.passos_ocultos ?? []),
    versao: data?.versao ?? 0,
    atualizadoPor: data?.atualizado_por ?? null,
    atualizadoEm: data?.updated_at ?? null,
    eventos: (ev ?? []).map((e) => ({ versao: e.versao, ocultas: e.telas_ocultas, passosOcultos: e.passos_ocultos ?? [], autor: e.autor, quando: e.created_at })),
  };
}

/** Grava por versão (compare-and-swap) e registra o evento na mesma operação. */
export async function salvarExibicao(data: z.infer<typeof exibicaoSchema>) {
  const user = await exigirEquipe();
  const ocultas = validarOcultas(data.ocultas);
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const passosOcultos = data.passosOcultos === undefined ? undefined : validarPassosOcultos(data.passosOcultos);
  const parametros = { p_esperada: data.versao, p_ocultas: ocultas, p_autor: user.displayName ?? user.email ?? user.userId, p_user: user.userId };
  const { data: ok, error } = passosOcultos === undefined
    ? await db.rpc("salvar_exibicao_telas", parametros)
    : await db.rpc("salvar_exibicao_telas_passos", { ...parametros, p_passos: passosOcultos });
  if (error) throw new Error("Não foi possível salvar a exibição de telas.");
  if (!ok) throw new Error("A exibição de telas foi alterada por outra pessoa. Recarregue a tela antes de salvar.");
  return { ok: true, versao: data.versao + 1, ocultas, ...(passosOcultos === undefined ? {} : { passosOcultos }) };
}
