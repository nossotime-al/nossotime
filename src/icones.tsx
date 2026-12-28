/* Ícones de linha (regra do dono: nada de emoji nem ícone infantil; ícones sérios, de traço fino). */
const P: Record<string, string> = {
  painel: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5.5h4V20',
  demandas: 'M8 4h8M9 2.8h6v2.4H9zM6 4h-.5A1.5 1.5 0 0 0 4 5.5v14A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5v-14A1.5 1.5 0 0 0 18.5 4H18M8 10h8M8 14h8M8 18h5',
  reunioes: 'M4.5 6.5h15v14h-15zM4.5 10.5h15M8.5 3.5v5M15.5 3.5v5',
  chat: 'M4 5.5h16v11H9l-5 4z',
  suporte: 'M4 5h16v11.5h-8L7.5 20v-3.5H4zM8.5 10.8h.01M12 10.8h.01M15.5 10.8h.01',
  secretarias: 'M3 20.5h18M4.5 20.5v-11M19.5 20.5v-11M2.5 9.5 12 3.5l9.5 6M8.5 20.5v-7M12 20.5v-7M15.5 20.5v-7',
  video: 'M3 7.5A1.5 1.5 0 0 1 4.5 6h9A1.5 1.5 0 0 1 15 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 3 16.5zM15 10.5 21 7v10l-6-3.5',
  sala: 'M3 4.5h18v12H3zM8 20.5h8M12 16.5v4',
  alerta: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  config: 'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-1.8 1l-.3 2h-4l-.3-2a7 7 0 0 1-1.8-1l-1.9.7-2-3.4 1.6-1.2a7 7 0 0 1 0-3L3 9.3l2-3.4 1.9.7a7 7 0 0 1 1.8-1l.3-2h4l.3 2a7 7 0 0 1 1.8 1l1.9-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 3z',
  adm: 'M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6zM9 12l2 2 4-4',
  trocar: 'M4 8h13l-3-3M20 16H7l3 3',
  obra: 'M3 20.5h18M6 20.5V8.5M6 4.5v4h13M6 4.5 19 8.5M16 8.5v4M14 12.5h4v3h-4z',
  lixeira: 'M4 6.5h16M9.5 6.5V4h5v2.5M6 6.5l1 14h10l1-14M10 10.5v6.5M14 10.5v6.5',
  avisos: 'M4 10v4h3l7 4.5v-13L7 10zM17.5 9a4 4 0 0 1 0 6',
  pessoa: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0',
  equipe: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6',
  escolas: 'M3 9.5 12 5l9 4.5-9 4.5zM6.5 11.5V16c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.5M21 9.5v5',
  saude: 'M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z',
  unidades: 'M3 20.5h18M5 20.5V8l7-4 7 4v12.5M9.5 20.5v-5h5v5',
  mais: 'M12 5v14M5 12h14',
  atualizar: 'M20 11a8 8 0 0 0-14.3-4.5L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.5l1.7-2M20 20v-4.5h-4.5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  layout: 'M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM3 10h18M10 10v10',
  busca: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
  fechar: 'M6 6l12 12M18 6 6 18',
  seta: 'M9 5l7 7-7 7',
  'seta-cima': 'M5 15l7-7 7 7',
  'seta-baixo': 'M5 9l7 7 7-7',
  voltar: 'M15 5l-7 7 7 7',
sair: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  'tela-cheia': 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  'tela-normal': 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  grafico: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  dinheiro: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  documento: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  contas: 'M3 20.5h18M5 20.5V10M9.5 20.5V10M14.5 20.5V10M19 20.5V10M2.5 9 12 3.5 21.5 9z',
  livro: 'M2.5 5.5C5 4 8.5 4 12 6c3.5-2 7-2 9.5-.5V19c-2.5-1.5-6-1.5-9.5.5-3.5-2-7-2-9.5-.5zM12 6v13.5',
  cadeado: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  'cadeado-aberto': 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
  celular: 'M7.5 2.5h9v19h-9zM11 18.5h2',
  relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  conversa: 'M4 20l1.3-4A8 8 0 1 1 8 18.7z',
  tv: 'M3 6.5h18v11H3zM8 21h8M8.5 2.5 12 6l3.5-3.5',
  lixo: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  play: 'M8 5v14l11-7z',
  pausa: 'M8 5v14M16 5v14',
  ia: 'M12 3.5l1.6 4.4 4.4 1.6-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  olho: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',  // B2-26 radar
  agenda: 'M4.5 6.5h15v14h-15zM4.5 10.5h15M8.5 3.5v5M15.5 3.5v5M8 14h3M8 17h6',
  baixar: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  'mic-fora': 'M9 5.5V6v5a3 3 0 0 0 4.6 2.5M15 11.2V6a3 3 0 0 0-5.6-1.5M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.8 3.2M12 18v3M4 3l16 18',
  'video-fora': 'M8 6h5.500a1.500 1.500 0 0 1 1.500 1.500v5M15 16.500a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 3 16.500v-9A1.500 1.500 0 0 1 4.500 6M15 10.500 21 7v10l-4-2.300M3.500 3l16 18',
  pontos: 'M6 12h.01M12 12h.01M18 12h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  album: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01',
  clipe: 'M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7',
  copiar: 'M9 9h11v11H9zM15 9V4H4v11h5',
  lapis: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  enviar: 'M4 12l16-8-6 16-2-7z',
  // linha do tempo dos dados (dono 23/12): igual e dois elos (andaram juntos)
  igual: 'M5 9h14M5 15h14',
  elo: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  ok: 'M5 12.5l4.5 4.5L19 7.5',
  perigo: 'M12 4l9 16H3zM12 10v4.5M12 17.3v.1',
  // Central de monitoramento (dono 21/12): fixar o cartão no topo (alfinete)
  fixar: 'M9 3.5h6M10 3.5l-.8 6.2L6 13v1.5h12V13l-3.2-3.3L14 3.5M12 14.5v6',
  // sugestão 22: metas da Prefeitura (alvo)
  alvo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12.6a.6.6 0 1 0 0-1.2.6.6 0 0 0 0 1.2z',
  // sugestão 24: compras e contratos (sacola)
  sacola: 'M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8zM9 8V6.5a3 3 0 0 1 6 0V8',
  // sugestão 26: emprego formal (maleta de trabalho)
  // sugestão 27: segurança pública (escudo dividido, sem o visto do ADM)
  escudo: 'M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6zM12 3v18M4.5 11.5h15',
  maleta: 'M4.5 7.5h15a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5V9a1.5 1.5 0 0 1 1.5-1.5zM9 7.5V5.8A1.3 1.3 0 0 1 10.3 4.5h3.4A1.3 1.3 0 0 1 15 5.8v1.7M3 12.5h18M11 12.5v1.8h2v-1.8',
}
export type NomeIcone = keyof typeof P
export function Icone({ n, t = 22, className }: { n: string; t?: number; className?: string }) {
  return (
    <svg className={'ic' + (className ? ' ' + className : '')} width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={P[n] ?? P.mais} />
    </svg>
  )
}
/** Rótulo e ícone das unidades da secretaria: escolas (SEMED/Educação), unidades de saúde (Saúde), unidades (as demais). */
export function unidadesDe(nomeOrg: string): { nome: string; icone: string } {
  const n = nomeOrg.toLowerCase()
  if (/semed|educa/.test(n)) return { nome: 'Escolas', icone: 'escolas' }
  if (/sa[uú]de|sms/.test(n)) return { nome: 'Unidades de saúde', icone: 'saude' }
  if (/infra|obras/.test(n)) return { nome: 'Prédios públicos', icone: 'contas' }
  return { nome: 'Unidades', icone: 'unidades' }
}
