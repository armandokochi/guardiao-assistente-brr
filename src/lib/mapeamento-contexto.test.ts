import { afterEach, describe, expect, it, vi } from "vitest";
const { query, from } = vi.hoisted(() => {
 const query = { select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(), in: vi.fn(), is: vi.fn() };
 const from = vi.fn(() => query);
 return { query, from };
});
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
import { contextoMapeamentos } from "./mapeamento-contexto.server";
afterEach(() => vi.clearAllMocks());
function preparar(rows: unknown[]) {
 query.select.mockReturnValue(query); query.is.mockReturnValue(query); query.eq.mockReturnValue(query); query.order.mockReturnValue(query);
 query.limit.mockResolvedValue({ data: rows, error: null });
}
describe("contexto de mapeamentos aprovados", () => {
 it("recupera apenas exemplos da mesma aba, layout e distribuidora com limite", async () => {
  preparar([{ id: "p1", nome: "AIS aprovado", created_at: "2026-12-01", juncao: { base: "origem › bens", ligacoes: [] }, mapeamento: [{ codigo: "C", origem: { fonte: "origem › bens", coluna: "VALOR" } }] }]);
  const texto = await contextoMapeamentos("AIS", "layout-1", "Empresa 1");
  expect(query.eq).toHaveBeenCalledWith("aba", "AIS"); expect(query.eq).toHaveBeenCalledWith("layout_id", "layout-1"); expect(query.eq).toHaveBeenCalledWith("distribuidora", "Empresa 1");
  expect(query.limit).toHaveBeenCalledWith(5); expect(texto).toContain("AIS aprovado"); expect(texto).toContain("não copie valores antigos");
 });
 it("não trata configuração inválida como exemplo aprovado", async () => {
  preparar([{ juncao: {}, mapeamento: [] }]); expect(await contextoMapeamentos("AIS", "layout")).toContain("Nenhum mapeamento aprovado compatível");
 });
 it("não consulta exemplos sem o layout atual", async () => {
  expect(await contextoMapeamentos("AIS")).toContain("layout atual não informado"); expect(from).not.toHaveBeenCalled();
 });
 it("não esconde falha de leitura do histórico", async () => {
  preparar([]); query.limit.mockResolvedValue({ data: null, error: { message: "falha" } });
  await expect(contextoMapeamentos("AIS", "layout")).rejects.toThrow("arquivos carregados foram preservados");
 });
});

it("filtra configurações pela frente escolhida",async()=>{preparar([]);await contextoMapeamentos("5A","layout","Empresa",4);expect(query.eq).toHaveBeenCalledWith("frente",4);});

it('usa apenas correlações aprovadas da mesma frente como referências, sem copiar valores',async()=>{
 preparar([]);
 const resumo=[{tabela:'bens',linhaCabecalho:1,colunas:['VALOR'],amostra:[{VALOR:123}],formulas:[]}];
 query.limit.mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({data:[{id:'ref',nome:'Referência aprovada',versao:1,template_ids:['t'],mapeamento:[],juncao:{base:'template:t › bens',ligacoes:[]}}],error:null}).mockResolvedValueOnce({data:[{id:'t',lado:'DE',arquivo_nome:'modelo.xlsx',resumo}],error:null});
 query.in.mockReturnValue(query);
 const texto=await contextoMapeamentos('AIS','layout','Empresa',2);
 expect(from).toHaveBeenCalledWith('correlacoes_templates');expect(from).toHaveBeenCalledWith('templates_de_para');expect(query.eq).toHaveBeenCalledWith('frente',2);expect(texto).toContain('HUMANAMENTE APROVADAS');expect(texto).toContain('NÃO copiar valores dos exemplos');expect(texto).toContain('modelo.xlsx');
});
