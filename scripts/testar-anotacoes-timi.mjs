// Minhas anotações (dono 27/12 22h20): "anota que..." vira anotação; "me lembra de..." continua lembrete; o Timi responde as últimas;
// na tela grande sem a senha ele não conta nada. Também confere a senha (celular direto, tela grande com senha) e as peças da tela.
// Não toca no banco nem na internet. Rodar: node scripts/testar-anotacoes-timi.mjs (as travas também rodam).
import { readFileSync } from 'node:fs'
import { senha as daSenha } from './agente-carregar.mjs'
import { AGORA, base, conversa, SERVIDOR } from './testar-agente.mjs'

const falhas = [], confere = (nome, ok, veio) => { if (!ok) falhas.push(`${nome} | veio: ${JSON.stringify(veio)?.slice(0, 300)}`) }
const H = 3600e3, anotacoes = [
  { id: 'n1', texto: 'Pedir à Infraestrutura o orçamento da cobertura da quadra', em: AGORA - 2 * H, origem: 'timi' },
  { id: 'n2', texto: 'Número do processo da reforma do posto', em: AGORA - 26 * H, origem: 'escrita', fixada: true },
  { id: 'n3', texto: 'Reunião com os diretores toda sexta às 8h', em: AGORA - 4 * H, origem: 'timi' },
]
const comAs = (mais = {}) => ({ vida: { ...base.vida, anotacoes, anotacoesTrancadas: false, ...mais } })
const relogio = Date.now; Date.now = () => AGORA
try {
  const um = (f, mais) => conversa([f], mais)[0]
  // guardar
  for (const [f, texto] of [['anota que o fornecedor do gás muda em janeiro', 'O fornecedor do gás muda em janeiro'], ['Anota aí: a senha do wi-fi da sala 2 está com a Rita', 'A senha do wi-fi da sala 2 está com a Rita'],
    ['guarda para mim o número do contrato 45/2026', 'O número do contrato 45/2026'], ['minhas anotações: ligar para o conselho sobre a merenda', 'Ligar para o conselho sobre a merenda'],
    ['anota nas minhas anotações que a reunião de sexta foi boa', 'A reunião de sexta foi boa'], ['cria uma anotação: trocar a lâmpada do corredor', 'Trocar a lâmpada do corredor']]) {
    const r = um(f); confere(`guarda: ${f}`, r.j?.formato === 'anotacao' && r.nome === 'Anotação' && r.v?.texto === texto, r.j ? { formato: r.j.formato, v: r.v, nome: r.nome } : r.texto)
  }
  { const r = um('anota que o fornecedor muda', SERVIDOR); confere('o Servidor(a) também anota', r.j?.formato === 'anotacao', r.j?.formato) }
  { const [a, b] = conversa(['anota para mim', 'o carro da secretaria vai para a revisão']); confere('anota sem dizer o quê: pergunta e guarda', /Anotar o quê/.test(a.texto) && b.j?.formato === 'anotacao' && /revisão/.test(b.v?.texto ?? ''), [a.texto, b.j?.formato, b.v]) }
  // continua como era: lembrete e comando
  for (const [f, formato] of [['me lembra de ligar para o Conselho na terça', 'lembrete'], ['anota pra mim comprar remédio hoje', 'lembrete'], ['não me deixe esquecer de pagar a conta', 'lembrete'], ['anota uma tarefa: responder o ofício da OAB até quinta', 'simples'], ['anota um lembrete: pagar a conta de luz amanhã', 'lembrete']])
    { const r = um(f); confere(`não é anotação: ${f}`, r.j?.formato === formato, r.j?.formato ?? r.texto) }
  // responder
  { const r = um('quais as minhas últimas anotações?', comAs()); confere('últimas anotações: a mais nova primeiro', r.j?.formato === 'resposta' && /orçamento da cobertura/.test(r.texto) && r.texto.indexOf('orçamento') < r.texto.indexOf('diretores') && r.texto.indexOf('diretores') < r.texto.indexOf('processo'), r.texto) }
  { const r = um('qual foi a minha última anotação?', comAs()); confere('a última', /^A última foi/.test(r.texto) && /orçamento/.test(r.texto) && !/processo/.test(r.texto), r.texto) }
  { const r = um('o que eu anotei hoje?', comAs()); confere('o que anotei hoje', /Hoje você anotou 2/.test(r.texto) && !/processo/.test(r.texto), r.texto) }
  { const r = um('minhas anotações fixadas', comAs()); confere('as fixadas', /processo/.test(r.texto) && !/orçamento/.test(r.texto), r.texto) }
  { const r = um('quais minhas anotações?', comAs({ anotacoes: [] })); confere('sem anotação', /ainda não tem anotação/.test(r.texto), r.texto) }
  // tela grande sem a senha: não diz nada das anotações
  { const r = um('quais as minhas últimas anotações?', comAs({ anotacoesTrancadas: true })); confere('trancada: pede a senha e não conta', /senha/.test(r.texto) && !/orçamento|processo|diretores/.test(r.texto) && r.j?.abrir === 'anotacoes', r.texto) }
  { const r = um('abre minhas anotações'); confere('abrir a tela', r.j?.abrir === 'anotacoes', r.j) }
  // com as palavras de cada um (dono 27/12 23h24): procurar, contar e dizer onde se mexe
  for (const [f, tem, naoTem] of [['tem alguma anotação sobre o orçamento?', /orçamento/, /diretores|processo/], ['acha a anotação do posto', /processo/, /orçamento/], ['quantas anotações eu tenho?', /Você tem 3 anotações/, /xx/],
    ['o que você guardou para mim?', /orçamento[^]*diretores[^]*processo/, /xx/], ['meu bloco de notas', /últimas anotações/, /xx/], ['tem anotação sobre merenda?', /^Não achei anotação sobre isso/, /orçamento/], ['apaga a última anotação', /toque na anotação e em Apagar/, /orçamento/],
    ['transforma a anotação em lembrete', /Virar lembrete/, /xx/], ['qual minha primeira anotação?', /^A primeira foi[^]*processo/, /orçamento/]]) { const r = um(f, comAs()); confere(`lê: ${f}`, r.j?.formato === 'resposta' && tem.test(r.texto) && !naoTem.test(r.texto), r.texto) }
  { const r = um('acha a anotação do posto', comAs({ anotacoesTrancadas: true })); confere('procurar com a tela trancada não conta nada', /senha/.test(r.texto) && !/processo/.test(r.texto), r.texto) }
  // senha (fotos do dono 27/12 23h22): não guarda, não repete e não vira nada, nem com pergunta no ar
  for (const [f, segredo] of [['Guarda esse senha 1235', '1235'], ['Guarde essa senha 12345', '12345'], ['anota que a senha do wi-fi é maria@2020', 'maria@2020'], ['minha senha é flamengo', 'flamengo'], ['me lembra que a senha do banco é 998877', '998877'], ['minha senha é 1 2 3 4', '1 2 3 4'],
    ['a senha do gov.br é Jose2026', 'Jose2026'], ['12345 é minha senha', '12345'], ['Ana, trocar a senha do wi-fi para 12345678 até sexta', '12345678']]) {
    const r = um(f); confere(`senha não é guardada: ${f}`, r.j?.formato === 'resposta' && /^Eu não guardo senhas/.test(r.texto) && !JSON.stringify(r.j).includes(segredo), r.j)
    confere(`senha coberta na conversa: ${f}`, daSenha.cobreSenha(f) === 'Senha ••••••', daSenha.cobreSenha(f)) }
  { const l = conversa(['Guarde essa senha 12345', 'É uma senha !']); confere('"É uma senha!"', l.every((r) => /^Eu não guardo senhas/.test(r.texto)), l.map((r) => r.texto)) }
  confere('depois da recusa, o número sozinho também é coberto', daSenha.cobreSenha('4321', daSenha.respostaDaSenha('pedido')) === 'Senha ••••••' && daSenha.cobreSenha('4321') === '4321', '')
  for (const f of ['Como troco a minha senha?', 'Esqueci a senha de 6 dígitos, e agora?', 'me lembra de trocar a senha amanhã às 10h', 'Anota aí: a senha do wi-fi da sala 2 está com a Rita', 'anota que a senha do banco vence dia 15']) confere(`não é senha dita: ${f}`, daSenha.falaDeSenha(f) === null, daSenha.falaDeSenha(f))
} finally { Date.now = relogio }

// o que vai para o Timi da Meta: trancada, nenhuma anotação sai do aparelho
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const timi = ler('src/lib/timi.ts'), vida = ler('src/lib/vidaTimi.ts'), senha = ler('src/lib/anotacoesSenha.ts'), tela = ler('src/telas/Anotacoes.tsx'), srv = ler('functions/timi.js'), cv = ler('functions/comandoVoz.js')
confere('trancada: o pedido ao servidor vai sem anotações', /anotacoes: v\.anotacoesTrancadas \? \[\] :/.test(timi), '')
confere('trancada: nem se leem do banco', /livres \? uma<Anotacao\[\]>/.test(vida) && /anotacoesTrancadas: !livres/.test(vida), '')
confere('senha: celular abre direto, tela grande pede', /export const pedeSenhaNo = \(d: Dispositivo\) => d !== 'celular'/.test(senha) && /pedirSenha\('Abrir Minhas anotações\.'\)/.test(senha) && /janelaDoPainel\(/.test(senha), '')
confere('tela: tranca de novo parada e pede a senha ao entrar', /destrancarAnotacoes\(\)\.then\(setLivre\)/.test(tela) && /if \(!anotacoesLivres\(\)\) setLivre\(false\)/.test(tela) && /useAnotacoes\(livre && !espelho \? eu\.id : ''\)/.test(tela), '')
confere('tela: no Entrar como não abre', /if \(espelho\) return/.test(tela), '')
confere('servidor: o Timi sabe guardar e responder', /FORMATOS_TIMI = \[\.\.\.FORMATOS, 'anotacao'\]/.test(cv) && /j\.formato === 'anotacao'/.test(cv) && /ANOTAÇÕES DA PESSOA/.test(srv), '')
// a tela cobre a fala antes de pôr na conversa, e responde antes de qualquer outro caminho (formulário, dados, servidor)
{ const t = ler('src/telas/ComandoVoz.tsx'), i = t.indexOf('const senha = falaDeSenha(disse, antesDele)')
  confere('tela: a fala com senha entra coberta', /const dela: Fala = \{ de: 'eu', texto: cobreSenha\(corpo\.texto, antesDele\)/.test(t), '')
  confere('tela: a senha é vista antes do formulário e do resto', i > 0 && i < t.indexOf('ajustarFicha(disse, aberta.campos') && i < t.indexOf('responderGestao(semOfensa(disse)') && i < t.indexOf('aoTimi({ texto: disse'), i) }
console.log(falhas.length ? falhas.map((x) => 'FALHOU ' + x).join('\n') : 'Minhas anotações: o Timi guarda, responde e respeita a senha.')
if (falhas.length) process.exit(1)
