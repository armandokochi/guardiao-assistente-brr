import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, chownSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import snapshots from "./fixtures/conformidade-roa-tipos-saida-casos.json";
import relatorio from "./fixtures/conformidade-roa-relatorio-tipos-saida.json";
import { acrescentarPoliticaSemValor } from "@/lib/sem-valor-roa";

// Every SQL command targets this isolated socket/database, never Cloud or inherited PG settings.
const dir = mkdtempSync(join(tmpdir(), "perfis-pg-"));
const id = "8dd00195-9df8-4790-9d5d-ea14f0bdfb18";
let iniciado = false;
function run(...args: string[]) { return execFileSync("runuser", ["-u", "nobody", "--", realpathSync(`/usr/bin/${args[0]}`), ...args.slice(1)], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }); }
function sql(query: string) { return execFileSync("psql", ["-X", "-h", dir, "-p", "55434", "-U", "nobody", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-c", query], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim(); }
const literal = (v: unknown) => `'${JSON.stringify(v).replaceAll("'", "''")}'::jsonb`;
const campos = relatorio.celulas.filter(c => c.versao === "v4 não ativa").map(c => [c.campo, c.esperado, c.preenchidas, c.corretas, c.vazias, c.divergentes, c.espacos]);
function ativar(esperada = 2, confirmado = true) { return sql(`SELECT public.ativar_versao_perfil_registrada('${id}',${esperada},4,${confirmado},'Luis simulado','Ativação confirmada em teste isolado');`); }
function evento() { return sql("SELECT id FROM public.perfis_configuracao_ativacoes ORDER BY ordem DESC LIMIT 1;"); }
function retornar(ev = evento(), esperada = 4) { return sql(`SELECT public.retornar_versao_perfil_registrada('${id}',${esperada},'${ev}',true,'Luis simulado','Retorno confirmado em teste isolado');`); }
function vigente() { return Number(sql(`SELECT versao FROM public.perfis_configuracao WHERE id='${id}';`)); }
function hashes() { return sql("SELECT string_agg(versao::text||md5(definicao::text)||coalesce(md5(validacao::text),''),',' ORDER BY versao) FROM public.perfis_configuracao_versoes;"); }
function conferir(c: unknown = campos) { return sql(`SELECT public.conferir_auditoria_tipos_v4(jsonb_build_object('celulasV4',${literal(c)}));`); }
beforeAll(() => {
  chmodSync(dir, 0o700); chownSync(dir, 65534, 65534);
  run("initdb", "-D", join(dir, "data"), "-A", "trust", "--no-locale", "--encoding=UTF8");
  run("pg_ctl", "-D", join(dir, "data"), "-l", join(dir, "postgres.log"), "-o", `-F -k ${dir} -h '' -p 55434`, "-w", "start"); iniciado = true;
  sql("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;");
  for (const name of ["0020_perfis_configuracao", "0021_perfil_t10_rascunho_ativacao", "0022_perfil_t10_confirmacao_validada", "0023_historico_ativacao_retorno_perfis", "0024_corrigir_conferencia_auditoria_v4", "0031_politica_sem_valor_roa_v5"]) sql(readFileSync(join(process.cwd(), "drizzle/migrations", `${name}.sql`), "utf8"));
}, 20000);
afterAll(() => { if (iniciado) run("pg_ctl", "-D", join(dir, "data"), "-m", "immediate", "-w", "stop"); rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => {
  sql("TRUNCATE public.perfis_configuracao_ativacoes,public.perfis_configuracao_versoes,public.perfis_configuracao;");
  const v2 = snapshots.versoes.find(v => v.versao === 2)!;
  const v3 = snapshots.versoes.find(v => v.versao === 3)!;
  const v4 = structuredClone(v3.definicao);
  v4.campos.forEach(c => { if (c.codigo === "NR_TUC" || c.codigo === "COD_ITEM") Object.assign(c, { tipoSaida: "texto" }); });
  sql(`INSERT INTO public.perfis_configuracao(id,nome,aba,versao,definicao) VALUES('${id}','ROA · padrão','ROA',2,${literal(v2.definicao)});`);
  for (const v of snapshots.versoes) sql(`INSERT INTO public.perfis_configuracao_versoes(perfil_id,versao,definicao,estado,origem_versao) VALUES('${id}',${v.versao},${literal(v.definicao)},'${v.estado}',${v.origemVersao ?? "NULL"});`);
  sql(`INSERT INTO public.perfis_configuracao_versoes(perfil_id,versao,definicao,estado,origem_versao) VALUES('${id}',4,${literal(v4)},'rascunho_tipos',3);`);
  sql(`UPDATE public.perfis_configuracao_versoes SET validacao=jsonb_build_object('tipo','tipos_saida','suiteVerde',true,'destinoHash',md5(definicao::text),'origemHash',(SELECT md5(definicao::text) FROM public.perfis_configuracao_versoes WHERE versao=3),'origemVersao',3,'gabaritos','[{"versao":4,"antes":100,"relido":100,"linhas":2786}]'::jsonb,'celulasV4',${literal(campos)}) WHERE versao=4;`);
  sql(`UPDATE public.perfis_configuracao_versoes SET validacao='{"suiteVerde":true,"gabaritos":[{"percentual":100,"relido":100},{"percentual":100,"relido":100}]}'::jsonb WHERE versao=2;`);
});
describe("Procedimentos reais em PostgreSQL isolado — nenhuma chamada ao Cloud", () => {
  it("ativa v4 e retorna à v2 registrada, nunca à origem v3; preserva hashes", () => { const h = hashes(); expect(ativar()).toBe("t"); expect(vigente()).toBe(4); expect(retornar()).toBe("t"); expect(vigente()).toBe(2); expect(hashes()).toBe(h); });
  it("completa o ciclo ativar → retornar → ativar com novos eventos", () => { ativar(); const antigo = evento(); retornar(); ativar(); expect(vigente()).toBe(4); expect(evento()).not.toBe(antigo); expect(sql("SELECT count(*) FROM public.perfis_configuracao_ativacoes;")).toBe("3"); expect(retornar(antigo)).toBe("f"); expect(retornar()).toBe("t"); });
  it("recusa ativação com vigente alterada e não grava evento", () => { sql("UPDATE public.perfis_configuracao SET versao=1;"); expect(ativar()).toBe("f"); expect(vigente()).toBe(1); expect(sql("SELECT count(*) FROM public.perfis_configuracao_ativacoes;")).toBe("0"); });
  it("recusa retorno se a vigente mudou desde a ativação", () => { ativar(); const ev = evento(); sql("UPDATE public.perfis_configuracao SET versao=3;"); expect(retornar(ev)).toBe("f"); expect(vigente()).toBe(3); expect(sql("SELECT count(*) FROM public.perfis_configuracao_ativacoes;")).toBe("1"); });
  it("exige confirmação explícita", () => { expect(() => ativar(2, false)).toThrow(); expect(vigente()).toBe(2); });
  it.each(["NULL", "jsonb_set(validacao,'{destinoHash}','\"errado\"')", "jsonb_set(validacao,'{origemHash}','\"errado\"')", "jsonb_set(validacao,'{gabaritos,0,antes}','99')", "jsonb_set(validacao,'{gabaritos,0,relido}','99')", "jsonb_set(validacao,'{suiteVerde}','false')"])("recusa evidência ausente/divergente: %s", expr => { sql(`UPDATE public.perfis_configuracao_versoes SET validacao=${expr} WHERE versao=4;`); expect(() => ativar()).toThrow(); expect(vigente()).toBe(2); expect(sql("SELECT count(*) FROM public.perfis_configuracao_ativacoes;")).toBe("0"); });
  it("confere todas as contagens da auditoria v4, independentemente da ordem", () => { expect(campos).toHaveLength(32); expect(conferir()).toBe("t"); expect(conferir([...campos].reverse())).toBe("t"); });
  it("recusa coluna faltando ou duplicada", () => { expect(conferir(campos.slice(1))).toBe("f"); const c = structuredClone(campos); c[0] = c[1]!; expect(conferir(c)).toBe("f"); });
  it.each([2, 3, 4, 5, 6])("recusa contagem divergente na posição %s", pos => { const c = structuredClone(campos); const cod = c.find(x => x[0] === "COD_ITEM")!; cod[pos] = Number(cod[pos]) + 1; expect(conferir(c)).toBe("f"); sql(`UPDATE public.perfis_configuracao_versoes SET validacao=jsonb_set(validacao,'{celulasV4}',${literal(c)}) WHERE versao=4;`); expect(() => ativar()).toThrow(); expect(vigente()).toBe(2); });
  it("recusa tipo errado, negativo, contagem textual e estrutura ausente", () => { const c = structuredClone(campos); c.find(x => x[0] === "NR_TUC")![1] = "numero"; expect(conferir(c)).toBe("f"); c[0]![2] = -1; expect(conferir(c)).toBe("f"); expect(conferir(null)).toBe("f"); expect(conferir({})).toBe("f"); const textual = structuredClone(campos); textual[0]![2] = "2786"; expect(conferir(textual)).toBe("f"); });
  it.each(["jsonb_set(validacao,'{celulasV4}',(validacao->'celulasV4')-0)", "jsonb_set(validacao,'{celulasV4,15,1}','\"numero\"')", "jsonb_set(validacao,'{celulasV4,4,2}','-1')"])("a ativação real recusa auditoria inválida: %s", expr => { sql(`UPDATE public.perfis_configuracao_versoes SET validacao=${expr} WHERE versao=4;`); expect(() => ativar()).toThrow(); expect(vigente()).toBe(2); expect(sql("SELECT count(*) FROM public.perfis_configuracao_ativacoes;")).toBe("0"); });
  it("registra autor, data, motivo, anterior, destino e hash coerente", () => { ativar(); const e = JSON.parse(sql("SELECT row_to_json(e) FROM public.perfis_configuracao_ativacoes e;")); expect(e).toMatchObject({ versao_ativada: 4, versao_anterior: 2, tipo: "ativacao", autor: "Luis simulado", motivo: "Ativação confirmada em teste isolado" }); expect(Number.isFinite(Date.parse(e.created_at))).toBe(true); expect(e.hash_definicao).toBe(sql("SELECT md5(definicao::text) FROM public.perfis_configuracao_versoes WHERE versao=4;")); });
  it("preserva fallback T10 sem registro e o ciclo v1→v2→v1", () => { expect(sql(`SELECT public.selecionar_versao_perfil_t10('${id}',2,1,true,'Luis simulado',true);`)).toBe("t"); expect(vigente()).toBe(1); expect(sql(`SELECT public.selecionar_versao_perfil_t10('${id}',1,2,true,'Luis simulado',false);`)).toBe("t"); expect(vigente()).toBe(2); expect(sql("SELECT count(*) FROM public.perfis_configuracao_ativacoes;")).toBe("0"); });
  it("falha na inserção do evento desfaz toda a operação", () => { sql("CREATE FUNCTION public.recusar_evento_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Falha simulada'; END $$; CREATE TRIGGER recusar_evento BEFORE INSERT ON public.perfis_configuracao_ativacoes FOR EACH ROW EXECUTE FUNCTION public.recusar_evento_teste();"); try { const h = hashes(); expect(() => ativar()).toThrow(); expect(vigente()).toBe(2); expect(hashes()).toBe(h); } finally { sql("DROP TRIGGER recusar_evento ON public.perfis_configuracao_ativacoes; DROP FUNCTION public.recusar_evento_teste();"); } });
});
function prepararV5() {
  ativar();
  const v4 = JSON.parse(sql("SELECT definicao FROM public.perfis_configuracao_versoes WHERE versao=4;"));
  const v5 = acrescentarPoliticaSemValor(v4);
  sql(`INSERT INTO public.perfis_configuracao_versoes(perfil_id,versao,definicao,estado,origem_versao) VALUES('${id}',5,${literal(v5)},'rascunho_sem_valor',4);`);
  sql(`UPDATE public.perfis_configuracao_versoes SET validacao=jsonb_build_object('tipo','sem_valor_roa','suiteVerde',true,'ausenciasVerificadas',25,'destinoHash',md5(definicao::text),'origemHash',(SELECT md5(definicao::text) FROM public.perfis_configuracao_versoes WHERE versao=4),'gabaritos','[{"versao":5,"antes":100,"relido":100,"linhas":2786}]'::jsonb,'celulasV4',${literal(campos)}) WHERE versao=5;`);
}
function ativarV5(esperada = 4, confirmado = true) { return sql(`SELECT public.ativar_politica_sem_valor_roa('${id}',${esperada},5,${confirmado},'Luis simulado','Política confirmada em teste isolado');`); }
describe("v5: ativação específica, preservação da v4 e retorno registrado", () => {
  it("ativa v5, retorna à v4 e reativa sem mudar definições/validações", () => {
    prepararV5(); const h = hashes(); expect(ativarV5()).toBe('t'); expect(vigente()).toBe(5);
    expect(sql("SELECT versao_anterior FROM public.perfis_configuracao_ativacoes ORDER BY ordem DESC LIMIT 1;")).toBe('4');
    expect(retornar(evento(), 5)).toBe('t'); expect(vigente()).toBe(4);
    expect(ativarV5()).toBe('t'); expect(vigente()).toBe(5); expect(hashes()).toBe(h);
  });
  it("recusa concorrência e confirmação ausente sem evento adicional", () => {
    prepararV5(); expect(ativarV5(2)).toBe('f'); expect(() => ativarV5(4, false)).toThrow(); expect(vigente()).toBe(4);
    expect(sql('SELECT count(*) FROM public.perfis_configuracao_ativacoes;')).toBe('1');
  });
  it.each(["jsonb_set(definicao,'{campos,1,semValorSaida}','\"Vazio\"')", "jsonb_set(definicao,'{campos,1,tipoSaida}','\"texto\"')", "jsonb_set(definicao,'{campos,22,semValorSaida}','\"N/A\"')"])('recusa política ou regra fora do escopo: %s', expr => {
    prepararV5(); sql(`UPDATE public.perfis_configuracao_versoes SET definicao=${expr} WHERE versao=5;`);
    expect(() => ativarV5()).toThrow(); expect(vigente()).toBe(4);
  });
  it.each(["jsonb_set(validacao,'{destinoHash}','\"errado\"')", "jsonb_set(validacao,'{origemHash}','\"errado\"')", "jsonb_set(validacao,'{ausenciasVerificadas}','24')", "jsonb_set(validacao,'{suiteVerde}','false')", "jsonb_set(validacao,'{gabaritos,0,relido}','99')", "jsonb_set(validacao,'{celulasV4,0,2}','999')"])('recusa evidência inválida: %s', expr => {
    prepararV5(); sql(`UPDATE public.perfis_configuracao_versoes SET validacao=${expr} WHERE versao=5;`);
    expect(() => ativarV5()).toThrow(); expect(vigente()).toBe(4);
  });
  it('recusa a execução direta de visitantes e usuários comuns', () => {
    prepararV5(); for (const papel of ['anon','authenticated']) expect(() => sql(`SET ROLE ${papel}; SELECT public.ativar_politica_sem_valor_roa('${id}',4,5,true,'Visitante','Sem autorização');`)).toThrow();
    expect(vigente()).toBe(4);
  });
});
