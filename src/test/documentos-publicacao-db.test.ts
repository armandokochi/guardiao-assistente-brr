import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, chownSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'documentos-pg-'));
let iniciado = false;
function run(...args: string[]) { return execFileSync('runuser', ['-u', 'nobody', '--', realpathSync(`/usr/bin/${args[0]}`), ...args.slice(1)], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }); }
function sql(q: string) { return execFileSync('psql', ['-X', '-h', dir, '-p', '55443', '-U', 'nobody', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-A', '-t', '-c', q], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim(); }
const D = '11111111-1111-4111-8111-111111111111', J = '22222222-2222-4222-8222-222222222222', L = '33333333-3333-4333-8333-333333333333';
beforeAll(() => {
  chmodSync(dir, 0o700); chownSync(dir, 65534, 65534);
  run('initdb', '-D', join(dir, 'data'), '-A', 'trust', '--no-locale', '--encoding=UTF8');
  run('pg_ctl', '-D', join(dir, 'data'), '-l', join(dir, 'pg.log'), '-o', `-F -k ${dir} -h '' -p 55443`, '-w', 'start'); iniciado = true;
  sql('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
  // pgvector is absent locally: only its storage type is adapted, not publication/lease/CAS SQL.
  const base = readFileSync('drizzle/migrations/0000_documentos_contabeis.sql', 'utf8').split('CREATE OR REPLACE FUNCTION public.buscar_trechos')[0]!.replace(/CREATE EXTENSION[^;]+;/, '').replace(/extensions.vector\(3072\)/g, 'real[]');
  sql(base);
  sql('ALTER TABLE public.documentos ADD COLUMN padroes_processos text[] DEFAULT ARRAY[\'assistente\'];');
  const migration = readFileSync('drizzle/migrations/0034_documentos_indexacao_em_blocos.sql', 'utf8').replace("(item->>'embedding')::extensions.vector(3072)", 'ARRAY[1.0]::real[]').replace(/extensions.vector\(3072\)/g, 'real[]');
  sql(migration); sql(readFileSync('drizzle/migrations/0035_documentos_publicacao_unicode.sql', 'utf8')); sql(readFileSync('drizzle/migrations/0036_documentos_aceite_oficial_atomico.sql', 'utf8'));
  const atual = readFileSync('drizzle/migrations/0038_documentos_publicacao_por_referencia.sql', 'utf8');
  sql(atual.split('CREATE OR REPLACE FUNCTION public.buscar_trechos')[0]!);
  sql(atual.slice(atual.indexOf('CREATE FUNCTION public.limpar_trechos_legados')));
}, 30000);
afterAll(() => { if (iniciado) run('pg_ctl', '-D', join(dir, 'data'), '-m', 'immediate', '-w', 'stop'); rmSync(dir, { recursive: true, force: true }); });
beforeEach(() => {
  sql('TRUNCATE documento_indexacao_trechos,documento_indexacoes,documentos CASCADE;');
  sql(`INSERT INTO documentos(id,nome,tipo,texto,caracteres,updated_at) VALUES('${D}','Anterior','Outro','antigo',6,'2026-01-01'); INSERT INTO documento_trechos(documento_id,ordem,conteudo,embedding) VALUES('${D}',0,'antigo',ARRAY[1]);`);
});
function job(substitui = true) { sql(`INSERT INTO documento_indexacoes(id,usuario_id,documento_id,substitui,esperada,meta,partes,caracteres,total) VALUES('${J}','u','${D}',${substitui},'2026-01-01','{"nome":"Materiais","tipo":"Outro"}','["hash"]',5,1);`); }
function pronto() { sql(`UPDATE documento_indexacoes SET concluido=1 WHERE id='${J}'; INSERT INTO documento_indexacao_trechos VALUES('${J}',0,'texto',ARRAY[1]);`); }
describe('publicação atômica em PostgreSQL isolado', () => {
  it('não altera documento ou índice quando falta um bloco', () => {
    job(); expect(() => sql(`SELECT publicar_documento_indexado('${J}','u','texto');`)).toThrow(/incompleta/);
    expect(sql(`SELECT texto FROM documentos WHERE id='${D}'`)).toBe('antigo');
    expect(sql('SELECT conteudo FROM documento_trechos')).toBe('antigo');
  });
  it('troca documento e trechos juntos, preserva padrões e arquiva a versão anterior', () => {
    job(); pronto(); sql(`SELECT publicar_documento_indexado('${J}','u','texto');`);
    expect(sql('SELECT texto FROM documentos')).toBe('texto'); expect(sql('SELECT conteudo FROM documento_trechos')).toBe('antigo');
    expect(sql('SELECT indexacao_id::text FROM documentos')).toBe(J);
    expect(sql('SELECT conteudo FROM documento_indexacao_trechos')).toBe('texto');
    expect(sql('SELECT texto FROM documento_versoes')).toBe('antigo'); expect(sql('SELECT padroes_processos::text FROM documentos')).toBe('{assistente}');
    sql(`SELECT publicar_documento_indexado('${J}','u','texto');`); expect(sql('SELECT count(*) FROM documento_versoes')).toBe('1');
  });
  it('recusa concorrência sem arquivar ou trocar nada', () => {
    job(); pronto(); sql(`UPDATE documentos SET updated_at='2026-02-01' WHERE id='${D}';`);
    expect(() => sql(`SELECT publicar_documento_indexado('${J}','u','texto');`)).toThrow(/outra pessoa/);
    expect(sql('SELECT texto FROM documentos')).toBe('antigo'); expect(sql('SELECT count(*) FROM documento_versoes')).toBe('0');
  });
  it('publica 572 blocos e 28.591 trechos sem copiar ou apagar os registros pagos', () => {
    job();
    sql(`UPDATE documento_indexacoes SET caracteres=51463289,total=572,concluido=572 WHERE id='${J}'; INSERT INTO documento_indexacao_trechos SELECT '${J}',n,'trecho '||n,ARRAY[1] FROM generate_series(0,28590) n;`);
    const registros = sql('SELECT md5(string_agg(ctid::text,\',\' ORDER BY ordem)) FROM documento_indexacao_trechos');
    sql(`SELECT publicar_documento_indexado('${J}','u','');`);
    expect(sql('SELECT indexacao_id::text FROM documentos')).toBe(J);
    expect(sql('SELECT caracteres FROM documentos')).toBe('51463289');
    expect(sql('SELECT md5(string_agg(ctid::text,\',\' ORDER BY ordem)) FROM documento_indexacao_trechos')).toBe(registros);
    expect(sql('SELECT conteudo FROM documento_trechos')).toBe('antigo');
  });
  it('não disponibiliza um documento novo até a publicação', () => {
    sql(`DELETE FROM documentos WHERE id='${D}';`); job(false); expect(sql('SELECT count(*) FROM documentos')).toBe('0');
    pronto(); sql(`SELECT publicar_documento_indexado('${J}','u','texto');`); expect(sql('SELECT nome FROM documentos')).toBe('Materiais');
  });
  it('confirma uma única vez o bloco e rejeita lease divergente', () => {
    job(); sql(`UPDATE documento_indexacoes SET status='executando',lease='${L}' WHERE id='${J}';`);
    const chamada = `SELECT confirmar_bloco_documento('${J}','${L}',0,'[{"conteudo":"texto","embedding":"[1]"}]');`;
    expect(sql(chamada)).toBe('t'); expect(sql(chamada)).toBe('f');
    expect(sql('SELECT concluido FROM documento_indexacoes')).toBe('1'); expect(sql('SELECT count(*) FROM documento_indexacao_trechos')).toBe('1');
  });
  it('publica versão oficial e aceite juntos; decisão concorrente aborta tudo', () => {
    const B = '44444444-4444-4444-8444-444444444444';
    job(); pronto(); sql(`INSERT INTO documento_buscas(id,documento_id,consulta,status) VALUES('${B}','${D}','teste','pendente'); UPDATE documento_indexacoes SET meta=meta||'{"buscaId":"${B}"}' WHERE id='${J}';`);
    sql(`SELECT publicar_documento_indexado('${J}','u','texto');`);
    expect(sql('SELECT status FROM documento_buscas')).toBe('aceita'); expect(sql('SELECT texto FROM documentos')).toBe('texto');
    sql(`UPDATE documento_indexacoes SET status='preparado',esperada=(SELECT updated_at FROM documentos) WHERE id='${J}'; UPDATE documento_indexacao_trechos SET conteudo='novo!' WHERE indexacao_id='${J}';`);
    expect(() => sql(`SELECT publicar_documento_indexado('${J}','u','novo!');`)).toThrow(/já foi decidida/);
    expect(sql('SELECT texto FROM documentos')).toBe('texto'); expect(sql('SELECT count(*) FROM documento_versoes')).toBe('1');
  });
  it('limpa somente 100 trechos legados e conserva o índice pago', () => {
    job(); pronto(); sql(`SELECT publicar_documento_indexado('${J}','u','texto');`);
    sql(`INSERT INTO documento_trechos(documento_id,ordem,conteudo,embedding) SELECT '${D}',n,'velho',ARRAY[1] FROM generate_series(1,150) n;`);
    expect(sql(`SELECT limpar_trechos_legados('${D}')`)).toBe('100');
    expect(sql('SELECT count(*) FROM documento_trechos')).toBe('51');
    expect(sql('SELECT count(*) FROM documento_indexacao_trechos')).toBe('1');
    expect(sql(`SELECT limpar_trechos_legados('${D}')`)).toBe('51');
  });
  it('arquiva o apontamento anterior sem remover seus trechos', () => {
    const anterior = '55555555-5555-4555-8555-555555555555';
    job(); pronto();
    sql(`INSERT INTO documento_indexacoes(id,usuario_id,documento_id,substitui,meta,partes,caracteres,total) SELECT '${anterior}',usuario_id,documento_id,false,meta,partes,caracteres,total FROM documento_indexacoes WHERE id='${J}'; UPDATE documentos SET indexacao_id='${anterior}'; INSERT INTO documento_indexacao_trechos VALUES('${anterior}',0,'anterior',ARRAY[1]);`);
    sql(`SELECT publicar_documento_indexado('${J}','u','texto');`);
    expect(sql('SELECT indexacao_id::text FROM documento_versoes')).toBe(anterior);
    expect(sql(`SELECT conteudo FROM documento_indexacao_trechos WHERE indexacao_id='${anterior}'`)).toBe('anterior');
  });
  it('conta Unicode como o navegador e não permite usuário diferente', () => {
    expect(sql("SELECT documento_comprimento_utf16('🙂a');")).toBe('3'); job(); pronto();
    expect(() => sql(`SELECT publicar_documento_indexado('${J}','outro','texto');`)).toThrow(/indisponível/);
    expect(sql('SELECT texto FROM documentos')).toBe('antigo');
  });
});
