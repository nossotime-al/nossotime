/*
 * Comando por voz (dono 08/12, Modelo C): no celular a pessoa fala (ou escreve), pode mandar fotos, e a IA monta o
 * comando: tipo (comando, monitoramento ou obra), para quem, responsável, título, descrição, prazo, urgência e local.
 * A IA só entende o pedido. Quem cria o comando é o app, com as mesmas regras do formulário manual.
 * 14/12 (dono): a IA também reconhece REUNIÃO e LEMBRETE. Reunião não vira comando: o app abre o formulário de
 * Reuniões já preenchido. Se faltar data/hora ou participantes da reunião, a IA devolve uma pergunta (campo
 * "pergunta") e o app pergunta antes de montar; a resposta volta junto com o que já foi dito (campo "antes").
 * A lista de pessoas vem do app (as mesmas que a pessoa já pode marcar na tela); a IA só pode escolher ids dessa lista.
 */
const admin = require('firebase-admin')

const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const DONO = 'bene.jr84@gmail.com'
const MAX_B64 = 4 * 1024 * 1024
const IMG = /^image\/(jpeg|png|webp)$/
const AUD = /^audio\/(webm|ogg|mp4|mpeg|aac|wav|x-m4a|m4a)$/
const NIVEIS = ['normal', 'media', 'urgente']
const FORMATOS = ['simples', 'monitoramento', 'obra', 'reuniao', 'lembrete']
const PRIOR = ['baixa', 'normal', 'alta', 'urgente']
const txt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

async function podeCriar(u, inst, org) {
  if (u.email === DONO && u.email_verified) return true
  const db = admin.database()
  if ((await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true) return true
  if ((await db.ref(`instituicoes/${inst}/gabinete/${u.uid}`).get()).exists()) return true
  return (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}/ativo`).get()).val() === true
}

async function comandoVoz({ u, inst, org, corpo, comLimite }) {
  if (!(await podeCriar(u, inst, org))) throw Object.assign(new Error('Você não faz parte desta equipe.'), { codigo: 403 })
  const texto = txt(corpo.texto, 3000)
  const audio = corpo.audio && AUD.test(String(corpo.audio.mime)) && typeof corpo.audio.b64 === 'string' && corpo.audio.b64.length < MAX_B64 ? corpo.audio : null
  const fotos = (Array.isArray(corpo.fotos) ? corpo.fotos : []).filter((f) => f && IMG.test(String(f.mime)) && typeof f.b64 === 'string' && f.b64.length < MAX_B64 / 2).slice(0, 4)
  if (!texto && !audio) throw Object.assign(new Error('Fale ou escreva o que você quer.'), { codigo: 400 })
  const pessoas = (Array.isArray(corpo.pessoas) ? corpo.pessoas : []).filter((p) => p && idOk(p.id)).slice(0, 800)
    .map((p) => ({ id: p.id, nome: txt(p.nome, 80), cargo: txt(p.cargo, 80), setor: txt(p.setor, 80), secretaria: txt(p.secretaria, 100), usuario: txt(p.usuario, 40) }))
  if (!pessoas.length) throw Object.assign(new Error('Não há ninguém que você possa marcar agora.'), { codigo: 400 })
  const podeObra = corpo.pode_obra === true
  const podeLembrete = true // dono 14/12: todo perfil cria lembrete (Servidor e gabinetes também), como no formulário manual
  const antes = txt(corpo.antes, 4000)
  const nomeTipo = corpo.nome_tipo === 'Tarefa' ? 'Tarefa' : 'Comando'
  const agora = new Date()
  const hoje = agora.toLocaleString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const lista = pessoas.map((p) => `${p.id} | ${p.nome} | ${p.cargo || '-'} | ${p.setor || '-'} | ${p.secretaria || '-'}${p.usuario ? ` | @${p.usuario}` : ''}`).join('\n')
  const partes = [
    { text: [
      `Você monta um ${nomeTipo} (ordem de serviço) de um app de gestão pública brasileira a partir do que o chefe falou${audio ? ' no áudio' : ''}${texto ? ' e/ou escreveu' : ''}${fotos.length ? ' e das fotos que ele mandou' : ''}.`,
      `Agora é ${hoje} (horário de Maceió).`,
      'Responda SÓ com JSON neste formato:',
      '{"transcricao":"o que a pessoa falou, palavra por palavra (vazio se não houver áudio)","formato":"simples|monitoramento' + (podeObra ? '|obra' : '') + '|reuniao' + (podeLembrete ? '|lembrete' : '') + '","pessoas":["id"],"responsavel":"id","titulo":"","descricao":"","prazo":"AAAA-MM-DDTHH:MM","data_dita":true,"nivel":"normal|media|urgente","prioridade":"baixa|normal|alta|urgente","local":"","link":"","duvida":"","pergunta":""}',
      'Regras:',
      `- formato: "reuniao" quando a pessoa quer marcar/agendar/convocar uma REUNIÃO (ou encontro, conversa marcada, videochamada) com alguém; "monitoramento" quando pedir monitoramento/acompanhamento com porcentagem${podeObra ? '; "obra" quando for monitoramento de obra' : ''}${podeLembrete ? '; "lembrete" quando for um lembrete para a própria pessoa, sem mandar para ninguém ("me lembre de", "anota para mim")' : ''}; senão "simples" (${nomeTipo}).`,
      '- Se for "reuniao": pessoas = os participantes; titulo = o assunto da reunião; descricao = a pauta (os tópicos que a pessoa citou, um por linha, começando com "- "); prazo = dia e hora da reunião; data_dita = true só se a pessoa disse (em qualquer parte da conversa) o dia da reunião (hora sem dia não basta; dia sem hora: use 09:00); local = sala/lugar se disse; link = endereço da reunião online se disse. Se a pessoa NÃO disse o dia, ou NÃO deu para saber quem participa, escreva em "pergunta" UMA pergunta curta e educada pedindo só o que falta (ex.: "Para qual dia e horário é a reunião?" ou "Quem vai participar da reunião?"). Senão "pergunta" vazio.',
      podeLembrete ? '- Se for "lembrete": pessoas vazio; titulo = o que lembrar; prazo = o dia do lembrete (sem dia dito, hoje); prioridade conforme a urgência dita (senão "normal").' : '',
      '- Para os outros formatos, "pergunta" fica vazio.',
      '- pessoas: só ids da LISTA abaixo. Ache pelo nome, apelido, @usuário, cargo, setor ou secretaria (ex.: "chefe do almoxarifado da Saúde" = pessoa do setor Almoxarifado da secretaria de Saúde com cargo de chefe/setor). Se pediu "o secretário de Educação", é o cargo Secretário(a) da secretaria de Educação. Nunca invente id.',
      '- responsavel: o id principal (o primeiro citado ou o chefe da tarefa), sempre um dos ids de pessoas.',
      '- titulo: curto e claro, até 80 letras, começando com verbo. descricao: o pedido completo, com detalhes que a pessoa deu e o que as fotos mostram, em português simples.',
      '- prazo: converta "amanhã", "sexta", "dia 20", "em 3 dias" para data e hora. Sem hora dita, use 18:00. Sem prazo dito, use 2 dias a partir de agora às 18:00. Nunca no passado.',
      '- nivel: "urgente" se disser urgente/imediato/hoje; "media" se disser importante/prioridade; senão "normal".',
      '- local: só se for obra ou citar um lugar (escola, unidade, rua).',
      '- duvida: se não deu para saber para quem vai (nenhuma pessoa da lista bate, ou duas batem igual), explique em uma frase curta; senão vazio.',
      'LISTA (id | nome | cargo | setor | secretaria | usuário):',
      lista,
      antes ? `\nCONVERSA ATÉ AQUI (o que a pessoa já tinha dito e a pergunta que o app fez; use tudo junto com a resposta nova):\n${antes}` : '',
      texto ? `\nO QUE A PESSOA ESCREVEU/FALOU${antes ? ' AGORA (resposta)' : ''}:\n${texto}` : '',
    ].join('\n') },
  ]
  if (audio) { partes.push({ text: 'ÁUDIO DA PESSOA:' }); partes.push({ inline_data: { mime_type: audio.mime, data: audio.b64 } }) }
  fotos.forEach((f, k) => { partes.push({ text: `FOTO ${k + 1}:` }); partes.push({ inline_data: { mime_type: f.mime, data: f.b64 } }) })

  // áudio só o Gemini ouve: este pedido usa sempre o Gemini (parte fora do painel de escolha de IA)
  const { texto: bruto } = await comLimite(inst, partes, 2500, true, { org, parte: 'comando_voz' })
  let j
  try { j = JSON.parse(String(bruto).replace(/^```(json)?|```$/g, '').trim()) } catch { throw Object.assign(new Error('A IA respondeu fora do formato. Tente de novo.'), { codigo: 502 }) }
  const ids = new Set(pessoas.map((p) => p.id))
  const escolhidos = [...new Set((Array.isArray(j.pessoas) ? j.pessoas : []).filter((x) => ids.has(x)))].slice(0, 30)
  const responsavel = escolhidos.includes(j.responsavel) ? j.responsavel : escolhidos[0] || ''
  let prazo = Date.parse(String(j.prazo || '') + ':00-03:00')
  if (!Number.isFinite(prazo) || prazo < Date.now()) prazo = 0
  const formato = FORMATOS.includes(j.formato) && (j.formato !== 'obra' || podeObra) && (j.formato !== 'lembrete' || podeLembrete) ? j.formato : 'simples'
  // reunião sem dia ou sem participantes: pergunta antes de montar (a IA escreve a pergunta; se não escreveu, o app usa uma padrão)
  let pergunta = ''
  if (formato === 'reuniao') {
    const semData = !prazo || j.data_dita === false
    if (semData || !escolhidos.length) pergunta = txt(j.pergunta, 300) || (semData && !escolhidos.length ? 'Para qual dia e horário é a reunião, e quem vai participar?' : semData ? 'Para qual dia e horário é a reunião?' : 'Quem vai participar da reunião?')
  }
  const link = /^https:\/\/[^\s]{4,300}$/.test(String(j.link || '').trim()) ? String(j.link).trim() : ''
  return {
    transcricao: txt(j.transcricao, 4000),
    formato, pergunta, link, prioridade: PRIOR.includes(j.prioridade) ? j.prioridade : 'normal',
    pessoas: formato === 'lembrete' ? [] : escolhidos, responsavel: formato === 'lembrete' ? '' : responsavel,
    titulo: txt(j.titulo, 140), descricao: String(j.descricao || '').trim().slice(0, 3000),
    prazo, nivel: NIVEIS.includes(j.nivel) ? j.nivel : 'normal', local: txt(j.local, 140),
    duvida: formato === 'reuniao' || formato === 'lembrete' || escolhidos.length ? (formato === 'lembrete' ? '' : txt(j.duvida, 300)) : (txt(j.duvida, 300) || 'Não achei a pessoa na sua lista. Escolha para quem vai.'),
  }
}

module.exports = { comandoVoz }
