import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, chownSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Banco PostgreSQL isolado (socket próprio); nunca toca o Cloud.
const dir = mkdtempSync(join(tmpdir(), "conclusao-pg-"));
let iniciado = false;
function run(...args: string[]) { return execFileSync("runuser", ["-u", "nobody", "--", realpathSync(`/usr/bin/${args[0]}`), ...args.slice(1)], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }); }
function sql(q: string) { return execFileSync("psql", ["-X", "-h", dir, "-p", "55437", "-U", "nobody", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-c", q], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim(); }
const P = "11111111-1111-4111-8111-111111111111";
beforeAll(() => {
  chmodSync(dir, 0o700); chownSync(dir, 65534, 65534);
  run("initdb", "-D", join(dir, "data"), "-A", "trust", "--no-locale", "--encoding=UTF8");
  run("pg_ctl", "-D", join(dir, "data"), "-l", join(dir, "pg.log"), "-o", `-F -k ${dir} -h '' -p 55437`, "-w", "start"); iniciado = true;
  sql("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;");
  sql("CREATE TABLE public.entregas_aneel(id uuid PRIMARY KEY);");
  sql(readFileSync(join(process.cwd(), "drizzle/migrations/0029_conclusao_manual_entregas.sql"), "utf8").replaceAll("--> statement-breakpoint", ""));
  sql(`INSERT INTO public.entregas_aneel(id) VALUES('${P}');`);
}, 30000);
afterAll(() => { if (iniciado) run("pg_ctl", "-D", join(dir, "data"), "-m", "immediate", "-w", "stop"); rmSync(dir, { recursive: true, force: true }); });

const ins = (acao: string, motivo: string) => sql(`INSERT INTO public.entrega_conclusoes(entrega_id,acao,motivo,autor,autor_user_id,percentual_medido,pendencias) VALUES('${P}','${acao}','${motivo}','Luis','u1',94.42,'{"faltam":["ROA"]}');`);
describe("Registro de conclusão manual (somente inclusão)", () => {
  it("guarda concluir e reabrir com o progresso medido", () => {
    ins("concluir", "ROA enviado em separado"); ins("reabrir", "Chegou a extração do ROA");
    expect(sql("SELECT string_agg(acao||':'||percentual_medido, ',' ORDER BY created_at, acao) FROM public.entrega_conclusoes;")).toBe("concluir:94.42,reabrir:94.42");
  });
  it("recusa alteração, apagamento e motivo curto", () => {
    expect(() => sql("UPDATE public.entrega_conclusoes SET motivo='alterado depois';")).toThrow(/somente inclusão/);
    expect(() => sql("DELETE FROM public.entrega_conclusoes;")).toThrow(/somente inclusão/);
    expect(() => ins("concluir", "curto")).toThrow();
    expect(sql("SELECT count(*) FROM public.entrega_conclusoes;")).toBe("2");
  });
});
