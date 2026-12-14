/** Complementa o ROA aprovado (pacote oficial, 2.786 linhas) com a extração ampliada de 41.728 linhas. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { analisarComplemento, camposGerados, consolidar, lerFontes } from "@/lib/formatacao";
import { aplicarPerfil, reconhecer } from "@/lib/perfis";
import { PERFIL_ROA_PADRAO, NOME_PERFIL_ROA } from "@/lib/perfil-roa-padrao";
import { lerLayoutArquivo } from "@/lib/layout-aneel";
import { lerPlanilhaDominio, tabelaNatureza, tabelaUnidade } from "@/lib/dominios";
import { criticasRoa } from "@/lib/criticas-roa";
import type { Linha } from "@/lib/planilha";

const fx = join(__dirname, "fixtures");
const nomes = ["movimento-obra-odi", "materiais", "origem-65", "origem-86", "origem-51"];
const pronto = nomes.every((n) => existsSync(join(fx, "pacote/DE", `${n}.xlsx`)) && existsSync(join(fx, "complemento", `${n}.xlsx`)));

async function gerar(pasta: string) {
  const ler = (p: string, n: string) => { const b = readFileSync(p); return lerFontes({ name: n, arrayBuffer: async () => Uint8Array.from(b).buffer } as File); };
  const todas = (await Promise.all(nomes.map((n) => ler(join(pasta, `${n}.xlsx`), `${n}.xlsx`)))).flat();
  const modelo = readFileSync(join(fx, "pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"));
  const layout = await lerLayoutArquivo({ name: "t.xlsx", arrayBuffer: async () => Uint8Array.from(modelo).buffer } as File);
  const destino = layout.find((a) => /ROA/i.test(a.aba))!;
  const dominios = [{ ...tabelaNatureza(lerPlanilhaDominio(new Uint8Array(readFileSync(join(fx, "natureza.csv"))), "natureza.csv"), "n"), id: "natureza", nome: "Natureza x NG/CA" }, { ...tabelaUnidade(lerPlanilhaDominio(new Uint8Array(readFileSync(join(fx, "unidade-medida.xlsb"))), "u.xlsb", "Planilha2"), "u"), id: "unidade", nome: "Unidade de Medida" }];
  const c = aplicarPerfil(NOME_PERFIL_ROA, PERFIL_ROA_PADRAO, reconhecer(PERFIL_ROA_PADRAO, todas, ["origem-51.xlsx"]), todas, destino, dominios);
  return { linhas: consolidar(todas, c.juncao, c.mapa, destino, { dominios }).linhas.map((l): Linha => ({ ...l, __frente: "Principal" })), mapa: c.mapa, todas, destino };
}

describe.skipIf(!pronto)("ROA: complementar aba aprovada", () => {
  it("preserva 2.786 IDs aprovados, numera as novas até 41.728, sem conflito real nem C8", async () => {
    const aprovado = await gerar(join(fx, "pacote/DE"));
    const novo = await gerar(join(fx, "complemento"));
    const gerados = camposGerados(novo.mapa);
    expect(gerados).toEqual(["IDE_RO_ANALITICO"]);
    const { linhas, resumo } = analisarComplemento(aprovado.linhas, novo.linhas, ["TXT_DOC", "__frente"], gerados);
    expect(resumo.conflitos).toBe(0);
    expect(resumo.chaveDuplicada).toEqual({ aprovada: 0, nova: 0, exemplos: [] });
    expect(resumo.preservadas).toBe(2786); expect(resumo.adicionadas).toBe(38942);
    expect(resumo.problemasSequencia).toEqual([]);
    expect(linhas).toHaveLength(41728);
    const porDoc = new Map(linhas!.map((l) => [l["TXT_DOC"], l]));
    for (const a of aprovado.linhas) expect(porDoc.get(a["TXT_DOC"])).toEqual(a);
    const ides = linhas!.map((l) => Number(l["IDE_RO_ANALITICO"]));
    expect(ides.slice(0, 2786)).toEqual(Array.from({ length: 2786 }, (_, i) => i + 1));
    expect(new Set(ides.slice(2786))).toEqual(new Set(Array.from({ length: 38942 }, (_, i) => i + 2787)));
    expect(porDoc.get("02026-00009-00020-0000000051-00001-00006")!["IDE_RO_ANALITICO"]).toBe(1);
    // VL_TOT divergente continua bloqueando.
    const alterado = novo.linhas.map((l) => l["TXT_DOC"] === "02026-00009-00020-0000000051-00001-00006" ? { ...l, VL_TOT: 3100.01 } : l);
    const bloqueio = analisarComplemento(aprovado.linhas, alterado, ["TXT_DOC", "__frente"], gerados);
    expect(bloqueio.linhas).toBeNull(); expect(bloqueio.resumo.porColuna).toEqual({ VL_TOT: 1 });
    // Aprovado com ajuste manual (100,5) e origem 0: decisão explícita aplica o 0.
    const doc0 = aprovado.linhas.find((l) => Number(l["VL_TOT"]) === 0)!;
    const aprovadoManual = aprovado.linhas.map((l) => l === doc0 ? { ...l, VL_TOT: 100.5 } : l);
    const chaveTxt = `${String(doc0["TXT_DOC"]).toUpperCase()} · PRINCIPAL`;
    const decidido = analisarComplemento(aprovadoManual, novo.linhas, ["TXT_DOC", "__frente"], gerados, [{ chave: chaveTxt, coluna: "VL_TOT", aprovado: 100.5, novo: 0, decisao: "usar_origem", motivo: "Valor aprovado sem lançamento correspondente na origem" }]);
    expect(decidido.resumo.conflitos).toBe(0); expect(decidido.resumo.decididos).toHaveLength(1);
    expect(decidido.linhas!.find((l) => l["TXT_DOC"] === doc0["TXT_DOC"])!["VL_TOT"]).toBe(0);
    expect(decidido.linhas!.map((l) => Number(l["IDE_RO_ANALITICO"]))).toEqual(linhas!.map((l) => Number(l["IDE_RO_ANALITICO"])));
    expect(aprovadoManual.find((l) => l["TXT_DOC"] === doc0["TXT_DOC"])!["VL_TOT"]).toBe(100.5);
    const crit = criticasRoa(linhas!, novo.destino.colunas.map((c) => c.codigo), {});
    expect(crit.achados.filter((a) => a.regra_codigo.includes("C8") || /C8|encerramento/i.test(a.comentario))).toEqual([]);
    expect(linhas!.some((l) => String(l["CD_SUBODI"]) === "926-399")).toBe(true);
  }, 240_000);
});
