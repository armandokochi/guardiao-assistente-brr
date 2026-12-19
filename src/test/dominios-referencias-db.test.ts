import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, chownSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "dominio-reference-db-"));
let bin = "", iniciado = false;
const id = "11111111-1111-4111-8111-111111111111";
const ref = JSON.stringify({ modelo: "materiais", prefixo: "dominios-partes/u/22222222-2222-4222-8222-222222222222", total: 102739, partes: [{ hash: "a".repeat(64), linhas: 2000 }] });
function run(cmd: string, args: string[]) { return execFileSync("runuser", ["-u", "nobody", "--", join(bin, cmd), ...args], { encoding: "utf8" }); }
function sql(q: string) { return execFileSync(join(bin, "psql"), ["-X", "-h", dir, "-p", "55471", "-U", "nobody", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-c", q], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim(); }
const salvar = (versao: number) => `SELECT salvar_tabela_dominio_referencia('${id}',${versao},'Materiais','','{REGISTRO_MATERIAL}','{COD_ITEM}','${ref}','Equipe','Nova base revisada')`;
beforeAll(() => {
  bin = dirname(execFileSync("nix", ["shell", "nixpkgs#postgresql_18", "-c", "which", "initdb"], { encoding: "utf8" }).trim());
  chmodSync(dir, 0o700); chownSync(dir, 65534, 65534);
  run("initdb", ["-D", join(dir, "data"), "-A", "trust", "--no-locale", "--encoding=UTF8"]);
  run("pg_ctl", ["-D", join(dir, "data"), "-l", join(dir, "pg.log"), "-o", `-F -k ${dir} -h '' -p 55471`, "-w", "start"]); iniciado = true;
  sql("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;");
  for (const file of ["0016_tabelas_dominio.sql", "0017_tabelas_dominio_chaves_resultados.sql", "0039_dominios_referencias_privadas.sql"]) sql(readFileSync(`drizzle/migrations/${file}`, "utf8"));
}, 60000);
afterAll(() => { if (iniciado) run("pg_ctl", ["-D", join(dir, "data"), "-m", "immediate", "-w", "stop"]); rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => {
  sql(`ALTER TABLE tabelas_dominio_versoes DROP CONSTRAINT IF EXISTS teste_bloqueio; TRUNCATE tabelas_dominio CASCADE; INSERT INTO tabelas_dominio(id,nome,colunas,linhas) VALUES('${id}','Materiais','{CHAVE,RESULTADO}','[{"valores":{"CHAVE":"001","RESULTADO":"Antigo"},"status":"validado"}]'); INSERT INTO tabelas_dominio_versoes(tabela_id,versao,colunas,linhas) SELECT id,versao,colunas,linhas FROM tabelas_dominio;`);
});
describe("referências privadas e histórico atômico", () => {
  it("preserva tabela e versão legadas, troca referência sem copiar os 102.739 registros", () => {
    expect(sql(salvar(1))).toBe(id);
    expect(sql("SELECT versao || ':' || jsonb_array_length(linhas) || ':' || (referencia_partes->>'total') FROM tabelas_dominio")).toBe("2:0:102739");
    expect(sql("SELECT linhas->0->'valores'->>'RESULTADO' FROM tabelas_dominio_versoes WHERE versao=1")).toBe("Antigo");
    expect(sql("SELECT referencia_partes->>'total' FROM tabelas_dominio_versoes WHERE versao=2")).toBe("102739");
  });
  it("rejeita versão concorrente e desfaz alteração quando o histórico falha", () => {
    sql(salvar(1));
    expect(() => sql(salvar(1))).toThrow();
    expect(sql("SELECT versao FROM tabelas_dominio")).toBe("2");
    sql("ALTER TABLE tabelas_dominio_versoes ADD CONSTRAINT teste_bloqueio CHECK(versao < 3)");
    expect(() => sql(salvar(2))).toThrow();
    expect(sql("SELECT versao FROM tabelas_dominio")).toBe("2");
    expect(sql("SELECT count(*) FROM tabelas_dominio_versoes")).toBe("2");
  });
  it("mantém operação restrita ao serviço, sem liberar dados para visitantes", () => {
    const fn = "salvar_tabela_dominio_referencia(uuid,integer,text,text,text[],text[],jsonb,text,text)";
    expect(sql(`SELECT has_function_privilege('authenticated','${fn}','EXECUTE'),has_function_privilege('anon','${fn}','EXECUTE'),has_function_privilege('service_role','${fn}','EXECUTE')`)).toBe("f|f|t");
    expect(sql("SELECT relrowsecurity FROM pg_class WHERE oid='public.tabelas_dominio'::regclass")).toBe("t");
  });
});