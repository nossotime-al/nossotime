/* Só para tirar a foto da Mesa de investigação no robô do GitHub (dados de exemplo). Não vai para o app. */
import { createRoot } from 'react-dom/client'
import '../../src/estilo.css'
import '../../src/aparencias.css'
import { Mesa, normalizar } from '../../src/telas/PenteFino'
const fl = (nivel: string, nome: string, texto: string) => ({ nivel, nome, texto })
const base = { mod: 8, modalidade: 'Dispensa', link: 'https://exemplo', classe: 'saude', srp: false, necessidade: { rotulo: 'Sim, mas falta planejamento', texto: 'Remédio é necessário, mas a emergência se repete: o órgão devia ter licitado com tempo.' }, impacto: 'Remédio para a rede hospitalar. Se faltar, o atendimento para.', daria: [{ id: 'ambulancia', n: 2, nome: 'ambulâncias equipadas', um: 'ambulância equipada' }] }
const linhas = [
  [76, 'grave', 'Aquisição emergencial de medicamentos nos termos do TR e seus anexos', 'uncisal', 'Universidade Est. Ciências Saúde Alagoas', 145320, [fl('grave', 'Emergência repetida', '3ª emergência do mesmo item em 12 meses.'), fl('atencao', 'Compra de emergência', 'Comprou por até 1 ano sem licitação; conferir o que justificou a pressa.'), fl('atencao', 'Empresa punida por outro órgão', 'Impedida pelo Hospital até 20/10/2026 por atraso na entrega.')]],
  [73, 'grave', 'Aquisição emergencial de medicamentos para unidades hospitalares', 'uncisal', 'Universidade Est. Ciências Saúde Alagoas', 36000, [fl('grave', 'Emergência repetida', '2ª emergência parecida.'), fl('atencao', 'Compra de emergência', 'Sem licitação.')]],
  [71, 'grave', 'Locação de veículos com motorista para a frota administrativa', 'saude', 'Secretaria de Estado da Saúde', 2400000, [fl('grave', 'Empresa impedida na data', 'A empresa estava impedida de contratar.')]],
  [68, 'grave', 'Serviços de limpeza e conservação predial', 'seduc', 'Secretaria de Estado da Educação', 890000, [fl('grave', 'Pago acima do contrato', 'Pagou 40% a mais que o contratado.')]],
  [64, 'atencao', 'Contratação de banda para festejos juninos', 'secult', 'Secretaria de Estado da Cultura', 310000, [fl('atencao', 'Festa, evento ou buffet', 'Pedir justificativa e público.')]],
  [61, 'atencao', 'Fornecimento de refeições para o hospital regional', 'saude', 'Secretaria de Estado da Saúde', 1200000, [fl('atencao', 'Contrato sem fiscal informado', 'Ninguém responde pelo contrato.')]],
  [58, 'atencao', 'Manutenção de ar-condicionado das escolas', 'seduc', 'Secretaria de Estado da Educação', 180000, [fl('atencao', 'Sem licitação', 'Dispensa por valor.')]],
  [55, 'atencao', 'Publicidade institucional em rádio e TV', 'secom', 'Secretaria de Comunicação', 650000, [fl('atencao', 'Publicidade', 'Pedir o plano de mídia.')]],
  [52, 'atencao', 'Aluguel de imóvel para a sede regional', 'seplag', 'Secretaria de Planejamento', 1100000, [fl('atencao', 'Aluguel alto de pessoa física', 'Conferir o laudo.')]],
  [49, 'atencao', 'Serviço de buffet para evento oficial', 'gab', 'Gabinete do Governador', 48000, [fl('atencao', 'Festa, evento ou buffet', 'Pedir justificativa.')]],
  [47, 'atencao', 'Material gráfico para campanha educativa', 'seduc', 'Secretaria de Estado da Educação', 95000, [fl('atencao', 'Publicidade', 'Pedir o plano de mídia.')]],
  [45, 'atencao', 'Consultoria em gestão de projetos', 'seplag', 'Secretaria de Planejamento', 420000, [fl('atencao', 'Sem licitação', 'Inexigibilidade.')]],
] as const
const itens = linhas.map(([risco, nivel, objeto, sec, sec_nome, valor, flags], k) => ({ ...base, id: 'i' + k, risco, nivel, objeto, sec, sec_nome, area: null, valor, dia: '2026-0' + (3 + (k % 6)) + '-14', flags, origem: k % 3 ? 'portal' : undefined, fornecedor: k === 0 ? 'Medfarma Distribuidora Ltda' : 'Empresa Exemplo ' + k + ' Ltda', fiscal: k % 2 ? 'Maria Exemplo' : '' }))
const d = normalizar({ quem: 'topo', area: null, lugar: { tipo: 'estado', nome: 'Alagoas', uf: 'AL' }, resumo: { compras: 7749, valor: 2.1e10, graves: 4, atencao: 8 }, itens, regua: [], fonte: 'exemplo', periodo: 'desde dezembro de 2025', coletado_em: Date.now(), aviso: '' })
createRoot(document.getElementById('r')!).render(<div className="pf"><Mesa d={d} irMesa={() => {}} /></div>)
