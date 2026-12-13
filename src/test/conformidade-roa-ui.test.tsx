import { createElement, type ComponentType } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Route } from '@/routes/conformidade-roa';
import { GRUPOS_MENU, migalhas } from '@/lib/navegacao';
import relatorio from './fixtures/conformidade-roa-relatorio.json';
import { EditorRegra } from '@/components/EditorRegra';
import { regraSchema, type Regra } from '@/lib/regras-campo';
afterEach(cleanup);
describe('Conformidade do ROA — apresentação somente leitura',()=>{
  it('mostra 32 campos, T1–T14, divergências e IA explicitamente simulada',()=>{
    render(createElement(Route.options.component as ComponentType));
    expect(screen.getByRole('table',{name:'Conformidade dos 32 campos'}).querySelectorAll('tbody tr')).toHaveLength(32);
    expect(screen.getByRole('table',{name:'Suporte aos tipos de regra'}).querySelectorAll('tbody tr')).toHaveLength(14);
    expect(screen.getByRole('heading',{name:'IA simulada · verificação de suporte no prompt/contrato'})).toBeVisible();
    expect(screen.getByRole('switch',{name:'Modo real de IA'})).toBeDisabled();
    expect(screen.getByRole('switch',{name:'Modo real de IA'})).not.toBeChecked();
    expect(screen.getByRole('button',{name:'Baixar Markdown'})).toBeEnabled();
    expect(screen.getByRole('button',{name:'Baixar Excel'})).toBeEnabled();
    expect(screen.queryByRole('button',{name:/Aplicar|Corrigir|Salvar/})).not.toBeInTheDocument();
    expect(relatorio.lacunas.some(l=>l.id==='SEQUENCIA-HISTORICO')).toBe(true);
  });
  it('inclui menu, destaque e breadcrumb na configuração do DE × PARA',()=>{
    expect(GRUPOS_MENU.find(g=>g.id==='configuracao')?.itens.find(i=>i.to==='/conformidade-roa')?.label).toBe('Conformidade do ROA');
    expect(migalhas('/conformidade-roa').map(m=>m.label)).toEqual(['Configuração do DE × PARA','Conformidade do ROA']);
  });
  it.each(['valor','constante','sequencia','condicional','coalesce','regex','dominio','sinal','data','limpeza','existencia'])('o editor cria um passo %s aceito pelo schema',(tipo)=>{
    let proposta:Regra|null=null;
    render(<EditorRegra regra={null} onChange={r=>{proposta=r;}} codigo="COD_ITEM" destino={{aba:'ROA',titulo:'ROA',colunas:[{codigo:'COD_ITEM',nome:'COD_ITEM'}]}} fontes={[{id:'mov',arquivo:'mov.xlsx',aba:'DE',colunas:['cod_material'],linhas:[{cod_material:'90283'}]}]} dominios={[]} />);
    fireEvent.change(screen.getByRole('combobox',{name:'Adicionar passo em COD_ITEM'}),{target:{value:tipo}});
    expect(regraSchema.safeParse(proposta).success).toBe(true);
    expect((proposta as Regra|null)?.passos[0]?.tipo).toBe(tipo);
  });
});
