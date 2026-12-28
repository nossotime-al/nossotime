// 14/12 (dono): "Toda grande ação que for mudar algo importante em todo o sistema Nosso Time tem que ter senha."
// Trava: cada ação importante abaixo tem de chamar pedirSenha (senha de 6 dígitos) antes de gravar.
// Se alguém tirar a senha de uma delas, ou a ação mudar de lugar sem a senha, a publicação para.
// A ação "Configurar ação padrão" tem trava própria em scripts/travas.mjs.
import { readFileSync } from 'node:fs'

const ler = (f) => { try { return readFileSync(new URL('../' + f, import.meta.url), 'utf8') } catch { return '' } }
const falhas = []
const trava = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }

/**
 * Confere que toda linha (fora dos imports) onde a ação é chamada tem pedirSenha na mesma linha
 * ou nas 2 linhas logo acima (forma "if (!(await pedirSenha(...))) return"). Precisa achar a ação pelo menos uma vez.
 */
function comSenha(arquivo, chamada, painel = false) {
  const linhas = ler(arquivo).split('\n')
  const achadas = linhas.map((l, i) => [l, i]).filter(([l]) => chamada.test(l) && !/^\s*import\b/.test(l) && !/^\s*(\/\/|\*)/.test(l))
  if (!achadas.length) return false
  return achadas.every(([, i]) => linhas.slice(Math.max(0, i - 2), i + 1).some((l) => (painel ? /pedirSenha\(|senhaDoPainel\(/ : /pedirSenha\(/).test(l)))
}

const A = 'src/telas/'
const acoes = [
  // Acessos e convites (tela ADM)
  ['ADM: gerar convite de acesso', A + 'Adm.tsx', /criarConvite\(/],
  ['ADM: revogar convite', A + 'Adm.tsx', /revogarConvite\(/],
  ['ADM: apagar convite', A + 'Adm.tsx', /apagarConvite\(/],
  ['ADM: mudar função, setor, ADM, TV ou ativar/desativar pessoa', A + 'Adm.tsx', /mudarMembro\(/],
  ['ADM: pôr ou tirar do Gabinete', A + 'Adm.tsx', /marcarGabinete\(/],
  ['ADM: mandar link de nova senha para outra pessoa', A + 'Adm.tsx', /redefinirSenha\(/],
  ['ADM: criar setor', A + 'Adm.tsx', /criarSetor\(/],
  ['ADM: restaurar da lixeira', A + 'Adm.tsx', /restaurar\(x\)/],
  ['ADM: apagar da lixeira de vez', A + 'Adm.tsx', /apagarDeVez\(/],
  // Painel de todos (config/blocos e config/posicoes)
  ['Painel de todos: entrar em "Editar painel"', A + 'PainelEstilo.tsx', /setEditando\(true\)/],
  ['Painel de todos: restaurar posições', A + 'PainelEstilo.tsx', /remove\(no\('config', 'posicoes'\)\)/],
  ['Painel de todos: pôr bloco (ADM)', A + 'PainelEstilo.tsx', /push\(no\('config', 'blocos'\), \{ titulo/],
  ['Painel de todos: tirar bloco (ADM)', A + 'PainelEstilo.tsx', /remove\(no\('config', 'blocos', b\.id\)\)/],
  ['Painel de todos: novo cartão', A + 'NovoCartao.tsx', /push\(no\('config', 'blocos'\)/],
  ['Painel de todos: pôr complemento', A + 'Complementos.tsx', /push\(no\('config', 'blocos'\)/],
  ['Painel de todos: tirar complemento', A + 'Complementos.tsx', /remove\(no\('config', 'blocos', b\.id\)\)/],
  // Avisos para todos
  ['Aviso geral: mandar', A + 'AvisosFixados.tsx', /await enviarFixado\(/],
  ['Aviso geral: retirar', A + 'AvisosFixados.tsx', /await retirarFixado\(/],
  // Excluir e tirar
  ['Excluir comando/tarefa', A + 'ItemTela.tsx', /excluirItem\(/],
  ['Central: apagar projeto', A + 'CentralArvore.tsx', /try \{ await apagarProjeto\(/],
  ['Central: apagar objetivo', A + 'CentralArvore.tsx', /await apagarMeta\(/],
  ['Central: deixar de acompanhar', A + 'CentralAcompanho.tsx', /tirarDaCentral\(/],
  ['Excluir reunião', A + 'Reunioes.tsx', /excluirReuniao\(/],
  ['Tirar da agenda oficial', A + 'AgendaOficial.tsx', /remove\(noAgenda\(org, c\.id\)\)/], // 28/12: tirarCompromisso, o mesmo na tela grande e no celular
  ['Apagar lembrete', A + 'Abertos.tsx', /apagarAberto\(/],
  ['Travar/destravar a tela', A + 'BloqueioTela.tsx', /\$\{vai \? 'Travar' : 'Destravar'\}/],
  ['Tirar do painel e da Sala', A + 'Fixados.tsx', /desafixar\(f\.id\)/],
  // dono 21/12 (19h51): "não precisa mais ter senha para tirar ou colocar um cartão do banco. A senha vai ser no próprio
  // banco... Mesma coisa do adicionar ao painel". A senha é para ENTRAR no Banco e no "Adicionar ao painel" (e no de cada
  // espaço da Sala); pôr e tirar lá dentro não pedem senha (trava própria em scripts/travas.mjs).
  ['Banco: abrir o Banco do painel', A + 'MesaEditavel.tsx', /setGaveta\(true\)/, true],
  ['Adicionar ao painel: abrir', A + 'MesaEditavel.tsx', /\) setAdd\(true\)/, true],
  ['Adicionar ao painel do espaço da Sala: abrir', A + 'Sala.tsx', /\) setTrocando\(slot\)/, true],
  ['Painel: tirar bloco (vai para o Banco ou lixeira)', A + 'MesaEditavel.tsx', /ocultos: \[\.\.\.\(x\.ocultos \?\? \[\]\), p\.id\]/, true],
  ['Painel: devolver da lixeira', A + 'MesaEditavel.tsx', /devolver\(id\) \}\}>/, true],
]
// dono 22/12 (17h25): no Banco e no painel vale senhaDoPainel (pede a senha ao entrar e de novo após 2 min sem uso)
for (const [nome, arq, re, painel] of acoes) trava(`${nome} pede a senha de 6 dígitos`, comSenha(arq, re, painel))

// senhaDoPainel não pode virar "sempre sim": bloqueado, pede a senha de verdade
trava('Banco e painel: senhaDoPainel pede a senha quando bloqueado', /const ok = await pedirSenha\(motivo\)/.test(ler('src/lib/senhaPainel.ts')))
// a janela da senha tem de estar no app, senão pedirSenha nunca responde
trava('Janela da senha montada no app', /<JanelaSenha \/>/.test(ler('src/App.tsx')))
// a senha não pode virar "sempre sim"
const ps = ler(A + 'PedirSenha.tsx')
trava('pedirSenha confere a senha de verdade (confirmarPin / senha do dono na entrada)', /await confirmarPin\(db, uid, pin\)/.test(ps) && /await conferirPinDoDono\(pin\)/.test(ps))

if (falhas.length) { console.error(`\n${falhas.length} ação(ões) importante(s) sem senha. A publicação não acontece.`); process.exit(1) }
console.log('\nTodas as ações importantes pedem a senha de 6 dígitos.')
