import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { executarRegra } from "@/lib/regras-campo";
import { criarDefinicaoCodItem, PERFIL_ROA_PADRAO } from "@/lib/perfil-roa-padrao";
import { criticasRoa } from "@/lib/criticas-roa";
import { formatosDataExportacao, FORMATO_DATA_ROA_PADRAO } from "@/lib/criticas-config";
import { celulasIguais } from "@/lib/comparar-gabarito";
import { paraSerialData } from "@/lib/tipos-saida";
import { lerLayoutArquivo } from "@/lib/layout-aneel";
import { preencherLayout } from "@/lib/preencher-layout";

const regraCodItem = criarDefinicaoCodItem(PERFIL_ROA_PADRAO).campos.find((c) => c.codigo === "COD_ITEM")!.regra!;
const codItem = (dsccpm: unknown, cod_material: unknown = null, ng = "2") =>
  executarRegra(regraCodItem, { valor: (r) => (r.coluna === "dsccpm_his_lct" ? dsccpm : r.coluna === "cod_material" ? cod_material : r.coluna === "CD_NG" ? ng : null), indice: 0, existe: () => false }, () => {}).valor;

describe("COD_ITEM no complemento (dsccpm_his_lct)", () => {
  it("linhas 11796 e 26850 (IDE 12702 e 27129): complemento só numérico 90479 vira COD_ITEM 90479", () => {
    expect(codItem("90479")).toBe("90479");
    expect(codItem(90479)).toBe("90479");
  });
  it("aceita 2/NNN (como hoje), 2-NNN e número puro", () => {
    expect(codItem("2/651711")).toBe("651711");
    expect(codItem("2-90355")).toBe("90355");
    expect(codItem("2-620414")).toBe("620414");
  });
  it("rejeita AAAA-NNNNN e data/hora", () => {
    expect(codItem("2026-52145")).toBeNull();
    expect(codItem("1971-02-01 00:00:00")).toBeNull();
  });
  it("cod_material continua prevalecendo e fora de NG 1/2 continua vazio", () => {
    expect(codItem("90479", "12345")).toBe("12345");
    expect(codItem("90479", null, "3")).toBeNull();
  });
  it("só COD_ITEM muda na definição derivada", () => {
    const d = criarDefinicaoCodItem(PERFIL_ROA_PADRAO);
    for (const c of d.campos) if (c.codigo !== "COD_ITEM") expect(c).toEqual(PERFIL_ROA_PADRAO.campos.find((o) => o.codigo === c.codigo));
  });
});

describe("C5 — material sem código", () => {
  const cols = ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "CD_NG", "QTD", "NR_TUC", "UNIDADE", "COD_ITEM", "VL_TOT", "DT_LCMTO"];
  const linha = (i: number, cod: string | null) => ({ IDE_RO_ANALITICO: i + 1, CD_ODI: "114", CD_SUBODI: "2126-271", CD_NG: "2", QTD: 1, NR_TUC: "190", UNIDADE: "M", COD_ITEM: cod, VL_TOT: 0.01, DT_LCMTO: 46289 });
  it("conta todas as linhas de NG 2 sem COD_ITEM, não só 10 exemplos", () => {
    const linhas = Array.from({ length: 25 }, (_, i) => linha(i, null));
    const r = criticasRoa(linhas, cols);
    expect(r.achados.filter((a) => a.regra_codigo === "ROA-C5" && a.coluna === "COD_ITEM")).toHaveLength(25);
  });
  it("código fora da tabela de materiais fica preenchido com alerta para conferir", () => {
    const materiais = { arquivo: "materiais.xlsx", colunas: ["codmat"], linhas: [{ codmat: 90479 }] };
    const r = criticasRoa([linha(0, "90479"), linha(1, "91137")], cols, { materiais });
    const c5 = r.achados.filter((a) => a.regra_codigo === "ROA-C5");
    expect(c5).toHaveLength(1);
    expect(c5[0]).toMatchObject({ linha: 1, coluna: "COD_ITEM" });
    expect(c5[0]!.comentario).toContain("código não encontrado em materiais; conferir");
  });
});

describe("DT_LCMTO em aaaa/mm/dd", () => {
  it("padrão do ROA é aaaa/mm/dd e só vale para abas ROA", () => {
    expect(FORMATO_DATA_ROA_PADRAO).toBe("aaaa/mm/dd");
    const roa = { aba: "ROA", colunas: ["IDE_RO_ANALITICO", "CD_ODI", "VL_TOT", "DT_LCMTO"].map((codigo) => ({ codigo })) };
    expect(formatosDataExportacao(null, [roa, { aba: "AIS", colunas: [{ codigo: "DT_X" }] }])).toEqual({ ROA: { DT_LCMTO: "yyyy\\/mm\\/dd" } });
    expect(formatosDataExportacao({ ROA: { formatoDataLancamento: "dd/mm/aaaa" } }, [roa])).toEqual({ ROA: { DT_LCMTO: "dd/mm/yyyy" } });
  });
  it("comparação por valor: 2026/09/21, 2026-09-21 e o serial são a mesma data", () => {
    expect(paraSerialData("2026/09/21")).toBe(paraSerialData("2026-09-21"));
    expect(celulasIguais("2026/09/21", "2026-09-21")).toBe(true);
    expect(celulasIguais("2026/09/21", new Date(2026, 8, 21))).toBe(true);
    expect(celulasIguais("2026/09/21", "2026/09/22")).toBe(false);
  });
  it("exportação grava data real com formato yyyy/mm/dd em todas as linhas (modelo e novas)", async () => {
    const modelo = new Uint8Array(readFileSync(join(__dirname, "fixtures", "pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx")));
    const destino = (await lerLayoutArquivo({ name: "m.xlsx", arrayBuffer: async () => modelo.slice().buffer } as File)).find((a) => a.aba === "ROA")!;
    const linhas = Array.from({ length: 30 }, (_, i) => ({ IDE_RO_ANALITICO: i + 1, CD_ODI: "1", VL_TOT: 1, DT_LCMTO: paraSerialData("2026-09-21")! + i }));
    const wb = XLSX.read(preencherLayout(modelo, [destino], { ROA: linhas }), { cellNF: true, cellDates: false });
    const ws = wb.Sheets["ROA"]!, ci = destino.colunas.findIndex((c) => c.codigo === "DT_LCMTO");
    const range = XLSX.utils.decode_range(ws["!ref"]!);
    const celulas = [];
    for (let r = 0; r <= range.e.r; r++) { const c = ws[XLSX.utils.encode_cell({ r, c: ci })] as XLSX.CellObject | undefined; if (typeof c?.v === "number") celulas.push(c); }
    expect(celulas).toHaveLength(30);
    for (const c of celulas) { expect(c.t).toBe("n"); expect(c.z).toBe("yyyy\\/mm\\/dd"); }
    expect(XLSX.utils.format_cell(celulas[0]!)).toBe("2026/09/21");
  });
});
