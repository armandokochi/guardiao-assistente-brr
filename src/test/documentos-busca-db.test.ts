import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, chownSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'documentos-vector-'));
let bin = '', iniciado = false;
const D = '11111111-1111-4111-8111-111111111111', J = '22222222-2222-4222-8222-222222222222';
const E = '33333333-3333-4333-8333-333333333333', K = '44444444-4444-4444-8444-444444444444';
const V = `[1,${Array(3071).fill(0).join(',')}]`;
function run(cmd: string, args: string[]) { return execFileSync('runuser', ['-u', 'nobody', '--', join(bin, cmd), ...args], { encoding: 'utf8' }); }
function sql(q: string) { return execFileSync(join(bin, 'psql'), ['-X', '-h', dir, '-p', '55444', '-U', 'nobody', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-A', '-t', '-c', q], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim(); }
beforeAll(() => {
  // Real pgvector, not a simulated distance operator; cached Nix package also works in the full suite.
  bin = dirname(execFileSync('nix', ['shell', '--impure', '--expr', 'let pkgs = import <nixpkgs> {}; in pkgs.postgresql_18.withPackages (p: [ p.pgvector ])', '-c', 'which', 'initdb'], { encoding: 'utf8' }).trim());
  chmodSync(dir, 0o700); chownSync(dir, 65534, 65534);
  run('initdb', ['-D', join(dir, 'data'), '-A', 'trust', '--no-locale', '--encoding=UTF8']);
  run('pg_ctl', ['-D', join(dir, 'data'), '-l', join(dir, 'pg.log'), '-o', `-F -k ${dir} -h '' -p 55444`, '-w', 'start']); iniciado = true;
  sql('CREATE SCHEMA extensions; CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
  sql(readFileSync('drizzle/migrations/0000_documentos_contabeis.sql', 'utf8'));
  sql(readFileSync('drizzle/migrations/0034_documentos_indexacao_em_blocos.sql', 'utf8'));
  sql(readFileSync('drizzle/migrations/0035_documentos_publicacao_unicode.sql', 'utf8'));
  sql(readFileSync('drizzle/migrations/0036_documentos_aceite_oficial_atomico.sql', 'utf8'));
  sql(readFileSync('drizzle/migrations/0037_documentos_indice_aproximado.sql', 'utf8'));
  sql(readFileSync('drizzle/migrations/0038_documentos_publicacao_por_referencia.sql', 'utf8'));
  sql('GRANT USAGE ON SCHEMA extensions TO service_role;');
}, 60000);
afterAll(() => { if (iniciado) run('pg_ctl', ['-D', join(dir, 'data'), '-m', 'immediate', '-w', 'stop']); rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => {
  sql(`TRUNCATE documentos,documento_indexacoes CASCADE;
  INSERT INTO documentos(id,nome,tipo,indexacao_id) VALUES('${D}','Atual','Outro','${J}'),('${E}','Não selecionado','Outro','${K}');
  INSERT INTO documento_indexacoes(id,usuario_id,documento_id,substitui,meta,partes,caracteres,total,status,concluido) VALUES('${J}','u','${D}',false,'{}','["h"]',5,1,'concluido',1),('${K}','u','${E}',false,'{}','["h"]',5,1,'concluido',1);
  INSERT INTO documento_indexacao_trechos VALUES('${J}',0,'ativo','${V}'),('${K}',0,'não selecionado','${V}');`);
});
describe('busca publicada com pgvector real', () => {
  it('busca somente o documento selecionado, sem trechos antigos ou não publicados', () => {
    const antigo = '55555555-5555-4555-8555-555555555555';
    sql(`INSERT INTO documento_indexacoes(id,usuario_id,documento_id,substitui,meta,partes,caracteres,total) VALUES('${antigo}','u','${D}',true,'{}','["h"]',5,1); INSERT INTO documento_indexacao_trechos VALUES('${antigo}',0,'rascunho/arquivo','${V}'); INSERT INTO documento_trechos(documento_id,ordem,conteudo,embedding) VALUES('${D}',0,'legado obsoleto','${V}');`);
    expect(sql(`SELECT conteudo FROM buscar_trechos('${V}',ARRAY['${D}'::uuid],60)`)).toBe('ativo');
    expect(sql(`SET ROLE service_role; SELECT conteudo FROM buscar_trechos('${V}',ARRAY['${D}'::uuid],60)`)).toBe('SET\nativo');
    expect(sql(`SELECT conteudo FROM amostra_documento('${D}')`)).toBe('ativo');
    expect(sql(`SELECT count(*) FROM buscar_trechos('${V}','{}'::uuid[],60)`)).toBe('0');
  });
  it('mistura documentos antigos e novos, com similaridade original', () => {
    sql(`UPDATE documentos SET indexacao_id=NULL WHERE id='${E}'; INSERT INTO documento_trechos(documento_id,ordem,conteudo,embedding) VALUES('${E}',0,'legado válido','${V}');`);
    expect(sql(`SELECT string_agg(conteudo,',' ORDER BY conteudo) FROM buscar_trechos('${V}',ARRAY['${D}'::uuid,'${E}'::uuid],60)`)).toBe('ativo,legado válido');
    expect(sql(`SELECT min(similaridade) FROM buscar_trechos('${V}',ARRAY['${D}'::uuid,'${E}'::uuid],60)`)).toBe('1');
  });
  it('usa índice HNSW e respeita limite, preservando vetores de 3072 dimensões', () => {
    sql(`INSERT INTO documento_indexacao_trechos SELECT '${J}',n,'trecho '||n,'${V}'::extensions.vector FROM generate_series(1,200) n; ANALYZE documento_indexacao_trechos;`);
    expect(sql(`SELECT count(*) FROM buscar_trechos('${V}',ARRAY['${D}'::uuid],8)`)).toBe('8');
    expect(sql(`SELECT count(*) FROM buscar_trechos('${V}',ARRAY['${D}'::uuid],999)`)).toBe('60');
    const plano = sql(`SET enable_seqscan=off; SET enable_bitmapscan=off; SET enable_sort=off; EXPLAIN SELECT ordem FROM documento_indexacao_trechos WHERE indexacao_id='${J}' ORDER BY embedding::extensions.halfvec(3072) OPERATOR(extensions.<=>) '${V}'::extensions.halfvec(3072) LIMIT 120`);
    expect(plano).toContain('documento_indexacao_busca_idx');
    expect(sql('SELECT min(extensions.vector_dims(embedding)) FROM documento_indexacao_trechos')).toBe('3072');
    expect(sql("SELECT has_function_privilege('authenticated','buscar_trechos(extensions.vector,uuid[],integer)','EXECUTE')")).toBe('f');
  });
});