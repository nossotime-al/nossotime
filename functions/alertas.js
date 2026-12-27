/*
 * Alertas de recursos recebidos (B1-07). Roda junto com o motor de coleta, todo dia:
 * compara o dado novo de cada fonte com o que estava salvo e, quando aparece valor novo PAGO, cria um alerta em
 * instituicoes_extensoes/{inst}/alertas_recursos/{id} com valor, emenda ou tipo de repasse, origem, área e data.
 * Quem recebe (dono 24/12, functions/dono-do-assunto.js): Prefeito/Governador, Vice e Gabinete veem os do próprio governo;
 * cada Secretário só os da sua área. O aviso do governo inteiro vai para os chefes e para a pasta que cuida (Fazenda, Defesa Civil).
 * Avisa no celular (Web Push que já existe) e, quando ligado, no WhatsApp (WhatsApp Business Cloud API).
 * Sem IA: só comparação de números.
 *
 * WhatsApp fica DESLIGADO até a finalização. Para ligar (segredos do GitHub Actions):
 *   WHATSAPP_LIGADO=1, WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID e, se quiser outro nome, WHATSAPP_MODELO (padrão recurso_recebido).
 * Modelos de mensagem aprovados na Meta: recurso_recebido (5 campos: valor, tipo, origem, área, data) e
 * alerta_dados (3 campos: título, texto, data; todos os alertas com frase). Os dois com 3 botões de resposta rápida
 * (Sim, incluir / Atualizar agora / Só ciente). Nomes trocáveis por WHATSAPP_MODELO e WHATSAPP_MODELO_ALERTA.
 * O número usado é o celular do cadastro da pessoa (o mesmo do código das 2 etapas pelo WhatsApp).
 */
const admin = require('firebase-admin')
const { semIngles, semInglesDados, semInglesWhats } = require('./sem-ingles')
const { tokensDe } = require('./aparelhos')
const { fraseWhats, lugarDoGasto } = require('./aviso-whats')
const { avisoDeFora, pastaCuida } = require('./dono-do-assunto')

const db = () => admin.database()
const reais = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const hoje = () => new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Área do órgão pelo nome (mesma regra do app: src/telas/DadosTela.tsx areaDoOrgao). */
function areaDoOrgao(nome = '') {
  const n = sem(nome)
  if (/saude|\bsms\b|sesau|semsa/.test(n)) return 'saude'
  if (/educa|semed|seduc/.test(n)) return 'educacao'
  if (/assist|social/.test(n)) return 'assistencia-social'
  if (/cultura/.test(n)) return 'cultura'
  if (/esporte|lazer/.test(n)) return 'desporto-e-lazer'
  if (/agricult/.test(n)) return 'agricultura'
  if (/ambient/.test(n)) return 'gestao-ambiental'
  if (/seguranca/.test(n)) return 'seguranca-publica'
  if (/transporte|mobilidade/.test(n)) return 'transporte'
  if (/saneamento/.test(n)) return 'saneamento'
  if (/infraestrutura|obras|urban/.test(n)) return 'urbanismo'
  return null
}

/* ------------------------------------------------------------------ comparar (uma regra por fonte) */
const COMPARAR = {
  // Item 2 da varredura (dono 16/12): obra federal que parou (Paralisada ou Inacabada) ou que passou do prazo, uma vez por obra.
  obras_federais(antigo, novo) {
    const antes = new Map(((antigo && antigo.obras) || []).map((o) => [o.id, o]))
    const reais0 = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
    const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '')
    const out = []
    for (const o of novo.obras || []) {
      const a = antes.get(o.id)
      if (novo.local === 'estado' && !o.do_estado) continue // obra federal com município, sem o Estado: é do prefeito e do secretário dele
      if (novo.local === 'cidade' && o.de_fora) continue // obra do Estado ou da União dentro da cidade: não é da prefeitura
      if (!a) continue // obra que só apareceu agora na lista não é "parou agora"
      const onde = o.cidades && o.cidades.length ? ` em ${o.cidades.join(', ')}` : ''
      if ((o.situacao === 'Paralisada' || o.situacao === 'Inacabada') && a.situacao !== o.situacao) {
        out.push({ tipo: 'obra_parada', titulo: `Obra ${o.situacao.toLowerCase()}: ${o.nome}`.slice(0, 160), origem: 'Obrasgov.br', area: o.area, area_nome: require('./obras').NOME_AREA[o.area] || 'Outras áreas', valor: 0,
          texto: `A obra${onde} (${reais0(o.valor)} previstos${o.percentual != null ? `, ${Math.round(o.percentual)}% feita` : ''}) passou de "${a.situacao}" para "${o.situacao}"${o.motivos ? `. Motivo informado: ${o.motivos.join('; ')}` : ''}.`,
          ref: `obra-${o.id}-${o.situacao}` })
      } else if (o.atrasada && !a.atrasada) {
        out.push({ tipo: 'obra_atrasada', titulo: `Obra passou do prazo: ${o.nome}`.slice(0, 160), origem: 'Obrasgov.br', area: o.area, area_nome: require('./obras').NOME_AREA[o.area] || 'Outras áreas', valor: 0,
          texto: `A obra${onde} devia terminar em ${br(o.fim_previsto)} e ainda está "${o.situacao}"${o.percentual != null ? ` com ${Math.round(o.percentual)}% feita` : ''}.`,
          ref: `obra-prazo-${o.id}-${o.fim_previsto}` })
      }
    }
    return out
  },
  // Item 5 da varredura (dono 16/12): resultado novo da Criança Alfabetizada abaixo da meta ou pior que o ano anterior,
  // e SAEB novo com nota abaixo da edição anterior. Só quando sai ano novo (os arquivos são anuais), um aviso por ano.
  educacao_aprendizagem(antigo, novo) {
    const out = []
    const base = { origem: 'INEP', area: 'educacao', area_nome: 'Educação', valor: 0 }
    const a = novo.alfabetizacao, a0 = antigo && antigo.alfabetizacao
    if (a && !a.erro && a.alfabetizados != null && (!a0 || a0.ano !== a.ano)) {
      const abaixo = a.meta != null && a.alfabetizados < a.meta
      const piorou = a.anterior != null && a.alfabetizados < a.anterior
      if (abaixo || piorou) out.push({ ...base, tipo: 'aprendizagem_caiu', titulo: `Criança Alfabetizada ${a.ano}: ${String(a.alfabetizados).replace('.', ',')}% no 2º ano`,
        texto: `Na rede ${a.rede}, ${String(a.alfabetizados).replace('.', ',')}% dos alunos do 2º ano estão alfabetizados em ${a.ano}${a.meta != null ? ` (meta: ${String(a.meta).replace('.', ',')}%)` : ''}${a.anterior != null ? `; em ${a.ano_anterior} eram ${String(a.anterior).replace('.', ',')}%` : ''}.`,
        ref: `ica-${a.ano}` })
    }
    const s = novo.saeb, s0 = antigo && antigo.saeb
    if (s && !s.erro && s0 && !s0.erro && s0.ano !== s.ano && s.notas && s0.notas) {
      const NOME = novo.campos_saeb || {}
      const caiu = Object.keys(s.notas).filter((k) => s0.notas[k] != null && s.notas[k] < s0.notas[k])
      if (caiu.length) out.push({ ...base, tipo: 'aprendizagem_caiu', titulo: `SAEB ${s.ano}: nota caiu em ${caiu.length} ${caiu.length === 1 ? 'etapa' : 'etapas'}`,
        texto: `Rede ${s.rede}: ${caiu.map((k) => `${NOME[k] || k} de ${s0.notas[k]} para ${s.notas[k]}`).join('; ')} (SAEB ${s0.ano} para ${s.ano}).`, ref: `saeb-${s.ano}` })
    }
    return out
  },
  // Item 6 da varredura (dono 16/12): contas de fim de mandato. Nota CAPAG que mudou (pior ou melhor), relatório novo de
  // caixa com restos a pagar maiores que o caixa, e dívida que passou do limite de alerta. Um aviso por período/nota.
  contas_mandato(antigo, novo) {
    const out = []
    const base = { origem: 'Tesouro Nacional (Siconfi e CAPAG)', area: 'todas', area_nome: 'Todas as áreas', valor: 0 }
    const reais0 = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
    const ORD = { 'A+': 0, A: 1, 'B+': 2, B: 3, C: 4, D: 5 }
    const c = novo.capag, c0 = antigo && antigo.capag
    if (c && !c.erro && c0 && !c0.erro && c.nota !== c0.nota && ORD[c.nota] != null && ORD[c0.nota] != null) {
      const piorou = ORD[c.nota] > ORD[c0.nota]
      out.push({ ...base, tipo: piorou ? 'capag_caiu' : 'capag_subiu', titulo: `Nota CAPAG ${piorou ? 'caiu' : 'subiu'}: de ${c0.nota} para ${c.nota}`,
        texto: `O Tesouro mudou a nota de capacidade de pagamento de ${c0.nota} para ${c.nota} (${c.edicao || 'nova edição'}). ${c.pode_garantia ? 'Com A ou B, pode pegar empréstimo com garantia da União.' : 'Com C ou D, não pode pegar empréstimo com garantia da União.'}`,
        ref: `capag-${c0.nota}-${c.nota}-${c.edicao || ''}` })
    }
    const x = novo.caixa, x0 = antigo && antigo.caixa
    if (x && !x.erro && x.caixa_liquido_depois < 0 && (!x0 || x0.periodo_rotulo !== x.periodo_rotulo)) {
      out.push({ ...base, tipo: 'restos_sem_caixa', titulo: `Restos a pagar maiores que o caixa (${x.periodo_rotulo})`,
        texto: `No fim do ${x.periodo_rotulo}, faltam ${reais0(-x.caixa_liquido_depois)} de caixa para pagar o que ficou para o ano seguinte (caixa bruto ${reais0(x.caixa_bruto)}; obrigações e restos a pagar ${reais0(x.obrigacoes + x.restos_nao_processados_ano)}). Em fim de mandato, isso pesa na Lei de Responsabilidade Fiscal (art. 42).`,
        ref: `restos-${x.periodo_rotulo}` })
    }
    const d = novo.divida, d0 = antigo && antigo.divida
    if (d && !d.erro && d.pct_dcl_rcl != null && d.limite_alerta != null && d.pct_dcl_rcl >= d.limite_alerta && (!d0 || d0.periodo_rotulo !== d.periodo_rotulo)) {
      out.push({ ...base, tipo: 'restos_sem_caixa', titulo: `Dívida passou do limite de alerta: ${String(d.pct_dcl_rcl).replace('.', ',')}% da receita`,
        texto: `A dívida consolidada líquida chegou a ${String(d.pct_dcl_rcl).replace('.', ',')}% da receita corrente líquida no ${d.periodo_rotulo} (alerta: ${String(d.limite_alerta).replace('.', ',')}%; limite do Senado: ${String(d.limite_senado ?? '').replace('.', ',')}%).`,
        ref: `divida-alerta-${d.periodo_rotulo}` })
    }
    return out
  },
  // Item 7 da varredura (dono 16/12): chuva e defesa civil. Aviso do INMET de Perigo ou Grande Perigo e alerta do CEMADEN
  // Alto ou Muito Alto, já na primeira coleta (é o que está valendo agora), um por aviso. Reconhecimento federal novo
  // de situação de emergência ou calamidade, só depois da primeira coleta (os antigos não viram aviso).
  chuva_defesa_civil(antigo, novo) {
    const out = []
    const base = { area: 'todas', area_nome: 'Todas as áreas (Defesa Civil)', valor: 0 }
    for (const a of (novo.inmet && novo.inmet.avisos) || []) {
      if (a.peso < 2) continue
      out.push({ ...base, tipo: 'chuva_alerta', origem: 'INMET', titulo: `${a.severidade}: ${a.evento}`.slice(0, 160),
        texto: `Aviso do INMET de ${a.inicio || 'agora'} até ${a.fim || 'sem fim informado'}${a.quantas_cidades ? ` em ${a.quantas_cidades} cidades` : ''}.${a.riscos.length ? ` Riscos: ${a.riscos.slice(0, 2).join(' ')}` : ''}${a.instrucoes.length ? ` O que fazer: ${a.instrucoes.slice(0, 2).join(' ')}` : ''}`.slice(0, 700),
        ref: `inmet-${a.id}` })
    }
    for (const a of (novo.cemaden && novo.cemaden.alertas) || []) {
      if (a.peso < 2) continue
      out.push({ ...base, tipo: 'chuva_alerta', origem: 'CEMADEN', titulo: `Risco ${a.nivel.toLowerCase()}: ${a.evento} em ${a.municipio}`.slice(0, 160),
        texto: `O CEMADEN emitiu alerta de ${a.evento.toLowerCase()} com risco ${a.nivel.toLowerCase()} para ${a.municipio}${a.emitido ? ` (${a.emitido})` : ''}. As áreas de risco mapeadas da cidade estão sob ameaça: acione a Defesa Civil.`,
        ref: `cemaden-${a.id}-${a.nivel}` })
    }
    if (antigo && antigo.coletado_em && antigo.reconhecimentos && Array.isArray(antigo.reconhecimentos.itens)) {
      const ja = new Set(antigo.reconhecimentos.itens.map((i) => i.url))
      for (const r of (novo.reconhecimentos && novo.reconhecimentos.itens) || []) {
        if (ja.has(r.url)) continue
        out.push({ ...base, tipo: 'emergencia_reconhecida', origem: 'Diário Oficial da União (Defesa Civil Nacional)', titulo: `${r.tipo} reconhecida: ${r.titulo}`.slice(0, 160),
          texto: `${r.trecho.slice(0, 400)} (publicado em ${r.data}). Com o reconhecimento, a cidade pode pedir ajuda federal (recursos de resposta e reconstrução) pelo S2iD.`, ref: `dou-${r.url.split('/').pop()}` })
      }
    }
    return out
  },
  // Item 1 da varredura (dono 16/12): CAUC do Tesouro. Avisa já na primeira coleta (a pendência pode ser antiga e o chefe
  // precisa saber), e depois só o que mudou: requisito que ficou pendente, requisito que vence em até 15 dias e a volta
  // a ficar tudo em dia. Cada aviso tem ref própria, então o mesmo problema não repete todo dia.
  cauc(antigo, novo) {
    const out = []
    const ente = novo.ente || 'o cliente'
    const br = (iso) => (iso ? iso.split('-').reverse().join('/') : '')
    const NOME_AREA = { saude: 'Saúde', educacao: 'Educação' }
    for (const it of novo.itens || []) {
      const area = it.area || 'todas', area_nome = NOME_AREA[it.area] || 'Todas as áreas'
      if (it.situacao === 'pendente' || it.situacao === 'vencido') {
        out.push({ tipo: 'cauc_pendente', titulo: `CAUC: pendência em ${it.nome}`, origem: 'Tesouro Nacional (CAUC)', area, area_nome, valor: 0,
          texto: `${it.nome} (item ${it.codigo}) está pendente no CAUC desde ${br(it.pendente_desde)}. Enquanto não resolver, ${ente} não recebe convênio nem transferência voluntária da União.`,
          ref: `cauc-${it.codigo}-${it.pendente_desde}` })
      } else if (it.situacao === 'vence_logo') {
        out.push({ tipo: 'cauc_vence', titulo: `CAUC: ${it.nome} vence em ${it.dias} dia${it.dias === 1 ? '' : 's'}`, origem: 'Tesouro Nacional (CAUC)', area, area_nome, valor: 0,
          texto: `${it.nome} (item ${it.codigo}) vale até ${br(it.validade)}. Renove antes para ${ente} não ficar pendente no CAUC.`,
          ref: `cauc-vence-${it.codigo}-${it.validade}` })
      }
    }
    if (antigo && antigo.pendentes > 0 && novo.pendentes === 0) {
      out.push({ tipo: 'cauc_regular', titulo: 'CAUC: tudo em dia', origem: 'Tesouro Nacional (CAUC)', area: 'todas', area_nome: 'Todas as áreas', valor: 0,
        texto: `${ente} ficou sem pendências no CAUC em ${br(novo.data_pesquisa)} e pode voltar a receber convênio e transferência voluntária da União.`,
        ref: `cauc-regular-${novo.data_pesquisa}` })
    }
    return out
  },
  // Item 3 da varredura (dono 16/12): emenda PIX. Dinheiro pago agora (com as linhas de transparência), plano que ficou
  // impedido e plano que já recebeu e ainda não tem relatório de gestão (prestação de contas). Uma vez cada.
  emendas_pix(antigo, novo) {
    const antes = new Map(((antigo && antigo.planos) || []).map((p) => [p.id, p]))
    const para = (novo.beneficiario && (novo.beneficiario.exibir || novo.beneficiario.nome)) || ''
    const out = []
    for (const p of novo.planos || []) {
      const a = antes.get(p.id)
      if (!a) continue // plano que só apareceu agora: o pago dele entra no próximo aviso, não como "tudo de uma vez"
      const base = { origem: p.parlamentar, area: p.area, area_nome: p.area_nome, para, objeto: p.objeto || '', codigo: p.codigo, ano: p.ano }
      const diff = (p.pago || 0) - (a.pago || 0)
      if (diff > 0.5) out.push({ ...base, tipo: 'emenda_pix', titulo: `Emenda PIX ${p.codigo}`, valor: diff, pago_total: p.pago, valor_plano: p.valor, pago_em: p.pago_em || '', ref: `pix-${p.id}-${Math.round(p.pago)}` })
      if (p.situacao === 'impedido' && a.situacao !== 'impedido') out.push({ ...base, tipo: 'pix_impedido', titulo: `Emenda PIX impedida: ${p.codigo}`, valor: 0,
        texto: `O plano de ação da emenda de ${p.parlamentar} (${reais(p.valor)}, ${p.area_nome}) ficou impedido no Transferegov: "${p.situacao_texto}"${p.motivo ? `. Motivo: ${p.motivo}` : ''}. Enquanto estiver impedido, o dinheiro não é pago.`,
        ref: `pix-imp-${p.id}-${p.situacao_texto}` })
      if (p.prestacao === 'falta' && a.prestacao !== 'falta') out.push({ ...base, tipo: 'pix_prestar', titulo: `Emenda PIX sem prestação de contas: ${p.codigo}`, valor: 0,
        texto: `${para || 'O cliente'} já recebeu ${reais(p.pago)} da emenda de ${p.parlamentar} (${p.area_nome}) e ainda não enviou o relatório de gestão no Transferegov. Sem o relatório, o ente pode ficar impedido de receber outras emendas PIX.`,
        ref: `pix-prestar-${p.id}` })
    }
    return out
  },
  // Item 4 da varredura (dono 16/12): bairro de Maceió com mortes violentas bem acima da média dele (boletim novo da SSP-AL).
  // Só com 3 meses de série e pelo menos 3 mortes no mês; uma vez por bairro e mês. Vai para a Segurança e os chefes.
  cvli_bairros(antigo, novo) {
    if (!novo.mes_ref || (antigo && antigo.mes_ref === novo.mes_ref)) return []
    const out = []
    for (const c of novo.bairros_cidades || []) for (const b of c.bairros || []) {
      if (b.media == null || b.mes < 3 || b.mes < b.media * 2) continue
      out.push({ tipo: 'cvli_bairro', titulo: `Mortes violentas acima da média: ${b.nome} (${c.nome})`, origem: 'SSP-AL (boletim mensal de CVLI)', area: 'seguranca-publica', area_nome: 'Segurança Pública', valor: 0,
        texto: `${b.nome}, em ${c.nome}${b.aisp ? ` (${b.aisp} AISP)` : ''}, teve ${b.mes} mortes violentas em ${novo.mes_rotulo}, mais que o dobro da média dos meses anteriores (${String(b.media).replace('.', ',')} por mês). No ano: ${b.ano}${b.ano_ano_passado != null ? ` (no mesmo período do ano passado: ${b.ano_ano_passado})` : ''}.`,
        ref: `cvli-${novo.mes_ref}-${c.chave}-${b.chave}` })
    }
    return out
  },
  emendas(antigo, novo) {
    const velhas = new Map()
    for (const a of Object.values(antigo.areas || {})) for (const e of a.emendas || []) velhas.set(e.codigo, e)
    // quem já era conferido antes: autor novo na lista (ex.: a bancada, que entrou em 11/12) não é dinheiro novo, é só
    // a coleta passando a olhar para ele. Sem isso, a primeira coleta avisaria como "paga" toda emenda antiga dele.
    const autoresAntes = new Set([...(antigo.autores || []).map((x) => x.autor), ...[...velhas.values()].map((e) => e.autor)])
    const out = []
    for (const [area, a] of Object.entries(novo.areas || {})) for (const e of a.emendas || []) {
      const antes = velhas.get(e.codigo)
      if (!antes && !autoresAntes.has(e.autor)) continue
      const diff = (e.pago || 0) - ((antes || {}).pago || 0)
      if (diff > 0.5) out.push({ tipo: 'emenda', titulo: `Emenda ${e.numero || e.codigo}${e.ano ? '/' + e.ano : ''}`, origem: e.autor, area, area_nome: a.nome, valor: diff,
        cargo: e.cargo || '', tipo_emenda: e.tipo || '', destino: e.destino || '', subarea: e.subarea || '',
        pago_total: e.pago || 0, empenhado: e.empenhado || 0, ref: `emenda-${e.codigo}-${Math.round(e.pago)}` })
    }
    return out
  },
  siconfi(antigo, novo) {
    // B1-03 + regra do dono (06/12): receita nova (bimestre novo no Tesouro) e mínimos da lei (saúde 15%, educação 25%, FUNDEB 70%)
    const out = []
    const novoPer = `${novo.ano}-${novo.periodo}`, velhoPer = `${antigo.ano}-${antigo.periodo}`
    if (novoPer === velhoPer) return out
    const rn = (novo.receita || {}).realizada, rv = novo.ano === antigo.ano ? (antigo.receita || {}).realizada || 0 : 0
    if (rn != null && rn - rv > 0.5) {
      out.push({ tipo: 'receita', titulo: `Receita nova · ${novo.periodo_rotulo}`, origem: 'Tesouro Nacional (Siconfi)', area: 'todas', area_nome: 'Todas as áreas',
        valor: rn - rv, periodo_rotulo: novo.periodo_rotulo, total_ano: rn, ref: `receita-${novoPer}` })
    }
    const NOMES = { saude: ['Saúde', 'saude'], educacao: ['Educação', 'educacao'], fundeb: ['FUNDEB', 'educacao'] }
    for (const [k, [nome, area]] of Object.entries(NOMES)) {
      const m = (novo.minimos || {})[k]
      if (!m || m.aplicado == null || m.minimo == null) continue
      const ok = m.aplicado >= m.minimo
      const antes = (antigo.minimos || {})[k]
      const okAntes = antes && antes.aplicado != null && antes.minimo != null ? antes.aplicado >= antes.minimo : null
      // avisa quando fica abaixo, e quando volta a cumprir (meta alcançada)
      if (!ok || okAntes === false) {
        out.push({
          tipo: ok ? 'meta_alcancada' : 'abaixo_minimo', titulo: ok ? `${nome}: mínimo da lei alcançado` : `${nome} abaixo do mínimo da lei`,
          origem: novo.periodo_rotulo, area, area_nome: nome === 'FUNDEB' ? 'Educação' : nome, valor: m.aplicado,
          texto: `${String(m.aplicado).replace('.', ',')}% aplicado (mínimo: ${m.minimo}%)`, ref: `minimo-${k}-${novoPer}`,
        })
      }
    }
    return out
  },
  repasses_estado(antigo, novo) {
    const ano = String((novo.anos || [])[0] || '')
    const velho = ((antigo.por_ano || {})[ano] || {}).tipos || []
    const novoT = ((novo.por_ano || {})[ano] || {}).tipos || []
    const out = []
    for (const t of novoT) {
      const diff = t.valor - ((velho.find((x) => x.tipo === t.tipo) || {}).valor || 0)
      const fundeb = /fundeb/i.test(t.tipo)
      if (diff > 0.5) out.push({ tipo: 'repasse_estado', titulo: `Repasse do Estado · ${t.tipo}`, origem: 'Governo do Estado', area: fundeb ? 'educacao' : 'todas', area_nome: fundeb ? 'Educação' : 'Todas as áreas', valor: diff,
        imposto: t.tipo, ano, total_ano: t.valor, para: String(novo.rotulo || '').replace(/^Repasses do Estado para /, ''), ref: `estado-${ano}-${t.tipo}-${Math.round(t.valor)}` })
    }
    return out
  },
}

/* B1-09: alertas de SAÚDE (vermelhos). Não dependem da coleta anterior: é a situação da semana. Um por doença e semana. */
const SAUDE = {
  sinan(_antigo, novo) {
    const out = []
    for (const [id, d] of Object.entries(novo.doencas || {})) {
      if (!d || !d.serie || d.desatualizado || !d.ultima) continue
      const antes = _antigo && _antigo.doencas && _antigo.doencas[id]
      if (!d.acima) {
        // voltou para dentro da média (estava acima na coleta anterior)
        if (antes && antes.acima) out.push({ tipo: 'normalizou', doenca: id, titulo: `${d.nome} voltou para a média`, origem: `Semana ${d.ultima.semana} de ${d.ultima.ano}`,
          area: 'saude', area_nome: 'Saúde', valor: d.ultima.valor, media: d.media_ano_anterior,
          texto: `${d.ultima.valor} casos na semana ${d.ultima.semana} (média de ${d.media_ano_anterior} por semana no ano anterior)`, ref: `sinan-ok-${id}-${d.ultima.se}` })
        continue
      }
      out.push({
        tipo: 'doenca', doenca: id, titulo: `${d.nome} acima da média`, origem: `Semana ${d.ultima.semana} de ${d.ultima.ano}`,
        area: 'saude', area_nome: 'Saúde', valor: d.ultima.valor, media: d.media_ano_anterior,
        texto: `${d.ultima.valor} casos na semana ${d.ultima.semana} (média de ${d.media_ano_anterior} por semana no ano anterior)`,
        ref: `sinan-${id}-${d.ultima.se}`,
      })
    }
    return out
  },
}

SAUDE.pni = (_antigo, novo) => {
  // B1-10: vacina importante abaixo da meta do Ministério (90% ou 95%). Só com o ano lido até o último mês publicado.
  if (!novo || novo.meses_faltando || !novo.cobertura) return []
  const mes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][(novo.ate_mes || 1) - 1]
  const antes = (_antigo && _antigo.cobertura) || {}
  // meta alcançada: estava abaixo na coleta anterior e agora bateu a meta
  const alcancou = Object.entries(novo.cobertura).filter(([id, c]) => c && c.cobertura != null && !c.abaixo && antes[id] && antes[id].abaixo).map(([id, c]) => ({
    tipo: 'meta_alcancada', vacina: id, titulo: `${c.nome}: meta alcançada`, origem: `Até ${mes} de ${novo.ano}`,
    area: 'saude', area_nome: 'Saúde', valor: c.cobertura, meta: c.meta,
    texto: `Cobertura de ${String(c.cobertura).replace('.', ',')}% (meta do Ministério: ${c.meta}%)`,
    ref: `pni-ok-${id}-${novo.ano}-${novo.ate_mes}`,
  }))
  return alcancou.concat(Object.entries(novo.cobertura).filter(([, c]) => c && c.abaixo).map(([id, c]) => ({
    tipo: 'vacina', vacina: id, titulo: `${c.nome} abaixo da meta`, origem: `Até ${mes} de ${novo.ano}`,
    area: 'saude', area_nome: 'Saúde', valor: c.cobertura, meta: c.meta,
    texto: `Cobertura de ${String(c.cobertura).replace('.', ',')}% (meta do Ministério: ${c.meta}%)`,
    ref: `pni-${id}-${novo.ano}-${novo.ate_mes}`,
  })))
}

// B1-12: extrema pobreza no CadÚnico subiu ou caiu muito (5% ou mais de um mês para o outro). Vai para Assistência Social e chefes.
COMPARAR.cadunico = (antigo, novo) => {
  const u = novo && novo.ultimo
  if (!u || novo.variacao_extrema == null || !novo.anterior) return []
  if (antigo && antigo.ultimo && (antigo.ultimo.cad_mes || antigo.ultimo.mes) === (u.cad_mes || u.mes)) return []
  // 16/12: o MDS trocou famílias por pessoas; a primeira coleta depois da troca não compara um com o outro
  if (antigo && antigo.ultimo && (antigo.ultimo.medida || 'familias') !== (u.medida || 'familias')) return []
  const v = novo.variacao_extrema
  if (Math.abs(v) < 5) return []
  const fam = (x) => Number(x || 0).toLocaleString('pt-BR')
  const subiu = v > 0
  return [{
    tipo: subiu ? 'pobreza_subiu' : 'pobreza_caiu', titulo: `Extrema pobreza ${subiu ? 'subiu' : 'caiu'} ${String(Math.abs(v)).replace('.', ',')}%`,
    origem: `CadÚnico · ${u.cad_mes_rotulo || u.mes_rotulo}`, area: 'assistencia-social', area_nome: 'Assistência Social', valor: u.extrema_pobreza,
    texto: `${fam(u.extrema_pobreza)} ${u.medida === 'pessoas' ? 'pessoas' : 'famílias'} em extrema pobreza em ${u.cad_mes_rotulo || u.mes_rotulo} (eram ${fam(novo.anterior.extrema_pobreza)} no mês anterior)`,
    ref: `cadunico-${u.cad_mes || u.mes}`,
  }]
}

// B1-13: internações (SIH). Causa de internação 20% acima da média dos 12 meses anteriores (com 30+ internações),
// mortalidade hospitalar 15% acima da média, e o aviso de volta ao normal. Um alerta por mês de processamento.
SAUDE.sih = (antigo, novo) => {
  const u = novo && novo.ultimo
  if (!u) return []
  const out = []
  const quando = `Internações de ${u.mes_rotulo}`
  const antes = new Map(((antigo && antigo.causas) || []).map((c) => [c.nome, c]))
  for (const c of novo.causas || []) {
    const id = c.nome.slice(0, 40)
    if (c.acima) out.push({ tipo: 'doenca', titulo: `Internações por ${c.nome.toLowerCase()} acima da média`, origem: quando, area: 'saude', area_nome: 'Saúde', valor: c.ultimo, media: c.media,
      texto: `${c.ultimo.toLocaleString('pt-BR')} internações em ${u.mes_rotulo} (média de ${String(c.media).replace('.', ',')} por mês nos 12 meses anteriores)`, ref: `sih-${id}-${u.mes}` })
    else if (antes.get(c.nome) && antes.get(c.nome).acima) out.push({ tipo: 'normalizou', titulo: `Internações por ${c.nome.toLowerCase()} voltaram para a média`, origem: quando, area: 'saude', area_nome: 'Saúde', valor: c.ultimo, media: c.media,
      texto: `${c.ultimo.toLocaleString('pt-BR')} internações em ${u.mes_rotulo} (média de ${String(c.media).replace('.', ',')})`, ref: `sih-ok-${id}-${u.mes}` })
  }
  const taxa = (v) => String(v).replace('.', ',')
  if (novo.mortalidade_acima) out.push({ tipo: 'doenca', titulo: 'Mortalidade nos hospitais acima da média', origem: quando, area: 'saude', area_nome: 'Saúde', valor: u.taxa_mortalidade, media: novo.media_taxa_mortalidade,
    texto: `Taxa de mortalidade de ${taxa(u.taxa_mortalidade)}% em ${u.mes_rotulo} (média de ${taxa(novo.media_taxa_mortalidade)}%) · ${u.obitos} óbitos`, ref: `sih-mort-${u.mes}` })
  else if (antigo && antigo.mortalidade_acima) out.push({ tipo: 'normalizou', titulo: 'Mortalidade nos hospitais voltou para a média', origem: quando, area: 'saude', area_nome: 'Saúde', valor: u.taxa_mortalidade,
    texto: `Taxa de mortalidade de ${taxa(u.taxa_mortalidade)}% em ${u.mes_rotulo} (média de ${taxa(novo.media_taxa_mortalidade)}%)`, ref: `sih-mort-ok-${u.mes}` })
  return out
}

// B1-14: consultas, exames ou medicamentos (SIA) 25% acima ou abaixo da média dos 12 meses anteriores, e a volta à média.
SAUDE.sia = (antigo, novo) => {
  if (!novo || !novo.mes) return []
  const antes = new Map(((antigo && antigo.principais) || []).map((g) => [g.id, g]))
  const n = (v) => Number(v || 0).toLocaleString('pt-BR')
  const out = []
  for (const g of novo.principais || []) {
    const base = { origem: `Produção ambulatorial de ${novo.mes_rotulo}`, area: 'saude', area_nome: 'Saúde', valor: g.ultimo, media: g.media }
    const frase = `${n(g.ultimo)} em ${novo.mes_rotulo} (média de ${n(g.media)} por mês nos 12 meses anteriores${g.ano_passado ? `; ${n(g.ano_passado)} em ${novo.ano_passado_rotulo}` : ''})`
    if (g.fora) out.push({ ...base, tipo: 'doenca', titulo: `${g.nome} ${g.fora === 'acima' ? 'acima' : 'abaixo'} da média`, texto: frase, ref: `sia-${g.id}-${g.fora}-${novo.mes}` })
    else if (antes.get(g.id) && antes.get(g.id).fora) out.push({ ...base, tipo: 'normalizou', titulo: `${g.nome} voltaram para a média`, texto: frase, ref: `sia-ok-${g.id}-${novo.mes}` })
  }
  return out
}

// B1-15: óbitos por uma causa 15% acima da média dos anos anteriores (com 20+ óbitos). Um alerta por causa e ano.
SAUDE.sim = (antigo, novo) => {
  if (!novo || !novo.ano) return []
  const n = (v) => Number(v || 0).toLocaleString('pt-BR')
  return (novo.causas || []).filter((c) => c.acima).map((c) => ({
    tipo: 'doenca', titulo: `Óbitos por ${c.nome.toLowerCase()} acima da média`, origem: `Mortalidade de ${novo.ano} (dado com atraso do Ministério)`,
    area: 'saude', area_nome: 'Saúde', valor: c.ultimo, media: c.media,
    texto: `${n(c.ultimo)} óbitos em ${novo.ano} (média de ${n(c.media)} por ano antes${c.ano_anterior != null ? `; ${n(c.ano_anterior)} em ${novo.ano - 1}` : ''})`,
    ref: `sim-${c.nome.slice(0, 40)}-${novo.ano}`,
  }))
}

// B1-16: nascimentos (SINASC). Indicador 10% pior que a média dos anos anteriores: baixo peso, prematuros e cesáreas
// subindo, pré-natal com 7+ consultas caindo. Um alerta por indicador e ano.
SAUDE.sinasc = (antigo, novo) => {
  if (!novo || !novo.ano) return []
  const p = (v) => String(v).replace('.', ',')
  return (novo.indicadores || []).filter((i) => i.fora).map((i) => ({
    tipo: 'doenca', titulo: `${i.nome}: ${i.pior_quando === 'sobe' ? 'acima' : 'abaixo'} da média`, origem: `Nascimentos de ${novo.ano} (dado com atraso do Ministério)`,
    area: 'saude', area_nome: 'Saúde', valor: i.valor, media: i.media,
    texto: `${p(i.valor)}% dos nascidos vivos em ${novo.ano} (média de ${p(i.media)}% nos anos anteriores) · ${Number(novo.ultimo.nascidos).toLocaleString('pt-BR')} nascimentos`,
    ref: `sinasc-${i.id}-${novo.ano}`,
  }))
}

// B1-17: mamografias ou citologias do colo (SISCAN): últimos 3 meses 20% abaixo do mesmo período do ano anterior, e a volta.
SAUDE.siscan = (antigo, novo) => {
  const out = []
  const n = (v) => Number(v || 0).toLocaleString('pt-BR')
  for (const e of Object.values((novo && novo.exames) || {})) {
    if (!e || e.sem_serie || e.desatualizado || !e.mes) continue
    const antes = antigo && antigo.exames && antigo.exames[e.id]
    const base = { origem: `SISCAN · 3 meses até ${e.mes_rotulo}`, area: 'saude', area_nome: 'Saúde', valor: e.tres_meses, media: e.tres_meses_ano_passado,
      texto: `${n(e.tres_meses)} nos últimos 3 meses (eram ${n(e.tres_meses_ano_passado)} nos mesmos meses do ano anterior)` }
    if (e.caiu) out.push({ ...base, tipo: 'doenca', titulo: `${e.nome} caíram abaixo da média`, ref: `siscan-${e.id}-${e.mes}` })
    else if (antes && antes.caiu) out.push({ ...base, tipo: 'normalizou', titulo: `${e.nome} voltaram para a média`, ref: `siscan-ok-${e.id}-${e.mes}` })
  }
  return out
}

// B1-18: estado nutricional (SISVAN). Desnutrição ou obesidade nas crianças 10% acima do ano anterior (200+ atendimentos).
SAUDE.sisvan = (antigo, novo) => {
  if (!novo || !novo.ultimo || !novo.anterior) return []
  const cri = (x) => (x.faixas || []).find((f) => f.id === 'criancas') || {}
  const c1 = cri(novo.ultimo), c0 = cri(novo.anterior)
  const p = (v) => String(v).replace('.', ',')
  const out = []
  for (const [k, nome, subiu] of [['desnutricao', 'Desnutrição infantil', novo.desnutricao_infantil_subiu], ['obesidade', 'Obesidade infantil', novo.obesidade_infantil_subiu]]) {
    if (!subiu) continue
    out.push({ tipo: 'doenca', titulo: `${nome} subiu`, origem: `SISVAN · atendimentos de ${novo.ultimo.ano} (anonimizados)`,
      area: 'saude', area_nome: 'Saúde', valor: c1[`${k}_pct`], media: c0[`${k}_pct`],
      texto: `${p(c1[`${k}_pct`])}% das crianças atendidas em ${novo.ultimo.ano} (eram ${p(c0[`${k}_pct`])}% em ${novo.anterior.ano}) · ${Number(c1.total).toLocaleString('pt-BR')} atendimentos de crianças`,
      ref: `sisvan-${k}-${novo.ultimo.ano}` })
  }
  return out
}

/* ------------------------------------------------------------------ quem recebe */
async function destinatarios(inst, area, fonte) {
  const orgaos = (await db().ref(`instituicoes/${inst}/orgaos`).get()).val() || {}
  // super secretaria (dono, 08/12): Secretário e Gabinete da governança recebem todos os alertas, como o Governador
  const gov = (await db().ref(`instituicoes/${inst}/config/governanca_org`).get()).val()
  const uids = new Set()
  for (const [orgId, org] of Object.entries(orgaos)) {
    const areaOrg = areaDoOrgao((org.config || {}).nome)
    for (const [uid, m] of Object.entries(org.membros || {})) {
      if (!m || !m.ativo) continue
      const chefe = ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(m.tipo) || (orgId === gov && ['secretario', 'gabinete'].includes(m.tipo))
      const doSetor = m.tipo === 'secretario' && (area === 'todas' ? pastaCuida(fonte, (org.config || {}).nome) : areaOrg === area)
      if (chefe || doSetor) uids.add(uid)
    }
  }
  return [...uids]
}

async function push(uids, titulo, texto, url = './#painel') {
  for (const uid of uids) {
    const lista = Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token && t.app !== 'op')
    if (!lista.length) continue
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lista.map(([, t]) => t.token),
      data: semInglesDados({ titulo, texto, url, tag: 'recurso-' + titulo }),
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    }).catch(() => null)
    if (r) await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || '')) ? db().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
  }
}

/** WhatsApp Business Cloud API (Meta). Desligado até WHATSAPP_LIGADO=1. Usa o celular do cadastro (2 etapas).
 * Modelo B (dono, 06/12): cada modelo vai com 3 botões de resposta rápida: "Sim, incluir", "Atualizar agora", "Só ciente".
 * As respostas chegam no webhook (functions/whatsapp.js). */
/** botoesFn (opcional): monta os botões de cada pessoa no lugar dos 3 botões do alerta (ex.: "Dar ciência" do B2-04). */
/** B2-20: WhatsApp que a pessoa pôs no cadastro (contatos/{uid}/whatsapp do órgão dela), quando não tem o das 2 etapas. */
async function whatsDoCadastro(uid, inst) {
  const db = admin.database()
  const orgs = (await db.ref(`nossotime_orgaos/${uid}`).get().catch(() => null))?.val() || {}
  const pares = Object.entries(orgs).flatMap(([i, os]) => Object.keys(os || {}).map((o) => [i, o])).sort((a, b) => (b[0] === inst) - (a[0] === inst))
  for (const [i, o] of pares) {
    const w = (await db.ref(`instituicoes/${i}/orgaos/${o}/contatos/${uid}/whatsapp`).get().catch(() => null))?.val()
    if (w) return w
  }
  return ''
}
/** Botões do WhatsApp só com WHATSAPP_BOTOES=1 (depende da verificação da empresa e do app publicado na Meta). */
const COM_BOTOES = () => process.env.WHATSAPP_BOTOES === '1'
const AVISO = () => process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho'
const PAINEL = 'https://nossotime.site/#painel'
async function whatsapp(uids, modelo, campos, inst, no, alertaId, botoesFn) {
  const { WHATSAPP_LIGADO, WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID } = process.env
  if (WHATSAPP_LIGADO !== '1' || !WHATSAPP_TOKEN || !WHATSAPP_NUMERO_ID) return 0
  const { botoesDoAlerta } = require('./whatsapp')
  // aviso_trabalho (Utilidade, 08/12) tem só 2 campos: título e detalhes; o endereço do app já está no texto fixo.
  if (modelo === 'aviso_trabalho') campos = campos.slice(0, 2)
  let enviados = 0
  for (const uid of uids) {
    const u = await admin.auth().getUser(uid).catch(() => null)
    const fone = (((u && u.multiFactor && u.multiFactor.enrolledFactors) || []).find((f) => f.phoneNumber) || {}).phoneNumber || (u && u.phoneNumber) || await whatsDoCadastro(uid, inst)
    if (!fone) continue
    // 08/12 (dono): "só envio por enquanto": sem app publicado na Meta os toques nos botões não voltam, então sai sem botão.
    const botoes = !COM_BOTOES() ? [] : botoesFn ? await botoesFn(uid, fone) : inst ? await botoesDoAlerta(uid, fone, inst, no, alertaId) : []
    const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to: fone.replace(/\D/g, ''), type: 'template',
        template: { name: modelo, language: { code: 'pt_BR' }, components: [{ type: 'body', parameters: campos.map((text) => ({ type: 'text', text: semIngles(String(text)) })) }, ...botoes] },
      }),
    }).catch(() => null)
    if (r && r.ok) enviados++
  }
  return enviados
}

/** Aviso de emenda paga (dono 11/12: "tá muito vaga"; 15/12: mesmo padrão de transparência de todos os repasses).
 *  Só campos que o Portal da Transparência traz: quem indicou, tipo, para onde vai o gasto, área, pago agora e no total. */
function linhasEmenda(a, data) {
  const quem = [a.origem, a.cargo && !/bancada/i.test(a.origem || '') ? a.cargo.toLowerCase() : ''].filter(Boolean).join(', ')
  return [
    `De onde veio: Orçamento da União (Governo Federal), por ${a.titulo}${a.tipo_emenda ? ` (${a.tipo_emenda.toLowerCase()})` : ''}`,
    `Quem indicou: ${quem || '-'}`,
    `Para onde foi: ${lugarDoGasto(a.destino) || '-'}`,
    `Área: ${a.area_nome || '-'}${a.subarea && a.subarea !== a.area_nome ? ', ' + a.subarea : ''}`,
    `O que é: dinheiro da emenda já pago agora (${reais(a.valor)}). Empenhado é o valor reservado no orçamento; pago é o que já saiu`,
    `Total: ${reais(a.pago_total)} pagos de ${reais(a.empenhado)} empenhados`,
    `Fonte: Portal da Transparência (CGU), visto em ${data}`,
    'Detalhes no Painel, página Emendas',
  ]
}
const detalhesEmenda = (a, data) => linhasEmenda(a, data).join(' · ')
/** Aviso de emenda PIX paga (item 3, 16/12): mesmo padrão de transparência de todos os repasses. */
function linhasPix(a, data) {
  return [
    `De onde veio: Orçamento da União (Governo Federal), emenda PIX (transferência especial) de ${a.origem || '-'}, plano ${a.codigo || '-'}${a.ano ? ` de ${a.ano}` : ''}`,
    `Quem recebeu: ${a.para || '-'}`,
    `Área: ${a.area_nome || '-'}`,
    a.objeto ? `Para quê: ${a.objeto}` : '',
    `O que é: dinheiro já pago (ordem bancária emitida) agora: ${reais(a.valor)}. Não é promessa nem empenho`,
    `Total: ${reais(a.pago_total)} pagos de ${reais(a.valor_plano)} do plano de ação`,
    `Fonte: Transferegov.br, visto em ${data}`,
    'Detalhes no Painel, página Emendas PIX',
  ].filter(Boolean)
}

/** Aviso de dinheiro que entrou (dono 15/12: "ainda deixa confuso de onde foi e para onde é o que é").
 *  Linhas fixas: de onde veio, quem recebeu, para quê, o que é o valor (pago, não promessa), total e fonte.
 *  Fica gravado no alerta (campo detalhes), e o painel, o celular, o WhatsApp, o Compartilhar e o Baixar usam o mesmo texto. */
const listaReais = (l) => (l || []).map((x) => `${x.nome} (${reais(x.valor)})`).join('; ')
function detalhesRecurso(a, data) {
  if (a.tipo === 'transferencia') {
    const quem = listaReais(a.quem) || a.para || '-'
    return [
      `De onde veio: ${a.origem && a.origem !== 'Governo Federal' ? `Governo Federal, ${a.origem}` : 'Governo Federal'}`,
      `Quem recebeu: ${quem}${a.para && a.quem && a.quem.length ? ` (${a.para})` : ''}`,
      `Área: ${a.area_nome || '-'}`,
      a.acoes && a.acoes.length ? `Para quê: ${listaReais(a.acoes)}` : '',
      `O que é: dinheiro já transferido (pago) pela União${a.mes_rotulo ? ` em ${a.mes_rotulo}` : ''}. Não é promessa nem empenho`,
      a.total_mes && a.total_mes - a.valor > 0.5 ? `Total${a.mes_rotulo ? ` de ${a.mes_rotulo}` : ' do mês'} até agora: ${reais(a.total_mes)} (este valor é o que entrou desde a última conferência)` : '',
      `Fonte: Portal da Transparência (CGU), visto em ${data}`,
      'Detalhes no Painel, página Transferências da União',
    ].filter(Boolean)
  }
  if (a.tipo === 'repasse_estado') {
    const fundeb = /fundeb/i.test(a.imposto || '')
    return [
      `De onde veio: Governo do Estado de Alagoas, parte do ${a.imposto || 'imposto'} que o Estado arrecada e, por lei, repassa às cidades`,
      `Quem recebeu: ${a.para || 'a Prefeitura'}`,
      fundeb ? 'Área: Educação (o FUNDEB só pode ser usado na educação básica)' : 'Área: livre, a Prefeitura decide onde usar (a lei manda pôr pelo menos 15% na Saúde e 25% na Educação)',
      `O que é: dinheiro já repassado (pago) pelo Estado${a.ano ? ` em ${a.ano}` : ''}. Não é promessa`,
      a.total_ano && a.total_ano - a.valor > 0.5 ? `Total de ${a.imposto || 'repasse'}${a.ano ? ` em ${a.ano}` : ''} até agora: ${reais(a.total_ano)}` : '',
      `Fonte: Portal da Transparência de Alagoas, visto em ${data}`,
      'Detalhes no Painel, página Repasses do Estado',
    ].filter(Boolean)
  }
  if (a.tipo === 'receita') {
    return [
      'De onde veio: impostos da própria cidade, repasses da União e do Estado e outras receitas, somados',
      'Quem recebeu: a Prefeitura (caixa geral, todas as áreas)',
      `O que é: dinheiro que entrou no caixa (receita realizada) a mais que no relatório anterior${a.periodo_rotulo ? `, até o ${a.periodo_rotulo}` : ''}`,
      a.total_ano ? `Total que entrou no ano até agora: ${reais(a.total_ano)}` : '',
      `Fonte: Tesouro Nacional (Siconfi), informado pela própria Prefeitura, visto em ${data}`,
      'Detalhes no Painel, página Contas (Siconfi)',
    ].filter(Boolean)
  }
  return [a.titulo, `Origem: ${a.origem || '-'}`, `Área: ${a.area_nome || '-'}`, `Data: ${data}`]
}
const ROTULO_RECURSO = { transferencia: 'Dinheiro novo da União', repasse_estado: 'Repasse do Estado', receita: 'Receita nova', emenda: 'Emenda paga', convenio: 'Convênio: dinheiro liberado', emenda_pix: 'Emenda PIX paga' }

const diaBr = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? iso.slice(0, 10).split('-').reverse().join('/') : '')
/** Aviso de convênio (dono 12/12: "não diz onde e nem o local"; 15/12: mesmo padrão de todos os repasses).
 *  Só campos que o Portal traz: órgão, onde fica quem recebe, quem recebe, objeto, valor, liberado e fim da vigência. */
function linhasConvenio(a, data) {
  const prazo = a.tipo === 'prazo_convenio'
  return [
    `De onde veio: Governo Federal, ${a.origem || '-'} (convênio ${a.numero || '-'})`,
    `Quem recebeu: ${a.convenente || '-'}`,
    `Onde: ${a.onde || '-'}`,
    `Área: ${a.area_nome || '-'}`,
    a.objeto ? `Para quê: ${a.objeto}` : '',
    prazo ? 'O que é: aviso de prazo, o convênio está perto do fim. Depois do fim vem a prestação de contas ao ministério'
      : `O que é: dinheiro do convênio já liberado (pago) agora: ${reais(a.valor)}. Valor do convênio é o combinado; liberado é o que já foi pago`,
    `Total: ${reais(a.liberado)} liberados de ${reais(a.valor_total)} do convênio (Valor: ${reais(a.valor_total)})`,
    a.fim ? `Vigência até ${diaBr(a.fim)}` : '',
    `Fonte: Portal da Transparência (CGU), visto em ${data}`,
    'Detalhes no Painel, página Convênios federais',
  ].filter(Boolean)
}
const detalhesConvenio = (a, data) => linhasConvenio(a, data).join(' · ')

/** Compara, grava os alertas novos e avisa. Na primeira coleta de uma fonte não gera alerta (senão viria tudo de uma vez). */
// fontes que avisam já na primeira coleta (o problema pode ser antigo): CAUC
const AVISA_NA_PRIMEIRA = new Set(['cauc', 'chuva_defesa_civil'])
/** Dono 23/12: no Governo do Estado, o alerta antigo de obra que não tem relação com o Estado sai das telas (fica guardado, marcado). */
async function tirarObrasDeMunicipio(inst, novo) {
  if (novo.local === 'cidade') {
    // na prefeitura, sai o alerta da obra que é do Estado ou da União
    const deFora = (novo.obras || []).filter((o) => o.de_fora).flatMap((o) => [chaveAlerta(`obra-${o.id}-`), chaveAlerta(`obra-prazo-${o.id}-`)])
    if (deFora.length) await marcarFora(inst, (a, id) => (a.fonte === 'obras_federais' ? deFora.some((m) => id.startsWith(m)) : null))
    return
  }
  if (novo.local !== 'estado') return
  const meus = (novo.obras || []).filter((o) => o.do_estado).flatMap((o) => [chaveAlerta(`obra-${o.id}-`), chaveAlerta(`obra-prazo-${o.id}-`)])
  await marcarFora(inst, (a, id) => (a.fonte === 'obras_federais' ? !meus.some((m) => id.startsWith(m)) : null))
}
/** Alerta já guardado que não é deste chefe sai das telas (fica guardado, marcado). regra: true = de fora, false = dele, null = não mexe. */
async function marcarFora(inst, regra) {
  const base = db().ref(`instituicoes_extensoes/${inst}/alertas_recursos`)
  for (const [id, a] of Object.entries((await base.get()).val() || {})) {
    const fora = a ? regra(a, id) : null
    if (fora !== null && Boolean(a.fora_do_alerta) !== fora) await base.child(`${id}/fora_do_alerta`).set(fora ? true : null)
  }
}
// fontes em que pode vir aviso de outro governo (as obras têm a regra delas, acima). Chuva e emergência ficam fora de propósito: o Governador recebe as de toda cidade do estado
const COM_DE_FORA = new Set(['convenios_federais', 'emendas'])
const chaveAlerta = (ref) => ref.replace(/[.#$/[\]\s]+/g, '_').slice(0, 120)

async function gerarAlertas(inst, fonteId, antigo, novo) {
  const saude = SAUDE[fonteId]
  const regra = saude || COMPARAR[fonteId]
  if (fonteId === 'obras_federais') await tirarObrasDeMunicipio(inst, novo)
  if (!regra) return 0
  // dono 24/12: "cada um vê o que é seu". Aviso de outro governo não nasce, e o antigo sai das telas
  const tipo = COM_DE_FORA.has(fonteId) ? ((await db().ref(`instituicoes_extensoes/${inst}/indicadores/lugar`).get()).val() || {}).tipo : null
  if (tipo) await marcarFora(inst, (a) => (a.fonte === fonteId ? avisoDeFora(a, tipo) : null))
  if (!saude && !AVISA_NA_PRIMEIRA.has(fonteId) && (!antigo || !antigo.coletado_em)) return 0
  const lista = regra(antigo, novo).filter((a) => !avisoDeFora(a, tipo))
  let novos = 0
  for (const a of lista) {
    const id = chaveAlerta(a.ref)
    const noNome = saude ? 'alertas_saude' : 'alertas_recursos'
    const no = db().ref(`instituicoes_extensoes/${inst}/${noNome}/${id}`)
    if ((await no.get()).exists()) continue // já avisado
    const alerta = { ...a, fonte: fonteId, data: hoje(), criado_em: Date.now() }
    // dono 15/12 ("tudo tem que ter mais transparência, todos os repasses"): todo aviso de dinheiro grava as linhas prontas
    if (a.tipo === 'convenio' || a.tipo === 'prazo_convenio') alerta.detalhes = linhasConvenio(a, alerta.data)
    else if (!saude && !a.texto) alerta.detalhes = a.tipo === 'emenda' ? linhasEmenda(a, alerta.data) : a.tipo === 'emenda_pix' ? linhasPix(a, alerta.data) : detalhesRecurso(a, alerta.data)
    await no.set(alerta)
    novos++
    const uids = await destinatarios(inst, a.area, fonteId)
    // regra do dono (06/12): todo alerta vai por todos os canais (painel, celular e WhatsApp)
    // alerta com frase pronta (saúde, metas, mínimos da lei) usa o modelo de 3 campos; dinheiro novo usa o de 5 campos.
    // A mensagem já sai completa para o chefe repassar à equipe técnica.
    const conv = a.tipo === 'convenio' || a.tipo === 'prazo_convenio'
    if (conv) {
      const det = alerta.detalhes.join(' · ')
      await push(uids, `Alerta: ${a.titulo}`, det)
      if (COM_BOTOES()) await whatsapp(uids, process.env.WHATSAPP_MODELO_ALERTA || process.env.WHATSAPP_MODELO_SAUDE || 'alerta_dados', [a.titulo, det, alerta.data], inst, noNome, id)
      // dono 23/12: no WhatsApp, explicação corrida (aviso-whats.js); painel e celular seguem com as linhas
      else await whatsapp(uids, AVISO(), [`Alerta: ${a.titulo}`, fraseWhats(alerta) || det, PAINEL])
    } else if (a.texto) {
      await push(uids, `${saude ? 'Alerta de saúde' : 'Alerta'}: ${a.titulo}`, a.texto)
      if (COM_BOTOES()) await whatsapp(uids, process.env.WHATSAPP_MODELO_ALERTA || process.env.WHATSAPP_MODELO_SAUDE || 'alerta_dados', [a.titulo, `${a.texto} · ${a.origem || ''}`, alerta.data], inst, noNome, id)
      else await whatsapp(uids, AVISO(), [`${saude ? 'Alerta de saúde' : 'Alerta'}: ${a.titulo}`, `${a.texto} · ${a.origem || ''} · Data do dado: ${alerta.data}`, PAINEL])
    } else {
      const rotulo = ROTULO_RECURSO[a.tipo] || 'Recurso recebido'
      const det = alerta.detalhes.join(' · ')
      await push(uids, `${rotulo}: ${reais(a.valor)}`, det)
      if (COM_BOTOES()) await whatsapp(uids, process.env.WHATSAPP_MODELO || 'recurso_recebido', [reais(a.valor), a.titulo, a.origem || '-', a.area_nome || '-', alerta.data], inst, noNome, id)
      else await whatsapp(uids, AVISO(), [`${rotulo}: ${reais(a.valor)}`, fraseWhats(alerta) || det, PAINEL])
    }
  }
  return novos
}

// Recursos federais (dono 11/12): transferências da União por ministério e convênios federais
Object.assign(COMPARAR, require('./alertas-federais'))
module.exports = { gerarAlertas, push, COMPARAR, SAUDE, areaDoOrgao, whatsapp, detalhesEmenda, linhasPix, detalhesConvenio, detalhesRecurso, lugarDoGasto }
