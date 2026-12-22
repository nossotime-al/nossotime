/* TEMPORÁRIO, só para tirar as fotos do pente-fino no robô do GitHub (dados de exemplo, inventados). Não vai para o app.
 * A página inteira (proposta A, trilho lateral): ?aba=capa|mesa|gastos|absurdos|outras|salvos|fontes.
 * Salvar e tirar ficam só na memória da página (nada vai ao servidor). */
import { createRoot } from 'react-dom/client'
import '../../src/estilo.css'
import '../../src/aparencias.css'
import '../../src/cores-escolhidas.css'
import '../../src/selo-cobrado.css'
import { PaginaPente, normalizar } from '../../src/telas/PenteFino'
const fl = (nivel: string, nome: string, texto: string) => ({ nivel, nome, texto })
const base = { mod: 8, modalidade: 'Dispensa', link: 'https://exemplo', classe: 'saude', srp: false, necessidade: { rotulo: 'Sim, mas falta planejamento', texto: 'Remédio é necessário, mas a emergência se repete: o órgão devia ter licitado com tempo.' }, impacto: 'Remédio para a rede hospitalar. Se faltar, o atendimento para.', daria: [{ id: 'ambulancia', n: 2, nome: 'ambulâncias equipadas', um: 'ambulância equipada' }] }
const linhas = [
  [76, 'grave', 'AQUISIÇÃO EMERGENCIAL DE MEDICAMENTOS NOS TERMOS DO TERMO DE REFERÊNCIA E SEUS ANEXOS PARA A SES/AL', 'uncisal', 'UNCISAL', 145320, [fl('grave', 'Emergência repetida', '3ª emergência do mesmo item em 12 meses.'), fl('atencao', 'Compra de emergência', 'Comprou por até 1 ano sem licitação; conferir o que justificou a pressa.'), fl('atencao', 'Empresa punida por outro órgão', 'Impedida pelo Hospital até 20/10/2026 por atraso na entrega.')]],
  [73, 'grave', 'AQUISIÇÃO EMERGENCIAL DE MEDICAMENTOS PARA AS UNIDADES HOSPITALARES DA REDE ESTADUAL', 'uncisal', 'UNCISAL', 36000, [fl('grave', 'Emergência repetida', '2ª emergência parecida.'), fl('atencao', 'Compra de emergência', 'Sem licitação.')]],
  [71, 'grave', 'LOCAÇÃO DE VEÍCULOS COM MOTORISTA PARA A FROTA ADMINISTRATIVA DA SECRETARIA, INCLUINDO COMBUSTÍVEL, MANUTENÇÃO PREVENTIVA E CORRETIVA, SEGURO TOTAL E RASTREAMENTO VIA SATÉLITE', 'saude', 'SECRETARIA DE ESTADO DA SAÚDE', 2400000, [fl('grave', 'Empresa impedida na data', 'A empresa estava impedida de contratar.')]],
  [68, 'grave', 'SERVIÇOS DE LIMPEZA E CONSERVAÇÃO PREDIAL DAS ESCOLAS DA CAPITAL', 'seduc', 'SECRETARIA DE ESTADO DA EDUCAÇÃO', 890000, [fl('grave', 'Pago acima do contrato', 'Pagou 40% a mais que o contratado.')]],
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
  // regras novas da rodada (dados inventados): corrida de fim de ano e perto da eleição, sempre graves
  { id: 'c7', regra: 'fim_de_ano', criterio: 'empresa', nome: 'Delta Obras Ltda em dez/2025', orgao: 'Secretaria de Infraestrutura', credor: 'Delta Obras Ltda', mes: '2025-12', valor: 52e6, media: 7e6, vezes: 7.4, a_mais: 45e6, nivel: 'grave', sinais: ['7,4 vezes o que costuma receber, no último mês do ano'], explica: 'Pagamento grande concentrado em dezembro, perto do fim do ano fiscal. Pedir as medições e o que foi entregue.', meses: serie(7e6, '2025-12', 7.4) },
  { id: 'c8', regra: 'eleicao', criterio: 'mes', nome: 'Secretaria de Comunicação em set/2026', orgao: 'Secretaria de Comunicação', mes: '2026-09', valor: 48e6, media: 8e6, vezes: 6, a_mais: 40e6, nivel: 'grave', sinais: ['6 vezes a média, a um mês da eleição'], explica: 'Mês fora do ritmo nos meses antes da eleição. Conferir o que a lei eleitoral permite nesse período.', meses: serie(8e6, '2026-09', 6) },
  { id: 'c6', regra: 'nova', nome: 'Gama Tecnologia', orgao: 'Secretaria da Fazenda', credor: 'Gama Tecnologia', mes: '2026-09', valor: 3.2e6, media: 0, vezes: 0, a_mais: 3.2e6, nivel: 'atencao', sinais: ['começou a receber em set/2026 e já é a 5ª que mais recebe'], explica: 'Conferir como foi contratada.', meses: serie(1.1e6, '2026-11', 1, '2026-09') },
] }
const filtro = {
  curva: [{ id: 't1', regra: 'tipo_disparou', orgao: 'Secretaria de Comunicação', titulo: 'Publicidade e propaganda', valor: 7.5e6, media: 1.2e6, vezes: 6.2, mes: '2026-09', detalhe: 'O gasto com publicidade do órgão foi 6,2 vezes a média dos outros meses.' }],
  absurdos: [
    { id: 'a1', regra: 'luxo', fonte: 'Portal da transparência', orgao: 'GABINETE CIVIL', titulo: 'LAGOSTA E CAMARÃO PARA RECEPÇÃO OFICIAL', valor: 86e3, detalhe: 'Frutos do mar finos para evento interno.', palavra: 'R$ 412 o kg', processo: 'E:01234.0000/2026' },
    { regra: 'preco', fonte: 'Portal da transparência', orgao: 'Secretaria da Fazenda', titulo: 'Canetas personalizadas', valor: 190e3, detalhe: 'Cada caneta saiu 9 vezes o preço comum.', palavra: 'R$ 38 cada · 9x o normal' },
    { regra: 'luxo', fonte: 'Diário Oficial', orgao: 'Secretaria de Cultura', titulo: 'Perfumes importados para brindes', valor: 54e3, detalhe: 'Brinde de luxo.', palavra: '120 frascos' },
    { regra: 'funcao', fonte: 'Portal da transparência', orgao: 'SECRETARIA DE ESTADO DE TRANSPORTE E DESENVOLVIMENTO URBANO', titulo: 'PULA-PULA E BRINQUEDOS INFLÁVEIS PARA EVENTO', valor: 72e3, detalhe: 'Brinquedo infantil comprado por órgão de segurança.', palavra: 'Segurança Pública' },
    { regra: 'quantidade', fonte: 'Portal da transparência', orgao: 'Secretaria de Estado da Educação', titulo: 'Café: 18 toneladas no ano', valor: 1.2e6, detalhe: 'Quantidade muito acima do número de servidores.', palavra: '9 kg por servidor' },
    { regra: 'fornecedor', fonte: 'Portal da transparência', orgao: 'Casa Civil', titulo: 'Joalheria Real Ltda', valor: 140e3, detalhe: 'Material de escritório comprado de uma joalheria.', palavra: 'joalheria' },
  ],
}
const gastos = { ano: 2025, grupo: 'os estados', comparados: 27, total: 1.4e10, alertas: 2, fonte: 'Tesouro Nacional (exemplo)', itens: [
  { elemento: 14, nome: 'Diárias', nome_oficial: 'Diárias - Civil', valor: 62e6, por_habitante: 19.8, mediana: 6.4, posicao: 2, de: 27, variacao: 0.41, sinais: ['3,1x o comum dos estados'], nivel: 'grave', explica: 'Por habitante, bem acima dos outros estados.' },
  { elemento: 39, nome: 'Serviços de terceiros', nome_oficial: 'Outros serviços de terceiros - PJ', valor: 2.1e9, por_habitante: 672, mediana: 510, posicao: 6, de: 27, variacao: 0.18, sinais: ['Subiu 18% em um ano'], nivel: 'atencao', explica: null },
] }
// o que nenhuma regra pegou (inventado): os maiores pagamentos e contratos fora do comum de cada órgão
const sem_regra = { itens: [
  { id: 's1', tipo: 'contrato', orgao: 'Secretaria de Estado da Saúde', titulo: 'Gestão de leitos de UTI do hospital regional', credor: 'Instituto Vida Plena', valor: 18.4e6, motivo: 'O maior contrato do órgão no ano, 3 vezes o segundo maior.', contrato: '045/2026', processo: 'E:02000.0045/2026' },
  { id: 's2', tipo: 'pagamento', orgao: 'Secretaria de Estado da Educação', titulo: 'Transporte escolar da região norte', credor: 'Rota Certa Transportes', valor: 9.7e6, motivo: 'Pago num mês só o que costuma ser pago em quatro.' },
  { id: 's3', tipo: 'pagamento', orgao: 'Secretaria de Infraestrutura', titulo: 'Recuperação de estradas estaduais', credor: 'Pavimenta Ltda', valor: 7.2e6, motivo: 'Entre os 3 maiores pagamentos do órgão, sem contrato achado nas fontes.' },
  { id: 's4', tipo: 'contrato', orgao: 'Secretaria da Fazenda', titulo: 'Sistema de arrecadação', credor: 'Gama Tecnologia', valor: 4.1e6, motivo: 'Contrato bem acima do que o órgão costuma contratar em tecnologia.', contrato: '112/2026' },
  { id: 's5', tipo: 'pagamento', orgao: 'Gabinete do Governador', titulo: 'Locação de aeronave', credor: 'Céu Azul Táxi Aéreo', valor: 1.3e6, motivo: 'O maior pagamento do gabinete no ano.' },
] }
// salvos e marcas de exemplo (inventados): um com o valor mudado, um igual e um que sumiu da última rodada
const dia = 864e5
const salvos = {
  i2: { aba: 'mesa', titulo: 'Locação de veículos com motorista para a frota administrativa', orgao: 'Secretaria de Estado da Saúde', credor: 'Empresa Exemplo 2 Ltda', valor: 1.9e6, salvo_em: Date.now() - 9 * dia, por: 'Maria Exemplo' },
  c1: { aba: 'curva', titulo: 'Secretaria de Estado da Saúde em jun/2026', orgao: 'Secretaria de Estado da Saúde', valor: 38e6, salvo_em: Date.now() - 4 * dia, por: 'João Exemplo' },
  'x-antigo': { aba: 'absurdos', titulo: 'Medalhas comemorativas folheadas', orgao: 'Secretaria de Esportes', valor: 64e3, salvo_em: Date.now() - 20 * dia, por: 'Maria Exemplo' },
}
const marca = (marca: string, regra: string, palavra = '') => ({ marca, regra, aba: 'absurdos', titulo: 'exemplo', palavra, em: Date.now(), por: 'Maria Exemplo' })
const marcas = { m1: marca('errado', 'luxo', 'medalhas'), m2: marca('errado', 'luxo', 'medalhas'), m3: marca('errado', 'luxo', 'medalhas'), m4: marca('errado', 'luxo', 'medalhas'), m5: marca('errado', 'luxo', 'medalhas'), m6: marca('certo', 'luxo'), m7: marca('certo', 'luxo'),
  m8: marca('errado', 'mes'), m9: marca('errado', 'mes'), m10: marca('errado', 'mes'), m11: marca('certo', 'mes'), m12: marca('certo', 'preco'), m13: marca('certo', 'preco'), m14: marca('certo', 'Emergência repetida') }
const d = normalizar({ quem: 'topo', area: null, lugar: { tipo: 'estado', nome: 'Alagoas', uf: 'AL' }, resumo: { compras: 7749, valor: 2.1e10, graves: 4, atencao: 8, sem_alerta: 7737, pode_esperar: { n: 31, valor: 4.2e6, daria: [{ id: 'ambulancia', n: 12, nome: 'ambulâncias equipadas', um: 'ambulância equipada' }, { id: 'professor', n: 60, nome: 'professores por um ano', um: 'professor por um ano' }, { id: 'ubs', n: 2, nome: 'UBS novas', um: 'UBS nova' }] }, por_alerta: [{ nome: 'Compra de emergência', n: 6, valor: 3.1e6 }, { nome: 'Sem licitação', n: 4, valor: 1.4e6 }, { nome: 'Festa, evento ou buffet', n: 3, valor: 4e5 }, { nome: 'Publicidade', n: 2, valor: 7.4e5 }], secretarias: [{ sec: 'saude', nome: 'SECRETARIA DE ESTADO DA SAÚDE', n: 40, valor: 5e6, graves: 2, alertas: 5 }, { sec: 'seduc', nome: 'SECRETARIA DE ESTADO DA EDUCAÇÃO', n: 30, valor: 3e6, graves: 1, alertas: 4 }, { sec: 'uncisal', nome: 'UNCISAL', n: 10, valor: 2e5, graves: 2, alertas: 2 }, { sec: 'gab', nome: 'GABINETE DO GOVERNADOR', n: 5, valor: 5e4, graves: 0, alertas: 1 }] }, itens, gastos, curva, filtro, sem_regra, salvos, marcas, regua: [], fonte: 'exemplo', periodo: 'desde dezembro de 2025', coletado_em: Date.now(), aviso: '' })
const aba = (new URLSearchParams(location.search).get('aba') || 'mesa') as Parameters<typeof PaginaPente>[0]['abaInicial']
// "servidor" de mentira, só na memória da página
let banco = { salvos: { ...d.salvos }, marcas: { ...d.marcas } } as { salvos: Record<string, unknown>; marcas: Record<string, unknown> }
const enviar = async (c: Record<string, unknown>) => {
  const id = String(c.id), { [id]: _s, ...semS } = banco.salvos, { [id]: _m, ...semM } = banco.marcas
  if (c.acao === 'salvar') banco = { ...banco, salvos: { ...banco.salvos, [id]: { aba: c.aba, titulo: c.titulo, orgao: c.orgao, credor: c.credor, valor: c.valor, salvo_em: Date.now(), por: 'Maria Exemplo' } } }
  if (c.acao === 'tirar') banco = { ...banco, salvos: semS }
  if (c.acao === 'marcar') banco = { ...banco, marcas: c.marca ? { ...banco.marcas, [id]: { marca: c.marca, regra: c.regra, aba: c.aba, titulo: c.titulo, palavra: c.palavra, em: Date.now(), por: 'Maria Exemplo' } } : semM }
  return banco as never
}
createRoot(document.getElementById('r')!).render(<PaginaPente d={d} abaInicial={aba} enviar={enviar} />)
