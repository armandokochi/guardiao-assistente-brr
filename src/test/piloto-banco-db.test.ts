import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, chownSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Piloto da Opção B em PostgreSQL isolado (socket próprio); nunca toca o Lovable Cloud.
// PILOTO_LINHAS=1000000 mede o volume do piloto; por padrão roda com 20.000 linhas.
const N = Number(process.env["PILOTO_LINHAS"] ?? 20_000);
const dir = mkdtempSync(join(tmpdir(), "piloto-pg-"));
let iniciado = false;
function run(...args: string[]) { return execFileSync("runuser", ["-u", "nobody", "--", realpathSync(`/usr/bin/${args[0]}`), ...args.slice(1)], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }); }
function sql(q: string) { return execFileSync("psql", ["-X", "-h", dir, "-p", "55441", "-U", "nobody", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-c", q], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }).trim(); }
const L = "22222222-2222-4222-8222-222222222222";
const medir = (rotulo: string, f: () => string) => { const t = Date.now(); const r = f(); console.log(`PILOTO ${rotulo}: ${((Date.now() - t) / 1000).toFixed(1)} s`); return r; };
// Gera linhas com 31 colunas (sem IDE), chave única e impressão de 128 bits.
const gerar = (tabela: string, de: number, ate: number, extra = "") => `INSERT INTO ${tabela} (lote_id, chave, impressao, vl_tot, linha${extra ? "" : ""})
  SELECT '${L}', 'K' || g, substring(sha256(convert_to('L' || g, 'UTF8')) from 1 for 16), (g % 1000) / 10.0,
    (SELECT jsonb_object_agg('C' || c, CASE WHEN c = 1 THEN to_jsonb((g % 1000) / 10.0) ELSE to_jsonb('V' || ((g * 7 + c) % 9973)) END) FROM generate_series(1, 31) c)
  FROM generate_series(${de}, ${ate}) g`;
beforeAll(() => {
  chmodSync(dir, 0o700); chownSync(dir, 65534, 65534);
  run("initdb", "-D", join(dir, "data"), "-A", "trust", "--no-locale", "--encoding=UTF8");
  run("pg_ctl", "-D", join(dir, "data"), "-l", join(dir, "pg.log"), "-o", `-F -k ${dir} -h '' -p 55441`, "-w", "start"); iniciado = true;
  sql(readFileSync(join(process.cwd(), "supabase/piloto/lote_banco.sql"), "utf8"));
}, 60000);
afterAll(() => { if (iniciado) run("pg_ctl", "-D", join(dir, "data"), "-m", "immediate", "-w", "stop"); rmSync(dir, { recursive: true, force: true }); });

describe(`Piloto Opção B no banco (${N} linhas)`, () => {
  it("modo por entrega começa no fluxo atual (navegador)", () => {
    sql(`INSERT INTO piloto_entregas_modo(entrega_id) VALUES('${L}');`);
    expect(sql(`SELECT modo FROM piloto_entregas_modo WHERE entrega_id='${L}';`)).toBe("navegador");
  });
  it("aprova o grupo 1, complementa o grupo 2 e confere IDE contínuo, contagem e soma", () => {
    const meio = Math.floor(N / 2);
    medir(`carga grupo 1 (${meio})`, () => sql(gerar("piloto_novas", 1, meio)));
    expect(JSON.parse(medir("aprovar grupo 1", () => sql(`SELECT piloto_complementar('${L}');`)))).toMatchObject({ inseridas: meio, primeiro: 1 });
    // Grupo 2 repete 1.000 chaves já aprovadas, idênticas (mantidas) e traz as novas.
    medir(`carga grupo 2 (${N - meio + 1000})`, () => sql(gerar("piloto_novas", meio - 999, N)));
    expect(JSON.parse(medir("complementar grupo 2", () => sql(`SELECT piloto_complementar('${L}');`)))).toMatchObject({ inseridas: N - meio, conflitos: 0, primeiro: meio + 1, ultimo: N });
    const c = JSON.parse(medir("conferir antes do download", () => sql(`SELECT piloto_conferir('${L}');`)));
    const soma = Array.from({ length: N }, (_, i) => ((i + 1) % 1000) / 10).reduce((a, b) => a + b, 0);
    expect(c).toMatchObject({ linhas: N, min: 1, max: N, continuo: true });
    expect(Math.abs(Number(c.vl_tot) - soma)).toBeLessThan(0.01);
    medir("ler 1 arquivo de 500.000 linhas por IDE", () => sql(`SELECT count(*), sum(length(linha::text)) FROM piloto_linhas WHERE lote_id='${L}' AND aprovada AND ide BETWEEN 1 AND 500000;`));
    console.log(`PILOTO espaço: linhas ${sql("SELECT pg_size_pretty(pg_total_relation_size('piloto_linhas'));")}, banco ${sql("SELECT pg_size_pretty(pg_database_size('postgres'));")}`);
  }, 3_000_000);
  it("conflito real sem decisão bloqueia, com decisão segue, chave repetida bloqueia e aprovadas não mudam", () => {
    sql(`INSERT INTO piloto_novas SELECT '${L}', 'K1', '\\x00'::bytea, 0, '{}'::jsonb;`);
    expect(JSON.parse(sql(`SELECT piloto_complementar('${L}');`))).toMatchObject({ bloqueado: "conflitos sem decisão", pendentes: 1 });
    expect(JSON.parse(sql(`SELECT piloto_complementar('${L}', ARRAY['K1']);`))).toMatchObject({ inseridas: 0, conflitos: 1 });
    sql(`INSERT INTO piloto_novas SELECT '${L}', 'NOVA', '\\x01'::bytea, 0, '{}'::jsonb FROM generate_series(1,2);`);
    expect(JSON.parse(sql(`SELECT piloto_complementar('${L}');`))).toMatchObject({ bloqueado: "chave repetida" });
    sql(`DELETE FROM piloto_novas;`);
    sql(`INSERT INTO piloto_novas SELECT '${L}', 'K' || g, '\\x02'::bytea, 0, '{}'::jsonb FROM generate_series(1, 501) g;`);
    expect(JSON.parse(sql(`SELECT piloto_complementar('${L}');`))).toMatchObject({ bloqueado: "conflitos acima de 500", conflitos: 501 });
    expect(() => sql(`UPDATE piloto_linhas SET vl_tot = 0 WHERE ide = 1;`)).toThrow(/não pode ser alterada/);
    expect(() => sql(`DELETE FROM piloto_linhas WHERE ide = 1;`)).toThrow(/não pode ser removida/);
  }, 600_000);
});
