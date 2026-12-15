import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, chownSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Banco PostgreSQL isolado (socket próprio); nunca toca o Cloud.
const dir = mkdtempSync(join(tmpdir(), "exclusao-pg-"));
let iniciado = false;
function run(...args: string[]) { return execFileSync("runuser", ["-u", "nobody", "--", realpathSync(`/usr/bin/${args[0]}`), ...args.slice(1)], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }); }
function sql(q: string) { return execFileSync("psql", ["-X", "-h", dir, "-p", "55436", "-U", "nobody", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-c", q], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim(); }
const P = "11111111-1111-4111-8111-111111111111";
beforeAll(() => {
  chmodSync(dir, 0o700); chownSync(dir, 65534, 65534);
  run("initdb", "-D", join(dir, "data"), "-A", "trust", "--no-locale", "--encoding=UTF8");
  run("pg_ctl", "-D", join(dir, "data"), "-l", join(dir, "pg.log"), "-o", `-F -k ${dir} -h '' -p 55436`, "-w", "start"); iniciado = true;
  sql("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;");
  sql("CREATE TABLE public.processamentos_aneel(id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), processamento_anterior_id uuid); CREATE TABLE public.complemento_decisoes(id serial PRIMARY KEY, processamento_id uuid REFERENCES public.processamentos_aneel(id), motivo text);");
  sql(readFileSync(join(process.cwd(), "drizzle/migrations/0028_exclusao_logica_processamentos.sql"), "utf8").replaceAll("--> statement-breakpoint", ""));
  sql(`INSERT INTO public.processamentos_aneel(id) VALUES('${P}'); INSERT INTO public.complemento_decisoes(processamento_id,motivo) VALUES('${P}','Usar valor da origem');`);
}, 30000);
afterAll(() => { if (iniciado) run("pg_ctl", "-D", join(dir, "data"), "-m", "immediate", "-w", "stop"); rmSync(dir, { recursive: true, force: true }); });

describe("Preservação do histórico na exclusão lógica", () => {
  it("excluir e restaurar mantêm o registro, as decisões e toda a auditoria", () => {
    sql(`INSERT INTO public.processamentos_exclusoes(processamento_id,acao,motivo,autor,autor_user_id) VALUES('${P}','excluir','Duplicado por engano','Luis','u1');`);
    sql(`UPDATE public.processamentos_aneel SET excluido_em=now(), excluido_por='Luis', excluido_motivo='Duplicado por engano' WHERE id='${P}';`);
    sql(`INSERT INTO public.processamentos_exclusoes(processamento_id,acao,motivo,autor,autor_user_id) VALUES('${P}','restaurar','Exclusão indevida revertida','Luis','u1');`);
    sql(`UPDATE public.processamentos_aneel SET excluido_em=NULL WHERE id='${P}';`);
    expect(sql(`SELECT count(*) FROM public.processamentos_aneel WHERE id='${P}';`)).toBe("1");
    expect(sql("SELECT count(*) FROM public.complemento_decisoes;")).toBe("1");
    expect(sql("SELECT string_agg(acao, ',' ORDER BY created_at, acao) FROM public.processamentos_exclusoes;")).toBe("excluir,restaurar");
  });
  it("a auditoria recusa alteração, apagamento e motivo curto", () => {
    expect(() => sql("UPDATE public.processamentos_exclusoes SET motivo='alterado depois';")).toThrow(/somente inclusão/);
    expect(() => sql("DELETE FROM public.processamentos_exclusoes;")).toThrow(/somente inclusão/);
    expect(() => sql(`INSERT INTO public.processamentos_exclusoes(processamento_id,acao,motivo,autor,autor_user_id) VALUES('${P}','excluir','curto','L','u');`)).toThrow();
    expect(sql("SELECT count(*) FROM public.processamentos_exclusoes;")).toBe("2");
  });
});
