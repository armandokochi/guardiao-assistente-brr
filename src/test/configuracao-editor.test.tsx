import {useState} from 'react';
import {render,screen,fireEvent,cleanup,within} from '@testing-library/react';
import {describe,it,expect,afterEach} from 'vitest';
import {EditorDePara} from '@/components/EditorDePara';
import type {ItemMapa,Juncao} from '@/lib/formatacao';

const escolherOrigem=(c:string,fonte:string,col:string)=>{fireEvent.click(screen.getByRole('combobox',{name:`Origem de ${c}`}));fireEvent.click(within(screen.getByRole('group',{name:fonte})).getByRole('option',{name:new RegExp('^'+col)}));};
const fonte={id:'base › bens',arquivo:'base',aba:'bens',colunas:['CODIGO','NOME'],linhas:[{CODIGO:'A',NOME:'Rede'}]};
function Tela(){const [mapa,onMapa]=useState<ItemMapa[]>([]),[juncao,onJuncao]=useState<Juncao>({base:fonte.id,ligacoes:[]});return <><EditorDePara destino={{aba:'AIS',titulo:'AIS',colunas:[{codigo:'C',nome:'Composição'}]}} fontes={[fonte,{id:'antigo › custos',arquivo:'antigo',aba:'custos',colunas:['VALOR'],linhas:[]}]} atuais={[fonte]} mapa={mapa} juncao={juncao} onMapa={onMapa} onJuncao={onJuncao}/><output data-testid="mapa">{JSON.stringify(mapa)}</output></>}
afterEach(cleanup);
describe('editor dinâmico',()=>{
 it('seleciona campo histórico e o mantém configurado como fonte ausente',()=>{render(<Tela/>);escolherOrigem('C','antigo › custos','VALOR');expect(screen.getByTestId('mapa').textContent).toContain('"fonte":"antigo › custos"');expect(screen.getByText('Fonte ausente · antigo › custos › VALOR')).toBeInTheDocument();expect(screen.getByLabelText('Revisado C')).toBeChecked();});
 it('seleciona mais de uma coluna para composição e mantém justificativa',()=>{render(<Tela/>);fireEvent.change(screen.getByLabelText('Operação de C'),{target:{value:'composicao'}});fireEvent.click(screen.getByRole('button',{name:'Adicionar operando'}));fireEvent.change(screen.getByLabelText('Coluna do operando 2 de C'),{target:{value:'NOME'}});fireEvent.change(screen.getByLabelText('Separador de C'),{target:{value:' - '}});fireEvent.change(screen.getByLabelText('Justificativa de C'),{target:{value:'Código e nome da rede'}});const mapa=JSON.parse(screen.getByTestId('mapa').textContent??'[]');expect(mapa[0].calculo.operandos.map((o:{coluna:string})=>o.coluna)).toEqual(['CODIGO','NOME']);expect(mapa[0].calculo.separador).toBe(' - ');expect(mapa[0].justificativa).toBe('Código e nome da rede');});
});
