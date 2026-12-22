'use strict'
/**
 * Dono 22/12: "daria para comprar 92 ambulância do SAMU, e o gasto com profissional para manter isso e toda logística?
 * isso tem que abranger outras áreas e serviços na saúde pensando sempre na economia e não em mais despesas ou exemplos
 * robotizados" e "isso é em todas as comparações do Nosso Time onde tiver".
 *
 * Regras daqui (as travas em functions/testar-dados-publicos.js e scripts/travas.mjs conferem):
 * 1) Nenhuma comparação oferece algo que cria gasto novo sem contar o custo de manter, com o período escrito
 *    (ambulância = compra + 1 ano de equipe, combustível e manutenção). UBS e creche novas não entram: viram gasto fixo.
 * 2) Primeiro os usos de uma vez só que economizam ou zeram fila (cirurgias da fila, mutirão de exames, remédio da rede,
 *    reformar o que já existe); a mesma área do contrato vem antes das outras.
 * 3) Cada tipo de contrato tem a sua lista e a sua explicação de "É necessário?" e "Impacto": nunca o mesmo trio para tudo.
 * 4) Todo valor tem a fonte pública escrita; quando é média ou varia, está marcado "aproximado".
 */

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/* Régua (valores públicos; quando mudar, trocar aqui e a data). Ordem não importa: cada tipo escolhe a sua. */
const REGUA = [
  { id: 'cirurgia_orto', area: 'saude', nome: 'cirurgias ortopédicas da fila (joelho, quadril, ombro)', um: 'cirurgia ortopédica da fila', valor: 8000, aprox: true,
    nota: 'média por cirurgia, com prótese ou placa quando precisa; gasto de uma vez, sem criar custo fixo',
    fonte: 'Tabela SUS (SIGTAP/DATASUS), cirurgias do sistema osteomuscular com órteses e próteses; aproximado, varia por procedimento' },
  { id: 'cirurgia_eletiva', area: 'saude', nome: 'cirurgias eletivas da fila (catarata, hérnia, vesícula)', um: 'cirurgia eletiva da fila', valor: 1500, aprox: true,
    nota: 'média por cirurgia, pagando acima da tabela como no programa federal de filas; gasto de uma vez',
    fonte: 'Tabela SUS (SIGTAP/DATASUS) e Programa Nacional de Redução das Filas (Ministério da Saúde, 2023); aproximado' },
  { id: 'ressonancia', area: 'saude', nome: 'ressonâncias em mutirão da fila de exames', um: 'ressonância em mutirão da fila', valor: 268.75,
    nota: 'valor da tabela SUS por exame; com prestador contratado, sem comprar aparelho',
    fonte: 'Tabela SUS (SIGTAP/DATASUS), ressonância magnética: R$ 268,75 por exame' },
  { id: 'farmacia', area: 'saude', nome: 'pessoas com remédio da farmácia básica por 1 ano', um: 'pessoa com remédio da farmácia básica por 1 ano', valor: 10.6, aprox: true,
    nota: 'remédios da atenção básica (pressão, diabetes, antibióticos) para a rede que já existe',
    fonte: 'Componente Básico da Assistência Farmacêutica (Ministério da Saúde): parte federal mais as contrapartidas mínimas de estado e município (R$ 2,36 cada) por habitante ao ano; aproximado' },
  { id: 'reforma_ubs', area: 'saude', nome: 'UBS que já existem reformadas', um: 'UBS que já existe reformada', valor: 400e3, aprox: true,
    nota: 'reforma de posto que já funciona (telhado, banheiros, elétrica); não cria equipe nova',
    fonte: 'Ministério da Saúde, programa Requalifica UBS (reforma); aproximado, varia pelo tamanho' },
  { id: 'reforma_escola', area: 'educacao', nome: 'escolas que já existem reformadas', um: 'escola que já existe reformada', valor: 1.2e6, aprox: true,
    nota: 'reforma de escola que já funciona (telhado, banheiros, elétrica, quadra); não cria gasto fixo novo',
    fonte: 'FNDE/PAR, referência de reforma de escola pública; aproximado, varia pelo tamanho' },
  { id: 'professor_ano', area: 'educacao', nome: 'professores por 1 ano (salário, 13º, férias e encargos)', um: 'professor por 1 ano (salário, 13º, férias e encargos)', valor: 5130.63 * (13 + 1 / 3) * 1.22, aprox: true,
    nota: 'conta 1 ano só; contratar de vez vira gasto todo ano',
    fonte: 'Piso do magistério 2026 (R$ 5.130,63, 40 h), com 13º, 1/3 de férias e cerca de 22% de encargos do empregador; aproximado' },
  { id: 'ambulancia_ano', area: 'saude', nome: 'ambulâncias do SAMU com 1 ano de equipe, combustível e manutenção', um: 'ambulância do SAMU com 1 ano de equipe, combustível e manutenção', valor: 289e3 + 12 * 30e3, aprox: true,
    nota: 'R$ 289 mil a compra + cerca de R$ 30 mil por mês para manter (equipe 24 horas, combustível, manutenção); depois do 1º ano o custo continua',
    fonte: 'Compra: Ministério da Saúde, Novo PAC (R$ 289 mil cada, mar/2025). Manutenção: custeio federal da Portaria GM/MS nº 1.010/2012 (R$ 12,5 mil por mês por ambulância básica), que cobre só parte; total aproximado' },
]
/*
 * Teto de cada comparação: acima disso o número passa do tamanho comum de uma fila ou de uma rede de estado do porte de
 * Alagoas (cerca de 300 escolas estaduais, algumas centenas de UBS, frota do SAMU de dezenas de ambulâncias) e a conta
 * deixa de ser realista; aí a lista passa para a próxima. Aproximado: ajustar quando houver a fila real do cliente.
 */
const TETO = { cirurgia_orto: 5000, cirurgia_eletiva: 20000, ressonancia: 20000, reforma_ubs: 400, reforma_escola: 300, professor_ano: 2000, ambulancia_ano: 50, farmacia: 5 /* anos */ }
for (const r of REGUA) r.teto = TETO[r.id]
const POR_ID = Object.fromEntries(REGUA.map((r) => [r.id, r]))
/* Habitantes (IBGE, Censo 2022) para dizer a farmácia básica em meses da rede inteira quando o cliente é conhecido. */
const HABITANTES = { 'estado:AL': 3127683, 'municipio:maceio': 957916 }

/* ---------- Tipo do contrato (pelo objeto, pelo nome da empresa e pela pasta) ---------- */
const FESTA = /\bshows?\b|apresentac[a-z]* artist|artistas?\b|festiv|\bfesta|festejo|patrocin|camarote|\bbanda\b|cantor|carnaval|reveillon|emancipac/
const PUBLI = /publicidade|propaganda|divulgac|visibilidade|marca do (estado|municipio)|marketing/
const ESPECIALIZADA = /ortoped|traumat|cirurg|hemodial|nefrolog|oncolog|cancer|radioterap|quimioterap|cardiolog|cardiac|neurolog|neurocir|oftalm|\buti\b|terapia intensiva|leito|internac|hospital|maternidade|obstetr|urgencia|emergencia medica|pronto.?socorro|\bupa\b|ambulatori|especialidad|clinica medica|anestesi|servicos? medicos|plantao medico|ortes|protes|opme/
const INSUMO_FORTE = /medicament|insumo|curativ|correlat|vacina|oxigenio|gases medicinais/
const INSUMO = /medicament|farmac|curativ|correlat|insumo|vacina|oxigenio|gases medicinais|laborator|exames?\b|diagnostic|imagem|tomograf|ressonanc|raio.?x|hemoderiv|sangue/
const SAUDE = /saude|\bsus\b|\bsamu\b|ambulanc|\bubs\b|posto de saude|enferm|medic|odontolog|fisioterap|psicolog|caps\b/
const EDUCACAO = /escola|escolar|ensino|aula|estudant|aluno|merenda|creche|educac|professor|didatic|transporte escolar|fardamento/
const SEGURANCA = /seguranca publica|policia|viatura|municao|colete|presidi|penitenc|bombeiro|defesa social/
const ALIMENTO = /aliment|refeic|leite|cesta basica|restaurante popular/
const ALUGUEL = /locacao de imove|aluguel de imove|locacao do imovel|locacao de predio/
const ADIAVEL = /moveis planejados|mobiliario|decorac|buffet|coquetel|brinde|evento|feira|convencao|gramado|estadio|passagens|agenciamento de viagens|veiculos executivos|trofeu|medalha/
const APOIO = /limpeza|conservacao|vigilancia|seguranca patrimonial|portaria|recepc|terceiriz|mao de obra|locacao de veiculo|veiculos|combustiv|manutencao predial|manutencao|informatica|software|sistema|telefon|internet|impressao|copia|reprograf|motorista|frota|lavanderia|grafica|consultoria|assessoria/
const AREA_SAUDE = /saude|sesau|\bsms\b|hospital|samu|hemoal/
const AREA_EDUCACAO = /educac|seduc|semed|ensino|escola/
const AREA_SEGURANCA = /seguranca|policia|bombeiro|ssp|defesa social|ressocializ/

/**
 * Tipo do contrato. O nome do contrato vem primeiro; quando só diz "Pagamentos a EMPRESA", o nome da empresa e a pasta
 * decidem (ex.: "Núcleo de Ortopedia e Traumatologia" na Secretaria da Saúde é saúde especializada, não "apoio").
 */
function categoria(objeto, secNome, area) {
  const o = sem(objeto)
  const s = sem(secNome) + ' ' + sem(area)
  if (FESTA.test(o)) return 'festa'
  if (PUBLI.test(o)) return 'publicidade'
  if (ALUGUEL.test(o)) return 'aluguel'
  if (INSUMO_FORTE.test(o)) return 'saude_insumo'
  if (ESPECIALIZADA.test(o)) return 'saude_especializada'
  if (INSUMO.test(o)) return 'saude_insumo'
  if (EDUCACAO.test(o)) return 'educacao'
  if (SEGURANCA.test(o)) return 'seguranca'
  if (ALIMENTO.test(o)) return 'alimento'
  if (SAUDE.test(o)) return 'saude'
  if (ADIAVEL.test(o)) return 'adiavel'
  if (APOIO.test(o)) return 'apoio'
  if (/\bagua\b|sanea|esgoto/.test(o)) return 'servico_essencial'
  if (AREA_SAUDE.test(s)) return 'saude'
  if (AREA_EDUCACAO.test(s)) return 'educacao'
  if (AREA_SEGURANCA.test(s)) return 'seguranca'
  return 'a_conferir'
}
/** Os três grupos antigos (contagens e filtros da tela continuam iguais). */
const CLASSE = { festa: 'adiavel', publicidade: 'adiavel', adiavel: 'adiavel', aluguel: 'meio', apoio: 'meio', a_conferir: 'meio',
  saude_especializada: 'essencial', saude_insumo: 'essencial', saude: 'essencial', educacao: 'essencial', seguranca: 'essencial', alimento: 'essencial', servico_essencial: 'essencial' }

/* "É necessário?" e "Impacto" de cada tipo, em português simples. */
const TEXTOS = {
  saude_especializada: { rotulo: 'Necessário, com conferência',
    texto: 'Serviço de saúde de média e alta complexidade (cirurgia, internação ou especialidade). Não dá para cortar sem deixar paciente sem atendimento: conferir a fila, o que foi feito mês a mês e se o pago bate com o contratado.',
    impacto: 'Se parar, os pacientes da fila da especialidade (cirurgias, consultas e exames) ficam sem atendimento. Antes de pagar mais, pedir a produção registrada no SUS (SIA e SIH) e o tamanho da fila.' },
  saude_insumo: { rotulo: 'Necessário',
    texto: 'Remédio, exame ou material usado direto no atendimento. Conferir o preço no Banco de Preços em Saúde e o estoque antes de comprar de novo.',
    impacto: 'Se faltar, para o atendimento na ponta. Comprar acima do consumo vence no estoque e é dinheiro perdido.' },
  saude: { rotulo: 'Necessário, com conferência',
    texto: 'Gasto da rede de saúde. Conferir o que foi entregue, em qual unidade, e a produção registrada no SUS.',
    impacto: 'Atraso pode afetar o atendimento da rede. Economia vem de preço e quantidade certos, não de corte no serviço.' },
  educacao: { rotulo: 'Necessário',
    texto: 'Ligado à escola (aula, merenda, transporte ou prédio). Conferir quantos alunos são atendidos e o preço por aluno.',
    impacto: 'Se faltar, o aluno sente na hora: aula, comida ou transporte. Conferir se o número de alunos bate com o Censo Escolar.' },
  seguranca: { rotulo: 'Necessário',
    texto: 'Ligado à segurança pública (polícia, presídio, bombeiro). Conferir a quantidade com o efetivo e o que já está em uso.',
    impacto: 'Se faltar, afeta o policiamento ou a custódia. Conferir se não há compra parada no almoxarifado.' },
  alimento: { rotulo: 'Necessário',
    texto: 'Comida para quem o serviço atende (escola, hospital, presídio ou programa social). Conferir número de refeições e preço por refeição.',
    impacto: 'Se faltar, quem depende da refeição fica sem. Preço por refeição acima do comum é onde mais se economiza.' },
  servico_essencial: { rotulo: 'Necessário',
    texto: 'Serviço básico (água, esgoto ou saneamento). Conferir a medição do que foi feito.',
    impacto: 'Se parar, a população sente na hora. Conferir medição e preço com obras parecidas.' },
  apoio: { rotulo: 'Apoio',
    texto: 'Serviço que mantém prédios e equipes funcionando (limpeza, vigilância, veículos, sistemas). Conferir quantidade e preço com o ano anterior e com outros órgãos.',
    impacto: 'Não atende a população direto, mas sem ele o serviço da ponta pode parar. A economia vem de contrato mais barato ou menor, não de corte.' },
  aluguel: { rotulo: 'Apoio',
    texto: 'Aluguel de imóvel. Conferir se existe prédio público vazio que sirva e quanto custa o metro quadrado na região.',
    impacto: 'Aluguel é gasto que não acaba. Trocar por prédio próprio ou público vazio economiza todo mês.' },
  festa: { rotulo: 'Pode esperar',
    texto: 'Show, festa ou patrocínio não é serviço que a população usa todo dia. Pedir à pasta o público e o retorno medido do que já foi gasto antes de repetir.',
    impacto: 'Nenhum atendimento direto à população. É o primeiro dinheiro a segurar quando falta para saúde, escola ou para pagar dívida.' },
  publicidade: { rotulo: 'Pode esperar',
    texto: 'Publicidade não é serviço que a população usa. Pedir o plano de mídia e o resultado medido das campanhas anteriores.',
    impacto: 'Nenhum atendimento direto à população. Pode ser reduzida sem prejuízo ao serviço.' },
  adiavel: { rotulo: 'Pode esperar',
    texto: 'Não é serviço que a população usa todo dia (evento, móvel, viagem, brinde). Pedir à pasta a justificativa e o que já existe.',
    impacto: 'Nenhum atendimento direto à população. Adiar não para nenhum serviço.' },
  a_conferir: { rotulo: 'A conferir',
    texto: 'Pelo nome do contrato não dá para saber se é atendimento direto ou apoio. Pedir à pasta o que é entregue e para quem.',
    impacto: 'Depende do que é entregue: pedir à pasta antes de decidir se pode esperar.' },
}

/* Lista de cada tipo: a mesma área primeiro, depois as outras. UBS e creche novas não entram em nenhuma (gasto fixo novo). */
const ORDEM = {
  saude_especializada: ['cirurgia_eletiva', 'ressonancia', 'farmacia', 'reforma_ubs'],
  saude_insumo: ['farmacia', 'ressonancia', 'cirurgia_eletiva'],
  saude: ['cirurgia_eletiva', 'reforma_ubs', 'farmacia', 'ressonancia'],
  educacao: ['reforma_escola', 'professor_ano', 'farmacia'],
  alimento: ['reforma_escola', 'farmacia', 'cirurgia_eletiva'],
  seguranca: ['reforma_escola', 'cirurgia_eletiva', 'farmacia'],
  servico_essencial: ['reforma_ubs', 'reforma_escola', 'cirurgia_eletiva'],
  festa: ['cirurgia_eletiva', 'reforma_escola', 'farmacia', 'reforma_ubs', 'ambulancia_ano'],
  publicidade: ['ressonancia', 'reforma_escola', 'cirurgia_eletiva', 'reforma_ubs', 'ambulancia_ano'],
  adiavel: ['reforma_ubs', 'cirurgia_eletiva', 'reforma_escola'],
  aluguel: ['reforma_escola', 'reforma_ubs', 'ressonancia'],
  apoio: ['reforma_ubs', 'ressonancia', 'reforma_escola'],
  a_conferir: ['ressonancia', 'reforma_escola', 'reforma_ubs'],
}
const ORTO = /ortoped|traumat|osteo|joelho|quadril|coluna|ortes|protes|opme/

/**
 * "Com esse dinheiro daria para": até 3 usos de uma vez que economizam ou zeram fila, cada um com a conta, o período e
 * a fonte. `lugar` (opcional) deixa a farmácia básica em meses da rede inteira do cliente.
 */
function comparar(v, cat = 'a_conferir', { objeto = '', lugar = null } = {}) {
  if (!(v > 0) || v >= 1e9) return []
  let ids = ORDEM[cat] || ORDEM.a_conferir
  if (cat === 'saude_especializada' && ORTO.test(sem(objeto))) ids = ['cirurgia_orto', 'farmacia', 'reforma_ubs', 'cirurgia_eletiva', 'ressonancia']
  ids = [...ids, ...ORDEM.a_conferir, 'farmacia', 'cirurgia_eletiva'].filter((x, k, l) => l.indexOf(x) === k) // valor grande: completa com outras de uma vez
  const hab = lugar ? HABITANTES[`${lugar.tipo}:${lugar.tipo === 'estado' ? lugar.uf : sem(lugar.nome)}`] : null
  const out = []
  for (const id of ids) {
    const r = POR_ID[id]
    let e = { id, n: Math.floor(v / r.valor), nome: r.nome, um: r.um, nota: r.nota, fonte: r.fonte, aprox: !!r.aprox }
    if (id === 'farmacia' && hab) {
      const mes = (hab * r.valor) / 12
      const meses = Math.floor(v / mes)
      const onde = lugar.tipo === 'estado' ? 'todo o estado' : 'toda a cidade'
      e = meses >= 24
        ? { ...e, n: Math.floor(meses / 12), nome: `anos de remédio da farmácia básica para ${onde}`, um: `ano de remédio da farmácia básica para ${onde}` }
        : { ...e, n: meses, nome: `meses de remédio da farmácia básica para ${onde}`, um: `mês de remédio da farmácia básica para ${onde}` }
    }
    const passa = id === 'farmacia' ? e.nome.startsWith('anos') && e.n > r.teto : r.teto && e.n > r.teto // farmácia: teto em anos
    if (e.n >= 1 && !passa) out.push(e)
    if (out.length === 3) break
  }
  return out
}

module.exports = { categoria, CLASSE, TEXTOS, comparar, REGUA, ORDEM, HABITANTES }
