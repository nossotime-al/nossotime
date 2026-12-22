// 13/12 (dono): trava da "Entrar como" (o dono entrando como um cliente ou usuário pelo Time ADM).
// Cada linha confere que uma proteção continua no código; se alguma sumir, a publicação para.
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ler = (f) => { try { return readFileSync(new URL('../' + f, import.meta.url), 'utf8') } catch { return '' } }
const falhas = []
const trava = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
const tem = (f, ...re) => { const t = ler(f); return Boolean(t) && re.every((r) => r.test(t)) }
const semCodigo = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

// servidor
const esp = semCodigo(ler('functions/espelho.js'))
trava('Só o dono (e-mail conferido, fora de outra entrada) abre a entrada', /u\.email === DONO && u\.email_verified === true && !u\.espelho/.test(esp) && /if \(!ehDono\(u\)\) throw erro\(403/.test(esp))
// pacotão item 6 (dono 21/12): entrar como a pessoa abre direto, sem senha; só o dono e com registro
trava('A entrada abre direto, sem senha, só para o dono', !/await conferirPin\(db, u\.uid, pin\)/.test(esp) && /if \(!ehDono\(u\)\) throw erro\(403, 'Só o dono do sistema entra como outra pessoa\.'\)/.test(esp))
trava('Confere que a pessoa está no app e na secretaria escolhidos', /orgaos\/\$\{org\}\/usuarios\/\$\{alvo\}/.test(esp) && /instituicoes\/\$\{inst\}\/orgaos\/\$\{org\}\/membros\/\$\{alvo\}/.test(esp))
trava('Conta bloqueada e a conta do próprio dono ficam de fora', /pessoa\.disabled\) throw/.test(esp) && /alvo === u\.uid/.test(esp))
trava('Entrada tem prazo e fica registrada', /ate: agora \+ DURACAO/.test(esp) && /seguranca\/espelho\/\$\{id\}/.test(esp) && /seguranca\/espelho_ativo\/\$\{alvo\}\/\$\{id\}/.test(esp))
trava('Sair da entrada nunca derruba o login da pessoa de verdade', !/revokeRefreshTokens/.test(esp))
// dono 22/12: "No time Adm entra sem senha em tudo, sem exceção"
trava('Dentro da entrada pelo Time ADM nada pede senha (servidor)', !/conferirPin\(db, e\.por, corpo\.pin\)/.test(esp) && /async function conferirSenhaDe\(db, u, pin\) \{\n  const e = u && u\.espelho\n  if \(e\) \{ donoDaSenha\(u\); return \}/.test(ler('functions/apagar.js')))
const passe = semCodigo(ler('functions/passe.js'))
trava('Login único: passe da entrada sai marcado e não vale vencido', /createCustomToken\(uid, \{ espelho \}\)/.test(passe) && /Number\(espelho\.ate\) > Date\.now\(\)/.test(passe))
trava('Login único: "Ir para o outro" de dentro da entrada mantém marca e prazo', /if \(u\.espelho\)/.test(passe) && /Number\(u\.espelho\.ate\) > Date\.now\(\)/.test(passe) && /passe\.espelho = u\.espelho/.test(passe))
const apagar = semCodigo(ler('functions/apagar.js'))
trava('Apagar dentro da entrada não pede senha e recusa entrada vencida; fora dela, a senha da própria pessoa', (apagar.match(/await conferirSenhaDe\(db, u, pin\)/g) ?? []).length === 2 && /await conferirPin\(db, u\.uid, pin\)\n\}/.test(apagar) && /Number\(e\.ate\) > Date\.now\(\)/.test(apagar))
const vig = semCodigo(ler('functions/vigias.js'))
trava('Registro e avisos de segurança marcam o que foi feito durante a entrada', /const espelho = await entradaDoDono\(autor, em\)/.test(vig) && /entradaDoDono\(extra\.autor, em\)/.test(vig))
trava('Função entrarComo carregada e publicada', tem('functions/index.js', /require\('\.\/espelho'\)/) && tem('functions/publicar-acoes.sh', /deploy entrarComo/))

// app
const main = ler('src/main.tsx')
trava('A marca da aba roda antes de tudo (primeiro import)', /^(?:\/\/.*\n)*import '\.\/lib\/espelhoAba'/.test(main) && /montarFaixaEspelho\(\)/.test(main))
trava('Login da entrada fica só na aba (não mexe no login do dono)', tem('src/lib/firebase.ts', /ABA_ESPELHO \? initializeAuth\(app, \{ persistence: browserSessionPersistence/))
trava('Escolhas feitas na entrada não mudam o aparelho do dono', tem('src/lib/espelhoAba.ts', /defineProperty\(window, 'localStorage'/))
trava('Na entrada a pessoa não aparece online, nem tem avisos apagados ou lidos', tem('src/lib/dados.ts', /marcarPresenca[^\n]*\n[^\n]*\n\s*if \(emEspelho\(\)\) return/, /limparAvisosAntigos\(uid: string\) \{\n\s*if \(emEspelho\(\)\) return/, /marcarLida = [^\n]*emEspelho\(\) \?/)
  && tem('src/lib/notificacoes.ts', /if \(emEspelho\(\)\) return[^\n]*\n\s*await update\(no\('avisos'/) && tem('src/lib/fixados.ts', /fecharFixado = [^\n]*emEspelho\(\) \?/))
trava('Na entrada os avisos da pessoa não vão para o aparelho do dono', tem('src/lib/push.ts', /registrarPush\(uid: string\) \{\n\s*if \(emEspelho\(\)\) return/))
trava('Na entrada não abrem as janelas de visto e ciência da pessoa', tem('src/App.tsx', /\{!espelho && <AvisoVisualizei/, /\{!espelho && <JanelaCiencia/, /\{!espelho && <JanelaCobranca/))
trava('Senha de 6 dígitos na entrada: a do dono, no servidor; nunca cria para a pessoa', tem('src/telas/PedirSenha.tsx', /if \(emEspelho\(\)\) \{ setTem\(true\); return \}/, /else if \(emEspelho\(\)\) await conferirPinDoDono\(pin\)/))
trava('Senha e 2 etapas da pessoa travadas na entrada', tem('src/telas/BlocoSenha.tsx', /if \(emEspelho\(\)\) return/) && tem('src/telas/BlocoDuasEtapas.tsx', /if \(emEspelho\(\)\) return/))
trava('Sair, na entrada, fecha a entrada (e não o login da pessoa)', tem('src/lib/acesso.ts', /export const sair = async \(\) => \{ if \(emEspelho\(\)\) return sairDoEspelho\(\)/))
trava('Ir para o Time em Campo de dentro da entrada continua na entrada', tem('src/lib/passe.ts', /\(emEspelho\(\) \? '&espelho=1' : ''\)/))
trava('Faixa da entrada sempre visível, com Sair e prazo', tem('src/telas/FaixaEspelho.tsx', /sairDoEspelho\('botao'\)/, /fecha em \{falta\(restam\)\}/) && tem('src/lib/espelho.ts', /sairDoEspelho\('prazo'\)/))

// robô: as funções do servidor rodam de verdade com banco de mentira (14 situações)
{
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../functions/testar-espelho.mjs', import.meta.url))], { encoding: 'utf8' })
  const ultimas = (r.stdout || '').trim().split('\n').slice(-1)[0] || ''
  trava(`Robô do servidor da "Entrar como" (${ultimas})`, r.status === 0)
  trava('Robô da "Entrar como" não falha por sorteio (limpeza de meses velhos fica fora do teste)', /Math\.random = \(\) => 0\.5/.test(readFileSync(fileURLToPath(new URL('../functions/testar-espelho.mjs', import.meta.url)), 'utf8')))
  if (r.status !== 0) console.error((r.stdout || '') + (r.stderr || ''))
}

if (falhas.length) { console.error(`\n${falhas.length} trava(s) da "Entrar como" falharam: uma proteção sumiu do código.`); process.exit(1) }
console.log('\nTravas da "Entrar como": todas ok.')
