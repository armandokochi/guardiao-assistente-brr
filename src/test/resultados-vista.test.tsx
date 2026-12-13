import { describe, expect, it } from "vitest";
import { codigosCriticas, etapasProcessamento, filtrarDiferencas, padroesRepetidos, resumoSeveridade } from "@/lib/resultados-vista";

const a = (id: string, regra_codigo: string, sev: "Alta" | "Média" | "Baixa", status = "pendente", valor_sugerido: unknown = "X", coluna = "TXT_NF") => ({ id, regra_codigo, coluna, severidade: sev, status, valor_sugerido, linha: Number(id) });

describe("resultados-vista", () => {
  const lista = [a("1", "C7", "Alta"), a("2", "C7", "Alta"), a("3", "28", "Média", "aceito"), a("4", "C4", "Baixa"), a("5", "C7", "Alta", "pendente", "Y")];
  it("resume por severidade e pendentes", () => {
    expect(resumoSeveridade(lista)).toEqual({ Alta: 3, Média: 1, Baixa: 1, pendentes: 4 });
  });
  it("ordena códigos: números antes, depois C1, C4, C7", () => {
    expect(codigosCriticas(lista)).toEqual(["28", "C4", "C7"]);
  });
  it("agrupa só pendentes repetidos com mesma regra, coluna e sugestão", () => {
    const g = [...padroesRepetidos(lista).values()];
    expect(g).toHaveLength(1);
    expect(g[0]!.map((x) => x.id)).toEqual(["1", "2"]);
  });
  it("filtra diferenças por coluna e texto", () => {
    const d = [{ chave: "A1", coluna: "VL_TOT", gerado: 1, esperado: 2 }, { chave: "B2", coluna: "DT_LCMTO", gerado: "x", esperado: "y" }];
    expect(filtrarDiferencas(d, "VL_TOT", "")).toHaveLength(1);
    expect(filtrarDiferencas(d, "", "b2")).toHaveLength(1);
    expect(filtrarDiferencas(d, "", "")).toHaveLength(2);
  });
  it("linha do tempo marca atenção com campos ou críticas pendentes", () => {
    const e = etapasProcessamento({ arquivos: 2, camposMapeados: 30, totalCampos: 32, linhas: 10, achados: 5, pendentes: 1, aprovadoEm: "2026-12-01T10:00:00Z" });
    expect(e.map((x) => x.situacao)).toEqual(["Concluído", "Atenção", "Concluído", "Atenção", "Concluído"]);
  });
});
