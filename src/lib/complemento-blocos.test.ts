import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { analisarComplemento, mensagemBloqueioComplemento, type DecisaoComplemento } from "./formatacao";
import { cabeNoNavegador, composicaoBlocos, conferirEmBlocos, conferirParteReescrita, impressaoDigital, somarCobertura, type LinhaBloco } from "./complemento-blocos";
import { medirCobertura } from "./entregas";
import type { AbaLayout } from "./layout-aneel";

const G = ["IDE_RO_ANALITICO"]; const CH = ["TXT_DOC"]; const F = "PRINCIPAL";
const linha = (i: number, extra: Partial<LinhaBloco> = {}): LinhaBloco => ({ IDE_RO_ANALITICO: i, TXT_DOC: `DOC-${i}`, VL_TOT: i * 1.5, CD_NG: "62", OBS: i % 7 ? `o${i}` : null, __frente: F, ...extra });
const aprovadas = (n: number) => Array.from({ length: n }, (_, i) => linha(i + 1));
const emPartes = (ls: LinhaBloco[], por: number) => { const p: LinhaBloco[][] = []; for (let i = 0; i < ls.length; i += por) p.push(ls.slice(i, i + por)); return p; };
const semIde = ({ IDE_RO_ANALITICO: _i, __frente: _f, ...r }: LinhaBloco) => r;
async function blocos(partes: LinhaBloco[][], novas: LinhaBloco[], decisoes: DecisaoComplemento[] = []) {
  const lidas: number[] = [];
  const r = await conferirEmBlocos({ totalPartes: partes.length, lerParte: async (i) => { lidas.push(i); return structuredClone(partes[i]!); }, novas, chaves: CH, gerados: G, decisoes, frente: F, frentePadrao: F });
  return { r, lidas };
}

describe("Complemento em blocos", () => {
  it("impressão digital de 128 bits ignora o IDE_RO_ANALITICO e muda com qualquer outra coluna", () => {
    const fp = impressaoDigital(linha(5), new Set(G));
    expect(fp).toMatch(/^[0-9a-f]{32}$/);
    expect(impressaoDigital(linha(5, { IDE_RO_ANALITICO: 999 }), new Set(G))).toBe(fp);
    expect(impressaoDigital(linha(5, { VL_TOT: 0 }), new Set(G))).not.toBe(fp);
  });

  it("dá o mesmo resultado da conferência completa: IDs aprovados preservados, novas do maior + 1, vazio preenchido", async () => {
    const ap = aprovadas(2_500);
    const novas = [...ap.slice(0, 2_000).map(semIde), ...Array.from({ length: 700 }, (_, i) => semIde(linha(10_000 + i)))];
    novas[13] = { ...novas[13]!, OBS: "preenchido" }; // linha 14 tinha OBS vazio (14 % 7 = 0)
    const { r, lidas } = await blocos(emPartes(ap, 1_000), novas);
    const completo = analisarComplemento(ap, novas.map((l) => ({ ...l, __frente: F })), [...CH, "__frente"], G);
    expect(mensagemBloqueioComplemento(r.resumo)).toBe("");
    expect(r.resumo.preservadas).toBe(completo.resumo.preservadas);
    expect(r.resumo.adicionadas).toBe(700);
    expect(r.resumo.sequencia).toEqual(completo.resumo.sequencia);
    expect(r.resumo.sequencia[0]).toMatchObject({ inicioNovas: 2_501, fim: 3_200 });
    // Só a parte 0 foi reaberta (a linha 14 mudou); as outras ficam reaproveitadas.
    expect(lidas).toEqual([0, 1, 2, 0]);
    const { composicao, blocos: env } = composicaoBlocos(3, r, 500);
    expect(composicao.map((c) => c.tipo)).toEqual(["reescrita", "reaproveitada", "reaproveitada", "nova", "nova"]);
    const final = [...env[0]!(), ...emPartes(ap, 1_000)[1]!, ...emPartes(ap, 1_000)[2]!, ...env.slice(1).flatMap((b) => b())];
    expect(final.map((l) => ({ ...l, __frente: F }))).toEqual(completo.linhas!.map((l) => ({ ...l, __frente: F })));
    expect(final.map((l) => l["IDE_RO_ANALITICO"])).toEqual(Array.from({ length: 3_200 }, (_, i) => i + 1));
  });

  it("conflito real em VL_TOT bloqueia; com decisão explícita passa e o servidor confere a parte reescrita", async () => {
    const ap = aprovadas(300); const partes = emPartes(ap, 100);
    const novas = ap.map(semIde); novas[150] = { ...novas[150]!, VL_TOT: 0 };
    const sem = await blocos(partes, novas);
    expect(sem.r.novas).toBeNull();
    expect(sem.r.resumo.conflitos).toBe(1);
    expect(sem.r.resumo.pendentes[0]).toMatchObject({ coluna: "VL_TOT", aprovado: 226.5, novo: 0, chave: "DOC-151 · PRINCIPAL" });
    expect(mensagemBloqueioComplemento(sem.r.resumo)).toContain("Conflito em 1");
    const d: DecisaoComplemento = { ...sem.r.resumo.pendentes[0]!, decisao: "usar_origem", motivo: "Valor da origem" };
    const com = await blocos(partes, novas, [d]);
    expect(mensagemBloqueioComplemento(com.r.resumo)).toBe("");
    const re = com.r.reescritas.get(1)!;
    expect(re[50]!["VL_TOT"]).toBe(0);
    expect(partes[1]![50]!["VL_TOT"]).toBe(226.5); // parte aprovada intacta
    expect(conferirParteReescrita(partes[1]!, re, CH, F, F, G, [d])).toEqual({ erro: null, decididos: [expect.objectContaining({ coluna: "VL_TOT", novo: 0 })] });
    expect(conferirParteReescrita(partes[1]!, re, CH, F, F, G, []).erro).toContain("sem decisão explícita");
    const ideMudado = re.map((l, i) => (i === 3 ? { ...l, IDE_RO_ANALITICO: 9 } : l));
    expect(conferirParteReescrita(partes[1]!, ideMudado, CH, F, F, G, [d]).erro).toContain("IDE_RO_ANALITICO");
  });

  it("1º grupo sem aprovado anterior numera 1..N em blocos, sem copiar as linhas da extração", async () => {
    const novas = Array.from({ length: 1_200 }, (_, i) => semIde(linha(i + 1)));
    const { r } = await blocos([], novas);
    expect(mensagemBloqueioComplemento(r.resumo)).toBe("");
    expect(r.novas![0]).toBe(novas[0]); // referência, não cópia
    const { composicao, blocos: b } = composicaoBlocos(0, r, 500);
    expect(composicao).toEqual([{ tipo: "nova" }, { tipo: "nova" }, { tipo: "nova" }]);
    expect(b.flatMap((f) => f()).map((l) => l["IDE_RO_ANALITICO"])).toEqual(Array.from({ length: 1_200 }, (_, i) => i + 1));
    expect(novas[0]!["IDE_RO_ANALITICO"]).toBeUndefined(); // extração intocada
  });

  it("avisa antes de iniciar um grupo que não cabe na memória do navegador", () => {
    expect(cabeNoNavegador(950_000, 2_850_000, 4 * 1024 ** 3).cabe).toBe(true);
    expect(cabeNoNavegador(1_500_000, 2_850_000, 2 * 1024 ** 3).cabe).toBe(false);
    expect(cabeNoNavegador(1_500_000, 0, null).cabe).toBe(true);
  });

  it("chave repetida na extração nova bloqueia", async () => {
    const ap = aprovadas(10);
    const { r } = await blocos([ap], [semIde(linha(20)), semIde(linha(20))]);
    expect(r.novas).toBeNull();
    expect(mensagemBloqueioComplemento(r.resumo)).toContain("duplicada");
  });

  it("acima de 500 conflitos bloqueia informando o total", async () => {
    const ap = aprovadas(700);
    const { r } = await blocos(emPartes(ap, 200), ap.map((l) => ({ ...semIde(l), VL_TOT: -1 })));
    expect(r.resumo.conflitos).toBe(700);
    expect(mensagemBloqueioComplemento(r.resumo)).toContain("700 conflitos reais");
  });

  it("cobertura por soma de blocos é igual à medida sobre todas as linhas", () => {
    const layout = { aba: "ROA", colunas: ["IDE_RO_ANALITICO", "TXT_DOC", "VL_TOT", "OBS"].map((codigo) => ({ codigo, nome: codigo })) } as unknown as AbaLayout;
    const ls = aprovadas(900);
    const tudo = medirCobertura(layout, ls, ["Principal"], {}, []);
    const partes = emPartes(ls, 250);
    let soma = medirCobertura(layout, [], ["Principal"], {}, []);
    for (const p of partes) soma = somarCobertura(soma, medirCobertura(layout, p, ["Principal"], {}, []));
    expect({ ...soma, frentesPresentes: tudo.frentesPresentes }).toEqual(tudo);
    const menos = somarCobertura(soma, medirCobertura(layout, partes[0]!, ["Principal"], {}, []), -1);
    expect(menos.linhas).toBe(650);
  });

  it("nenhum código remove partes de processamentos salvos (partes reaproveitadas continuam válidas)", () => {
    const arquivos: string[] = [];
    const andar = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) andar(p); else if (/\.tsx?$/.test(n) && !/\.test\./.test(n)) arquivos.push(p); } };
    andar("src");
    const remocoes = arquivos.flatMap((f) => readFileSync(f, "utf8").split("\n").filter((l) => /storage[\s\S]*\.remove\(/.test(l)).map((l) => `${f}: ${l.trim()}`));
    expect(remocoes.length).toBeGreaterThan(0);
    for (const r of remocoes) expect(r).toMatch(/envios\/|caminhos|'planilhas'\)\.remove\(\[path\]\)/);
    expect(remocoes.join("\n")).not.toContain("processamentos/");
  });
});
