import { describe, expect, it } from "vitest";
import { validarDataRoa, validarRoa, colunasSaoRoa } from "./roa";
import { checagensAutomaticas } from "./analise-aneel";
import { criticasRoa, CATALOGO_ROA } from "./criticas-roa";
const colunas = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "VL_TOT", "DT_LCMTO"];
const linha = { IDE_RO_ANALITICO: 1, CD_ODI: "926", CD_SUBODI: "926-399", VL_TOT: 10, DT_LCMTO: 45300 };
describe("Data do ROA sem C8", () => {
  it.each([null, undefined, "", "inválida", "31/02/2024", 0, -1, Infinity, NaN, new Date("inválida")])("gera só ROA-DATA para %s", data => {
    const ls = [{ ...linha, DT_LCMTO: data }];
    for (const r of [validarRoa(ls, colunas), checagensAutomaticas(ls, colunas), criticasRoa(ls, colunas).achados]) {
      expect(r.filter(a => a.coluna === "DT_LCMTO")).toEqual([expect.objectContaining({ regra_codigo: "ROA-DATA", comentario: "ROA: DT_LCMTO ausente ou inválida." })]);
    }
  });
  it.each([45300, "2024-02-29", "29/02/2024", new Date("2024-02-29T00:00:00Z")])("não critica data válida %s", data => {
    expect(validarDataRoa([{ ...linha, DT_LCMTO: data }], colunas)).toEqual([]);
  });
  it("evita AUTO-VAZIO duplicado mesmo em coluna 90% preenchida", () => {
    const ls = Array.from({ length: 10 }, (_, i) => ({ ...linha, IDE_RO_ANALITICO: i, DT_LCMTO: i === 9 ? null : 45300 }));
    expect(checagensAutomaticas(ls, colunas).filter(a => a.coluna === "DT_LCMTO")).toHaveLength(1);
  });
  it("sub-obra 926-399 nunca tem C8, mesmo sem origem ou com referência inválida", () => {
    const origem65 = { arquivo: "origem-65", colunas: ["codreg_ano", "numobra", "vallct_lct", "codntz_lct", "dataecr"], linhas: [{ codreg_ano: "926", numobra: "399", vallct_lct: -10, codntz_lct: 9, dataecr: "inválida" }] };
    const antes = JSON.stringify({ linha, origem65 });
    for (const op of [{}, { origem65 }]) {
      const r = criticasRoa([linha], colunas, op);
      expect(r.achados.some(a => a.regra_codigo === "ROA-C8")).toBe(false);
      expect(r.naoExecutadas.some(n => n.codigo === "C8")).toBe(false);
    }
    expect(CATALOGO_ROA.some(c => c.codigo === "C8")).toBe(false);
    expect(JSON.stringify({ linha, origem65 })).toBe(antes);
  });
  it("ROS sem aplicabilidade documentada não recebe regra ROA nem pendência de encerramento", () => {
    const cols = ["Ide_RO_Sintetico", "Cd_ODI", "Cd_SubODI", "Dt_Inic_Proj", "Dt_Energ", "Dt_Uniti"];
    const ls = [{ Ide_RO_Sintetico: 1, Cd_ODI: "926", Cd_SubODI: "926-399", Dt_Inic_Proj: null, Dt_Energ: null, Dt_Uniti: null }];
    expect(colunasSaoRoa(cols)).toBe(false);
    expect(checagensAutomaticas(ls, cols)).toEqual([]);
  });
});
