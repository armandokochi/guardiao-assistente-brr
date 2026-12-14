import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { consolidar, lerFontes, type Fonte, type ItemMapa } from "@/lib/formatacao";
import { aplicarPerfil, reconhecer } from "@/lib/perfis";
import { criarDefinicaoTiposSaida, NOME_PERFIL_ROA } from "@/lib/perfil-roa-padrao";
import { criarAvisosROA } from "@/lib/avisos-roa";
import { tabelaNatureza, tabelaUnidade, lerPlanilhaDominio } from "@/lib/dominios";
import { lerLayoutArquivo, type AbaLayout } from "@/lib/layout-aneel";
import snapshots from "./fixtures/conformidade-roa-tipos-saida-casos.json";
import casos from "./fixtures/conformidade-roa-casos.json";
import { definicaoPerfilSchema } from "@/lib/perfis";

const fi = (p: string) => readFileSync(join(__dirname, "fixtures", p));
const file = (p: string) => ({ name: p.split("/").pop()!, arrayBuffer: async () => Uint8Array.from(fi(p)).buffer }) as File;
const v4 = criarDefinicaoTiposSaida(definicaoPerfilSchema.parse(snapshots.versoes.find(v => v.versao === 3)!.definicao));
const dominios = [
  { ...tabelaNatureza(lerPlanilhaDominio(new Uint8Array(fi("natureza.csv")), "natureza.csv"), "natureza.csv"), id: "nat" },
  { ...tabelaUnidade(lerPlanilhaDominio(new Uint8Array(fi("unidade-medida.xlsb")), "unidade-medida.xlsb", "Planilha2"), "unidade-medida.xlsb"), id: "um" },
];
let fontes: Fonte[], destino: AbaLayout;
beforeAll(async () => {
  fontes = (await Promise.all(["origem-65", "movimento-obra-odi", "materiais", "origem-86", "origem-51"].map(n => lerFontes(file(`pacote/DE/${n}.xlsx`))))).flat();
  destino = (await lerLayoutArquivo(file("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"))).find(a => a.aba === "ROA")!;
});
const entrada = (id: string) => [...casos.casos, ...casos.bordasSinal].find(c => c.id === id)!.entrada;
function executar(linhas: Fonte["linhas"], nome = NOME_PERFIL_ROA, aba = "ROA", agrupamento?: string[]) {
  const fs = fontes.map(f => f.arquivo === "movimento-obra-odi.xlsx" ? { ...f, linhas, linhasExcel: linhas.map((_, i) => i + 20) } : f);
  const cfg = aplicarPerfil(nome, v4, reconhecer(v4, fs, ["origem-51.xlsx"]), fs, destino, dominios);
  return consolidar(fs, { ...cfg.juncao, ...(agrupamento ? { agrupamento } : {}) }, cfg.mapa, { ...destino, aba }, { dominios });
}
describe("Avisos ROA isolados; valores, perfil e filtros imutáveis", () => {
  it("C6: fallback real traz natureza, registro original, documento e valor afetado", () => {
    const r = executar([entrada("C9"), entrada("C6")]);
    expect(r.linhas).toHaveLength(1); expect(r.linhas[0]?.["CD_CA"]).toBe("5");
    const a = r.avisos.find(a => a.startsWith("CD_CA: Premissa de fallback"))!;
    expect(a).toContain("registro nº 2 da base"); expect(a).toContain("linha do Excel 21");
    expect(a).toContain("arquivo/parte movimento-obra-odi.xlsx"); expect(a).toContain("natureza 62");
    expect(a).toContain("CA 5 por falta de complemento NAT.18x"); expect(a).toContain("TXT_DOC");
    expect(a).toContain(`valor afetado: R$ ${Number(r.linhas[0]?.["VL_TOT"]).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  });
  it.each([null, "", "Residuo", "NAT inválida"])("C6 complemento %s mantém CA 5 e avisa", complemento => {
    const r = executar([{ ...entrada("C6"), dsccpm_his_lct: complemento }]);
    expect(r.linhas[0]?.["CD_CA"]).toBe("5"); expect(r.avisos.some(a => a.includes("CA 5 por falta de complemento NAT.18x"))).toBe(true);
  });
  it("NAT válida e código informado/regex válido não recebem falso aviso", () => {
    const r = executar([entrada("C1"), entrada("C2"), { ...entrada("C6"), dsccpm_his_lct: "NAT.181" }]);
    expect(r.avisos.some(a => a.includes("Premissa de fallback CA 5"))).toBe(false);
    expect(r.avisos.some(a => a.startsWith("COD_ITEM: Material sem código"))).toBe(false);
    expect(r.linhas[1]?.["COD_ITEM"]).toBe("619109");
  });
  it("C12: material vazio só em NG 1/2, com registro e valor; fora de NG sem aviso", () => {
    const r = executar([entrada("C12"), entrada("C4")]);
    expect(r.linhas[0]?.["COD_ITEM"]).toBeNull();
    const a = r.avisos.find(a => a.startsWith("COD_ITEM: Material sem código"))!;
    expect(a).toContain("1 registro(s) afetado(s)"); expect(a).toContain("registro nº 1 da base");
    expect(a).toContain("COD_ITEM mantido vazio"); expect(a).toContain("valor afetado:");
  });
  it.each(["C13", "C14"])("%s: D/C único por registro substitui o texto antigo sem alterar nulos", id => {
    const r = executar([entrada(id)]);
    expect(r.linhas[0]).toMatchObject({ QTD: null, VL_TOT: null });
    const avisos = r.avisos.filter(a => a.includes("indicador D/C ausente ou inválido"));
    expect(avisos).toHaveLength(1); expect(avisos[0]).toContain("1 registro(s) afetado(s)");
    expect(avisos[0]).toContain("QTD / VL_TOT"); expect(avisos[0]).toContain("registro nº 1 da base");
    expect(avisos[0]).toContain(id === "C13" ? "encontrado: ausente" : 'encontrado: "X"');
    expect(r.avisos.some(a => a.includes("sem sinal definido"))).toBe(false);
  });
  it("D/C válidos e códigos zero/textuais não mudam nem viram avisos", () => {
    const r = executar([{ ...entrada("C1"), cod_material: "00012" }, { ...entrada("C1"), cod_material: 0 }]);
    expect(r.linhas.map(l => l["COD_ITEM"])).toEqual(["00012", "0"]);
    expect(r.avisos.some(a => a.includes("indicador D/C") || a.includes("Material sem código"))).toBe(false);
  });
  it("outro perfil ou layout preserva exatamente avisos antigos e células", () => {
    const outro = executar([entrada("C13")], "Outro perfil");
    const layout = executar([entrada("C13")], NOME_PERFIL_ROA, "AIS");
    expect(outro.linhas).toEqual(layout.linhas); expect(outro.avisos).toEqual(layout.avisos);
    expect(outro.avisos.filter(a => a.includes("sem sinal definido"))).toHaveLength(2);
    expect(outro.avisos.some(a => a.includes("registro nº"))).toBe(false);
    expect(executar([entrada("C6"), entrada("C12")], "Outro perfil").avisos.some(a => /Premissa de fallback|Material sem código/.test(a))).toBe(false);
  });
  it("nome versionado usado pela Formatação conserva isolamento do perfil", () => {
    const r = executar([entrada("C6"), entrada("C12"), entrada("C13")], `${NOME_PERFIL_ROA} v4`);
    expect(r.avisos.filter(a => /Premissa de fallback|Material sem código|indicador D\/C/.test(a))).toHaveLength(3);
    expect(executar([entrada("C13")], `${NOME_PERFIL_ROA} alternativo`).avisos.some(a => a.includes("registro nº"))).toBe(false);
  });
  it("registros duplicados têm referências originais distintas; grupo não multiplica valor", () => {
    const l = entrada("C13"); const r = executar([l, l]);
    expect(r.avisos.find(a => a.includes("indicador D/C"))).toContain("registro nº 2 da base");
    const g = executar([entrada("C6"), entrada("C6")], NOME_PERFIL_ROA, "ROA", ["chave_primaria"]);
    expect(g.avisos.find(a => a.startsWith("CD_CA: Premissa"))).toContain("2 registro(s) afetado(s)");
    expect(g.avisos.find(a => a.startsWith("CD_CA: Premissa"))).toContain("resultado agrupado; valor não repartido");
  });
  it("40 mil ocorrências: total completo, dez exemplos e texto/memória limitados", () => {
    const a = criarAvisosROA();
    for (let i = 1; i <= 40000; i++) a.adicionar({ categoria: "DC", campos: ["QTD", "VL_TOT"], referencia: { registro: i, arquivo: "a".repeat(10000), aba: "ROA" }, documento: "x".repeat(10000), indicador: "y".repeat(10000), valor: null });
    const t = a.textos(); expect(t).toHaveLength(1); expect(t[0]).toContain("40000 registro(s) afetado(s)");
    expect(t[0]?.match(/registro nº /g)).toHaveLength(10); expect(t[0]).toContain("39990 registro(s) não detalhado(s)");
    expect(t[0]!.length).toBeLessThan(7000); expect(t[0]).toContain("P5");
  });
  it("todos os valores e demais avisos iguais ao caminho sem novos diagnósticos", () => {
    const entradas = [...casos.casos, ...casos.bordasSinal].map(c => c.entrada);
    const novo = executar(entradas); const antigo = executar(entradas, "Outro perfil");
    expect(novo.linhas).toEqual(antigo.linhas); expect(novo.excluidasPorFiltro).toEqual(antigo.excluidasPorFiltro);
    expect(novo.semMapeamento).toEqual(antigo.semMapeamento);
    expect(novo.avisos.filter(a => !/Premissa de fallback|Material sem código|indicador D\/C/.test(a))).toEqual(antigo.avisos.filter(a => !a.includes("sem sinal definido")));
  });
  it("linha Excel desconhecida não é inventada; arquivo/parte e ausência de documento explícitos", () => {
    const f: Fonte = { id: "parte-2", arquivo: "base-pt2.xlsx", aba: "ROA", colunas: ["v", "dc"], linhas: [{ v: 3, dc: "X" }] };
    const mapa: ItemMapa[] = [{ codigo: "VL_TOT", origem: null, justificativa: "Proposta do perfil ROA · padrão: teste", regra: { passos: [{ tipo: "valor", de: { tipo: "coluna", fonte: f.id, coluna: "v" } }, { tipo: "sinal", indicador: { tipo: "coluna", fonte: f.id, coluna: "dc" }, positivos: "D", negativos: "C" }] } }];
    const r = consolidar([f], { base: f.id, ligacoes: [] }, mapa, { aba: "ROA", titulo: "ROA", colunas: [{ codigo: "VL_TOT", nome: "VL_TOT" }] });
    expect(r.avisos[0]).toContain("registro nº 1 da base"); expect(r.avisos[0]).toContain("base-pt2.xlsx");
    expect(r.avisos[0]).not.toContain("linha do Excel"); expect(r.avisos[0]).not.toContain("TXT_DOC");
  });
});