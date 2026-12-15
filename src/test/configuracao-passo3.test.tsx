import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { resumirConfiguracao, sugerirTrocaBase, VAZIO_JUSTIFICADO } from '@/lib/configuracao-passo3';
import { ResumoConfiguracao } from '@/components/ResumoConfiguracao';
import { consolidar, type ItemMapa } from '@/lib/formatacao';
import type { RelatorioVinculo } from '@/lib/auto-vinculo';
const fonte = {id:'movimento',arquivo:'movimento.xlsx',aba:'DE',colunas:['COD'],linhas:[{COD:'01'}]};
const destino = {aba:'ROA',titulo:'ROA',colunas:[{codigo:'COD',nome:'Código'},{codigo:'FALTA',nome:'Sem origem'}]};
const juncao = {base:fonte.id,ligacoes:[]};
const mapa = [{codigo:'COD',origem:{fonte:fonte.id,coluna:'COD'}}];
describe('Decisões do passo 3',()=>{
  it('recolhe somente a lista e preserva contagens e justificativa ao maximizar',()=>{
    const decidir=vi.fn();
    render(<ResumoConfiguracao resumo={resumirConfiguracao(destino,[fonte],juncao,mapa)} fontes={[fonte]} onDecidir={decidir}/>);
    expect(screen.getByRole('button',{name:'Maximizar'})).toHaveAttribute('aria-expanded','false');
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.queryByRole('region',{name:'Decisão de FALTA'})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Maximizar'}));
    expect(screen.getByRole('button',{name:'Reduzir'})).toHaveAttribute('aria-expanded','true');
    expect(screen.getByRole('region',{name:'Decisão de FALTA'})).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Deixar pendente'}));
    fireEvent.change(screen.getByLabelText('Justificativa do vazio de FALTA'),{target:{value:'Motivo em edição'}});
    fireEvent.click(screen.getByRole('button',{name:'Reduzir'}));
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.queryByRole('region',{name:'Decisão de FALTA'})).toBeNull();
    expect(screen.getByRole('button',{name:'Maximizar'})).toHaveAttribute('aria-expanded','false');
    expect(decidir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Maximizar'}));
    expect(screen.getByRole('region',{name:'Decisão de FALTA'})).toBeVisible();
    expect(screen.getByLabelText('Justificativa do vazio de FALTA')).toHaveValue('Motivo em edição');
    expect(decidir).not.toHaveBeenCalled();
  });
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
    fireEvent.click(screen.getByRole('button',{name:'Maximizar'}));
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
    fireEvent.click(screen.getByRole('button',{name:'Maximizar'}));
    expect(decidir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:/^Aceitar$/}));
    expect(decidir).toHaveBeenCalledWith(expect.objectContaining({codigo:'FALTA',origem:{fonte:'movimento',coluna:'COD'},revisado:true}));
    unmount();
  });
  it('sugere sequência para IDE_RO_ANALITICO sem aplicar até o aceite e libera o avanço',()=>{
    const d={aba:'ROA',titulo:'ROA',colunas:[{codigo:'IDE_RO_ANALITICO',nome:'Identificador de linha'}]};
    const decidir=vi.fn(); render(<ResumoConfiguracao resumo={resumirConfiguracao(d,[fonte],juncao,[])} fontes={[fonte]} onDecidir={decidir}/>);
    fireEvent.click(screen.getByRole('button',{name:'Maximizar'}));
    expect(decidir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:/^Aceitar$/}));
    const item=decidir.mock.calls[0]?.[0] as ItemMapa;
    expect(item).toMatchObject({codigo:'IDE_RO_ANALITICO',origem:null,revisado:true,regra:{passos:[{tipo:'sequencia'}]}});
    expect(resumirConfiguracao(d,[fonte],juncao,[item]).pronto).toBe(true);
  });
  it('oferece sequência nas opções de outro campo e gera 1..n após excluir linhas',()=>{
    const d={aba:'ROA',titulo:'ROA',colunas:[{codigo:'ID',nome:'Linha'}]};
    const decidir=vi.fn();render(<ResumoConfiguracao resumo={resumirConfiguracao(d,[fonte],juncao,[])} fontes={[fonte]} onDecidir={decidir}/>);
    fireEvent.click(screen.getByRole('button',{name:'Maximizar'}));
    fireEvent.click(screen.getByRole('button',{name:'Escolher outra'}));
    fireEvent.click(screen.getByRole('combobox',{name:'Origem de ID'}));
    fireEvent.change(screen.getByLabelText('Buscar coluna para ID'),{target:{value:'sequência'}});
    fireEvent.click(screen.getByRole('option',{name:'Sequência automática · 1..n'}));
    const item=decidir.mock.calls[0]?.[0] as ItemMapa;
    expect(item.origem).toBeNull();expect(item.regra?.passos).toEqual([{tipo:'sequencia'}]);
    const f={...fonte,linhas:[{COD:'01'},{COD:'X'},{COD:'02'}]};
    const out=consolidar([f],{...juncao,filtros:[{coluna:'COD',operador:'igual',valor:'X',acao:'excluir'}]},[item],d);
    expect(out.linhas.map(l=>l['ID'])).toEqual([1,2]);expect(out.excluidasPorFiltro).toEqual([1]);
  });
  it('oferece troca apenas para base maior com chave mais completa',()=>{
    const r:RelatorioVinculo={base:'pequena',baseSugerida:'movimento',campos:[],ligacoes:[],naoUsadas:[],bases:[{fonte:'pequena',pontos:10,reconhecidos:1,registros:67,chave:'',motivo:''},{fonte:'movimento',pontos:90,reconhecidos:20,registros:42135,chave:'chave_primaria',motivo:''}]};
    expect(sugerirTrocaBase(r,'pequena')?.melhor.registros).toBe(42135);
    expect(sugerirTrocaBase(r,'movimento')).toBeNull();
  });
});
