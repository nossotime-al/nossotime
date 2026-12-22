/* Só para tirar as fotos do pente-fino no robô do GitHub (dados de exemplo, inventados). Não vai para o app.
 * Sem nada na barra: a Mesa. ?aba=curva, ?aba=absurdos ou ?aba=outras: as abas novas. */
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/estilo.css'
import '../../src/aparencias.css'
import { Mesa, ForaDaCurva, Absurdos, OutrasFontes, normalizar } from '../../src/telas/PenteFino'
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
const itens = linhas.map(([risco, nivel, objeto, sec, sec_nome, valor, flags], k) => ({ ...base, id: 'i' + k, risco, nivel, objeto, sec, sec_nome, area: null, valor, dia: '2026-0' + (3 + (k % 6)) + '-14', flags, origem: k === 3 || k === 7 ? 'diario' : k === 11 ? 'tce' : k % 4 === 0 ? undefined : k % 2 ? 'portal' : 'pagamentos', fornecedor: k === 0 ? 'Medfarma Distribuidora Ltda' : 'Empresa Exemplo ' + k + ' Ltda', fiscal: k % 2 ? 'Maria Exemplo' : '' }))
// dados de exemplo (inventados) das abas novas: fora da curva do portal, tipo de gasto que disparou e gastos absurdos
const serie = (base: number, pico: string, x: number, ini = '2025-12') => Object.fromEntries(['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
  .map((m, k) => [m, m < ini ? 0 : m === pico ? base * x : base * (0.9 + ((k * 7) % 5) / 20)]))
const curva = { itens: [
  { id: 'c1', regra: 'mes', nome: 'Secretaria de Estado da Saúde em jun/2026', orgao: 'Secretaria de Estado da Saúde', mes: '2026-06', valor: 38e6, media: 9e6, vezes: 4.2, a_mais: 29e6, nivel: 'grave', sinais: ['4,2 vezes a média dos outros meses (R$ 9 mi)'], explica: 'Mês fora do ritmo do próprio órgão. Pedir o que foi pago a mais nesse mês e por quê.', meses: serie(9e6, '2026-06', 4.2) },
  { id: 'c2', regra: 'empresa', nome: 'Medfarma Ltda em jun/2026', orgao: 'Secretaria de Estado da Saúde', credor: 'Medfarma Ltda', mes: '2026-06', valor: 2.4e6, media: 4e5, vezes: 6, a_mais: 2e6, nivel: 'grave', sinais: ['6 vezes o que costuma receber (R$ 400 mil por mês)'], explica: 'Empresa que recebeu num mês muito mais que o normal dela no mesmo órgão. Pedir as notas e o que foi entregue.', meses: serie(4e5, '2026-06', 6) },
  { id: 'c3', regra: 'nova', nome: 'Alfa Serviços Ltda', orgao: 'Secretaria de Estado da Educação', credor: 'Alfa Serviços Ltda', mes: '2026-06', valor: 5.1e6, media: 0, vezes: 0, a_mais: 5.1e6, nivel: 'grave', sinais: ['começou a receber em jun/2026 e já é a 3ª que mais recebe'], explica: 'Empresa nova no órgão que já chega entre as maiores. Conferir como foi contratada.', meses: serie(8e5, '2026-08', 1.2, '2026-06') },
  { id: 'c4', regra: 'mes', nome: 'Secretaria de Infraestrutura em out/2026', orgao: 'Secretaria de Infraestrutura', mes: '2026-10', valor: 61e6, media: 23e6, vezes: 2.6, a_mais: 38e6, nivel: 'atencao', sinais: ['2,6 vezes a média dos outros meses'], explica: 'Mês fora do ritmo do próprio órgão.', meses: serie(23e6, '2026-10', 2.6) },
  { id: 'c5', regra: 'empresa', nome: 'Beta Eventos Ltda em mar/2026', orgao: 'Secretaria de Turismo', credor: 'Beta Eventos Ltda', mes: '2026-03', valor: 9e5, media: 2.4e5, vezes: 3.8, a_mais: 6.6e5, nivel: 'atencao', sinais: ['3,8 vezes o que costuma receber'], explica: 'Pedir as notas e o que foi entregue.' },
  { id: 'c6', regra: 'nova', nome: 'Gama Tecnologia', orgao: 'Secretaria da Fazenda', credor: 'Gama Tecnologia', mes: '2026-09', valor: 3.2e6, media: 0, vezes: 0, a_mais: 3.2e6, nivel: 'atencao', sinais: ['começou a receber em set/2026 e já é a 5ª que mais recebe'], explica: 'Conferir como foi contratada.', meses: serie(1.1e6, '2026-11', 1, '2026-09') },
] }
const filtro = {
  curva: [{ regra: 'tipo_disparou', orgao: 'Secretaria de Comunicação', titulo: 'Publicidade e propaganda', valor: 7.5e6, media: 1.2e6, vezes: 6.2, mes: '2026-09', detalhe: 'O gasto com publicidade do órgão foi 6,2 vezes a média dos outros meses.' }],
  absurdos: [
    { regra: 'luxo', fonte: 'Portal da transparência', orgao: 'Gabinete Civil', titulo: 'Lagosta e camarão para recepção', valor: 86e3, detalhe: 'Frutos do mar finos para evento interno.', palavra: 'R$ 412 o kg', processo: 'E:01234.0000/2026' },
    { regra: 'preco', fonte: 'Portal da transparência', orgao: 'Secretaria da Fazenda', titulo: 'Canetas personalizadas', valor: 190e3, detalhe: 'Cada caneta saiu 9 vezes o preço comum.', palavra: 'R$ 38 cada · 9x o normal' },
    { regra: 'luxo', fonte: 'Diário Oficial', orgao: 'Secretaria de Cultura', titulo: 'Perfumes importados para brindes', valor: 54e3, detalhe: 'Brinde de luxo.', palavra: '120 frascos' },
    { regra: 'funcao', fonte: 'Portal da transparência', orgao: 'Secretaria de Segurança Pública', titulo: 'Pula-pula e brinquedos infláveis', valor: 72e3, detalhe: 'Brinquedo infantil comprado por órgão de segurança.', palavra: 'Segurança Pública' },
    { regra: 'quantidade', fonte: 'Portal da transparência', orgao: 'Secretaria de Estado da Educação', titulo: 'Café: 18 toneladas no ano', valor: 1.2e6, detalhe: 'Quantidade muito acima do número de servidores.', palavra: '9 kg por servidor' },
    { regra: 'fornecedor', fonte: 'Portal da transparência', orgao: 'Casa Civil', titulo: 'Joalheria Real Ltda', valor: 140e3, detalhe: 'Material de escritório comprado de uma joalheria.', palavra: 'joalheria' },
  ],
}
const gastos = { ano: 2025, grupo: 'os estados', comparados: 27, total: 1.4e10, alertas: 2, fonte: 'Tesouro Nacional (exemplo)', itens: [
  { elemento: 14, nome: 'Diárias', nome_oficial: 'Diárias - Civil', valor: 62e6, por_habitante: 19.8, mediana: 6.4, posicao: 2, de: 27, variacao: 0.41, sinais: ['3,1x o comum dos estados'], nivel: 'grave', explica: 'Por habitante, bem acima dos outros estados.' },
  { elemento: 39, nome: 'Serviços de terceiros', nome_oficial: 'Outros serviços de terceiros - PJ', valor: 2.1e9, por_habitante: 672, mediana: 510, posicao: 6, de: 27, variacao: 0.18, sinais: ['Subiu 18% em um ano'], nivel: 'atencao', explica: null },
] }
const d = normalizar({ quem: 'topo', area: null, lugar: { tipo: 'estado', nome: 'Alagoas', uf: 'AL' }, resumo: { compras: 7749, valor: 2.1e10, graves: 4, atencao: 8 }, itens, gastos, curva, filtro, regua: [], fonte: 'exemplo', periodo: 'desde dezembro de 2025', coletado_em: Date.now(), aviso: '' })
const aba = new URLSearchParams(location.search).get('aba')
function Outras() {
  const [f, setF] = useState<Parameters<typeof OutrasFontes>[0]['fonte']>('pncp')
  return <OutrasFontes d={d} fonte={f} mudar={setF} irMesa={() => {}} />
}
createRoot(document.getElementById('r')!).render(<div className="pf">{aba === 'curva' ? <ForaDaCurva d={d} /> : aba === 'absurdos' ? <Absurdos d={d} /> : aba === 'outras' ? <Outras /> : <Mesa d={d} irMesa={() => {}} />}</div>)
