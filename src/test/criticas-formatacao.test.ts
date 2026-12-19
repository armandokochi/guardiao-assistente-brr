import { describe, expect, it } from "vitest";
import { localizarCriticas, mesclarCriticas, prepararCriticasFormatacao, unirComFormatacao, type CelulaGuardada, type CriticaConjunto } from "@/lib/criticas-formatacao";
import type { ResultadoCriticasRoa } from "@/lib/criticas-roa";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const celula = (c: Partial<CelulaGuardada>): CelulaGuardada => ({ codigo: "ROA-C5", texto: null, sev: "Média", linha: 0, coluna: "COD_ITEM", chave: null, vo: "X1", vs: null, com: "Material sem cadastro", frente: "Principal", chaves: null, proc: P1, registrado: P1, ...c });
const op = (id = P1) => ({ processamentoId: id, colunas: ["TXT_DOC", "COD_ITEM", "VL_TOT"], chavesPorFrente: { Principal: ["TXT_DOC"] }, frentePadrao: "Principal" });

describe("críticas da Formatação guardadas para a Análise", () => {
  it("separa críticas de célula (com chave da linha) das de conjunto, sem perder nenhuma", () => {
    const r: ResultadoCriticasRoa = {
      achados: [
        { regra_codigo: "ROA-C5", linha: 1, coluna: "COD_ITEM", valor_original: "X2", valor_sugerido: null, comentario: "Sem cadastro", severidade: "Média", origem: "automatica" },
        { regra_codigo: "ROA-C1", linha: null, coluna: "", valor_original: null, valor_sugerido: null, comentario: "Diferença de R$ 10,00", severidade: "Alta", origem: "automatica", escopo: "obra", identificacao: "926-399" },
      ],
      obras: [{ obra: "926-399", roa: 10, origem: 0, diferenca: 10, saldo: null, fechada: false }], registrosSemObra: 3, naoExecutadas: [{ codigo: "C9", motivo: "Sem base" }],
    };
    const p = prepararCriticasFormatacao(r, [{ TXT_DOC: "A" }, { TXT_DOC: " b " }], ["TXT_DOC"]);
    expect(p.celulas).toEqual([{ codigo: "ROA-C5", texto: null, sev: "Média", linha: 1, coluna: "COD_ITEM", chave: JSON.stringify(["B"]), vo: "X2", vs: null, com: "Sem cadastro" }]);
    expect(p.conjunto).toEqual([{ codigo: "ROA-C1", texto: null, sev: "Alta", escopo: "obra", identificacao: "926-399", com: "Diferença de R$ 10,00" }]);
    expect(p.registros.map((x) => x.t)).toEqual(["c", "g"]);
    expect(p.resumo).toEqual({ obras: 1, obrasDivergentes: 1, registrosSemObra: 3 });
    expect(p.naoExecutadas).toEqual([{ codigo: "C9", motivo: "Sem base" }]);
  });

  it("usa a posição só no processamento em que foi registrada e marca a origem Formatação", () => {
    const linhas = [{ TXT_DOC: "A", COD_ITEM: "X1" }];
    const r = localizarCriticas([celula({})], linhas, op());
    expect(r.achados).toEqual([{ regra_codigo: "ROA-C5", linha: 0, coluna: "COD_ITEM", valor_original: "X1", valor_sugerido: null, comentario: "Material sem cadastro", severidade: "Média", origem: "formatacao" }]);
    const outro = localizarCriticas([celula({})], linhas, op(P2));
    expect(outro.achados).toEqual([]);
    expect(outro.naoLocalizadas[0]?.motivo).toBe("linha_sem_chave");
  });

  it("localiza pela chave da frente em processamentos acumulados, mesmo com as linhas reordenadas", () => {
    const linhas = [{ TXT_DOC: "Z", COD_ITEM: "Q", __frente: "Principal" }, { TXT_DOC: "a", COD_ITEM: "X1", __frente: "Outra" }, { TXT_DOC: "A", COD_ITEM: "X1", __frente: "Principal" }];
    const r = localizarCriticas([celula({ linha: 0, chave: JSON.stringify(["A"]), chaves: JSON.stringify(["TXT_DOC"]), proc: null })], linhas, op(P2));
    expect(r.achados.map((a) => a.linha)).toEqual([2]);
  });

  it("nunca transforma em correção de célula a linha incerta ou o valor já alterado", () => {
    const linhas = [{ TXT_DOC: "A", COD_ITEM: "X1" }, { TXT_DOC: "A", COD_ITEM: "X1" }, { TXT_DOC: "B", COD_ITEM: "novo" }];
    const comChave = (k: string) => celula({ chave: JSON.stringify([k]), chaves: JSON.stringify(["TXT_DOC"]), proc: null });
    const r = localizarCriticas([comChave("A"), comChave("B"), comChave("C"), celula({ coluna: "INEXISTENTE" }), celula({ chave: JSON.stringify(["B"]), chaves: JSON.stringify(["OUTRA"]), proc: null })], linhas, op(P2));
    expect(r.achados).toEqual([]);
    expect(r.naoLocalizadas.map((n) => n.motivo)).toEqual(["chave_repetida", "valor_alterado", "linha_ausente", "coluna_ausente", "linha_sem_chave"]);
  });

  it("herda as críticas dos grupos anteriores e troca só a mesma regra, frente, chave e coluna", () => {
    const chaves = JSON.stringify(["TXT_DOC"]);
    const antiga = celula({ chave: JSON.stringify(["A"]), chaves, com: "antiga", registrado: P1 });
    const outra = celula({ chave: JSON.stringify(["B"]), chaves, registrado: P1 });
    const semChave = celula({ chave: null, registrado: P1 });
    const nova = celula({ chave: JSON.stringify(["A"]), chaves, com: "nova", registrado: P2, proc: null });
    const g = (identificacao: string, com: string): CriticaConjunto => ({ codigo: "ROA-C1", texto: null, sev: "Alta", escopo: "obra", identificacao, com, frente: "Principal" });
    const r = mesclarCriticas({ celulas: [nova], conjunto: [g("926-399", "novo")] }, { celulas: [antiga, outra, semChave], conjunto: [g("926-399", "antigo"), g("100-1", "mantido")] });
    expect(r.celulas.map((c) => c.com)).toEqual(["Material sem cadastro", "Material sem cadastro", "nova"]);
    expect(r.celulas).toHaveLength(3);
    expect(r.conjunto.map((c) => c.com)).toEqual(["mantido", "novo"]);
  });

  it("não repete a crítica que a Análise já apontou na mesma célula", () => {
    const analise = [{ regra_codigo: "ROA-DATA", linha: 0, coluna: "DT_LCMTO" }];
    const f = [{ regra_codigo: "ROA-DATA", linha: 0, coluna: "DT_LCMTO" }, { regra_codigo: "ROA-C5", linha: 0, coluna: "COD_ITEM" }, { regra_codigo: "ROA-C5", linha: 0, coluna: "COD_ITEM" }];
    expect(unirComFormatacao(analise, f)).toEqual({ incluidas: [f[1]], repetidas: 2 });
  });
});
