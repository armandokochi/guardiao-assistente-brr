import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {RelatorioAutoVinculo} from '@/components/RelatorioAutoVinculo';
import {autoVincular,medirLigacao} from '@/lib/auto-vinculo';
import type {Fonte} from '@/lib/formatacao';
import {SINONIMOS_ROA} from '@/lib/sinonimos-vinculo';
import {passaFiltro,statusCampo} from '@/lib/editor-de-para-vista';
const f:Fonte={id:'movimento',arquivo:'movimento.xlsx',aba:'ROA',colunas:['codcps','chave_primaria'],linhas:[{codcps:'001',chave_primaria:'A'}]};
afterEach(cleanup);
describe('relatório e atenção do vínculo automático',()=>{
 it('mostra base e permite trocar sem marcar revisão',()=>{const r=autoVincular([f,{...f,id:'apoio'}],{aba:'ROA',titulo:'ROA',colunas:[{codigo:'CD_ODI',nome:'ODI'}]});const trocar=vi.fn();render(<RelatorioAutoVinculo relatorio={r.relatorio} onTrocar={trocar}/>);fireEvent.change(screen.getByLabelText('Trocar base do vínculo automático'),{target:{value:'movimento'}});expect(trocar).toHaveBeenCalledWith('movimento');expect(screen.getByRole('status')).toHaveTextContent('Nenhum campo foi marcado como Revisado automaticamente');});
 it('expõe causa de ligação recusada e contagens de ambos os lados',()=>{const r=autoVincular([f],{aba:'ROA',titulo:'ROA',colunas:[]});r.relatorio.ligacoes=[medirLigacao('materiais','cod_material','codmat',['1','2'],['1','1'])];render(<RelatorioAutoVinculo relatorio={r.relatorio} onTrocar={vi.fn()}/>);expect(screen.getByText('Chave vazia ou duplicada na fonte de busca.')).toBeInTheDocument();expect(screen.getByText('Base: 1 casadas · 1 não casadas.')).toBeInTheDocument();});
 it('atenção continua sem regra no filtro Pendentes e aparece em Com alerta',()=>{const m={codigo:'X',origem:null,confianca:'media' as const,revisado:false,justificativa:'Vínculo automático: conferir conteúdo'};expect(statusCampo(m,0)).toBe('Atenção');expect(passaFiltro('Pendentes',m,0,[])).toBe(true);expect(passaFiltro('Com alerta',m,0,[])).toBe(true);});
});
