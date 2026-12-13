import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { resumirConfiguracao, sugerirTrocaBase, VAZIO_JUSTIFICADO } from '@/lib/configuracao-passo3';
import { ResumoConfiguracao } from '@/components/ResumoConfiguracao';
import type { RelatorioVinculo } from '@/lib/auto-vinculo';
const fonte = {id:'movimento',arquivo:'movimento.xlsx',aba:'DE',colunas:['COD'],linhas:[{COD:'01'}]};
const destino = {aba:'ROA',titulo:'ROA',colunas:[{codigo:'COD',nome:'Código'},{codigo:'FALTA',nome:'Sem origem'}]};
const juncao = {base:fonte.id,ligacoes:[]};
const mapa = [{codigo:'COD',origem:{fonte:fonte.id,coluna:'COD'}}];
describe('Decisões do passo 3',()=>{
  it('separa 28 vinculados, 3 em atenção e 1 pendente sem contar baixa confiança como atenção',()=>{
    const d={...destino,colunas:Array.from({length:32},(_,i)=>({codigo:`C${i}`,nome:`Campo ${i}`}))};
    const m=d.colunas.slice(0,28).map(c=>({codigo:c.codigo,origem:{fonte:'movimento',coluna:'COD'}}));
    const r:RelatorioVinculo={base:'movimento',baseSugerida:'movimento',bases:[],ligacoes:[],naoUsadas:[],campos:d.colunas.slice(28).map((c,i)=>({codigo:c.codigo,fonte:'movimento',coluna:'COD',confianca:i<3?'media':'baixa',situacao:i<3?'Atenção':'Pendente',evidencia:'Conferir',exemplos:[]}))};
    const resumo=resumirConfiguracao(d,[fonte],juncao,m,r);
    expect([resumo.vinculados,resumo.atencao,resumo.pendentes]).toEqual([28,3,1]);
    expect(resumo.faltam.map(c=>c.codigo)).toEqual(['C28','C29','C30','C31']);
  });
  it('bloqueia com pendência e libera somente com vazio explicitamente justificado',()=>{
    expect(resumirConfiguracao(destino,[fonte],juncao,mapa).pronto).toBe(false);
    expect(resumirConfiguracao(destino,[fonte],juncao,[...mapa,{codigo:'FALTA',origem:null,revisado:true,justificativa:'Pendente automático'}]).pronto).toBe(false);
    const r = resumirConfiguracao(destino,[fonte],juncao,[...mapa,{codigo:'FALTA',origem:null,revisado:true,justificativa:VAZIO_JUSTIFICADO+'Não se aplica'}]);
    expect(r.pronto).toBe(true); expect(r.vazios).toBe(1);
  });
  it('origem inválida não libera avanço e base ausente também não',()=>{
    expect(resumirConfiguracao({...destino,colunas:[destino.colunas[0]!] },[fonte],juncao,[{codigo:'COD',origem:{fonte:fonte.id,coluna:'AUSENTE'}}]).pronto).toBe(false);
    expect(resumirConfiguracao({...destino,colunas:[destino.colunas[0]!] },[fonte],{base:'ausente',ligacoes:[]},mapa).pronto).toBe(false);
  });
  it('coluna em fonte sem ligação continua pendente',()=>{
    const outra={...fonte,id:'outra'};
    expect(resumirConfiguracao({...destino,colunas:[destino.colunas[0]!] },[fonte,outra],juncao,[{codigo:'COD',origem:{fonte:'outra',coluna:'COD'}}]).pronto).toBe(false);
  });
  it('regra constante e referência derivada são configurações válidas',()=>{
    expect(resumirConfiguracao({...destino,colunas:[destino.colunas[0]!] },[fonte],juncao,[{codigo:'COD',origem:null,regra:{passos:[{tipo:'constante',valor:'00'}]}}]).pronto).toBe(true);
  });
  it('a lista principal mostra somente decisões e registra vazio sem inventar zero',()=>{
    const decidir=vi.fn(); render(<ResumoConfiguracao resumo={resumirConfiguracao(destino,[fonte],juncao,mapa)} fontes={[fonte]} onDecidir={decidir}/>);
    expect(screen.queryByRole('region',{name:'Decisão de COD'})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Deixar pendente'}));
    expect(screen.getByRole('button',{name:'Confirmar vazio justificado'})).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Justificativa do vazio de FALTA'),{target:{value:'Não se aplica'}});
    fireEvent.click(screen.getByRole('button',{name:'Confirmar vazio justificado'}));
    expect(decidir).toHaveBeenCalledWith({codigo:'FALTA',origem:null,revisado:true,justificativa:VAZIO_JUSTIFICADO+'Não se aplica'});
  });
  it('a sugestão em atenção só é aceita após decisão explícita',()=>{
    const relatorio: RelatorioVinculo={base:'movimento',baseSugerida:'movimento',bases:[],ligacoes:[],naoUsadas:[],campos:[{codigo:'FALTA',fonte:'movimento',coluna:'COD',confianca:'media',evidencia:'Nome semelhante',exemplos:['01'],situacao:'Atenção'}]};
    const decidir=vi.fn(); const {unmount}=render(<ResumoConfiguracao resumo={resumirConfiguracao(destino,[fonte],juncao,mapa,relatorio)} fontes={[fonte]} onDecidir={decidir}/>);
    expect(decidir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:/^Aceitar$/}));
    expect(decidir).toHaveBeenCalledWith(expect.objectContaining({codigo:'FALTA',origem:{fonte:'movimento',coluna:'COD'},revisado:true}));
    unmount();
  });
  it('oferece troca apenas para base maior com chave mais completa',()=>{
    const r:RelatorioVinculo={base:'pequena',baseSugerida:'movimento',campos:[],ligacoes:[],naoUsadas:[],bases:[{fonte:'pequena',pontos:10,reconhecidos:1,registros:67,chave:'',motivo:''},{fonte:'movimento',pontos:90,reconhecidos:20,registros:42135,chave:'chave_primaria',motivo:''}]};
    expect(sugerirTrocaBase(r,'pequena')?.melhor.registros).toBe(42135);
    expect(sugerirTrocaBase(r,'movimento')).toBeNull();
  });
});
