// Minhas anotações (dono 27/12 22h20): "anota que..." vira anotação; "me lembra de..." continua lembrete; o Timi responde as últimas;
// na tela grande sem a senha ele não conta nada. Também confere a senha (celular direto, tela grande com senha) e as peças da tela.
// Não toca no banco nem na internet. Rodar: node scripts/testar-anotacoes-timi.mjs (as travas também rodam).
import { readFileSync } from 'node:fs'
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
console.log(falhas.length ? falhas.map((x) => 'FALHOU ' + x).join('\n') : 'Minhas anotações: o Timi guarda, responde e respeita a senha.')
if (falhas.length) process.exit(1)
