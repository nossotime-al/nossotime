import { MarcaNoAlto } from './fone/Completa'
import { Ajuda } from './Ajuda'
import { VerTodos } from '../lib/verTodos'
import { refLido, temCentral } from '../lib/central'
import { foraDaGestao } from '../lib/daGestao'
import { numeroDoStatus, tomDoCartao, tomDoNumero } from '../lib/tomDoNumero'
import { numerosDaPagina, type NumeroDaPagina } from '../lib/numerosDaPagina'
import { LevarParaCentral, type PreMeta } from './LevarParaCentral'
import { numBR } from '../lib/numero'
import { BotoesAnalise } from './AnaliseIA'
import { AJUDA } from '../lib/ajuda'
import { dispositivoAgora, useDispositivo } from '../lib/bloqueio'
import { useLayoutDados } from '../lib/layoutInicio'
import { AlertasDaCena, BotaoLayoutDados, CenaDados, lidoDe, useNumerosDaPagina, type ItemCena } from './inicio/CenaDados'
import { CabecaCtx, type ItemAberto } from './CabecaDado'
import { BotaoPerguntar, EntenderNumero, LinhasQueAbrem, MetaDaLinha, PrecisaDeVoce, vigiaDoDado, type QuemUsa } from './LeituraDado'
import { BotaoVigiar, type Vigia } from './NaCentral'
import { entrarCheia } from '../lib/telaCheia'
import { ordenarDados } from '../lib/ordemDados'
import { saudeParaReabrir } from '../lib/voltaAnalise'
import { acharDoCartao, esquecerPedido, lerNumero, numeroPedido, useLeitura, useLeituras, useResumo, valorDe, type ItemResumo, type Leitura } from '../lib/leituraDado'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { onValue, ref } from 'firebase/database'
import { auth, db, INST } from '../lib/firebase'
import { Desatualizado, type ComFalha } from './Desatualizado'
import { Referente } from './Referente'
import { Icone } from '../icones'
import type { Indicador } from './DadosPublicos'
import { BotaoRelatorioTela } from './Relatorio'
import { QuadroRecebido, naPagina, paginasRecebidas, statusRecebido, type Recebido } from './DadosRecebidos'
import { ASSUNTOS_SAUDE, RAIOX_IDS, RaioxSaude, statusRaiox, useRaiox } from './RaioxSaude'
import { EmendasDasCidades, PainelBeneficios, PainelConvenios, PainelTransferencias, statusBeneficios, statusConvenios, statusTransferencias, type Beneficios, type Convenios, type Transferencias } from './RecursosFederais'
import { useNumerosMeta } from '../lib/numerosMeta'
import { PainelMetas, daPasta, indicadoresDeMeta, statusMetas, useMetas } from './Metas'
import { PainelCompras, statusCompras, type ComprasPncp } from './ComprasContratos'
import { PainelEducMerenda, statusEducMerenda, type EducacaoGasto } from './EducacaoMerenda'
import { PainelEmprego, statusEmprego, type EmpregoCaged } from './EmpregoFormal'
import { PainelSeguranca, statusSeguranca, type SegurancaSinesp } from './SegurancaPublica'
import { cuidaDasContas } from '../lib/donoDoAssunto'
import { PainelCauc, statusCauc, type CaucDados } from './Cauc'
import { PainelObras, statusObras, type ObrasFederais } from './ObrasFederais'
import { PainelEmendasPix, statusPix, type EmendasPix } from './EmendasPix'
import { PainelAprendizagem, statusAprendizagem, type AprendizagemDados, type InepInfra } from './Aprendizagem'
import { PainelContasMandato, statusContasMandato, type ContasMandatoDados } from './ContasMandato'
import { PainelChuva, statusChuva, type ChuvaDados } from './ChuvaDefesaCivil'
import { PainelPresidios, statusPresidios, type PresidiosDados } from './Presidios'
import { PainelHomicidios, statusHomicidios, type HomicidiosDados } from './Homicidios'
import { PainelGuarda, statusGuarda, type GuardaDados } from './GuardaMunicipal'
import { PainelRisco, statusRisco, type RiscoDados } from './RiscoGeologico'
import { PainelSeca, statusSeca, type SecaDados } from './Seca'
import { PainelQueimadas, statusQueimadas, type QueimadasDados } from './Queimadas'
import { PainelMapbiomas, statusMapbiomas, type MapbiomasDados } from './Mapbiomas'
import { PainelFrota, statusFrota, type FrotaDados } from './Frota'
import { PainelArrecadacao, statusArrecadacao, type ArrecadacaoDados } from './Arrecadacao'
import { PainelImpostosComparados, statusImpostosComparados, type ImpostosComparadosDados } from './ImpostosComparados'
import { PainelProgramasAbertos, statusProgramasAbertos, type ProgramasAbertosDados } from './ProgramasAbertos'
import { PainelOficial, statusOficial, type DadosOficiais } from './PainelOficial'
import type { EstruturaBairros, MoradoresBairros, MortesBairros } from '../lib/raioxBairro'
import { PainelRaioxBairro, statusRaioxBairro } from './RaioxBairro'
import { PainelConvivencia, statusConvivencia, type ConvivenciaDados } from './Convivencia'
import { PainelCreditoRural, statusCreditoRural, type CreditoRuralDados } from './CreditoRural'
import { PainelAgriculturaFamiliar, statusAgriculturaFamiliar, type AgriculturaFamiliarDados } from './AgriculturaFamiliar'
import { PainelAguaEsgoto, statusAguaEsgoto, type AguaEsgotoDados } from './AguaEsgoto'
import { PainelSisagua, statusSisagua, type SisaguaDados } from './Sisagua'
import { PainelLixo, statusLixo, type LixoDados } from './LixoSinisa'
import { PainelDividaAtiva, statusDividaAtiva, type DividaAtivaDados } from './DividaAtiva'
import { PainelRoyalties, statusRoyalties, type RoyaltiesDados } from './Royalties'
import { PainelVaar, statusVaar, type VaarDados } from './Vaar'
import { PainelEnem, statusEnem, type EnemDados } from './Enem'
import { PainelCadastur, statusCadastur, type CadasturDados } from './Cadastur'
import { PainelRouanet, statusRouanet, type RouanetDados } from './Rouanet'
import { PainelPatrimonio, statusPatrimonio, type PatrimonioDados } from './Patrimonio'
import { PainelZarc, statusZarc, type ZarcDados } from './Zarc'
import { PainelPraias, statusPraias, type PraiasDados } from './Praias'
import { PainelTransparencia, statusTransparencia, type TransparenciaDados } from './TransparenciaPntp'
import { PainelAnuario, statusAnuario, type AnuarioDados } from './Anuario'
import { PainelPesca, statusPesca, type PescaDados } from './Pesca'
import { PainelSancoes, statusSancoes, type SancoesDados } from './Sancoes'
import { PainelEnergiaAneel, statusEnergiaAneel, type EnergiaAneelDados } from './EnergiaAneel'
import { PainelInternetAnatel, statusInternetAnatel, type InternetAnatelDados } from './InternetAnatel'
import { PainelFarmaciaPopular, statusFarmaciaPopular, type FarmaciaPopularDados } from './FarmaciaPopular'
import { PainelSrag, statusSrag, type SragDados } from './Srag'
import { PainelVigitel, statusVigitel, type VigitelDados } from './Vigitel'
import { PainelIndiceIcms, statusIndiceIcms, type IndiceIcmsDados } from './IndiceIcms'
import { PainelConab, statusConab, type ConabDados } from './Conab'
import { PainelDisque100, statusDisque100, type Disque100Dados } from './Disque100'
import { PainelIvs, statusIvs, type IvsDados } from './Ivs'
import { PainelFome, statusFome, type FomeDados } from './Fome'
import { PainelIps, statusIps, type IpsDados } from './IpsBrasil'
import { PainelEmpresasCnpj, statusEmpresasCnpj, type EmpresasCnpjDados } from './EmpresasCnpj'
import { PainelTempoAbertura, statusTempoAbertura, type TempoAberturaDados } from './TempoAbertura'
import { PainelIdsc, statusIdsc, type IdscDados } from './Idsc'
import { PainelDespesaEstado, statusDespesaEstado, type DespesaEstadoDados } from './DespesaEstado'
import { PainelServidores, statusServidores, type ServidoresDados } from './Servidores'
import { PainelAcidentesPrf, statusAcidentesPrf, type AcidentesPrfDados } from './AcidentesPrf'
import { PainelEmpregosPublicos, statusEmpregosPublicos, type EmpregosPublicosDados } from './EmpregosPublicos'
import { PainelProducaoAgro, statusProducaoAgro, type ProducaoAgroDados } from './ProducaoAgro'
import { PainelEmpresas, statusEmpresas, type EmpresasDados, PainelDesemprego, statusDesemprego, type DesempregoDados } from './EconomiaIbge'
import { PainelComex, statusComex, type ComexDados } from './Exportacoes'
import { PainelAeroporto, statusAeroporto, type AeroportoDados } from './Aeroporto'
import { PainelFundo, statusFundo, type FundoDados } from './FundoAFundo'
import { PainelPropostas, statusPropostas, type PropostasDados } from './PropostasConvenio'
import { PainelPrevidencia, statusPrevidencia, type PrevidenciaDados } from './Previdencia'
import { PainelIfgf, statusIfgf, type IfgfDados } from './Ifgf'
import { EstruturaMunic, statusEstrutura, type EstruturaDados } from './EstruturaMunic'
import { PainelFavelas, statusFavelas, type FavelasDados, PainelSaneamento, statusSaneamento, type SaneamentoDados, PainelPrecarios, statusPrecarios, type PrecariosDados } from './CensoMoradia'
import { PainelMcmv, statusMcmv, type McmvDados } from './Mcmv'
import { PainelCvli, statusCvli, type CvliBairros, type PopulacaoBairros } from './CvliBairros'
import './dados-publicos.css'

/*
 * Tela "Dados públicos" (barra de APIs do Bloco 1), Modelo B "Quadros das fontes" escolhido pelo dono em 05/12/2026.
 * #dados é a lista dos quadros; #dados/{fonte} e as páginas 4+ do painel abrem um dado só, na tela toda (dono 22/12).
 * Lê o que o motor de coleta guardou em instituicoes_extensoes/{inst}/indicadores (functions/coleta.js). Sem IA.
 * Emendas: o Secretário vê só as da área dele (Saúde vê Saúde...); Prefeito, Governador, Vice e Gabinete veem todas.
 */
type Lugar = { tipo?: 'municipio' | 'estado'; codigo?: string; nome?: string; uf?: string }
type Soma = { empenhado: number; liquidado: number; pago: number; quantidade: number }
type Emenda = { codigo: string; ano: number; autor: string; cargo?: string; area: string; subarea?: string; tipo?: string; empenhado: number; liquidado: number; pago: number }
type Minimo = { aplicado: number; minimo?: number } | null
type AreaConta = { nome: string; dotacao?: number; empenhado?: number; liquidado?: number; pago?: number; subfuncoes?: { nome: string; dotacao?: number; empenhado?: number; liquidado?: number }[] }
type Siconfi = {
  periodo_rotulo?: string; fonte?: string; coletado_em?: number; aviso_saude?: string
  receita?: { prevista?: number; realizada?: number }; despesa?: { dotacao?: number; empenhada?: number; liquidada?: number; paga?: number }
  areas?: Record<string, AreaConta>; minimos?: { saude?: Minimo; educacao?: Minimo; fundeb?: Minimo }
  pessoal?: { ano: number; quadrimestre: number; valor?: number; pct?: number; limite_maximo?: number; limite_prudencial?: number; limite_alerta?: number } | null
}
type ImpostosAno = { total: number; base: number; fundeb: number; tipos?: { tipo: string; valor: number }[]; saude_minimo: number; educacao_minimo: number }
type ConvenioAL = { convenio: string; descricao: string; concedente: string; recebedor: string; area: string; total: number }
type ConveniosAL = { periodo?: string; total?: number; por_area?: Record<string, { nome: string; total: number; quantos: number }>; itens?: ConvenioAL[]; erro?: string }
type Repasses = { convenios?: ConveniosAL; anos?: number[]; fonte?: string; coletado_em?: number; aviso_area?: string; por_ano?: Record<string, ImpostosAno>; municipios?: { municipio: string; total: number; saude_minimo: number; educacao_minimo: number }[] }
type Rend = { aprovacao?: number | null; reprovacao?: number | null; abandono?: number | null } | null
type EscolaInep = { codigo_inep: string; nome: string; ideb?: { iniciais?: number; finais?: number; medio?: number }; ideb_ano?: number; rendimento?: Rend; distorcao?: { fundamental?: number | null } | null; matriculas?: number }
type EtapasInep = Partial<Record<'infantil' | 'creche' | 'pre' | 'fundamental' | 'iniciais' | 'finais' | 'medio', number>>
const ETAPAS_INEP: [keyof EtapasInep, string][] = [['creche', 'Creche'], ['pre', 'Pré-escola'], ['iniciais', 'Fundamental, anos iniciais'], ['finais', 'Fundamental, anos finais'], ['medio', 'Ensino médio']]
type EducacaoInep = { rede?: string; fonte?: string; coletado_em?: number; anos?: { ideb?: number; rendimento?: number; distorcao?: number; matriculas?: number }
  cidade?: { ideb?: { iniciais?: number; finais?: number; medio?: number }; rendimento?: Rend; distorcao?: { fundamental?: number | null; medio?: number | null } | null; matriculas?: number | null; escolas?: number
    turma?: Partial<Record<'alunos_turma' | 'horas_aula' | 'formacao_adequada', { ano: number; rede: EtapasInep; todas?: EtapasInep | null }>>; modalidades?: { eja: number; especial: number; integral: number }; modalidades_ano?: number }
  escolas?: Record<string, EscolaInep>
  censo?: { ano: number; frequencia?: Record<'local' | 'estado' | 'brasil', Record<string, number>>; alfabetizacao?: Record<'local' | 'estado' | 'brasil', Record<string, number>> } }
type Emendas = { total?: Soma; areas?: Record<string, Soma & { nome: string; emendas?: Emenda[] }>; anos?: number[]; fonte?: string; coletado_em?: number }

/** "Atenção primária: quem tem equipe" vira "Atenção primária"; "Transferências: Saúde" vira "Saúde". */
const nomeCurto = (t: string) => { const m = t.match(/^([^:]+): (.+)$/); return !m ? t : /^\p{Ll}/u.test(m[2]) ? m[1] : m[2] }

const URL_ATUALIZAR = 'https://southamerica-east1-timeoperacao-eb6d2.cloudfunctions.net/atualizarDados'
// Dono 11/12: "saúde vai ser a página 4 toda, se não caber coloca na 5 ... organize assunto por assunto".
// Saúde vem primeiro (página 4: rede e atendimento; página 5: mulheres, crianças e doenças), depois as outras fontes.
/** Páginas que usam a tela comum: título, de onde vem e de quanto em quanto tempo sai. */
const OFICIAIS: Record<string, { titulo: string; sub: string; quando: string }> = {
  denguebairros: { titulo: 'Dengue por distrito e bairro', sub: 'boletim das arboviroses da Prefeitura', quando: 'toda semana' },
  samu: { titulo: 'SAMU e violência (Secretaria de Saúde)', sub: 'boletins e relatório da Secretaria de Estado da Saúde', quando: 'toda semana' },
  remedios: { titulo: 'Estoque de remédios da rede pública', sub: 'BNAFAR, do Ministério da Saúde', quando: 'toda semana' },
  gastoaluno: { titulo: 'Gasto por aluno e Fundeb (SIOPE)', sub: 'o que a rede declarou ao FNDE', quando: 'toda semana' },
  cargadocente: { titulo: 'Professores: carga de trabalho e permanência', sub: 'indicadores do Censo Escolar, INEP', quando: 'uma vez por ano' },
  atendsuas: { titulo: 'Atendimentos de CRAS, CREAS e Centro POP', sub: 'Registro Mensal de Atendimentos do MDS, unidade por unidade', quando: 'uma vez por ano' },
  socioeducativo: { titulo: 'Adolescentes em internação e semiliberdade', sub: 'Levantamento Nacional do SINASE', quando: 'uma vez por ano' },
  armas: { titulo: 'Armas registradas, furtadas e apreendidas', sub: 'SINARM, da Polícia Federal', quando: 'toda semana' },
  acidentes: { titulo: 'Acidentes de trânsito por bairro', sub: 'todas as vias, base nacional da Senatran (RENAEST)', quando: 'uma vez por mês' },
  leiseca: { titulo: 'Lei Seca: testes e motoristas flagrados', sub: 'Operação Lei Seca, do Detran Alagoas', quando: 'toda semana' },
  conselhotutelar: { titulo: 'Conselho Tutelar: direitos violados', sub: 'SIPIA, do Ministério dos Direitos Humanos', quando: 'uma vez por mês' },
  ouvidoria: { titulo: 'Ouvidoria: o que a população reclama', sub: 'Fala.BR, da Controladoria-Geral da União', quando: 'uma vez por mês' },
  saudebairro: { titulo: 'Saúde por bairro', sub: 'Análise da situação de saúde, da Secretaria Municipal de Saúde', quando: 'uma vez por ano' },
  bairros: { titulo: 'População por bairro', sub: 'Observatório da Cidade, da Prefeitura', quando: 'toda semana' },
  estruturabairro: { titulo: 'O que tem em cada bairro', sub: 'Observatório da Cidade, da Prefeitura', quando: 'toda semana' },
  pix: { titulo: 'Pix: o dinheiro que gira na cidade', sub: 'Banco Central', quando: 'uma vez por mês' },
}
const FONTES = [
  // Sugestão 22 (dono escolheu a opção A, 14/12): metas da Prefeitura, primeiro quadro da grade. Não vira página do painel.
  { id: 'metas', nome: 'Metas', icone: 'alvo' },
  // Dono 16/12: PÁGINAS POR ASSUNTO. Cada página é de um assunto só, e o assunto fica junto (Saúde, depois Educação...).
  // Dado novo entra no fim do próprio assunto, nunca no fim da lista. As páginas seguem numeradas: 4 a 20, 21 a 30, 31 a 50.
  // Saúde (dono 11/12: página 4 toda saúde; se não couber, continua na 5)
  { id: 'datasus', nome: 'Saúde (DATASUS)', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  { id: 'datasus2', nome: 'Saúde: mulheres, crianças e doenças', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  // Mapa da gestão (21/12): fatores de risco de doenças crônicas na capital (Vigitel)
  { id: 'vigitel', nome: 'Fatores de risco: obesidade, pressão, diabetes, fumo', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  // Mapa da gestão (21/12): internações e mortes por síndrome respiratória grave (SIVEP-Gripe)
  { id: 'srag', nome: 'Síndrome respiratória grave (SRAG)', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  // Mapa da gestão (21/12): Farmácia Popular e Dignidade Menstrual (por estado)
  { id: 'farmacia', nome: 'Farmácia Popular', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  { id: 'denguebairros', nome: 'Dengue por distrito e bairro', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  { id: 'samu', nome: 'SAMU e violência (Secretaria de Saúde)', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  { id: 'remedios', nome: 'Estoque de remédios da rede pública', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  { id: 'saudebairro', nome: 'Saúde por bairro', icone: 'saude', areas: ['saude'], assunto: 'Saúde' },
  // Educação. Sugestão 25 (dono escolheu a opção A, 15/12): gasto com educação (mínimo dos 25% e Fundeb) e merenda do PNAE
  { id: 'educacao', nome: 'Educação (INEP)', icone: 'escolas', areas: ['educacao'], assunto: 'Educação' },
  { id: 'educmerenda', nome: 'Educação e merenda', icone: 'livro', areas: ['educacao'], assunto: 'Educação' },
  // Item 5 da varredura (dono aprovou 16/12): Criança Alfabetizada, SAEB e estrutura das escolas, no fim da Educação.
  { id: 'aprendizagem', nome: 'Aprendizagem e escolas', icone: 'escolas', areas: ['educacao'], assunto: 'Educação' },
  // Mapa da gestão (20/12): ENEM por escola (microdados do INEP).
  { id: 'enem', nome: 'ENEM por escola', icone: 'escolas', areas: ['educacao'], assunto: 'Educação' },
  // Mapa da gestão (20/12): VAAR do Fundeb, condições e valor.
  { id: 'vaar', nome: 'VAAR do Fundeb', icone: 'dinheiro', areas: ['educacao'], assunto: 'Educação' },
  { id: 'gastoaluno', nome: 'Gasto por aluno e Fundeb (SIOPE)', icone: 'dinheiro', areas: ['educacao'], assunto: 'Educação' },
  { id: 'cargadocente', nome: 'Professores: carga de trabalho e permanência', icone: 'equipe', areas: ['educacao'], assunto: 'Educação' },
  // Assistência social. Secretário vê só a pasta dele (dono 11/12); Prefeito, Governador, Gabinete e super secretaria veem tudo
  { id: 'assistencia', nome: 'Assistência Social', icone: 'equipe', areas: ['assistencia-social'], assunto: 'Assistência social' },
  { id: 'convivencia', nome: 'Serviço de convivência dos CRAS', icone: 'equipe', areas: ['assistencia-social'], assunto: 'Assistência social' },
  // Mapa da gestão (20/12): mulheres, direitos humanos e primeira infância pela MUNIC/ESTADIC do IBGE
  { id: 'direitos', nome: 'Mulheres, direitos humanos e infância', icone: 'equipe', areas: ['assistencia-social'], assunto: 'Assistência social' },
  { id: 'disque100', nome: 'Disque 100: denúncias', icone: 'equipe', areas: ['assistencia-social'], assunto: 'Assistência social' },
  { id: 'ivs', nome: 'Vulnerabilidade social (IVS) e IDHM', icone: 'equipe', areas: ['assistencia-social'], assunto: 'Assistência social' },
  { id: 'fome', nome: 'Insegurança alimentar', icone: 'equipe', areas: ['assistencia-social'], assunto: 'Assistência social' },
  { id: 'beneficios', nome: 'Benefícios federais', icone: 'equipe', areas: ['assistencia-social', 'educacao', 'agricultura'], assunto: 'Assistência social' },
  { id: 'atendsuas', nome: 'Atendimentos de CRAS, CREAS e Centro POP', icone: 'equipe', areas: ['assistencia-social'], assunto: 'Assistência social' },
  { id: 'socioeducativo', nome: 'Adolescentes em internação e semiliberdade', icone: 'equipe', areas: ['assistencia-social', 'seguranca-publica'], assunto: 'Assistência social' },
  { id: 'conselhotutelar', nome: 'Conselho Tutelar: direitos violados', icone: 'equipe', areas: ['assistencia-social', 'seguranca-publica'], assunto: 'Assistência social' },
  // Sugestão 27 (dono escolheu a opção A, 15/12): segurança pública do Sinesp, as vidas primeiro. Gabinete e Segurança.
  { id: 'seguranca', nome: 'Segurança pública', icone: 'escudo', areas: ['seguranca-publica'], assunto: 'Segurança' },
  // Item 4 da varredura (dono aprovou 16/12): mortes violentas por bairro de Maceió (boletim mensal da SSP-AL). Gabinete e Segurança.
  { id: 'cvli', nome: 'Mortes violentas por bairro', icone: 'escudo', areas: ['seguranca-publica'], assunto: 'Segurança' },
  { id: 'presidios', nome: 'Presídios: presos e vagas', icone: 'escudo', areas: ['seguranca-publica'], assunto: 'Segurança' },
  { id: 'homicidios', nome: 'Homicídios: série longa e taxa', icone: 'escudo', areas: ['seguranca-publica'], assunto: 'Segurança' },
  { id: 'guarda', nome: 'Guarda municipal e estrutura', icone: 'escudo', areas: ['seguranca-publica'], assunto: 'Segurança' },
  // Mapa da gestão (20/12): Anuário Brasileiro de Segurança Pública (FBSP)
  { id: 'anuario', nome: 'Anuário de Segurança Pública (FBSP)', icone: 'escudo', areas: ['seguranca-publica'], assunto: 'Segurança' },
  { id: 'armas', nome: 'Armas registradas, furtadas e apreendidas', icone: 'escudo', areas: ['seguranca-publica'], assunto: 'Segurança' },
  // Dinheiro que chega (recursos federais e do Estado, dono 11/12)
  { id: 'emendas', nome: 'Emendas parlamentares', icone: 'dinheiro', assunto: 'Dinheiro que chega' },
  // Item 3 da varredura (dono aprovou 16/12): emendas PIX (Transferegov), plano de ação, pago e prestação de contas. Todos veem; o secretário só a área dele.
  { id: 'emendaspix', nome: 'Emendas PIX', icone: 'dinheiro', assunto: 'Dinheiro que chega' },
  { id: 'transferencias', nome: 'Transferências da União', icone: 'dinheiro', areas: ['saude', 'educacao', 'assistencia-social'], assunto: 'Dinheiro que chega' },
  { id: 'convenios', nome: 'Convênios federais', icone: 'documento', areas: ['saude', 'educacao', 'assistencia-social'], assunto: 'Dinheiro que chega' },
  // Mapa da gestão (20/12): fundo a fundo do Transferegov (segurança, presídios, cultura/PNAB, trabalho)
  { id: 'propostas', nome: 'Propostas de convênio em andamento', icone: 'documento', assunto: 'Dinheiro que chega' },
  { id: 'programas', nome: 'Programas federais abertos', icone: 'dinheiro', assunto: 'Dinheiro que chega' },
  { id: 'fundoafundo', nome: 'Fundo a fundo por programa', icone: 'dinheiro', assunto: 'Dinheiro que chega' },
  { id: 'royalties', nome: 'Royalties e compensações', icone: 'dinheiro', assunto: 'Dinheiro que chega' },
  { id: 'repasses', nome: 'Repasses do Estado', icone: 'documento', assunto: 'Dinheiro que chega' },
  // Contas e compras. Item 1 da varredura (dono aprovou 16/12): CAUC do Tesouro, liberado ou não para receber convênio.
  // Sugestão 24 (dono escolheu a opção A, 14/12): compras e contratos do PNCP. Todos veem; o secretário só a pasta dele.
  { id: 'siconfi', nome: 'Contas (Siconfi)', icone: 'contas', assunto: 'Contas e compras' },
  // Mapa da gestão, Arrecadação própria (20/12): IPTU, ISS, ITBI (cidade) ou ICMS, IPVA, ITCD (estado) mês a mês
  { id: 'arrecadacao', nome: 'Arrecadação própria', icone: 'dinheiro', assunto: 'Contas e compras' },
  { id: 'impostoscomp', nome: 'Impostos por habitante: comparação', icone: 'dinheiro', assunto: 'Contas e compras' },
  // Mapa da gestão (21/12): índice do ICMS (parte de cada prefeitura no ICMS repartido)
  { id: 'icms', nome: 'Índice do ICMS dos municípios', icone: 'dinheiro', assunto: 'Contas e compras' },
  { id: 'dividaativa', nome: 'Dívida ativa', icone: 'dinheiro', assunto: 'Contas e compras' },
  { id: 'despesaestado', nome: 'Gasto do Estado por secretaria', icone: 'dinheiro', assunto: 'Contas e compras' },
  { id: 'cauc', nome: 'Situação no CAUC', icone: 'cadeado-aberto', assunto: 'Contas e compras' },
  // Item 6 da varredura (dono aprovou 16/12): contas de fim de mandato (caixa, restos a pagar, dívida e CAPAG). Todos veem.
  { id: 'contasmandato', nome: 'Contas de fim de mandato', icone: 'contas', assunto: 'Contas e compras' },
  // Mapa da gestão, Pessoas (20/12): servidores por vínculo (IBGE MUNIC e ESTADIC)
  { id: 'servidores', nome: 'Servidores por vínculo', icone: 'equipe', assunto: 'Contas e compras' },
  // Mapa da gestão (dono 20/12): empregos públicos por cidade e esfera, ano a ano (IPEA, Atlas do Estado)
  { id: 'empregospublicos', nome: 'Empregos públicos', icone: 'equipe', assunto: 'Contas e compras' },
  // Mapa da gestão (20/12): previdência própria dos servidores (ISP do Ministério da Previdência)
  { id: 'ifgf', nome: 'Gestão fiscal (índice Firjan)', icone: 'contas', assunto: 'Contas e compras' },
  { id: 'previdencia', nome: 'Previdência dos servidores', icone: 'equipe', assunto: 'Contas e compras' },
  { id: 'compras', nome: 'Compras e contratos', icone: 'sacola', assunto: 'Contas e compras' },
  // Mapa da gestão (20/12): empresas punidas e impedidas (CGU, CEIS e CNEP)
  { id: 'sancoes', nome: 'Empresas punidas e impedidas (CGU)', icone: 'cadeado-aberto', assunto: 'Contas e compras' },
  // Mapa da gestão (20/12): ranking de transparência (PNTP)
  { id: 'transparencia', nome: 'Ranking de transparência (PNTP)', icone: 'contas', assunto: 'Contas e compras' },
  { id: 'ouvidoria', nome: 'Ouvidoria: o que a população reclama', icone: 'equipe', assunto: 'Contas e compras' },
  // Item 2 da varredura (dono aprovou 16/12): obras federais (Obrasgov.br). Todos veem; o secretário só as da área dele.
  { id: 'obras', nome: 'Obras federais', icone: 'contas', assunto: 'Obras e cidade' },
  // Item 7 da varredura (dono aprovou 16/12): chuva e defesa civil (INMET, CEMADEN e reconhecimentos), junto de Obras e cidade.
  { id: 'chuva', nome: 'Chuva e defesa civil', icone: 'alerta', areas: ['urbanismo', 'saneamento'], assunto: 'Obras e cidade' },
  { id: 'risco', nome: 'Áreas de risco (deslizamento e inundação)', icone: 'alerta', areas: ['urbanismo', 'saneamento'], assunto: 'Obras e cidade' },
  { id: 'seca', nome: 'Seca do mês', icone: 'alerta', areas: ['agricultura', 'gestao-ambiental'], assunto: 'Obras e cidade' },
  { id: 'queimadas', nome: 'Focos de queimada', icone: 'alerta', areas: ['gestao-ambiental', 'agricultura'], assunto: 'Obras e cidade' },
  // Mapa da gestão (dono 20/12): cobertura do solo e desmatamento por cidade (MapBiomas)
  { id: 'mapbiomas', nome: 'Cobertura do solo e desmatamento', icone: 'alerta', areas: ['gestao-ambiental', 'agricultura', 'urbanismo'], assunto: 'Obras e cidade' },
  // Mapa da gestão, Mobilidade (20/12)
  { id: 'frota', nome: 'Frota de veículos', icone: 'grafico', areas: ['transporte'], assunto: 'Mobilidade' },
  { id: 'transito', nome: 'Mortes no trânsito', icone: 'alerta', areas: ['transporte', 'seguranca-publica'], assunto: 'Mobilidade' },
  // Mapa da gestão (dono 20/12): acidentes nas rodovias federais (PRF, dados abertos)
  { id: 'rodovias', nome: 'Acidentes nas rodovias federais', icone: 'alerta', areas: ['transporte', 'seguranca-publica'], assunto: 'Mobilidade' },
  { id: 'acidentes', nome: 'Acidentes de trânsito por bairro', icone: 'alerta', areas: ['transporte', 'seguranca-publica'], assunto: 'Mobilidade' },
  { id: 'leiseca', nome: 'Lei Seca: testes e motoristas flagrados', icone: 'alerta', areas: ['transporte', 'seguranca-publica'], assunto: 'Mobilidade' },
  // Mapa da gestão, Habitação e Saneamento (20/12): Censo 2022
  { id: 'favelas', nome: 'Favelas e comunidades urbanas', icone: 'equipe', areas: ['urbanismo', 'assistencia-social'], assunto: 'Habitação' },
  { id: 'moradia', nome: 'Moradia precária', icone: 'equipe', areas: ['urbanismo', 'assistencia-social'], assunto: 'Habitação' },
  { id: 'mcmv', nome: 'Minha Casa, Minha Vida', icone: 'equipe', areas: ['urbanismo', 'assistencia-social'], assunto: 'Habitação' },
  { id: 'saneamento', nome: 'Água, esgoto e lixo nas casas', icone: 'grafico', areas: ['saneamento', 'saude', 'urbanismo'], assunto: 'Saneamento' },
  { id: 'aguaesgoto', nome: 'Água e esgoto da rede', icone: 'grafico', areas: ['saneamento', 'urbanismo'], assunto: 'Saneamento' },
  { id: 'agua', nome: 'Qualidade da água de beber', icone: 'grafico', areas: ['saneamento', 'saude'], assunto: 'Saneamento' },
  // Mapa da gestão (20/12): praias próprias e impróprias para banho (IMA-AL)
  { id: 'praias', nome: 'Praias próprias para banho', icone: 'grafico', areas: ['saneamento', 'gestao-ambiental', 'saude'], assunto: 'Saneamento' },
  { id: 'lixo', nome: 'Lixo e limpeza urbana', icone: 'grafico', areas: ['saneamento', 'urbanismo'], assunto: 'Saneamento' },
  // Sugestão 26 (dono escolheu a opção A, 15/12): emprego com carteira (Novo Caged), o mês primeiro. Gabinete e Trabalho.
  // Mapa da gestão (20/12): cultura, esporte e agropecuária pela MUNIC/ESTADIC do IBGE
  { id: 'cultura', nome: 'Cultura: órgão, plano, conselho e fundo', icone: 'livro', areas: ['cultura'], assunto: 'Cultura e esporte' },
  { id: 'rouanet', nome: 'Lei Rouanet: projetos culturais', icone: 'livro', areas: ['cultura'], assunto: 'Cultura e esporte' },
  // Mapa da gestão (dono 20/12): patrimônio tombado pelo IPHAN
  { id: 'patrimonio', nome: 'Patrimônio tombado (IPHAN)', icone: 'livro', areas: ['cultura'], assunto: 'Cultura e esporte' },
  { id: 'esporte', nome: 'Esporte: órgão, programas e estrutura', icone: 'alvo', areas: ['desporto-e-lazer'], assunto: 'Cultura e esporte' },
  { id: 'agro', nome: 'Agropecuária: produção e apoio ao produtor', icone: 'grafico', areas: ['agricultura'], assunto: 'Agricultura' },
  { id: 'paa', nome: 'Agricultura familiar: PAA e cisternas', icone: 'grafico', areas: ['agricultura'], assunto: 'Agricultura' },
  { id: 'credito', nome: 'Crédito rural (Pronaf e outros)', icone: 'dinheiro', areas: ['agricultura'], assunto: 'Agricultura' },
  { id: 'precosagro', nome: 'Preços agrícolas e cana', icone: 'grafico', areas: ['agricultura'], assunto: 'Agricultura' },
  // Mapa da gestão (20/12): calendário de plantio com risco climático (ZARC)
  { id: 'zarc', nome: 'Calendário de plantio (ZARC)', icone: 'grafico', areas: ['agricultura'], assunto: 'Agricultura' },
  // Mapa da gestão (20/12): pescadores do Registro Geral da Pesca
  { id: 'pesca', nome: 'Pescadores registrados (RGP)', icone: 'grafico', areas: ['agricultura'], assunto: 'Agricultura' },
  { id: 'emprego', nome: 'Emprego formal', icone: 'maleta', areas: ['trabalho'], assunto: 'Economia e população' },
  // Mapa da gestão, Economia (20/12): IBGE CEMPRE e PNAD Contínua
  { id: 'desemprego', nome: 'Desemprego do trimestre', icone: 'maleta', areas: ['trabalho'], assunto: 'Economia e população' },
  { id: 'empresas', nome: 'Empresas e salário médio', icone: 'maleta', areas: ['trabalho'], assunto: 'Economia e população' },
  // Mapa da gestão (dono 20/12): empresas abertas, fechadas e MEI pela base mensal do CNPJ da Receita
  { id: 'empresascnpj', nome: 'Empresas abertas, fechadas e MEI', icone: 'maleta', areas: ['trabalho'], assunto: 'Economia e população' },
  { id: 'abertura', nome: 'Tempo para abrir empresa', icone: 'relogio', areas: ['trabalho'], assunto: 'Economia e população' },
  { id: 'exportacoes', nome: 'Exportações e importações', icone: 'grafico', areas: ['trabalho'], assunto: 'Economia e população' },
  { id: 'aeroporto', nome: 'Aeroporto: passageiros e voos', icone: 'grafico', areas: ['trabalho'], assunto: 'Economia e população' },
  // Mapa da gestão (21/12): internet fixa (Anatel)
  { id: 'internet', nome: 'Internet fixa (banda larga)', icone: 'grafico', areas: ['trabalho'], assunto: 'Economia e população' },
  // Mapa da gestão (21/12): falta de luz (ANEEL)
  { id: 'energia', nome: 'Falta de luz', icone: 'alerta', areas: ['trabalho', 'urbanismo'], assunto: 'Economia e população' },
  { id: 'turismo', nome: 'Turismo: hotéis, agências e guias', icone: 'grafico', areas: ['trabalho'], assunto: 'Economia e população' },
  { id: 'ibge', nome: 'Dados do IBGE', icone: 'grafico', assunto: 'Economia e população' },
  // Mapa da gestão (dono 20/12): índices de qualidade de vida e desenvolvimento sustentável, robôs dos relatórios oficiais
  { id: 'ips', nome: 'Índice de Progresso Social', icone: 'grafico', assunto: 'Economia e população' },
  { id: 'idsc', nome: 'Desenvolvimento sustentável (ODS)', icone: 'grafico', assunto: 'Economia e população' },
  { id: 'bairros', nome: 'População por bairro', icone: 'equipe', assunto: 'Economia e população' },
  { id: 'estruturabairro', nome: 'O que tem em cada bairro', icone: 'equipe', assunto: 'Economia e população' },
  { id: 'pix', nome: 'Pix: o dinheiro que gira na cidade', icone: 'dinheiro', assunto: 'Economia e população' },
  // dono 24/12 (Modelo A): onde agir primeiro e o bairro aberto ao lado, juntando três dados que o robô já traz
  { id: 'raioxbairro', nome: 'Raio-X do bairro', icone: 'alvo', assunto: 'Economia e população' },
  { id: 'mais', nome: 'Mais fontes', icone: 'mais', breve: true },
] as const
type Fonte = (typeof FONTES)[number]
/** Quadros que já recortam pela pasta (o dinheiro, as contas e as compras só da área de quem vê): toda secretaria vê, só a parte dela. */
const POR_AREA = ['emendas', 'emendaspix', 'repasses', 'siconfi', 'compras', 'obras']
/** O CAUC só tem requisito com dono na Saúde e na Educação; o resto é das contas do governo inteiro. */
const CAUC_DE = ['saude', 'educacao']
/** Fazenda, Finanças e Planejamento cuidam do dinheiro do governo inteiro: ficam com as páginas de dinheiro e contas. */
const DAS_CONTAS = ['emendas', 'emendaspix', 'transferencias', 'convenios', 'repasses', 'siconfi', 'cauc', 'compras']
/** Quadro só da área (dono 22/12, pacotão item 10: "cada cliente so ver os dados publicos referente a eles"): Prefeito, Governador,
 *  gabinetes e supersecretaria (area null) veem todos; a secretaria vê só os quadros da área dela e a parte dela dos quadros que
 *  recortam pela pasta. Antes, quadro sem área marcada aparecia para todas as secretarias.
 *  Dono 27/12: transferências, convênios, benefícios e CAUC só para as áreas que têm número neles; secretaria sem área conhecida
 *  ('org:...') não tem recorte, então não vê os quadros gerais (menos a que cuida das contas). */
export const vePara = (f: { id: string; areas?: readonly string[] }, area: string | null) => area == null || Boolean(f.areas?.includes(area))
  || (area.startsWith('org:') ? cuidaDasContas() && DAS_CONTAS.includes(f.id) : POR_AREA.includes(f.id) || (f.id === 'cauc' && CAUC_DE.includes(area)))
/** O que abre pelo endereço: o que a pessoa vê, e a alfabetização (página do IBGE) para a Educação, que tem meta dela. */
const abrePara = (f: { id: string; areas?: readonly string[] }, area: string | null) => vePara(f, area) || (f.id === 'ibge' && area === 'educacao')
/** Os quadros que a pasta vê, no assunto dela: o benefício da Educação (Pé-de-Meia) ou da Agricultura não abre o assunto "Assistência social". */
const quadrosDe = (l: readonly Fonte[], area: string | null) => ordenarDados<Fonte>(l.filter((f) => vePara(f, area))
  .map((f) => (f.id === 'beneficios' && area && area !== 'assistencia-social' ? { ...f, assunto: 'Dinheiro que chega' } as unknown as Fonte : f)), area)
/** Páginas de dados do painel (dono 08/12: uma página para cada dado, 4, 5, 6...): só as fontes que a pessoa vê, sem as "em breve". */
export const fontesDados = (area: string | null) => quadrosDe(FONTES.filter((f) => !('breve' in f) && f.id !== 'metas' && vePara(f, area)), area).map((f) => ({ id: f.id as string, nome: f.nome as string, icone: f.icone as string, assunto: ('assunto' in f ? f.assunto : '') as string }))

const num1 = (v: number) => numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const pct = (v: number) => numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const reais = (v: number) => numBR(v || 0, { style: 'currency', currency: 'BRL', notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 })
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const sem = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** Área (função de governo do Portal da Transparência) da secretaria, pelo nome: "SEMED Maceió" → educacao. */
export function areaDoOrgao(nome = ''): string | null {
  const n = sem(nome)
  if (/saude|\bsms\b|sesau|semsa/.test(n)) return 'saude'
  if (/educa|semed|seduc/.test(n)) return 'educacao'
  if (/assist|social/.test(n)) return 'assistencia-social'
  if (/cultura/.test(n)) return 'cultura'
  if (/esporte|lazer/.test(n)) return 'desporto-e-lazer'
  if (/agricult/.test(n)) return 'agricultura'
  if (/trabalho|emprego|desenvolvimento econ/.test(n)) return 'trabalho'
  if (/ambient/.test(n)) return 'gestao-ambiental'
  if (/seguranca/.test(n)) return 'seguranca-publica'
  if (/transporte|mobilidade/.test(n)) return 'transporte'
  if (/saneamento/.test(n)) return 'saneamento'
  if (/infraestrutura|obras|urban/.test(n)) return 'urbanismo'
  return null
}
/** Pacotão item 4 (dono 21/12): área de quem NÃO é do topo. Secretaria sem área conhecida pelo nome fica só com a pasta
 *  dela ('org:{id}'), nunca com o lugar inteiro (null). O topo (Governador/Prefeito, gabinetes e supersecretaria) segue com null. */
export function areaDaPasta(nome = '', org = ''): string {
  return areaDoOrgao(nome) ?? `org:${org || 'sem-orgao'}`
}

function useNo<T>(caminho: string) {
  const [v, setV] = useState<T | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, caminho), (s) => setV((s.val() as T | null) ?? null), () => setV(null)), [caminho])
  return v
}

export function DadosTela({ fonte, ir, area, nomeOrg, avisos, voltar, sair, podeMetas = null, quem, recebidos = [] }: { /** dono 27/12: dados de outros sistemas, na página escolhida no Time ADM */ recebidos?: Recebido[]; /** Modelo A (dono 23/12): quem usa, para a cobrança pronta */ quem: Omit<QuemUsa, 'areaDoOrgao'>; /** sem fonte: a lista de todos os dados */ fonte?: string; /** alertas da página, logo abaixo do topo */ avisos?: ReactNode; /** dono 22/12: volta para a tela de onde veio */ voltar: () => void; /** dono 22/12: sai direto para o painel */ sair: () => void; ir: (h: string) => void; area: string | null; nomeOrg: string; /** sugestão 22: quem põe metas ('todas' = Gabinete; 'pasta' = Secretário) */ podeMetas?: 'todas' | 'pasta' | null }) {
  // dono 22/12: a lista (#dados) mostra só os quadros; escolheu um, ele abre sozinho na tela toda
  // dono 27/12: página que não é da pasta não abre (antes caía nos Dados do IBGE do lugar inteiro); fica a lista
  const novas = paginasRecebidas(recebidos), nova = novas.find((f) => f.id === fonte)
  const lista = !nova && (!fonte || !FONTES.some((f) => f.id === fonte && !('breve' in f) && abrePara(f, area)))
  const base = `instituicoes_extensoes/${INST}/indicadores`
  const lugar = useNo<Lugar>(`${base}/lugar`)
  const alfa = useNo<Indicador>(`${base}/alfabetizacao`)
  const em = useNo<Emendas>(`${base}/emendas`)
  const sc = useNo<Siconfi>(`${base}/siconfi`)
  const rp = useNo<Repasses>(`${base}/repasses_estado`)
  const ed = useNo<EducacaoInep>(`${base}/educacao_inep`)
  const cn = useNo<CnesDados>(`${base}/cnes`)
  const lt = useNo<LeitosDados>(`${base}/leitos`)
  const sn = useNo<SinanDados>(`${base}/sinan`)
  const pn = useNo<PniDados>(`${base}/pni`)
  const pf = useNo<Perfil>(`${base}/ibge_perfil`)
  const cu = useNo<CadUnico>(`${base}/cadunico`)
  const sh = useNo<SihDados>(`${base}/sih`)
  const sa = useNo<SiaDados>(`${base}/sia`)
  const so = useNo<SimDados>(`${base}/sim`)
  const nv = useNo<SinascDados>(`${base}/sinasc`)
  const sc2 = useNo<SiscanDados>(`${base}/siscan`)
  const sv = useNo<SisvanDados>(`${base}/sisvan`)
  const rx = useRaiox(base)
  const tf = useNo<Transferencias>(`${base}/transferencias_federais`)
  const cv = useNo<Convenios>(`${base}/convenios_federais`)
  const bf = useNo<Beneficios>(`${base}/beneficios_federais`)
  const cc = useNo<ComprasPncp>(`${base}/compras_pncp`)
  const eg = useNo<EducacaoGasto>(`${base}/educacao_gasto`)
  const ec = useNo<EmpregoCaged>(`${base}/emprego_caged`)
  const sg = useNo<SegurancaSinesp>(`${base}/seguranca_sinesp`)
  const ca = useNo<CaucDados>(`${base}/cauc`)
  const ob = useNo<ObrasFederais>(`${base}/obras_federais`)
  const px = useNo<EmendasPix>(`${base}/emendas_pix`)
  const ap = useNo<AprendizagemDados>(`${base}/educacao_aprendizagem`)
  const cm = useNo<ContasMandatoDados>(`${base}/contas_mandato`)
  const ch = useNo<ChuvaDados>(`${base}/chuva_defesa_civil`)
  const cvb = useNo<CvliBairros>(`${base}/cvli_bairros`)
  const pr = useNo<PresidiosDados>(`${base}/presidios`)
  const hm = useNo<HomicidiosDados>(`${base}/homicidios`)
  const gm = useNo<GuardaDados>(`${base}/guarda_municipal`)
  const rg = useNo<RiscoDados>(`${base}/risco_geologico`)
  const sec = useNo<SecaDados>(`${base}/seca_monitor`)
  const qmd = useNo<QueimadasDados>(`${base}/queimadas`)
  const mbi = useNo<MapbiomasDados>(`${base}/mapbiomas`)
  const fr = useNo<FrotaDados>(`${base}/frota_veiculos`)
  const arr = useNo<ArrecadacaoDados>(`${base}/arrecadacao_propria`)
  const imc = useNo<ImpostosComparadosDados>(`${base}/impostos_comparados`)
  const pga = useNo<ProgramasAbertosDados>(`${base}/programas_abertos`)
  const scf = useNo<ConvivenciaDados>(`${base}/convivencia_scfv`)
  // 23/12: páginas novas com a mesma tela (PainelOficial)
  const oficiais: Record<string, DadosOficiais | null | undefined> = {
    denguebairros: useNo<DadosOficiais>(`${base}/dengue_bairros`),
    samu: useNo<DadosOficiais>(`${base}/sesau_samu_violencia`),
    gastoaluno: useNo<DadosOficiais>(`${base}/siope_indicadores`),
    atendsuas: useNo<DadosOficiais>(`${base}/suas_atendimentos`),
    armas: useNo<DadosOficiais>(`${base}/sinarm_armas`),
    acidentes: useNo<DadosOficiais>(`${base}/renaest_acidentes`),
    leiseca: useNo<DadosOficiais>(`${base}/lei_seca`),
    conselhotutelar: useNo<DadosOficiais>(`${base}/sipia_conselho_tutelar`),
    ouvidoria: useNo<DadosOficiais>(`${base}/ouvidoria_falabr`),
    saudebairro: useNo<DadosOficiais>(`${base}/saude_bairros`),
    pix: useNo<DadosOficiais>(`${base}/pix_cidade`),
    estruturabairro: useNo<DadosOficiais>(`${base}/bairros_estrutura`),
    socioeducativo: useNo<DadosOficiais>(`${base}/sinase_adolescentes`),
    cargadocente: useNo<DadosOficiais>(`${base}/trabalho_docente`),
    remedios: useNo<DadosOficiais>(`${base}/remedios_estoque`),
    bairros: useNo<DadosOficiais>(`${base}/bairros_populacao`),
  }
  const porBairro = { mortes: cvb as MortesBairros, moradores: oficiais.bairros as MoradoresBairros, estrutura: oficiais.estruturabairro as EstruturaBairros }
  const paa = useNo<AgriculturaFamiliarDados>(`${base}/agricultura_familiar`)
  const crd = useNo<CreditoRuralDados>(`${base}/credito_rural`)
  const age = useNo<AguaEsgotoDados>(`${base}/sinisa_agua_esgoto`)
  const sag = useNo<SisaguaDados>(`${base}/sisagua`)
  const lxo = useNo<LixoDados>(`${base}/sinisa_residuos`)
  const dva = useNo<DividaAtivaDados>(`${base}/divida_ativa`)
  const dpe = useNo<DespesaEstadoDados>(`${base}/despesa_estado`)
  const srv = useNo<ServidoresDados>(`${base}/servidores_vinculo`)
  const epu = useNo<EmpregosPublicosDados>(`${base}/empregos_publicos`)
  const est = useNo<EstruturaDados>(`${base}/munic_estrutura`)
  const agp = useNo<ProducaoAgroDados>(`${base}/producao_agro`)
  const emp = useNo<EmpresasDados>(`${base}/empresas_cempre`)
  const desemp = useNo<DesempregoDados>(`${base}/desemprego_pnad`)
  const cx = useNo<ComexDados>(`${base}/comex`)
  const aer = useNo<AeroportoDados>(`${base}/aeroporto`)
  const faf = useNo<FundoDados>(`${base}/fundo_a_fundo`)
  const roy = useNo<RoyaltiesDados>(`${base}/royalties`)
  const vaa = useNo<VaarDados>(`${base}/vaar`)
  const enem = useNo<EnemDados>(`${base}/enem_escolas`)
  const cad = useNo<CadasturDados>(`${base}/cadastur`)
  const rou = useNo<RouanetDados>(`${base}/rouanet`)
  const pat = useNo<PatrimonioDados>(`${base}/patrimonio_iphan`)
  const zar = useNo<ZarcDados>(`${base}/zarc`)
  const snc = useNo<SancoesDados>(`${base}/sancoes_cgu`)
  const icm = useNo<IndiceIcmsDados>(`${base}/indice_icms`)
  const vig = useNo<VigitelDados>(`${base}/vigitel`)
  const srg = useNo<SragDados>(`${base}/srag`)
  const fpo = useNo<FarmaciaPopularDados>(`${base}/farmacia_popular`)
  const net = useNo<InternetAnatelDados>(`${base}/internet_anatel`)
  const luz = useNo<EnergiaAneelDados>(`${base}/energia_aneel`)
  const pes = useNo<PescaDados>(`${base}/rgp_pesca`)
  const anu = useNo<AnuarioDados>(`${base}/anuario_fbsp`)
  const tpn = useNo<TransparenciaDados>(`${base}/transparencia_pntp`)
  const pra = useNo<PraiasDados>(`${base}/balneabilidade`)
  const cnb = useNo<ConabDados>(`${base}/conab_agro`)
  const d100 = useNo<Disque100Dados>(`${base}/disque100`)
  const ivs = useNo<IvsDados>(`${base}/ivs_idhm`)
  const fome = useNo<FomeDados>(`${base}/seguranca_alimentar`)
  const ips = useNo<IpsDados>(`${base}/ips_brasil`)
  const empCnpj = useNo<EmpresasCnpjDados>(`${base}/empresas_cnpj`)
  const abertura = useNo<TempoAberturaDados>(`${base}/tempo_abertura`)
  const idsc = useNo<IdscDados>(`${base}/idsc`)
  const prop = useNo<PropostasDados>(`${base}/propostas_convenio`)
  const prev = useNo<PrevidenciaDados>(`${base}/previdencia_isp`)
  const ifg = useNo<IfgfDados>(`${base}/ifgf`)
  const tr = useNo<HomicidiosDados>(`${base}/transito_obitos`)
  const prf = useNo<AcidentesPrfDados>(`${base}/acidentes_prf`)
  const fv = useNo<FavelasDados>(`${base}/censo_favelas`)
  const prc = useNo<PrecariosDados>(`${base}/censo_precarios`)
  const mcv = useNo<McmvDados>(`${base}/mcmv`)
  const sanea = useNo<SaneamentoDados>(`${base}/censo_saneamento`)
  const metas = useMetas()
  const nums = useNumerosMeta()
  const dadosMetas = { ed, pn, sc, alfa, nums }
  const [atualizando, setAtualizando] = useState('')
  // Saúde (modelo A, pedido do dono 08/12): cada informação abre em tela cheia só dela
  // dono 21/12: voltando de um comando criado pela análise de um item da Saúde, o item abre de novo
  const [itemSaude, setItemSaude] = useState<string | null>(() => numeroPedido(fonte)?.abre ?? saudeParaReabrir())
  // B2-19: o relatório leva o quadro aberto, do jeito que está na tela
  const quadroRef = useRef<HTMLDivElement>(null)
  const atual: string = fonte && !lista ? fonte : 'ibge'
  const nomeFonte = nova?.nome ?? FONTES.find((f) => f.id === atual)?.nome ?? ''
  const recebidosAqui = lista ? [] : naPagina(recebidos, atual), folhaTodaRef = useRef<HTMLDivElement>(null), recebidosRef = useRef<HTMLDivElement>(null)
  const saude = atual === 'datasus' || atual === 'datasus2'
  // dono 23/12: vindo de "Precisa de você hoje", abre o cartão da Saúde e o número certos
  const vindo = useRef<string | null>(null)
  const [numero, setNumero] = useState<string | null>(() => numeroPedido(fonte)?.id ?? null)
  useEffect(esquecerPedido, [])
  const paginaDeAntes = useRef(atual)
  useEffect(() => { if (paginaDeAntes.current === atual) return; paginaDeAntes.current = atual; setItemSaude(vindo.current); vindo.current = null }, [atual])
  const abrirDaLista = (i: ItemResumo) => { if (i.pagina === atual) setItemSaude(i.abre ?? null); else vindo.current = i.abre ?? null; setNumero(i.id); ir('#dados/' + i.pagina) }
  // dono 22/12: um topo só. O cartão aberto (Saúde aqui; Transferências, Convênios e Benefícios pelo CabecaDado) troca o nome e o Voltar
  const [itemFederal, setItemFederal] = useState<ItemAberto | null>(null)
  const [lugarAnalise, setLugarAnalise] = useState<HTMLElement | null>(null)
  const cabeca = useMemo(() => ({ lugar: lugarAnalise, abrir: setItemFederal }), [lugarAnalise])
  const nomeSaude = saude && itemSaude ? ASSUNTOS_SAUDE.flatMap((a) => a.cartoes).find(([k]) => k === itemSaude)?.[1] ?? '' : ''
  const aberto: ItemAberto | null = nomeSaude ? { nome: nomeSaude, voltar: () => setItemSaude(null) } : itemFederal
  // abrir um cartão ocupa a tela toda e começa do alto (quem saiu com Esc volta para a tela toda)
  const temAberto = aberto?.nome
  useEffect(() => { scrollTo(0, 0); if (temAberto && !document.fullscreenElement && dispositivoAgora() !== 'celular') entrarCheia() }, [temAberto])
  const minhas = area ? (em?.areas?.[area] ?? null) : null
  const statusDe = (id: string) => {
    if (novas.some((f) => f.id === id)) return statusRecebido(naPagina(recebidos, id)[0])
    if (id === 'metas') return statusMetas(metas, indicadoresDeMeta(dadosMetas).filter((i) => daPasta(i, area)))
    if (id === 'ibge') return pf?.local?.populacao ? `${numBR(pf.local.populacao)} habitantes` : alfa ? `1 dado · ${dia(alfa.coletado_em)}` : 'aguardando coleta'
    if (id === 'siconfi') { if (!sc) return 'aguardando coleta'; const a = area ? sc.areas?.[area] : null; return area ? (a?.empenhado != null ? reais(a.empenhado) + ' gastos' : sc.periodo_rotulo ?? '') : sc.periodo_rotulo ?? '' }
    if (id === 'educacao') return ed ? (ed.cidade?.ideb?.iniciais != null ? `IDEB ${num1(ed.cidade.ideb.iniciais)} · ${ed.cidade.escolas ?? 0} escolas` : `${ed.cidade?.escolas ?? 0} escolas`) : 'aguardando coleta'
    if (id === 'datasus' && sv?.desnutricao_infantil_subiu) return 'Desnutrição infantil subiu'
    if (id === 'datasus' && sv?.obesidade_infantil_subiu) return 'Obesidade infantil subiu'
    if (id === 'datasus' && sa?.fora_da_media?.length) return sa.fora_da_media[0]
    if (id === 'datasus' && sh?.causas_acima?.length) return `Internações por ${sh.causas_acima[0].toLowerCase()} acima da média`
    if (id === 'datasus' && sn?.acima?.length) return `${sn.acima.join(', ')} acima da média`
    if (id === 'datasus') return cn ? `${cn.valor} unidades${lt ? ` · ${numBR(lt.valor)} leitos` : ''}` : 'aguardando coleta'
    if (id === 'datasus2') { const b = statusRaiox('rx_bebes', rx); return b !== 'aguardando coleta' ? b : nv ? 'mulheres, crianças e doenças' : 'aguardando coleta' }
    if (id === 'assistencia') return cu?.ultimo ? (cu.ultimo.familias ? `${numBR(cu.ultimo.familias)} famílias ${cu.ultimo.medida === 'pessoas' ? 'em pobreza ' : ''}no CadÚnico` : `${numBR(cu.ultimo.bolsa_familias)} no Bolsa Família`) : 'aguardando coleta'
    if (id === 'repasses') {
      if (!rp) return 'aguardando coleta'
      const a = rp.por_ano?.[String(rp.anos?.[0])]
      if (rp.municipios) return `${rp.municipios.length} municípios`
      if (!a) return ''
      // imposto repassado só tem parte por área na Saúde e na Educação; as outras pastas veem os convênios delas
      if (area && area !== 'saude' && area !== 'educacao' && !area.startsWith('org:')) { const c = rp.convenios?.por_area?.[area]; return c ? `${reais(c.total)} em convênios` : 'nenhum convênio' }
      return reais(area === 'saude' ? a.saude_minimo : area === 'educacao' ? a.educacao_minimo + a.fundeb : a.total) + ` em ${rp.anos?.[0]}`
    }
    if (id === 'transferencias') return statusTransferencias(tf, area)
    if (id === 'convenios') return statusConvenios(cv, area)
    if (id === 'beneficios') return statusBeneficios(bf, area)
    if (id === 'compras') return statusCompras(cc, area)
    if (id === 'educmerenda') return statusEducMerenda(eg)
    if (id === 'emprego') return statusEmprego(ec)
    if (id === 'seguranca') return statusSeguranca(sg)
    if (id === 'cauc') return statusCauc(ca, area)
    if (id === 'obras') return statusObras(ob, area)
    if (id === 'emendaspix') return statusPix(px, area)
    if (id === 'aprendizagem') return statusAprendizagem(ap)
    if (id === 'contasmandato') return statusContasMandato(cm)
    if (id === 'chuva') return statusChuva(ch)
    if (id === 'cvli') return statusCvli(cvb)
    if (id === 'presidios') return statusPresidios(pr)
    if (id === 'homicidios') return statusHomicidios(hm)
    if (id === 'guarda') return statusGuarda(gm)
    if (id === 'risco') return statusRisco(rg)
    if (id === 'seca') return statusSeca(sec)
    if (id === 'queimadas') return statusQueimadas(qmd)
    if (id === 'mapbiomas') return statusMapbiomas(mbi)
    if (id === 'frota') return statusFrota(fr)
    if (id === 'arrecadacao') return statusArrecadacao(arr)
    if (id === 'impostoscomp') return statusImpostosComparados(imc)
    if (id === 'programas') return statusProgramasAbertos(pga)
    if (id === 'convivencia') return statusConvivencia(scf)
    if (id === 'raioxbairro') return statusRaioxBairro(porBairro)
    if (id in OFICIAIS) return statusOficial(oficiais[id])
    if (id === 'paa') return statusAgriculturaFamiliar(paa)
    if (id === 'credito') return statusCreditoRural(crd)
    if (id === 'aguaesgoto') return statusAguaEsgoto(age)
    if (id === 'agua') return statusSisagua(sag)
    if (id === 'lixo') return statusLixo(lxo)
    if (id === 'dividaativa') return statusDividaAtiva(dva)
    if (id === 'despesaestado') return statusDespesaEstado(dpe)
    if (id === 'servidores') return statusServidores(srv)
    if (id === 'empregospublicos') return statusEmpregosPublicos(epu)
    if (id === 'direitos') return statusEstrutura(est, ['mulheres', 'direitos_humanos', 'primeira_infancia'])
    if (id === 'empresas') return statusEmpresas(emp)
    if (id === 'desemprego') return statusDesemprego(desemp)
    if (id === 'exportacoes') return statusComex(cx)
    if (id === 'aeroporto') return statusAeroporto(aer)
    if (id === 'fundoafundo') return statusFundo(faf)
    if (id === 'royalties') return statusRoyalties(roy)
    if (id === 'vaar') return statusVaar(vaa)
    if (id === 'enem') return statusEnem(enem)
    if (id === 'turismo') return statusCadastur(cad)
    if (id === 'rouanet') return statusRouanet(rou)
    if (id === 'patrimonio') return statusPatrimonio(pat)
    if (id === 'zarc') return statusZarc(zar)
    if (id === 'sancoes') return statusSancoes(snc)
    if (id === 'icms') return statusIndiceIcms(icm)
    if (id === 'vigitel') return statusVigitel(vig)
    if (id === 'srag') return statusSrag(srg)
    if (id === 'farmacia') return statusFarmaciaPopular(fpo)
    if (id === 'internet') return statusInternetAnatel(net)
    if (id === 'energia') return statusEnergiaAneel(luz)
    if (id === 'pesca') return statusPesca(pes)
    if (id === 'anuario') return statusAnuario(anu)
    if (id === 'transparencia') return statusTransparencia(tpn)
    if (id === 'praias') return statusPraias(pra)
    if (id === 'precosagro') return statusConab(cnb)
    if (id === 'disque100') return statusDisque100(d100)
    if (id === 'ivs') return statusIvs(ivs)
    if (id === 'fome') return statusFome(fome)
    if (id === 'ips') return statusIps(ips)
    if (id === 'empresascnpj') return statusEmpresasCnpj(empCnpj)
    if (id === 'abertura') return statusTempoAbertura(abertura)
    if (id === 'idsc') return statusIdsc(idsc)
    if (id === 'propostas') return statusPropostas(prop)
    if (id === 'previdencia') return statusPrevidencia(prev)
    if (id === 'ifgf') return statusIfgf(ifg)
    if (id === 'cultura') return statusEstrutura(est, ['cultura'])
    if (id === 'esporte') return statusEstrutura(est, ['esporte'])
    if (id === 'agro') return agp ? statusProducaoAgro(agp) : statusEstrutura(est, ['agropecuaria'])
    if (id === 'transito') return statusHomicidios(tr)
    if (id === 'rodovias') return statusAcidentesPrf(prf)
    if (id === 'favelas') return statusFavelas(fv)
    if (id === 'moradia') return statusPrecarios(prc)
    if (id === 'mcmv') return statusMcmv(mcv)
    if (id === 'saneamento') return statusSaneamento(sanea)
    if (id === 'emendas') { const t = area ? minhas : em?.total; return em ? (t ? reais(t.empenhado) : 'nenhuma') : 'aguardando coleta' }
    return 'em breve'
  }
  /** Botão "Atualizar agora" (pedido do dono 06/12): pede ao servidor a coleta do quadro aberto, na hora. */
  const atualizar = async () => {
    if (atualizando) return
    setAtualizando('Buscando os dados agora…')
    try {
      const token = await auth.currentUser?.getIdToken()
      const r = await fetch(URL_ATUALIZAR, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ inst: INST, quadro: atual }) })
      const j = (await r.json().catch(() => ({}))) as { fontes?: { ok: boolean; recente?: boolean; pedido?: boolean }[] }
      const l = j.fontes ?? []
      setAtualizando(!r.ok ? 'Não deu para atualizar agora. O último dado continua na tela.' : l.some((x) => x.pedido) ? 'Atualizando. Esta fonte é um arquivo grande do governo: o número novo aparece aqui em alguns minutos.' : l.every((x) => x.recente) ? 'Já estava atualizado há poucos minutos.' : l.some((x) => !x.ok) ? 'Parte das fontes não respondeu; o último dado delas continua.' : 'Atualizado agora.')
    } catch { setAtualizando('Sem conexão com o servidor. O último dado continua na tela.') }
    setTimeout(() => setAtualizando(''), 6000)
  }
  const local = lugar?.nome ? `${lugar.nome}${lugar.tipo === 'municipio' && lugar.uf ? ' · ' + lugar.uf : ''}` : nomeOrg
  /** Situação curta de cada informação da Saúde, para o cartão (usa os mesmos dados das telas). */
  const statusSaude = (k: string): string => {
    const aguarda = 'aguardando coleta'
    if (RAIOX_IDS.has(k)) return statusRaiox(k, rx)
    if (k === 'sinan') return !sn?.doencas ? aguarda : sn?.acima?.length ? `${sn.acima.join(', ')} acima da média` : 'sem alerta'
    if (k === 'pni') { const v = Object.values(pn?.cobertura ?? {}).filter((x) => x.cobertura != null), n = v.filter((x) => x.abaixo).length; return !pn ? aguarda : !v.length ? 'cobertura de vacinas' : n ? `${n} de ${v.length} vacinas abaixo da meta` : 'todas na meta' }
    if (k === 'sih') return !sh?.ultimo ? aguarda : sh?.causas_acima?.length ? `${sh.causas_acima.length} causas acima da média` : 'sem alerta'
    if (k === 'sia') return !sa?.coletado_em ? aguarda : sa?.fora_da_media?.length ? sa.fora_da_media[0] : 'dentro da média'
    if (k === 'sisvan') return !sv?.coletado_em ? aguarda : sv?.desnutricao_infantil_subiu ? 'Desnutrição infantil subiu' : 'sem alerta'
    if (k === 'cnes') return cn ? `${cn.valor} unidades` : aguarda
    if (k === 'leitos') return lt ? `${numBR(lt.valor)} leitos` : aguarda
    // null é fonte sem dado: não pode aparecer como "sem alerta", em verde
    const [dados, fora, um, varios] = k === 'sim' ? [so, so?.causas_acima, 'causa acima da média', 'causas acima da média'] : k === 'sinasc' ? [nv, nv?.fora_da_media, 'número fora da média', 'números fora da média'] : k === 'siscan' ? [sc2, sc2?.caiu, 'exame em queda', 'exames em queda'] : [null, undefined, '', '']
    return !dados?.coletado_em ? aguarda : fora?.length ? `${fora.length} ${fora.length === 1 ? um : varios}` : 'sem alerta'
  }
  // dono 25/12: o cartão já mostra a cor antes do toque, com a mesma leitura que a página dele usa por dentro
  const cartoesAqui = saude && !itemSaude && !lista ? ASSUNTOS_SAUDE.filter((a) => a.pagina === atual).flatMap((a) => a.cartoes) : []
  const leiturasDosCartoes = useLeituras(lista ? FONTES.filter((f) => !('breve' in f) && vePara(f, area)).map((f) => f.id) : cartoesAqui.map(([k]) => 'datasus_' + k))
  const tomNaFrente = (nome: string, status: string, l?: Leitura | null) => (foraDaGestao({ nome }, lugar) ? '' as const : tomDoCartao({ nome, status, lido: acharDoCartao(l, nome, status, numeroDoStatus(status)) }))
  const tomSaude = (k: string, nome: string) => {
    const status = statusSaude(k)
    return tomNaFrente(nome, status, leiturasDosCartoes['datasus_' + k])
  }
  // dono 23/12: o que abre no toque, a cobrança e a pergunta usam o mesmo nome de quadro da análise do time
  const quadroLido = saude && itemSaude ? 'datasus_' + itemSaude : atual
  const fontesDaLista = [...quadrosDe(FONTES, area), ...(novas as unknown as Fonte[])]
  const inteligente = !lista && !nova && atual !== 'metas' && quem.eu
  const fonteAtual = FONTES.find((f) => f.id === atual)
  const doTopo = { quadro: quadroLido, nomeQuadro: nomeSaude || nomeFonte, areaQuadro: (fonteAtual && 'areas' in fonteAtual ? fonteAtual.areas[0] : null) as string | null, area, quem: { ...quem, areaDoOrgao }, ir,
    destinos: { pagina: atual, indicadores: () => indicadoresDeMeta(dadosMetas).filter((i) => daPasta(i, area)) } }
  // dono 24/12: o dado em cena, na pegada da Central. A página inteira continua aqui, guardada ao lado, e abre na tela toda, no número tocado
  const layout = useLayoutDados(), noCelular = useDispositivo() === 'celular'
  const podeCena = !noCelular && (lista || atual !== 'metas'), vista = layout !== 'pagina' && podeCena ? layout : null
  const chaveCena = lista ? 'lista' : `${quadroLido}|${itemFederal?.nome ?? ''}`
  const [folha, setFolha] = useState(''), folhaRef = useRef<HTMLDivElement>(null)
  // "Entender e cobrar" é só o número tocado; "Página inteira" é a página toda (dono 24/12 15h17). As duas ocupam a tela inteira
  const [entender, setEntender] = useState<string | null>(null), entenderRef = useRef<HTMLDivElement>(null)
  useEffect(() => { setFolha(''); setEntender(null) }, [chaveCena])
  const leitura = useLeitura(quadroLido), escritos = useNumerosDaPagina(quadroRef, chaveCena, Boolean(vista) && !lista, () => setFolha('1'))
  const resumo = useResumo(area), precisa = useMemo(() => (lista ? (resumo ?? []).filter((i) => FONTES.some((f) => f.id === i.pagina && vePara(f, area))).slice(0, 8) : []), [lista, resumo, area])
  const leiturasLista = useLeituras(precisa.map((i) => i.quadro))
  // só acende o que é da gestão de quem está vendo (dono 24/12 9h48)
  const tomDaTela = (n: NumeroDaPagina, lido: ReturnType<typeof lidoDe>) => (n.leva ? n.tom : valorDe(n.el)?.dataset.cor === 'fora' || foraDaGestao({ nome: n.nome, secao: n.secao }, lugar) ? '' as const : tomDoNumero({ nome: n.nome, valor: n.valor, escrito: n.tom, lido, texto: n.el.textContent ?? '', assunto: `${n.secao}|${nomeSaude || nomeFonte}` }))
  const numeroDe = (st: string) => st.match(/(?:R\$\s?|US\$\s?)?-?\d[\d.]*(?:,\d+)?(?:%|\s(?:mil|mi|bi)\b)?/)?.[0] ?? ''
  // a cor de cada dado na lista: o que "Precisa de você hoje" já concluiu sobre o mesmo número, ou a regra de sempre
  const tomDaFonte = (id: string, nome: string, st: string) => {
    const v = lerNumero(numeroDe(st)), r = v == null ? undefined : (resumo ?? []).find((i) => i.quadro === id && lerNumero(i.mostra) === v)
    return r && r.tom !== 'neutro' ? r.tom : tomNaFrente(nome, st, leiturasDosCartoes[id])
  }
  // sem número nenhum coletado, Números mostra o que precisa da pessoa, e não a tela do estilo antigo
  const todosEmCena = !precisa.length || (layout === 'numeros' && fontesDaLista.some((f) => f.id !== 'metas' && !('breve' in f) && numeroDe(statusDe(f.id))))
  const itensCena: ItemCena[] = lista
    ? resumo === undefined ? [] : todosEmCena
      ? fontesDaLista.filter((f) => f.id !== 'metas' && !('breve' in f)).map((f) => { const st = statusDe(f.id), v = numeroDe(st); return { k: 'f:' + f.id, nome: f.nome, valor: v, detalhe: st, tom: tomDaFonte(f.id, f.nome, st), seta: '', acao: 'Abrir este dado' } as ItemCena }).filter((i) => i.valor)
      : precisa.map((i) => ({ k: 'p:' + i.quadro, nome: i.nome, valor: i.mostra, detalhe: i.forte, tom: i.tom === 'neutro' ? '' : i.tom, seta: i.seta ?? '', lido: leiturasLista[i.quadro]?.numeros?.find((x) => x.id === i.id), acao: 'Ver este número' }))
    : (escritos ?? []).map((n) => { const x = lidoDe(leitura, n); return { ...n, tom: tomDaTela(n, x), lido: x, acao: n.leva ? 'Abrir' : 'Entender e cobrar' } })
  // página sem número escrito (só texto ou ainda sem coleta) abre como sempre foi
  // página só de dado recebido (dono 27/12): abre direto no quadro, sem passar pela cena vazia
  const emCena = Boolean(vista) && !nova && (lista ? resumo === undefined || itensCena.length > 0 : !escritos || escritos.length > 0)
  // dono 24/12 9h24: "já começa a montar a meta com aquele dado que eu escolhi": vai o número em destaque na cena; na página, o principal
  const emDestaque = useRef('')
  const metaDe = (k: string): PreMeta => {
    const l = escritos ?? (quadroRef.current ? numerosDaPagina(quadroRef.current) : []), n = l.find((x) => x.k === k && !x.leva) ?? l.find((x) => !x.leva), valor = n && lerNumero(n.valor)
    if (!n || valor == null) return { nome: nomeSaude || nomeFonte, procurar: nomeSaude || nomeFonte }
    const x = lidoDe(leitura, n), casas = /,(\d+)/.exec(n.valor)?.[1].length ?? 0
    return { k: x ? refLido(quadroLido, x.id) : undefined, nome: x?.nome ?? n.nome, mostra: n.valor, tom: tomDaTela(n, x), resumo: x?.frase || n.detalhe, grupo: nomeSaude || nomeFonte, fonte: x?.fonte ?? 'Dado público', u: x ? (x.u === '%' ? '%' : n.valor.includes('R$') ? 'R$' : '') : n.valor.includes('%') ? '%' : n.valor.includes('R$') ? 'R$' : '', casas: x?.casas ?? casas, sentido: x?.bom === 'cai' ? 'descer' : 'subir', valor: x?.valor ?? valor }
  }
  /** O botão Vigiar do número em destaque na cena */
  const vigiaDe = (k: string): Vigia | null => {
    const n = escritos?.find((x) => x.k === k && !x.leva)
    return n && lerNumero(n.valor) != null ? vigiaDoDado(lidoDe(leitura, n), { secao: n.secao, nome: n.nome, valor: n.valor, detalhe: n.detalhe }, { quadro: quadroLido, nomeQuadro: nomeSaude || nomeFonte, quem: quem.eu?.nome }, doTopo.destinos) : null
  }
  const agir = (i: ItemCena) => {
    if (lista) { const p = precisa.find((x) => 'p:' + x.quadro === i.k); if (p) abrirDaLista(p); else ir('#dados/' + i.k.slice(2)); return }
    const n = escritos?.find((x) => x.k === i.k)
    if (!n) return
    if (n.leva) { n.el.click(); return }
    setEntender(n.k)
  }
  // fecha também a explicação aberta: senão ela iria vazia para o relatório
  const fecharFolha = () => { quadroRef.current?.querySelector<HTMLElement>('[data-aberta]')?.click(); setFolha('') }
  useEffect(() => {
    if (!folha || !emCena) return
    folhaRef.current?.focus({ preventScroll: true })
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog]')) fecharFolha() }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [folha, emCena])
  const emFoco = emCena && !lista && entender ? itensCena.find((x) => x.k === entender) : undefined, focado = emFoco && escritos?.find((x) => x.k === emFoco.k)
  useEffect(() => {
    if (!focado) return
    entenderRef.current?.focus({ preventScroll: true }); entenderRef.current?.scrollTo(0, 0)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog]')) setEntender(null) }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [focado?.k])
  const daFolha = lista && folha && folha !== 'todos' ? fontesDaLista.filter((f) => 'assunto' in f && f.assunto === folha) : fontesDaLista
  const assuntos = [...new Set(fontesDaLista.flatMap((f) => ('assunto' in f && f.assunto ? [f.assunto as string] : [])))]
  const quantos = (x: string) => fontesDaLista.filter((f) => 'assunto' in f && f.assunto === x).length
  const grade = !fontesDaLista.length ? <p className="dica">Ainda não há dado público só desta secretaria. Quando houver, ele aparece aqui.</p> : <div className={emCena ? 'ed-dados' + (daFolha.length > 24 ? ' muitos' : '') : 'dp-grade'}>
    {daFolha.map((f) => {
      const breve = 'breve' in f, nome = f.id === 'metas' ? (lugar?.tipo === 'estado' ? 'Metas do Governo' : 'Metas da Prefeitura') : f.nome, st = statusDe(f.id), cor = (breve ? '' : tomDaFonte(f.id, f.nome, st)) || undefined
      if (emCena) return (
        <button key={f.id} className="ed-d" disabled={breve} title={nome} onClick={() => ir('#dados/' + f.id)}>
          <strong data-cor={cor}>{numeroDe(st) || <Icone n={f.icone} t={26} />}</strong><b>{nome}</b><small data-cor={numeroDe(st) ? undefined : cor}>{st}</small>
        </button>
      )
      return (
        <button key={f.id} className={'dp-quadro' + (breve ? ' off' : '')} disabled={breve} onClick={() => ir('#dados/' + f.id)}>
          <Icone n={f.icone} t={22} />
          <span><b>{nome}</b><small data-cor={cor}>{st}</small></span>
        </button>
      )
    })}
  </div>
  const cabFolha = emCena && <header className="dp-folha-cab"><b>{lista ? (folha === 'todos' ? 'Todos os dados' : folha) : aberto ? nomeCurto(aberto.nome) : nomeFonte}</b><button className="ini-bt" onClick={fecharFolha}><Icone n="fechar" t={18} />Fechar</button></header>
  return (
    <CabecaCtx.Provider value={cabeca}>
    <div className={'dp-tela dp-toda dp-unica' + (emCena ? ' em-cena' : '')} data-gestao={lugar?.tipo} data-lugar={lugar?.nome}>
      <MarcaNoAlto />
      <header className="dp-cab">
        <button className="dp-bt dp-voltar" onClick={focado ? () => setEntender(null) : emCena && folha ? fecharFolha : aberto ? aberto.voltar : voltar} title={aberto ? `Voltar para ${nomeFonte}` : 'Voltar'}><Icone n="voltar" t={19} /><span>Voltar</span></button>
        <div className="dp-cab-t dp-cab-unica"><div className="dp-cab-tx"><b>{aberto ? nomeCurto(aberto.nome) : lista ? 'Dados públicos' : nomeFonte}<Ajuda chave="dados" /></b><span>{aberto ? `${nomeFonte} · ` : ''}{local}</span></div></div>
        {/* dono 16/12: "todo painel tem que ter análise, mesmo que os números sejam fixos": Metas e a página da Saúde também.
            Dono 22/12: a análise é um botão só, no topo (antes era uma faixa que repetia a mesma informação do botão).
            Transferências, Convênios e Benefícios põem a deles aqui pelo CabecaDado. */}
        <div className="dp-cab-analise" ref={setLugarAnalise}>
          {!lista && !nova && <>{!(saude && itemSaude) && !['transferencias', 'convenios', 'beneficios'].includes(atual) && <BotoesAnalise key={atual} quadro={atual} nomeQuadro={nomeFonte} area={area} ir={ir} />}
          {saude && itemSaude && <BotoesAnalise key={itemSaude} quadro={'datasus_' + itemSaude} nomeQuadro={nomeSaude} area={area} ir={ir} />}</>}
        </div>
        <div className="dp-cab-acoes">
          {!lista && <button className="dp-bt ld-b-hoje" onClick={() => ir('#dados')} title="Precisa de você hoje" aria-label="Precisa de você hoje"><Icone n="alerta" t={18} /><span>Precisa de você</span></button>}
          {inteligente && <BotaoPerguntar quadro={quadroLido} nomeQuadro={nomeSaude || nomeFonte} area={area} />}
          {!lista && <>{!nova && <button className={'dp-bt' + (atualizando.startsWith('Buscando') ? ' girando' : '')} onClick={() => void atualizar()} aria-label="Atualizar agora" title={'Atualizar agora. ' + AJUDA['atualizar-dados']}><Icone n="atualizar" t={19} /></button>}
          <BotaoRelatorioTela classe="dp-bt dp-rel" rotulo={<Icone n="documento" t={19} />} alvo={() => (recebidosAqui.length ? folhaTodaRef.current : quadroRef.current)} titulo={`Dados públicos · ${nomeFonte}`} sub={`${local}${area ? ' · área da secretaria' : ''}`} />
          {temCentral(quem.eu) && atual !== 'metas' && FONTES.some((f) => f.id === atual) && <LevarParaCentral meta={() => metaDe(emDestaque.current)} fonte={{ id: atual, nome: nomeFonte }} resumo={statusDe(atual)} origem={nomeFonte} ir={ir} />}</>}
          {podeCena && <BotaoLayoutDados layout={layout} />}
          <button className="dp-bt dp-sair" onClick={sair} title="Sair para o painel"><Icone n="fechar" t={18} /><span>Sair</span></button>
        </div>
      </header>
      {atualizando && <p className="dp-atualizando" role="status">{atualizando}</p>}
      {lista && !emCena && <PrecisaDeVoce area={area} podeVer={(p) => FONTES.some((f) => f.id === p && vePara(f, area))} abrir={abrirDaLista} ir={temCentral(quem.eu) ? ir : undefined} total={fontesDaLista.length}>{grade}</PrecisaDeVoce>}
      {!aberto && !emCena && avisos}
      {emCena && vista && <CenaDados vista={vista} itens={itensCena} chave={chaveCena} coberta={Boolean(folha || focado)} agir={agir} aoFocar={(k) => { emDestaque.current = k }}
        titulo={lista && resumo ? (todosEmCena ? 'Todos os dados, por assunto' : 'Precisa de você hoje') : undefined}
        extra={(i) => { const p = lista && temCentral(quem.eu) ? precisa.find((x) => 'p:' + x.quadro === i.k) : null; return lista ? p && <MetaDaLinha i={p} classe="ini-bt" ir={ir} /> : <>{temCentral(quem.eu) && atual !== 'metas' && lerNumero(i.valor) != null && <LevarParaCentral classe="ini-bt" meta={() => metaDe(i.k)} fonte={{ id: atual, nome: i.nome }} resumo={i.valor} origem={nomeFonte} ir={ir} />}{temCentral(quem.eu) && ((v) => v && <BotaoVigiar classe="ini-bt" v={v} />)(vigiaDe(i.k))}<button type="button" className="ini-bt" onClick={() => setFolha('1')}>Página inteira</button></> }}
        pe={lista ? <nav className="cd-assuntos" aria-label="Dados por assunto">{assuntos.map((x) => <button key={x} type="button" onClick={() => setFolha(x)}>{x}<i>{quantos(x)}</i></button>)}<button type="button" onClick={() => setFolha('todos')}>Todos<i>{fontesDaLista.length}</i></button></nav> : <>{recebidosAqui.length > 0 && !aberto && <nav className="cd-assuntos" aria-label="Dados recebidos de outros sistemas">{recebidosAqui.map((r) => <button key={r.id} type="button" onClick={() => { setFolha('1'); requestAnimationFrame(() => recebidosRef.current?.scrollIntoView({ block: 'start' })) }}>{r.traz}<i>{numBR(r.total)}</i></button>)}</nav>}{!aberto && avisos ? <AlertasDaCena>{avisos}</AlertasDaCena> : null}</>} />}
      {focado && emFoco && <div ref={entenderRef} tabIndex={-1} className="dp-folha guarda on entender" role="region" aria-label={`Entender e cobrar: ${emFoco.nome}`}>
        <header className="dp-folha-cab"><b>Entender e cobrar</b><span><button type="button" className="ini-bt" onClick={() => { setEntender(null); setFolha('1') }}><Icone n="documento" t={18} />Página inteira</button><button type="button" className="ini-bt" onClick={() => setEntender(null)}><Icone n="fechar" t={18} />Fechar</button></span></header>
        <EntenderNumero linha={{ nome: focado.nome, valor: focado.valor, detalhe: focado.detalhe, secao: focado.secao }} tom={emFoco.tom} frase={emFoco.lido?.frase || focado.detalhe} {...doTopo} outros={itensCena.filter((x) => x.k !== emFoco.k && !escritos?.find((y) => y.k === x.k)?.leva)} trocar={setEntender} />
      </div>}
      {lista && emCena && <div ref={folhaRef} tabIndex={-1} className={'dp-folha guarda escolhe' + (folha ? ' on' : '')} inert={!folha}>{cabFolha}
        <nav className="ed-assuntos" aria-label="Assuntos">{[...assuntos, 'todos'].map((x) => <button key={x} type="button" className={x === folha ? 'on' : ''} aria-pressed={x === folha} onClick={() => setFolha(x)}><b>{x === 'todos' ? 'Todos' : x}</b><i>{x === 'todos' ? fontesDaLista.length : quantos(x)}</i></button>)}</nav>{grade}</div>}
      {!lista && <><div ref={folhaRef} tabIndex={emCena ? -1 : undefined} className={'dp-folha' + (emCena ? ' guarda' : '') + (folha ? ' on' : '')} inert={emCena && !folha}>{cabFolha}<div ref={folhaTodaRef}><div ref={quadroRef} className="dp-conteudo">
      {atual === 'metas' && <PainelMetas dados={dadosMetas} area={area} pode={podeMetas} governo={lugar?.tipo === 'estado'} abrir={(p) => ir('#dados/' + p)} />}
      {atual === 'ibge' && <>{!area && <PainelPerfil pf={pf} lugar={lugar} />}<PainelIbge lugar={lugar} alfa={alfa} /></>}
      {atual === 'educacao' && <PainelEducacao ed={ed} />}
      {saude && !itemSaude && ASSUNTOS_SAUDE.filter((a) => a.pagina === atual).map((a) => (
        <section key={a.assunto} className="dp-assunto" aria-label={a.assunto}>
          <h3 className="dp-assunto-t">{a.assunto}</h3>
          <div className="dp-cartoes">
            {a.cartoes.map(([k, nome, sigla]) => (
              <button key={k} className="dp-cartao" onClick={() => setItemSaude(k)}>
                <span className="dp-cartao-topo"><Icone n="saude" t={20} /><small>{sigla}</small></span>
                <b>{nome}</b>
                <span className="dp-cartao-st" data-cor={tomSaude(k, nome) || undefined}>{statusSaude(k)}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {saude && itemSaude && <div className="dp-item-cheia">
        {RAIOX_IDS.has(itemSaude)
          ? <RaioxSaude k={itemSaude} d={rx} estado={lugar?.tipo === 'estado'} pop={pf?.local?.populacao} apoio={{ leitosHosp: lt?.hospitais, rede: cn?.unidades, redeNome: cn?.rede }} />
          : <PainelDatasus cn={cn} lt={lt} sn={sn} pn={pn} sh={sh} sa={sa} so={so} nv={nv} sc2={sc2} sv={sv} estado={lugar?.tipo === 'estado'} only={itemSaude} />}
      </div>}
      {atual === 'assistencia' && <PainelAssistencia cu={cu} estado={lugar?.tipo === 'estado'} />}
      {atual === 'convivencia' && <PainelConvivencia d={scf} />}
      {atual && atual in OFICIAIS && <PainelOficial d={oficiais[atual]} {...OFICIAIS[atual]} />}
      {atual === 'raioxbairro' && <PainelRaioxBairro {...porBairro} central={temCentral(quem.eu)} ir={ir} />}
      {atual === 'repasses' && <PainelRepasses rp={rp} area={area} local={lugar?.nome || nomeOrg} />}
      {atual === 'siconfi' && <PainelSiconfi sc={sc} area={area} />}
      {atual === 'emendas' && <PainelEmendas em={em} area={area} local={lugar?.nome || nomeOrg} />}
      {atual === 'emendas' && !area && lugar?.tipo === 'estado' && <EmendasDasCidades em={em} />}
      {atual === 'transferencias' && <PainelTransferencias tf={tf} area={area} estado={lugar?.tipo === 'estado'} ir={ir} />}
      {atual === 'convenios' && <PainelConvenios cv={cv} area={area} estado={lugar?.tipo === 'estado'} ir={ir} />}
      {atual === 'beneficios' && <PainelBeneficios bf={bf} area={area} estado={lugar?.tipo === 'estado'} uf={lugar?.uf} ir={ir} />}
      {atual === 'educmerenda' && <PainelEducMerenda d={eg} local={lugar?.tipo === 'estado' ? 'Governo do Estado' : `Prefeitura de ${lugar?.nome || nomeOrg}`} />}
      {atual === 'emprego' && <PainelEmprego d={ec} local={lugar?.tipo === 'estado' ? 'Governo do Estado' : `Prefeitura de ${lugar?.nome || nomeOrg}`} />}
      {atual === 'obras' && <PainelObras d={ob} area={area} estado={lugar?.tipo === 'estado'} />}
      {atual === 'emendaspix' && <PainelEmendasPix d={px} area={area} estado={lugar?.tipo === 'estado'} />}
      {atual === 'aprendizagem' && <PainelAprendizagem d={ap} inep={ed as unknown as InepInfra} />}
      {atual === 'contasmandato' && <PainelContasMandato d={cm} />}
      {atual === 'chuva' && <PainelChuva d={ch} />}
      {atual === 'cvli' && <PainelCvli d={cvb} populacao={oficiais.bairros as PopulacaoBairros} estado={lugar?.tipo === 'estado'} />}
      {atual === 'presidios' && <PainelPresidios d={pr} estado={lugar?.tipo === 'estado'} />}
      {atual === 'homicidios' && <PainelHomicidios d={hm} estado={lugar?.tipo === 'estado'} />}
      {atual === 'guarda' && <PainelGuarda d={gm} />}
      {atual === 'risco' && <PainelRisco d={rg} />}
      {atual === 'risco' && <EstruturaMunic d={est} blocos={['riscos']} />}
      {atual === 'seca' && <PainelSeca d={sec} />}
      {atual === 'queimadas' && <PainelQueimadas d={qmd} />}
      {atual === 'mapbiomas' && <PainelMapbiomas d={mbi} />}
      {atual === 'frota' && <PainelFrota d={fr} />}
      {atual === 'frota' && <EstruturaMunic d={est} blocos={['transporte']} />}
      {atual === 'arrecadacao' && <PainelArrecadacao d={arr} />}
      {atual === 'impostoscomp' && <PainelImpostosComparados d={imc} />}
      {atual === 'programas' && <PainelProgramasAbertos d={pga} />}
      {atual === 'dividaativa' && <PainelDividaAtiva d={dva} />}
      {atual === 'despesaestado' && <PainelDespesaEstado d={dpe} />}
      {atual === 'servidores' && <PainelServidores d={srv} />}
      {atual === 'empregospublicos' && <PainelEmpregosPublicos d={epu} />}
      {atual === 'direitos' && <EstruturaMunic d={est} blocos={['mulheres', 'direitos_humanos', 'primeira_infancia']} titulo="Mulheres, direitos humanos e infância" />}
      {atual === 'cultura' && <EstruturaMunic d={est} blocos={['cultura']} titulo="Cultura" />}
      {atual === 'esporte' && <EstruturaMunic d={est} blocos={['esporte']} titulo="Esporte" />}
      {atual === 'agro' && <PainelProducaoAgro d={agp} />}
      {atual === 'empresas' && <PainelEmpresas d={emp} />}
      {atual === 'desemprego' && <PainelDesemprego d={desemp} />}
      {atual === 'exportacoes' && <PainelComex d={cx} />}
      {atual === 'aeroporto' && <PainelAeroporto d={aer} />}
      {atual === 'fundoafundo' && <PainelFundo d={faf} />}
      {atual === 'royalties' && <PainelRoyalties d={roy} />}
      {atual === 'vaar' && <PainelVaar d={vaa} />}
      {atual === 'enem' && <PainelEnem d={enem} />}
      {atual === 'turismo' && <PainelCadastur d={cad} />}
      {atual === 'rouanet' && <PainelRouanet d={rou} />}
      {atual === 'patrimonio' && <PainelPatrimonio d={pat} />}
      {atual === 'zarc' && <PainelZarc d={zar} />}
      {atual === 'sancoes' && <PainelSancoes d={snc} />}
      {atual === 'icms' && <PainelIndiceIcms d={icm} />}
      {atual === 'vigitel' && <PainelVigitel d={vig} />}
      {atual === 'srag' && <PainelSrag d={srg} />}
      {atual === 'farmacia' && <PainelFarmaciaPopular d={fpo} />}
      {atual === 'internet' && <PainelInternetAnatel d={net} />}
      {atual === 'energia' && <PainelEnergiaAneel d={luz} />}
      {atual === 'pesca' && <PainelPesca d={pes} />}
      {atual === 'anuario' && <PainelAnuario d={anu} />}
      {atual === 'transparencia' && <PainelTransparencia d={tpn} />}
      {atual === 'praias' && <PainelPraias d={pra} />}
      {atual === 'precosagro' && <PainelConab d={cnb} />}
      {atual === 'disque100' && <PainelDisque100 d={d100} />}
      {atual === 'ivs' && <PainelIvs d={ivs} />}
      {atual === 'fome' && <PainelFome d={fome} />}
      {atual === 'ips' && <PainelIps d={ips} />}
      {atual === 'empresascnpj' && <PainelEmpresasCnpj d={empCnpj} />}
      {atual === 'abertura' && <PainelTempoAbertura d={abertura} />}
      {atual === 'idsc' && <PainelIdsc d={idsc} />}
      {atual === 'propostas' && <PainelPropostas d={prop} />}
      {atual === 'previdencia' && <PainelPrevidencia d={prev} />}
      {atual === 'ifgf' && <PainelIfgf d={ifg} />}
      {atual === 'agro' && <EstruturaMunic d={est} blocos={['agropecuaria']} titulo="Agropecuária" />}
      {atual === 'paa' && <PainelAgriculturaFamiliar d={paa} />}
      {atual === 'credito' && <PainelCreditoRural d={crd} />}
      {atual === 'servidores' && <EstruturaMunic d={est} blocos={['governanca', 'planejamento']} />}
      {atual === 'transito' && <PainelHomicidios d={tr} estado={lugar?.tipo === 'estado'} tipo="transito" />}
      {atual === 'rodovias' && <PainelAcidentesPrf d={prf} />}
      {atual === 'favelas' && <PainelFavelas d={fv} />}
      {atual === 'favelas' && <EstruturaMunic d={est} blocos={['habitacao']} />}
      {atual === 'moradia' && <PainelPrecarios d={prc} />}
      {atual === 'mcmv' && <PainelMcmv d={mcv} />}
      {atual === 'saneamento' && <PainelSaneamento d={sanea} />}
      {atual === 'saneamento' && <EstruturaMunic d={est} blocos={['meio_ambiente']} />}
      {atual === 'aguaesgoto' && <PainelAguaEsgoto d={age} />}
      {atual === 'agua' && <PainelSisagua d={sag} />}
      {atual === 'lixo' && <PainelLixo d={lxo} />}
      {atual === 'cauc' && <PainelCauc d={ca} area={area} local={lugar?.tipo === 'estado' ? (lugar?.nome || nomeOrg) : `Prefeitura de ${lugar?.nome || nomeOrg}`} />}
      {atual === 'seguranca' && <PainelSeguranca d={sg} local={lugar?.tipo === 'estado' ? 'Governo do Estado' : `Prefeitura de ${lugar?.nome || nomeOrg}`} />}
      {atual === 'compras' && <PainelCompras d={cc} area={area} governo={lugar?.tipo === 'estado'} local={lugar?.nome || nomeOrg} />}
      </div>
        {/* fora do quadro da página: os números que ela já tinha seguem iguais, na cena e na leitura */}
        {recebidosAqui.length > 0 && !aberto && <div ref={recebidosRef} className="rcb-lista">{recebidosAqui.map((r) => <QuadroRecebido key={r.id} r={r} />)}</div>}
      </div></div>
        {inteligente && <LinhasQueAbrem raiz={quadroRef} {...doTopo} numero={numero} abriu={() => setNumero(null)} />}
      </>}
    </div>
    </CabecaCtx.Provider>
  )
}

function Barras({ linhas, u = '%', max = 100 }: { linhas: { nome: string; valor: number; aqui?: boolean; texto?: string }[]; u?: string; max?: number }) {
  return <>{linhas.map((l) => (
    <div key={l.nome} className={'dp-linha' + (l.aqui ? ' aqui' : '')}>
      <div className="dp-t"><span>{l.nome}</span><b>{l.texto ?? pct(l.valor) + u}</b></div>
      <div className="dp-trilho"><i style={{ width: `${Math.max(2, Math.min(100, (l.valor / (max || 1)) * 100))}%` }} /></div>
    </div>
  ))}</>
}
const Data = ({ em, fonte, d }: { em?: number; fonte?: string; d?: ComFalha }) => <><Referente d={d as Record<string, unknown>} /><p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(em)} · {fonte}</span></p><Desatualizado d={d} /></>
const UFS: Record<string, string> = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }

type Lugar3 = { pib?: number | null; populacao?: number | null; ano_populacao?: number; pib_per_capita?: number | null; renda_media?: number | null; escolaridade?: { sem_fundamental: number | null; fundamental: number | null; medio: number | null; superior: number | null } }
type Perfil = { local?: Lugar3; estado?: Lugar3; brasil?: Lugar3; ano_pib?: number; aviso?: string; coletado_em?: number; fonte?: string }
/** B1-11: população, PIB, renda e escolaridade, comparados (cidade × estado × Brasil, ou estado × Brasil no governo). */
function PainelPerfil({ pf, lugar }: { pf: Perfil | null | undefined; lugar: Lugar | null | undefined }) {
  if (pf === undefined) return null
  const n = (v?: number | null) => numBR(v)
  const rs = (v?: number | null) => numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
  const nomeLocal = lugar?.nome || 'Aqui'
  const nomeEstado = UFS[lugar?.uf ?? ''] || 'Estado'
  const quem = (pf ? [['local', nomeLocal], ...(pf.estado ? [['estado', nomeEstado]] : []), ['brasil', 'Brasil']] : []) as ['local' | 'estado' | 'brasil', string][]
  const comparar = (campo: 'pib_per_capita' | 'renda_media', fmt: (v: number) => string) => {
    const linhas = quem.map(([k, nome]) => ({ nome, v: pf?.[k]?.[campo] })).filter((x) => x.v != null) as { nome: string; v: number }[]
    const max = Math.max(1, ...linhas.map((x) => x.v))
    return <Barras max={max} linhas={linhas.map((x, i) => ({ nome: x.nome, valor: x.v, aqui: i === 0, texto: fmt(x.v) }))} />
  }
  const esc = pf?.local?.escolaridade
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">DADOS DO IBGE · PERFIL</p>
      <div className="dp-tit"><b>População, economia e escolaridade</b><small>comparado com {pf?.estado ? `${nomeEstado} e o Brasil` : 'o Brasil'}</small></div>
      {!pf && <p className="dica">Os dados aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {pf && <>
        {pf.aviso && <p className="dp-aviso">{pf.aviso}</p>}
        <div className="dp-kpis">
          <div><b>{n(pf.local?.populacao)}</b><small>habitantes{pf.local?.ano_populacao ? ` (estimativa ${pf.local.ano_populacao})` : ''}</small></div>
          <div><b>{pf.local?.pib != null ? reais(pf.local.pib) : '-'}</b><small>PIB{pf.ano_pib ? ` de ${pf.ano_pib}` : ''}</small></div>
        </div>
        <p className="dp-sec">PIB POR PESSOA{pf.ano_pib ? ` · ${pf.ano_pib}` : ''}</p>
        {comparar('pib_per_capita', rs)}
        <p className="dp-sec">RENDA MÉDIA POR PESSOA · CENSO 2022</p>
        {comparar('renda_media', rs)}
        {esc && <>
          <p className="dp-sec">ESCOLARIDADE · 25 ANOS OU MAIS · CENSO 2022</p>
          <Barras linhas={[
            { nome: 'Superior completo', valor: esc.superior ?? 0, aqui: true },
            { nome: 'Médio completo', valor: esc.medio ?? 0 },
            { nome: 'Fundamental completo', valor: esc.fundamental ?? 0 },
            { nome: 'Sem fundamental completo', valor: esc.sem_fundamental ?? 0 },
          ]} />
          {(pf.estado?.escolaridade || pf.brasil?.escolaridade) && <p className="dp-frase">Superior completo: {pct(esc.superior ?? 0)}% {pf.estado?.escolaridade ? `· ${nomeEstado} ${pct(pf.estado.escolaridade.superior ?? 0)}%` : ''} {pf.brasil?.escolaridade ? `· Brasil ${pct(pf.brasil.escolaridade.superior ?? 0)}%` : ''}</p>}
        </>}
        <Data em={pf.coletado_em} fonte={pf.fonte} d={pf} />
      </>}
    </section>
  )
}

function PainelIbge({ lugar, alfa }: { lugar: Lugar | null | undefined; alfa: Indicador | null | undefined }) {
  if (alfa === undefined) return null
  const nome = lugar?.nome || (alfa?.local_nome ?? '').replace(/\s*\([A-Z]{2}\)$/, '')
  const est = alfa?.comparar?.estado, br = alfa?.comparar?.brasil
  const uf = UFS[alfa?.comparar?.estado_nome ?? ''] ?? 'o estado'
  const frase = alfa ? `Em ${nome}, ${pct(alfa.valor).replace(/,0$/, '')} de cada 100 pessoas com 15 anos ou mais sabem ler e escrever.` +
    (est != null ? ` É ${alfa.valor >= est ? 'mais' : 'menos'} que ${uf}` : '') + (br != null ? `${est != null ? ' e' : ' É'} ${alfa.valor >= br ? 'mais' : 'menos'} que o Brasil.` : est != null ? '.' : '') : ''
  return (
    <section className="bloco dp-card dp-pagina">
      {lugar?.nome && <div className="dp-lugar"><b>{lugar.nome}</b><span>{lugar.tipo === 'estado' ? 'Estado' : UFS[lugar.uf ?? ''] ?? lugar.uf} · código IBGE {lugar.codigo}</span></div>}
      <p className="dp-sec">DADOS DO IBGE · EDUCAÇÃO</p>
      <div className="dp-tit"><b>Alfabetização</b><small>15 anos ou mais, comparado</small></div>
      {!alfa && <p className="dica">O dado aparece aqui depois da primeira coleta automática (todo dia às 6h).</p>}
      {alfa && <>
        <Barras linhas={[{ nome: nome || 'Aqui', valor: alfa.valor, aqui: true }, ...(est != null ? [{ nome: UFS[alfa.comparar?.estado_nome ?? ''] ?? 'Estado', valor: est }] : []), ...(br != null ? [{ nome: 'Brasil', valor: br }] : [])]} />
        <p className="dp-frase">{frase}</p>
        <Data em={alfa.coletado_em} fonte={alfa.fonte} d={alfa} />
      </>}
    </section>
  )
}

function PainelEmendas({ em, area, local }: { em: Emendas | null | undefined; area: string | null; local: string }) {
  const [filtro, setFiltro] = useState<string>('todas')
  if (em === undefined) return null
  const areas = Object.entries(em?.areas ?? {}).sort(([, a], [, b]) => b.empenhado - a.empenhado)
  const escolha = area ?? filtro
  const vistas = escolha === 'todas' ? areas : areas.filter(([k]) => k === escolha)
  const soma = vistas.reduce((t, [, a]) => ({ empenhado: t.empenhado + a.empenhado, liquidado: t.liquidado + a.liquidado, pago: t.pago + a.pago, quantidade: t.quantidade + a.quantidade }), { empenhado: 0, liquidado: 0, pago: 0, quantidade: 0 })
  const lista = vistas.flatMap(([, a]) => a.emendas ?? []).sort((a, b) => b.empenhado - a.empenhado)
  const porAutor = new Map<string, { autor: string; cargo?: string; empenhado: number; pago: number; n: number }>()
  for (const e of lista) { const x = porAutor.get(e.autor) ?? { autor: e.autor, cargo: e.cargo, empenhado: 0, pago: 0, n: 0 }; x.empenhado += e.empenhado; x.pago += e.pago; x.n++; porAutor.set(e.autor, x) }
  const nomeArea = area ? (em?.areas?.[area]?.nome ?? 'da sua área') : null
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">EMENDAS ENVIADAS PARA {local.toUpperCase()}{em?.anos?.length ? ` · ${[...em.anos].sort().join(' e ')}` : ''}</p>
      <div className="dp-tit"><b>{nomeArea ? `Emendas de ${nomeArea}` : 'Emendas parlamentares'}</b><small>deputados federais e senadores, por área</small></div>
      {!em && <p className="dica">As emendas aparecem aqui depois da primeira coleta automática (todo dia às 6h).</p>}
      {em && !area && areas.length > 1 && (
        <div className="dp-chips">
          <button className={filtro === 'todas' ? 'on' : ''} onClick={() => setFiltro('todas')}>Todas</button>
          {areas.map(([k, a]) => <button key={k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{a.nome}</button>)}
        </div>
      )}
      {em && <>
        <Barras u="" max={soma.empenhado} linhas={[
          { nome: 'Empenhado (reservado)', valor: soma.empenhado, aqui: true, texto: reais(soma.empenhado) },
          { nome: 'Liquidado (serviço entregue)', valor: soma.liquidado, texto: reais(soma.liquidado) },
          { nome: 'Pago', valor: soma.pago, texto: reais(soma.pago) },
        ]} />
        {!lista.length && <p className="dica">Nenhuma emenda {nomeArea ? `de ${nomeArea} ` : ''}com destino a {local} nos anos coletados.</p>}
        {porAutor.size > 0 && <><p className="dp-sec">QUEM ENVIOU</p>
          {[...porAutor.values()].sort((a, b) => b.empenhado - a.empenhado).map((a) => (
            <div key={a.autor} className="dp-item"><span><b>{a.autor}</b><small>{a.cargo ?? 'Parlamentar'} · {a.n} {a.n === 1 ? 'emenda' : 'emendas'}</small></span><span className="dp-v"><b>{reais(a.empenhado)}</b><small>pago {reais(a.pago)}</small></span></div>
          ))}</>}
        {lista.length > 0 && <><p className="dp-sec">EMENDAS</p>
          <VerTodos lista={lista} primeiros={30} nome="emendas" art="a">{(vis) => vis.map((e) => (
            <div key={e.codigo} className="dp-item"><span><b>{e.subarea || e.area}</b><small>{e.autor} · {e.ano}{!area && escolha === 'todas' ? ' · ' + e.area : ''}</small></span><span className="dp-v"><b>{reais(e.empenhado)}</b><small>pago {reais(e.pago)}</small></span></div>
          ))}</VerTodos></>}
        <Data em={em.coletado_em} fonte={em.fonte} d={em} />
      </>}
    </section>
  )
}

/** B1-03: contas oficiais (Siconfi). Prefeito/Governador: tudo. Secretário: só a despesa da área dele (e o mínimo, em Saúde e Educação). */
function PainelSiconfi({ sc, area }: { sc: Siconfi | null | undefined; area: string | null }) {
  if (sc === undefined) return null
  const minimoLinha = (nome: string, m?: Minimo) => m && (
    <div className={'dp-min' + (m.minimo != null && m.aplicado < m.minimo ? ' abaixo' : '')}>
      <Barras u="%" linhas={[{ nome, valor: m.aplicado, aqui: true, texto: `${pct(m.aplicado)}%` }]} />
      <small>{m.minimo != null ? `Mínimo da lei: ${pct(m.minimo).replace(/,0$/, '')}%${m.aplicado < m.minimo ? ' · ainda abaixo (o mínimo vale no fim do ano)' : ' · cumprido até agora'}` : ''}</small>
    </div>
  )
  const areaConta = (a: AreaConta) => (
    <Barras u="" max={a.dotacao || a.empenhado || 1} linhas={[
      ...(a.dotacao != null ? [{ nome: 'Orçamento do ano', valor: a.dotacao, texto: reais(a.dotacao) }] : []),
      ...(a.empenhado != null ? [{ nome: 'Empenhado (reservado)', valor: a.empenhado, aqui: true, texto: reais(a.empenhado) }] : []),
      ...(a.liquidado != null ? [{ nome: 'Liquidado (entregue)', valor: a.liquidado, texto: reais(a.liquidado) }] : []),
      ...(a.pago != null ? [{ nome: 'Pago', valor: a.pago, texto: reais(a.pago) }] : []),
    ]} />
  )
  const minha = area ? sc?.areas?.[area] : null
  const areas = Object.entries(sc?.areas ?? {}).filter(([, a]) => a.empenhado).sort(([, a], [, b]) => (b.empenhado ?? 0) - (a.empenhado ?? 0))
  const maior = areas[0]?.[1].empenhado ?? 1
  // B1-04: o SIOPS não tem API nem consulta por município; nada é gravado como se fosse do SIOPS. Só o aviso e o link oficial.
  const avisoSaude = sc?.aviso_saude && (!area || area === 'saude') && <>
    <p className="dp-aviso"><Icone n="alerta" t={15} /><span>{sc.aviso_saude}</span></p>
    <a className="dp-link" href="https://www.gov.br/saude/pt-br/acesso-a-informacao/siops" target="_blank" rel="noopener noreferrer"><span>Abrir o SIOPS (site oficial)</span><Icone n="seta" t={16} /></a>
  </>
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">CONTAS OFICIAIS · {sc?.periodo_rotulo?.toUpperCase() ?? 'TESOURO NACIONAL'}</p>
      <div className="dp-tit"><b>{area ? `Despesa de ${minha?.nome ?? 'sua área'}` : 'Contas da prefeitura'}</b><small>enviadas ao Tesouro Nacional (Siconfi), somadas no ano</small></div>
      {!sc && <p className="dica">As contas aparecem aqui depois da primeira coleta automática (todo dia às 6h).</p>}
      {sc && area && <>
        {minha ? areaConta(minha) : <p className="dica">O Tesouro não mostra despesa desta área no último relatório.</p>}
        {minha?.subfuncoes && minha.subfuncoes.length > 1 && <>
          <p className="dp-sec">POR TIPO DE GASTO (LIQUIDADO)</p>
          <Barras u="" max={Math.max(1, ...minha.subfuncoes.map((x) => x.liquidado ?? x.empenhado ?? 0))} linhas={minha.subfuncoes.map((x) => ({ nome: x.nome, valor: x.liquidado ?? x.empenhado ?? 0, texto: reais(x.liquidado ?? x.empenhado ?? 0) }))} />
        </>}
        {area === 'saude' && minimoLinha('Aplicado em saúde (recursos próprios)', sc.minimos?.saude)}
        {area === 'educacao' && <>{minimoLinha('Aplicado no ensino (MDE)', sc.minimos?.educacao)}{minimoLinha('FUNDEB nos salários dos profissionais', sc.minimos?.fundeb)}</>}
      </>}
      {sc && !area && <>
        <p className="dp-sec">RECEITA E DESPESA</p>
        <Barras u="" max={Math.max(sc.receita?.prevista ?? 0, sc.despesa?.dotacao ?? 0, sc.receita?.realizada ?? 0, sc.despesa?.empenhada ?? 0) || 1} linhas={[
          ...(sc.receita?.prevista != null ? [{ nome: 'Receita prevista no ano', valor: sc.receita.prevista, texto: reais(sc.receita.prevista) }] : []),
          ...(sc.receita?.realizada != null ? [{ nome: 'Receita arrecadada', valor: sc.receita.realizada, aqui: true, texto: reais(sc.receita.realizada) }] : []),
          ...(sc.despesa?.empenhada != null ? [{ nome: 'Despesa empenhada', valor: sc.despesa.empenhada, texto: reais(sc.despesa.empenhada) }] : []),
          ...(sc.despesa?.paga != null ? [{ nome: 'Despesa paga', valor: sc.despesa.paga, texto: reais(sc.despesa.paga) }] : []),
        ]} />
        <p className="dp-sec">MÍNIMOS DA LEI</p>
        {minimoLinha('Saúde (recursos próprios)', sc.minimos?.saude)}
        {minimoLinha('Ensino (MDE)', sc.minimos?.educacao)}
        {minimoLinha('FUNDEB nos salários', sc.minimos?.fundeb)}
        {sc.pessoal?.pct != null && <><p className="dp-sec">FOLHA DE PESSOAL · {sc.pessoal.quadrimestre}º QUADRIMESTRE DE {sc.pessoal.ano}</p>
          <div className={'dp-min' + (sc.pessoal.limite_alerta != null && sc.pessoal.pct >= sc.pessoal.limite_alerta ? ' abaixo' : '')}>
            <Barras u="%" max={sc.pessoal.limite_maximo || 100} linhas={[{ nome: 'Gasto com pessoal / receita corrente líquida', valor: sc.pessoal.pct, aqui: true, texto: `${pct(sc.pessoal.pct)}%` }]} />
            <small>{sc.pessoal.valor != null ? reais(sc.pessoal.valor) + ' · ' : ''}Limite máximo {pct(sc.pessoal.limite_maximo ?? 0).replace(/,0$/, '')}% · alerta {pct(sc.pessoal.limite_alerta ?? 0).replace(/,0$/, '')}%</small>
          </div></>}
        {areas.length > 0 && <><p className="dp-sec">DESPESA POR ÁREA (EMPENHADO)</p>
          <Barras u="" max={maior} linhas={areas.slice(0, 12).map(([k, a]) => ({ nome: a.nome, valor: a.empenhado ?? 0, aqui: k === 'saude' || k === 'educacao', texto: reais(a.empenhado ?? 0) }))} /></>}
      </>}
      {avisoSaude}
      {sc && <Data em={sc.coletado_em} fonte={sc.fonte} d={sc} />}
    </section>
  )
}

/** B1-05: repasses do Estado de Alagoas. O robô separa a parte mínima da lei para Saúde (15%) e Educação (25% + FUNDEB). */
function PainelRepasses({ rp, area, local }: { rp: Repasses | null | undefined; area: string | null; local: string }) {
  const anos = [...(rp?.anos ?? [])].sort((a, b) => b - a)
  const [ano, setAno] = useState<number | null>(null)
  if (rp === undefined) return null
  const a = anos.length ? rp?.por_ano?.[String(ano ?? anos[0])] : undefined
  // dono 27/12: a secretaria do Estado vê, em cada município, só a parte da área dela
  const parte = !area || area.startsWith('org:') ? (m: { total: number }) => m.total : area === 'saude' ? (m: { saude_minimo: number }) => m.saude_minimo : area === 'educacao' ? (m: { educacao_minimo: number }) => m.educacao_minimo : null
  const doMunicipio = parte ? (rp?.municipios ?? []).map((m) => ({ municipio: m.municipio, valor: parte(m) || 0 })).sort((x, y) => y.valor - x.valor) : []
  const aviso = rp?.aviso_area && <p className="dp-aviso"><Icone n="alerta" t={15} /><span>{rp.aviso_area}</span></p>
  const anosBotoes = anos.length > 1 && rp?.por_ano && <div className="dp-chips">{anos.map((x) => <button key={x} className={(ano ?? anos[0]) === x ? 'on' : ''} onClick={() => setAno(x)}>{x}</button>)}</div>
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">REPASSES DO ESTADO DE ALAGOAS</p>
      <div className="dp-tit"><b>{rp?.municipios && (!area || area.startsWith('org:')) ? 'Repasses aos municípios' : area === 'saude' ? 'Parte da Saúde nos repasses' : area === 'educacao' ? 'Parte da Educação nos repasses' : `Repasses para ${local}`}</b><small>impostos que o Estado repassa (ICMS, IPVA e outros)</small></div>
      {!rp && <p className="dica">Os repasses aparecem aqui depois da primeira coleta automática (todo dia às 6h).</p>}
      {doMunicipio.length > 0 && <>
        <VerTodos lista={doMunicipio} primeiros={30} nome="municípios">{(vis) => <Barras u="" max={doMunicipio[0].valor || 1} linhas={vis.map((m) => ({ nome: m.municipio, valor: m.valor, texto: reais(m.valor) }))} />}</VerTodos>
      </>}
      {anosBotoes}
      {a && !area && <>
        <Barras u="" max={(a.tipos ?? [])[0]?.valor || 1} linhas={[{ nome: 'Total repassado', valor: a.total, aqui: true, texto: reais(a.total) }, ...(a.tipos ?? []).map((t) => ({ nome: t.tipo, valor: t.valor, texto: reais(t.valor) }))]} />
        <p className="dp-sec">PARTE MÍNIMA POR ÁREA (PELA LEI)</p>
        <Barras u="" max={a.educacao_minimo + a.fundeb || 1} linhas={[
          { nome: 'Saúde (15%)', valor: a.saude_minimo, aqui: true, texto: reais(a.saude_minimo) },
          { nome: 'Educação (25% + FUNDEB)', valor: a.educacao_minimo + a.fundeb, aqui: true, texto: reais(a.educacao_minimo + a.fundeb) },
        ]} />
      </>}
      {a && area === 'saude' && <Barras u="" max={a.base || 1} linhas={[{ nome: 'Impostos repassados (base)', valor: a.base, texto: reais(a.base) }, { nome: 'Parte que deve ir para a Saúde (15%)', valor: a.saude_minimo, aqui: true, texto: reais(a.saude_minimo) }]} />}
      {a && area === 'educacao' && <Barras u="" max={a.base || 1} linhas={[{ nome: 'Impostos repassados (base)', valor: a.base, texto: reais(a.base) }, { nome: 'Parte que deve ir para a Educação (25%)', valor: a.educacao_minimo, aqui: true, texto: reais(a.educacao_minimo) }, ...(a.fundeb ? [{ nome: 'FUNDEB (todo da Educação)', valor: a.fundeb, aqui: true, texto: reais(a.fundeb) }] : [])]} />}
      {rp && area && area !== 'saude' && area !== 'educacao' && <p className="dica">Os impostos que o Estado repassa não vêm separados por área, e a lei só fixa parte mínima para Saúde e Educação. Abaixo, os convênios das secretarias estaduais para a sua área.</p>}
      {rp?.convenios && <ConveniosEstado c={rp.convenios} area={area} />}
      {(area === 'saude' || area === 'educacao' || !area) && aviso}
      {rp && <Data em={rp.coletado_em} fonte={rp.fonte} d={rp} />}
    </section>
  )
}

/** Convênios das secretarias e órgãos do Estado com a prefeitura (já vêm por área). Secretário vê só a área dele. */
function ConveniosEstado({ c, area }: { c: ConveniosAL; area: string | null }) {
  const itens = (c.itens ?? []).filter((i) => !area || i.area === area)
  const areas = Object.entries(c.por_area ?? {}).sort(([, a], [, b]) => b.total - a.total)
  return <>
    <p className="dp-sec">CONVÊNIOS DO ESTADO{c.periodo ? ` · ${c.periodo.replace('-', ' a ')}` : ''}</p>
    {c.erro && !c.itens && <p className="dica">Os convênios não vieram nesta coleta ({c.erro}). Tentamos de novo na próxima.</p>}
    {c.erro && c.itens && <p className="dica">Os convênios não vieram nesta coleta. Abaixo, a lista da coleta anterior. Tentamos de novo na próxima.</p>}
    {!area && areas.length > 0 && <Barras u="" max={areas[0][1].total || 1} linhas={areas.map(([k, a]) => ({ nome: `${a.nome} (${a.quantos})`, valor: a.total, aqui: k === 'saude' || k === 'educacao', texto: reais(a.total) }))} />}
    {(!c.erro || c.itens) && itens.length === 0 && <p className="dica">{area ? 'Nenhum convênio do Estado para a sua área no período.' : 'Nenhum convênio do Estado com a cidade no período.'}</p>}
    <VerTodos lista={itens} primeiros={15} nome="convênios">{(vis) => vis.map((i) => <div key={i.convenio + i.recebedor} className="dp-item"><span><b>{i.descricao || 'Convênio ' + i.convenio}</b><small>{i.concedente} → {i.recebedor} · nº {i.convenio}</small></span><span className="dp-v"><b>{reais(i.total)}</b></span></div>)}</VerTodos>
  </>
}

/** B1-06: Educação (INEP). IDEB da rede, matrículas, aprovação, reprovação, abandono e distorção; lista de escolas pelo código INEP. */
function PainelEducacao({ ed }: { ed: EducacaoInep | null | undefined }) {
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<'pior' | 'melhor' | 'nome'>('pior')
  if (ed === undefined) return null
  const c = ed?.cidade
  const notaEsc = (e: EscolaInep) => e.ideb?.iniciais ?? e.ideb?.finais ?? e.ideb?.medio ?? null
  const escolas = Object.values(ed?.escolas ?? {}).filter((e) => !busca || e.nome.toLowerCase().includes(busca.toLowerCase()) || e.codigo_inep.includes(busca))
    .sort((a, b) => ordem === 'nome' ? a.nome.localeCompare(b.nome, 'pt-BR') : ((ordem === 'pior' ? 1 : -1) * ((notaEsc(a) ?? 99) - (notaEsc(b) ?? 99))))
  const taxa = (v?: number | null) => (v == null ? '-' : `${pct(v)}%`)
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">EDUCAÇÃO · INEP{ed?.rede ? ` · REDE ${ed.rede.toUpperCase()}` : ''}</p>
      <div className="dp-tit"><b>IDEB, matrículas e rendimento</b><small>dados abertos do INEP (Censo Escolar e IDEB)</small></div>
      {!ed && <p className="dica">Os dados aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {c && <>
        <div className="dp-kpis">
          {(['iniciais', 'finais', 'medio'] as const).filter((k) => c.ideb?.[k] != null).map((k) => <div key={k}><b>{num1(c.ideb![k]!)}</b><small>IDEB {k === 'iniciais' ? 'anos iniciais' : k === 'finais' ? 'anos finais' : 'ensino médio'}</small></div>)}
          {c.matriculas != null && <div><b>{numBR(c.matriculas)}</b><small>matrículas</small></div>}
          {c.escolas != null && <div><b>{c.escolas}</b><small>escolas</small></div>}
        </div>
        {c.rendimento && <><p className="dp-sec">ENSINO FUNDAMENTAL{ed?.anos?.rendimento ? ` · ${ed.anos.rendimento}` : ''}</p>
          <Barras linhas={[
            ...(c.rendimento.aprovacao != null ? [{ nome: 'Aprovação', valor: c.rendimento.aprovacao, aqui: true }] : []),
            ...(c.rendimento.reprovacao != null ? [{ nome: 'Reprovação', valor: c.rendimento.reprovacao }] : []),
            ...(c.rendimento.abandono != null ? [{ nome: 'Abandono', valor: c.rendimento.abandono }] : []),
            ...(c.distorcao?.fundamental != null ? [{ nome: 'Distorção idade-série', valor: c.distorcao.fundamental }] : []),
          ]} /></>}
        {c.turma?.formacao_adequada && <><p className="dp-sec">PROFESSORES COM FORMAÇÃO ADEQUADA · {c.turma.formacao_adequada.ano}</p>
          <Barras linhas={ETAPAS_INEP.filter(([k]) => c.turma!.formacao_adequada!.rede[k] != null).map(([k, nome]) => ({ nome, valor: c.turma!.formacao_adequada!.rede[k]!, aqui: true, texto: `${pct(c.turma!.formacao_adequada!.rede[k]!)}%${c.turma!.formacao_adequada!.todas?.[k] != null ? ` (todas as redes: ${pct(c.turma!.formacao_adequada!.todas[k]!)}%)` : ''}` }))} />
          <p className="dica">Professor com licenciatura na mesma matéria que ensina.</p></>}
        {c.turma?.alunos_turma && <><p className="dp-sec">ALUNOS POR TURMA · {c.turma.alunos_turma.ano}</p>
          <Barras u="" max={40} linhas={ETAPAS_INEP.filter(([k]) => c.turma!.alunos_turma!.rede[k] != null).map(([k, nome]) => ({ nome, valor: c.turma!.alunos_turma!.rede[k]!, texto: `${num1(c.turma!.alunos_turma!.rede[k]!)}${c.turma!.alunos_turma!.todas?.[k] != null ? ` (todas as redes: ${num1(c.turma!.alunos_turma!.todas[k]!)})` : ''}` }))} /></>}
        {c.turma?.horas_aula && <><p className="dp-sec">HORAS DE AULA POR DIA · {c.turma.horas_aula.ano}</p>
          <Barras u="" max={10} linhas={ETAPAS_INEP.filter(([k]) => c.turma!.horas_aula!.rede[k] != null).map(([k, nome]) => ({ nome, valor: c.turma!.horas_aula!.rede[k]!, texto: `${num1(c.turma!.horas_aula!.rede[k]!)} h${c.turma!.horas_aula!.todas?.[k] != null ? ` (todas as redes: ${num1(c.turma!.horas_aula!.todas[k]!)} h)` : ''}` }))} />
          <p className="dica">Tempo integral é a partir de 7 horas por dia.</p></>}
        {c.modalidades && <><p className="dp-sec">EJA, EDUCAÇÃO ESPECIAL E TEMPO INTEGRAL{c.modalidades_ano ? ` · CENSO ESCOLAR ${c.modalidades_ano}` : ''}</p>
          <div className="dp-kpis">
            <div><b>{numBR(c.modalidades.integral)}</b><small>matrículas em tempo integral{c.matriculas ? ` (${pct((c.modalidades.integral / c.matriculas) * 100)}%)` : ''}</small></div>
            <div><b>{numBR(c.modalidades.especial)}</b><small>alunos da educação especial</small></div>
            <div><b>{numBR(c.modalidades.eja)}</b><small>matrículas na EJA (jovens e adultos)</small></div>
          </div></>}
        {ed?.censo?.frequencia?.local && (() => { const f = ed.censo!.frequencia!; const comp = (k: string) => [f.estado?.[k] != null ? `estado ${pct(f.estado[k])}%` : '', f.brasil?.[k] != null ? `Brasil ${pct(f.brasil[k])}%` : ''].filter(Boolean).join(' · '); return <>
          <p className="dp-sec">CRIANÇAS E JOVENS NA ESCOLA · CENSO {ed.censo!.ano}</p>
          <Barras linhas={[['de0a3', 'De 0 a 3 anos na creche'], ['de4a5', 'De 4 a 5 anos na pré-escola'], ['de6a14', 'De 6 a 14 anos na escola'], ['de15a17', 'De 15 a 17 anos na escola']].filter(([k]) => f.local[k] != null).map(([k, nome]) => ({ nome, valor: f.local[k], aqui: true, texto: `${pct(f.local[k])}% (fora: ${pct(100 - f.local[k])}%)${comp(k) ? ` · ${comp(k)}` : ''}` }))} />
          <p className="dica">De 4 a 17 anos a escola é obrigatória. Todas as redes, pela cidade onde a criança mora.</p></> })()}
        {ed?.censo?.alfabetizacao?.local && (() => { const a = ed.censo!.alfabetizacao!; const faixas = ['15 a 17', '18 e 19', '20 a 24', '25 a 34', '35 a 44', '45 a 54', '55 a 64', '65 ou mais'].filter((k) => a.local[k] != null); return <>
          <p className="dp-sec">QUEM SABE LER E ESCREVER, POR IDADE · CENSO {ed.censo!.ano}</p>
          {a.local.total != null && <p className="dica">{pct(a.local.total)}% das pessoas de 15 anos ou mais sabem ler e escrever{a.estado?.total != null ? ` (estado ${pct(a.estado.total)}%)` : ''}{a.brasil?.total != null ? ` (Brasil ${pct(a.brasil.total)}%)` : ''}.</p>}
          <Barras linhas={faixas.map((k) => ({ nome: `${k} anos`, valor: a.local[k], aqui: a.local[k] < 85, texto: `${pct(a.local[k])}%${a.brasil?.[k] != null ? ` · Brasil ${pct(a.brasil[k])}%` : ''}` }))} /></> })()}
        <p className="dp-sec">ESCOLAS ({escolas.length})</p>
        <input className="dp-busca" placeholder="Buscar escola ou código INEP" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <div className="dp-chips">
          <button className={ordem === 'pior' ? 'on' : ''} onClick={() => setOrdem('pior')}>Menor IDEB</button>
          <button className={ordem === 'melhor' ? 'on' : ''} onClick={() => setOrdem('melhor')}>Maior IDEB</button>
          <button className={ordem === 'nome' ? 'on' : ''} onClick={() => setOrdem('nome')}>Nome</button>
        </div>
        <VerTodos lista={escolas} primeiros={60} nome="escolas" art="a">{(vis) => vis.map((e) => (
          <div key={e.codigo_inep} className="dp-item"><span><b>{e.nome || 'Escola ' + e.codigo_inep}</b><small>INEP {e.codigo_inep}{e.matriculas != null ? ` · ${e.matriculas} matrículas` : ''}{e.rendimento?.aprovacao != null ? ` · aprovação ${taxa(e.rendimento.aprovacao)}` : ''}{e.rendimento?.abandono != null ? ` · abandono ${taxa(e.rendimento.abandono)}` : ''}</small></span>
            <span className="dp-v"><b>{notaEsc(e) != null ? num1(notaEsc(e)!) : '-'}</b><small>IDEB</small></span></div>
        ))}</VerTodos>
      </>}
      {ed && <Data em={ed.coletado_em} fonte={ed.fonte} d={ed} />}
    </section>
  )
}

/** B1-06 (Saúde): quadro DATASUS que agrupa os sistemas dos itens B1-08 a B1-18. Cada um entra quando o item for feito. */
const SISTEMAS_DATASUS = [
  ['CNES', 'unidades de saúde, leitos e equipamentos'], ['SINAN', 'notificações de doenças'], ['PNI', 'cobertura vacinal'],
  ['SIH', 'internações hospitalares'], ['SIA', 'produção ambulatorial'], ['SIM', 'mortalidade por causa'],
  ['SINASC', 'nascimentos'], ['SISCAN', 'rastreamento de câncer'], ['SISVAN', 'vigilância alimentar e nutricional'],
] as const
type UnidadeCnes = { cnes: string; nome: string; tipo: string; tipo_codigo: string; endereco?: string; bairro?: string; fone?: string; turno?: string; lat?: number; lng?: number }
type CnesDados = { valor: number; rede: string; total_local: number; por_tipo_rede?: Record<string, { tipo: string; quantidade: number }>; unidades?: Record<string, UnidadeCnes>; coletado_em?: number; fonte?: string; erro?: string }
type LeitosDados = { valor: number; periodo: string; aviso?: string; leitos: { existentes: number; sus: number; uti: number; uti_sus: number; uti_adulto: number; uti_pediatrica: number; uti_neonatal: number }; hospitais?: { cnes: string; nome: string; tipo: string; publico: boolean; existentes: number; sus: number; uti: number }[]; quantidade_hospitais?: number; coletado_em?: number; fonte?: string }
type Doenca = { cidades_acima?: { nome: string; valor: number; media: number | null }[]; quantas_acima?: number; nome: string; serie: boolean; link?: string; desatualizado?: boolean; acima?: boolean; media_ano_anterior?: number | null; total_ano?: number; notificacoes_ano?: number | null
  ultima?: { se: string; semana: number; ano: number; casos: number; estimado: number; nivel: number; valor: number }; semanas?: { se: string; casos: number; est: number; nivel: number }[] }
type SinanDados = { acima?: string[]; doencas?: Record<string, Doenca>; aviso?: string; coletado_em?: number; fonte?: string }
const NIVEL = ['', 'Verde', 'Amarelo', 'Laranja', 'Vermelho']
/** Dono 22/12: o número de cidades acima da média abre os nomes de todas, no mesmo lugar. */
function CidadesAcima({ lista, quantas }: { lista: { nome: string; valor: number }[]; quantas: number }) {
  const [ver, setVer] = useState(false)
  const nomes = (ver ? lista : lista.slice(0, 8)).map((c) => `${c.nome} (${numBR(c.valor)})`).join(', ')
  return <small className="dp-doenca-r">
    <button type="button" className="dp-num" aria-expanded={ver} onClick={() => setVer(!ver)}><b>{quantas} {quantas === 1 ? 'cidade acima' : 'cidades acima'} da própria média:</b></button> {nomes}
    {!ver && quantas > 8 && <> … <button type="button" className="dp-num" onClick={() => setVer(true)}>ver as {quantas}</button></>}
    {ver && lista.length < quantas && <> · a fonte só trouxe {lista.length} dos {quantas} nomes</>}
  </small>
}

function Doencas({ sn, estado }: { sn: SinanDados | null; estado?: boolean }) {
  const lista = Object.entries(sn?.doencas ?? {})
  const comSerie = lista.filter(([, d]) => d.serie && d.ultima)
  const semSerie = lista.filter(([, d]) => !d.serie)
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · SINAN · DOENÇAS DE NOTIFICAÇÃO</p>
      <div className="dp-tit"><b>Dengue, chikungunya e zika</b><small>{estado ? 'casos por semana no estado inteiro (soma das cidades), todo dia' : 'casos por semana, atualizados todo dia'}</small></div>
      {!sn && <p className="dica">Os casos aparecem aqui depois da primeira coleta automática (todo dia às 6h).</p>}
      {sn?.aviso && <p className="dp-aviso">{sn.aviso}</p>}
      {comSerie.map(([id, d]) => {
        const u = d.ultima!
        const sem = d.semanas ?? []
        const max = Math.max(1, ...sem.map((x) => Math.max(x.casos, x.est)))
        return (
          <div key={id} className={'dp-doenca' + (d.acima ? ' acima' : '')}>
            <div className="dp-doenca-t"><b>{d.nome}</b>{d.acima ? <em>acima da média</em> : <span>dentro da média</span>}</div>
            <div className="dp-doenca-n">
              <div><b>{numBR(u.valor)}</b><small>casos na semana {u.semana}{u.estimado > u.casos ? ' (estimado)' : ''}</small></div>
              <div><b>{numBR(d.media_ano_anterior)}</b><small>média por semana em {u.ano - 1}</small></div>
              <div><b>{numBR(d.total_ano ?? 0)}</b><small>casos em {u.ano}</small></div>
            </div>
            <div className="dp-semanas" aria-label={`Casos por semana de ${d.nome}`}>
              {sem.map((x) => <i key={x.se} title={`Semana ${Number(x.se.slice(4))}/${x.se.slice(0, 4)}: ${Math.max(x.casos, x.est)} casos`} className={x.se.startsWith(String(u.ano)) ? 'deste' : ''} style={{ height: `${Math.max(3, (Math.max(x.casos, x.est) / max) * 100)}%` }} />)}
              {d.media_ano_anterior != null && <b className="dp-media" style={{ bottom: `${Math.min(100, (d.media_ano_anterior / max) * 100)}%` }} />}
            </div>
            {d.cidades_acima && d.cidades_acima.length > 0 && <CidadesAcima lista={d.cidades_acima} quantas={d.quantas_acima ?? d.cidades_acima.length} />}
            <small className="dp-doenca-r">Últimas 52 semanas · linha = média de {u.ano - 1} · nível {NIVEL[u.nivel] || u.nivel} no InfoDengue{d.desatualizado ? ' · não atualizou hoje, mostrando o último número' : ''}</small>
          </div>
        )
      })}
      {semSerie.length > 0 && <>
        <p className="dp-sec">OUTRAS DOENÇAS</p>
        <p className="dica">O Ministério ainda não publica estas em arquivo aberto por cidade ou estado. Toque para abrir o painel oficial.</p>
        {semSerie.map(([id, d]) => (
          <a key={id} className="dp-item dp-link" href={d.link} target="_blank" rel="noreferrer"><span><b>{d.nome}</b><small>sem série no app · painel oficial</small></span><span className="dp-v"><Icone n="seta" t={16} /></span></a>
        ))}
      </>}
      {sn && <Data em={sn.coletado_em} fonte={sn.fonte} d={sn} />}
    </section>
  )
}
type PniDados = { base_alvo?: string; populacao_alvo?: Record<string, number>; meses_lidos?: number[]; valor: number; ano: number; ate_mes: number; meses_faltando?: number[]; aviso?: string; aviso_meses?: string; coletado_em?: number; fonte?: string
  vacinas?: { nome: string; total: number; doses?: { dose: string; n: number }[] }[]; cobertura?: Record<string, { nome: string; meta: number; doses: number; cobertura: number | null; abaixo: boolean }> }
const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
function Vacinacao({ pn: pnBruto, estado }: { pn: PniDados | null; estado?: boolean }) {
  // coleta que falhou antes da primeira leitura deixa só { erro, tentativa_em }: conta como "ainda sem dados" (erro toUpperCase 08/12)
  const pn = pnBruto && typeof pnBruto.valor === 'number' ? pnBruto : null
  const mesAte = pn ? MES_NOME[(Number(pn.ate_mes) || 0) - 1] : undefined
  const [verDoses, setVerDoses] = useState(false)
  const cob = Object.values(pn?.cobertura ?? {}).filter((c) => c.cobertura != null).sort((a, b) => (a.cobertura! - a.meta) - (b.cobertura! - b.meta))
  const semNumero = Object.values(pn?.cobertura ?? {}).filter((c) => c.cobertura == null)
  const abaixo = cob.filter((c) => c.abaixo).length
  const n = (v: number) => numBR(v)
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · PNI · VACINAÇÃO{pn && mesAte ? ` · ATÉ ${mesAte.toUpperCase()} DE ${pn.ano}` : pn?.ano ? ` · ${pn.ano}` : ''}</p>
      <div className="dp-tit"><b>Cobertura das vacinas das crianças</b><small>doses do ano comparadas com a meta do Ministério</small></div>
      {!pn && <p className="dica">A vacinação aparece aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {pn && <>
        {pn.aviso_meses && <p className="dp-aviso">{pn.aviso_meses}</p>}
        {pn.aviso && <p className="dp-aviso">{pn.aviso}</p>}
        <div className="dp-kpis">
          <div><b>{n(pn.valor)}</b><small>{mesAte ? `doses aplicadas de janeiro a ${mesAte} de ${pn.ano}` : 'doses aplicadas no ano'}</small></div>
          {cob.length > 0 && <div><b>{abaixo}</b><small>{abaixo === 1 ? 'vacina abaixo da meta' : 'vacinas abaixo da meta'}</small></div>}
        </div>
        {cob.map((c) => (
          <div key={c.nome} className={'dp-linha dp-vac' + (c.abaixo ? ' abaixo' : ' ok')}>
            <div className="dp-t"><span>{c.nome}</span><b>{pct(c.cobertura!)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, Math.min(100, c.cobertura!))}%` }} /><s style={{ left: `${c.meta}%` }} title={`Meta ${c.meta}%`} /></div>
            <small>{c.abaixo ? `abaixo da meta de ${c.meta}%` : `meta de ${c.meta}% alcançada`} · {n(c.doses)} doses</small>
          </div>
        ))}
        {semNumero.length > 0 && <p className="dica">Sem doses no arquivo do mês para: {semNumero.map((c) => c.nome).join(', ')}.</p>}
        <p className="dica">Cobertura estimada: doses da dose que completa o esquema, em crianças da idade certa, divididas {pn.base_alvo && pn.base_alvo.startsWith('nascidos') ? `pelos ${pn.base_alvo} ${estado ? 'do estado' : 'da cidade'}, como o Ministério faz` : `pelas crianças ${estado ? 'do estado' : 'da cidade'} no Censo 2022`} (proporcional aos meses do ano).</p>
        {/* dono 16/12: mostrar a conta inteira, com os números, e explicar quando passa de 100% */}
        {pn.populacao_alvo && pn.populacao_alvo['0'] > 0 && mesAte && <p className="dica">A conta de {pn.ano}: {n(pn.populacao_alvo['0'])} {pn.base_alvo && pn.base_alvo.startsWith('nascidos') ? `nascidos vivos em um ano (${pn.base_alvo.replace(/^nascidos vivos /, '')})` : 'crianças com menos de 1 ano (Censo 2022)'} × {pn.ate_mes} {pn.ate_mes === 1 ? 'mês' : 'meses'} (janeiro a {mesAte}) ÷ 12 = {n(Math.round(pn.populacao_alvo['0'] * pn.ate_mes / 12))} crianças esperadas nesse período. Cobertura = doses ÷ crianças esperadas.</p>}
        {cob.some((c) => c.cobertura! > 100) && <p className="dica">Acima de 100% quer dizer que foram aplicadas mais doses do que o número de crianças esperado no período: vacinas em atraso de crianças de meses anteriores ou crianças de fora vacinadas aqui com endereço da cidade.</p>}
        <button className="dp-mais" onClick={() => setVerDoses(!verDoses)}>{verDoses ? 'Esconder doses por vacina' : `Ver doses de todas as ${pn.vacinas?.length ?? 0} vacinas`}</button>
        {verDoses && (pn.vacinas ?? []).map((v) => (
          <div key={v.nome} className="dp-item"><span><b>{v.nome}</b><small>{(v.doses ?? []).slice(0, 4).map((d) => `${d.dose}: ${n(d.n)}`).join(' · ')}</small></span><span className="dp-v"><b>{n(v.total)}</b><small>doses</small></span></div>
        ))}
        <Data em={pn.coletado_em} fonte={pn.fonte} d={pn} />
      </>}
    </section>
  )
}
function PainelDatasus({ cn, lt, sn, pn, sh, sa, so, nv, sc2, sv, estado, only }: { cn: CnesDados | null | undefined; lt: LeitosDados | null | undefined; sn: SinanDados | null | undefined; pn: PniDados | null | undefined; sh?: SihDados | null; sa?: SiaDados | null; so?: SimDados | null; nv?: SinascDados | null; sc2?: SiscanDados | null; sv?: SisvanDados | null; estado?: boolean; /** tela cheia de uma informação só (modelo A, pedido do dono 08/12) */ only?: string }) {
  const m = (k: string) => !only || only === k
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState('')
  const [verHosp, setVerHosp] = useState(false)
  if (cn === undefined || lt === undefined || sn === undefined || pn === undefined) return null
  const tipos = Object.entries(cn?.por_tipo_rede ?? {}).sort((a, b) => b[1].quantidade - a[1].quantidade)
  const b = busca.toLowerCase()
  const unidades = Object.values(cn?.unidades ?? {}).filter((u) => (!tipo || u.tipo_codigo === tipo) && (!b || `${u.nome} ${u.bairro ?? ''} ${u.cnes}`.toLowerCase().includes(b)))
    .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'))
  const n = (v: number) => numBR(v)
  return (
    <>
      {m('sinan') && <Doencas sn={sn} estado={estado} />}
      {m('sih') && sh !== undefined && <Internacoes sh={sh} estado={estado} />}
      {m('sia') && sa !== undefined && <Ambulatorial sa={sa} estado={estado} />}
      {m('sim') && so !== undefined && <Mortalidade so={so} estado={estado} />}
      {m('sinasc') && nv !== undefined && <Nascimentos nv={nv} estado={estado} />}
      {m('siscan') && sc2 !== undefined && <Rastreamento sc={sc2} estado={estado} />}
      {m('sisvan') && sv !== undefined && <Nutricional sv={sv} estado={estado} />}
      {m('pni') && <Vacinacao pn={pn} estado={estado} />}
      {m('cnes') && <>
      <section className="bloco dp-card dp-pagina">
        <p className="dp-sec">SAÚDE · CNES{cn?.rede ? ` · REDE ${cn.rede.toUpperCase()}` : ''}</p>
        <div className="dp-tit"><b>Unidades de saúde</b><small>cadastro oficial do Ministério da Saúde</small></div>
        {!cn && <p className="dica">As unidades aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
        {cn && <>
          <div className="dp-kpis">
            <div><b>{n(cn.valor)}</b><small>unidades da rede</small></div>
            <div><b>{n(cn.total_local)}</b><small>{cn.rede === 'estadual' ? 'no estado' : 'na cidade'}, com as particulares</small></div>
          </div>
          <div className="dp-chips">
            <button className={!tipo ? 'on' : ''} onClick={() => setTipo('')}>Todas</button>
            {tipos.slice(0, 4).map(([k, t]) => <button key={k} className={tipo === k ? 'on' : ''} onClick={() => setTipo(k)}>{t.tipo} ({t.quantidade})</button>)}
          </div>
          <input className="dp-busca" placeholder="Buscar unidade, bairro ou código CNES" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <VerTodos lista={unidades} primeiros={60} nome="unidades" art="a">{(vis) => vis.map((u) => (
            <div key={u.cnes} className="dp-item"><span><b>{u.nome}</b><small>{u.tipo} · CNES {u.cnes}{u.bairro ? ` · ${u.bairro}` : ''}</small>{u.endereco && <small>{u.endereco}</small>}</span></div>
          ))}</VerTodos>
          <Data em={cn.coletado_em} fonte={cn.fonte} d={cn} />
        </>}
      </section>
      </>}
      {m('leitos') && <section className="bloco dp-card dp-pagina">
        <p className="dp-sec">SAÚDE · LEITOS{lt?.periodo ? ` · ${lt.periodo.toUpperCase()}` : ''}</p>
        <div className="dp-tit"><b>{cn?.rede === 'estadual' ? 'Leitos do estado' : 'Leitos da cidade'}</b><small>todos os hospitais, públicos e particulares</small></div>
        {!lt && <p className="dica">Os leitos aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
        {lt && <>
          {lt.aviso && <p className="dp-aviso">{lt.aviso}</p>}
          <div className="dp-kpis">
            <div><b>{n(lt.leitos.existentes)}</b><small>leitos</small></div>
            <div><b>{n(lt.leitos.sus)}</b><small>para o SUS</small></div>
            <div><b>{n(lt.leitos.uti)}</b><small>de UTI ({n(lt.leitos.uti_sus)} SUS)</small></div>
          </div>
          <p className="dp-sec">LEITOS DE UTI</p>
          <Barras max={Math.max(1, lt.leitos.uti_adulto, lt.leitos.uti_pediatrica, lt.leitos.uti_neonatal)} linhas={[
            { nome: 'UTI adulto', valor: lt.leitos.uti_adulto, aqui: true, texto: n(lt.leitos.uti_adulto) },
            { nome: 'UTI pediátrica', valor: lt.leitos.uti_pediatrica, texto: n(lt.leitos.uti_pediatrica) },
            { nome: 'UTI neonatal', valor: lt.leitos.uti_neonatal, texto: n(lt.leitos.uti_neonatal) },
          ]} />
          <button className="dp-mais" onClick={() => setVerHosp(!verHosp)}>{verHosp ? 'Esconder hospitais' : `Ver os ${lt.quantidade_hospitais ?? lt.hospitais?.length ?? 0} hospitais`}</button>
          {verHosp && (lt.hospitais ?? []).map((h) => (
            <div key={h.cnes} className="dp-item"><span><b>{h.nome}</b><small>{h.publico ? 'Público' : 'Particular'} · {h.sus} SUS · {h.uti} UTI</small></span><span className="dp-v"><b>{n(h.existentes)}</b><small>leitos</small></span></div>
          ))}
          <Data em={lt.coletado_em} fonte={lt.fonte} d={lt} />
        </>}
      </section>}
      {!only && <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Outros sistemas do DATASUS</b><small>cada um entra aqui quando ficar pronto</small></div>
        {SISTEMAS_DATASUS.filter(([nome]) => !['CNES', 'SINAN', 'PNI'].includes(nome)).map(([nome, o]) => (
          <div key={nome} className="dp-item"><span><b>{nome}</b><small>{o}</small></span><span className="dp-v"><small>em breve</small></span></div>
        ))}
      </section>}
    </>
  )
}


/* ------------------------------------------------------------------ B1-12 Assistência Social (CadÚnico e Bolsa Família) */
type MesCad = { mes: string; familias: number; pessoas: number; pobreza: number; extrema_pobreza: number; bolsa_familias: number; bolsa_valor: number; mes_rotulo?: string; cad_mes_rotulo?: string; medida?: 'familias' | 'pessoas' }
type Suas = { rede?: Record<string, number>; equipe?: Record<string, number>; rede_mes?: string; bpc?: { idosos?: number; idosos_valor?: number; pcd?: number; pcd_valor?: number; judicial?: number }; bpc_mes?: string
  saldo?: Record<string, number>; saldo_mes?: string; repasses?: Record<string, number> & { de?: string; ate?: string }; igd?: { valor: number; mes?: string; piores?: { nome: string; valor: number }[] }; atualizacao_cadastral?: number; cidades?: number }
const NOMES_SUAS: Record<string, string> = { cras: 'CRAS', creas: 'CREAS', centro_pop: 'Centro POP (população de rua)', acolhimento: 'Unidades de acolhimento', convivencia: 'Centros de convivência', centro_dia: 'Centros-dia',
  secretaria: 'Secretaria (gestão)', psb: 'Proteção básica (CRAS e PAIF)', pse: 'Proteção especial (CREAS e acolhimento)', pcf: 'Criança Feliz', gestao_pbf: 'Gestão do Bolsa Família e do CadÚnico',
  gestao_suas: 'Gestão do SUAS', programas: 'Programas', outros: 'Outros' }
const mesBR = (m?: string) => (m && /^\d{6}$/.test(m) ? `${m.slice(4)}/${m.slice(0, 4)}` : '')
type FaixaDef = { pessoas?: number; com_deficiencia?: number; pct?: number }
type CensoAssist = { ano: number; deficiencia?: Partial<Record<'local' | 'estado' | 'brasil', Partial<Record<'total' | 'de2a14' | 'de15a59' | 'de60mais', FaixaDef>>>> }
type CadUnico = { censo?: CensoAssist; suas?: Suas; ultimo?: MesCad; anterior?: (MesCad & { cad_mes_rotulo?: string }) | null; variacao_extrema?: number | null; serie?: MesCad[]; aviso?: string; coletado_em?: number; fonte?: string }
function PainelAssistencia({ cu, estado }: { cu: CadUnico | null | undefined; estado?: boolean }) {
  const [ver, setVer] = useState<'extrema_pobreza' | 'familias' | 'bolsa_familias'>('extrema_pobreza')
  if (cu === undefined) return null
  const n = (v: number) => numBR(v || 0)
  const u = cu?.ultimo
  // famílias (formato antigo) e pessoas (dez/2026) não se misturam no gráfico
  const serie = (cu?.serie ?? []).filter((m) => (m[ver] || 0) > 0 && (ver === 'bolsa_familias' || (m.medida || 'familias') === (u?.medida || 'familias')))
  const max = Math.max(1, ...serie.map((m) => m[ver]))
  const v = cu?.variacao_extrema
  const rot: Record<typeof ver, string> = { extrema_pobreza: 'Extrema pobreza', familias: 'CadÚnico', bolsa_familias: 'Bolsa Família' }
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">ASSISTÊNCIA SOCIAL · CADÚNICO{u?.mes_rotulo ? ` · ${u.mes_rotulo.toUpperCase()}` : ''}</p>
      <div className="dp-tit"><b>{estado ? 'Famílias do estado no CadÚnico' : 'Famílias da cidade no CadÚnico'}</b><small>{estado ? 'soma de todas as cidades do estado, uma vez por semana' : 'Cadastro Único e Bolsa Família, uma vez por semana'}</small></div>
      {!cu && <p className="dica">Os números aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {cu?.aviso && <p className="dp-aviso">{cu.aviso}</p>}
      {u && <>
        {u.familias > 0 && <>
          {/* 16/12: desde dez/2026 o MDS publica PESSOAS em pobreza e extrema pobreza (perfil do Bolsa Família), não mais famílias */}
          {u.medida === 'pessoas' ? <>
          <div className="dp-kpis">
            <div><b>{n(u.familias)}</b><small>famílias cadastradas em pobreza</small></div>
            <div><b>{n(u.pobreza)}</b><small>pessoas em pobreza</small></div>
            <div><b>{n(u.extrema_pobreza)}</b><small>pessoas em extrema pobreza</small></div>
          </div>
          {v != null && <p className={'dp-var' + (v > 0 ? ' ruim' : v < 0 ? ' bom' : '')}>Pessoas em extrema pobreza {v > 0 ? 'subiu' : v < 0 ? 'caiu' : 'ficou igual'}{v ? ` ${pct(Math.abs(v))}%` : ''} em relação a {cu?.anterior?.cad_mes_rotulo || cu?.anterior?.mes_rotulo}</p>}
          <p className="dp-sec">PESSOAS EM POBREZA NO CADÚNICO</p>
          <Barras max={u.pessoas || u.pobreza + u.extrema_pobreza} linhas={[
            { nome: 'Extrema pobreza', valor: u.extrema_pobreza, aqui: true, texto: `${n(u.extrema_pobreza)} · ${pct((u.extrema_pobreza / (u.pessoas || 1)) * 100)}%` },
            { nome: 'Pobreza', valor: u.pobreza, texto: `${n(u.pobreza)} · ${pct((u.pobreza / (u.pessoas || 1)) * 100)}%` },
          ]} />
          <p className="dica">O MDS conta pessoas com renda por pessoa de até R$ 218 por mês (perfil do Bolsa Família). O total de famílias de todas as rendas deixou de ser publicado.</p>
          </> : <>
          <div className="dp-kpis">
            <div><b>{n(u.familias)}</b><small>famílias no CadÚnico</small></div>
            <div><b>{n(u.pobreza)}</b><small>em pobreza</small></div>
            <div><b>{n(u.extrema_pobreza)}</b><small>em extrema pobreza</small></div>
          </div>
          {v != null && <p className={'dp-var' + (v > 0 ? ' ruim' : v < 0 ? ' bom' : '')}>Extrema pobreza {v > 0 ? 'subiu' : v < 0 ? 'caiu' : 'ficou igual'}{v ? ` ${pct(Math.abs(v))}%` : ''} em relação a {cu?.anterior?.cad_mes_rotulo || cu?.anterior?.mes_rotulo}</p>}
          <p className="dp-sec">SITUAÇÃO DAS FAMÍLIAS CADASTRADAS</p>
          <Barras max={u.familias} linhas={[
            { nome: 'Extrema pobreza', valor: u.extrema_pobreza, aqui: true, texto: `${n(u.extrema_pobreza)} · ${pct((u.extrema_pobreza / u.familias) * 100)}%` },
            { nome: 'Pobreza', valor: u.pobreza, texto: `${n(u.pobreza)} · ${pct((u.pobreza / u.familias) * 100)}%` },
            { nome: 'Recebem Bolsa Família', valor: u.bolsa_familias, texto: `${n(u.bolsa_familias)} · ${pct((u.bolsa_familias / u.familias) * 100)}%` },
          ]} />
          </>}
          {u.cad_mes_rotulo && <p className="dica">Números do CadÚnico de {u.cad_mes_rotulo} (último que o MDS publicou).</p>}
        </>}
        <p className="dp-sec">BOLSA FAMÍLIA</p>
        <div className="dp-kpis">
          <div><b>{n(u.bolsa_familias)}</b><small>famílias recebendo</small></div>
          <div><b>{reais(u.bolsa_valor)}</b><small>pagos em {u.mes_rotulo}</small></div>
        </div>
        {serie.length > 1 && <>
          <p className="dp-sec">MÊS A MÊS</p>
          <div className="dp-chips">
            {(['extrema_pobreza', 'familias', 'bolsa_familias'] as const).map((k) => <button key={k} className={ver === k ? 'on' : ''} onClick={() => setVer(k)}>{rot[k]}</button>)}
          </div>
          <div className="dp-semanas dp-meses" aria-label={`${rot[ver]} mês a mês`}>
            {serie.map((m, i) => <i key={m.mes} title={`${m.mes.slice(4)}/${m.mes.slice(0, 4)}: ${n(m[ver])}`} className={i === serie.length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, (m[ver] / max) * 100)}%` }} />)}
          </div>
          <small className="dp-doenca-r">{serie[0].mes.slice(4)}/{serie[0].mes.slice(0, 4)} a {serie[serie.length - 1].mes.slice(4)}/{serie[serie.length - 1].mes.slice(0, 4)} · {n(serie[serie.length - 1][ver])} no último mês</small>
        </>}
        {cu?.censo?.deficiencia?.local && (() => { const d = cu.censo!.deficiencia!; const l = d.local!; const comp = d.estado ?? d.brasil; return <>
          <p className="dp-sec">IDOSOS E PESSOAS COM DEFICIÊNCIA · CENSO {cu.censo!.ano}</p>
          <div className="dp-kpis">
            {l.de60mais?.pessoas != null && <div><b>{numBR(l.de60mais.pessoas)}</b><small>pessoas com 60 anos ou mais{l.total?.pessoas ? ` (${pct((l.de60mais.pessoas / l.total.pessoas) * 100)}%)` : ''}</small></div>}
            {l.total?.com_deficiencia != null && <div><b>{numBR(l.total.com_deficiencia)}</b><small>pessoas com deficiência ({pct(l.total.pct ?? 0)}%{comp?.total?.pct != null ? `; ${d.estado ? 'estado' : 'Brasil'} ${pct(comp.total.pct)}%` : ''})</small></div>}
          </div>
          <Barras linhas={([['de2a14', 'Crianças (2 a 14 anos)'], ['de15a59', 'Adultos (15 a 59 anos)'], ['de60mais', 'Idosos (60 anos ou mais)']] as const).filter(([k]) => l[k]?.pct != null).map(([k, nome]) => ({ nome: `${nome} com deficiência`, valor: l[k]!.pct!, aqui: k === 'de60mais', texto: `${pct(l[k]!.pct!)}% · ${numBR(l[k]!.com_deficiencia ?? 0)} pessoas` }))} /></> })()}
        {cu?.suas && <RedeSuas s={cu.suas} estado={estado} />}
        <Data em={cu?.coletado_em} fonte={cu?.fonte} d={cu} />
      </>}
    </section>
  )
}
/** Mapa da gestão (19/12): rede e equipe do SUAS, BPC, IGD-M, atualização do cadastro, repasses do FNAS e saldo parado (MI Social). */
function RedeSuas({ s, estado }: { s: Suas; estado?: boolean }) {
  const n = (v?: number) => numBR(v || 0)
  const rede = Object.entries(s.rede ?? {})
  const rep = Object.entries(s.repasses ?? {}).filter(([k]) => !['total', 'de', 'ate'].includes(k)).sort((a, b) => Number(b[1]) - Number(a[1]))
  const saldo = Object.entries(s.saldo ?? {}).filter(([k, v]) => k !== 'total' && Number(v) > 0).sort((a, b) => b[1] - a[1])
  return <>
    {rede.length > 0 && <><p className="dp-sec">REDE DO SUAS E EQUIPES{s.rede_mes ? ` · ${mesBR(s.rede_mes)}` : ''}</p>
      {rede.map(([k, v]) => <div key={k} className="dp-item"><span><b>{NOMES_SUAS[k] ?? k}</b>{s.equipe?.[k] != null && <small> · {n(s.equipe[k])} profissionais</small>}</span><span className="dp-v"><b>{n(v)}</b></span></div>)}
      {s.equipe?.secretaria != null && <p className="dica">Mais {n(s.equipe.secretaria)} profissionais na gestão da secretaria. Fonte: CadSUAS.</p>}</>}
    {(s.igd || s.atualizacao_cadastral != null) && <><p className="dp-sec">GESTÃO QUE MEXE NO DINHEIRO{s.igd?.mes ? ` · ${mesBR(s.igd.mes)}` : ''}</p>
      <div className="dp-kpis">
        {s.igd && <div className={s.igd.valor < 0.55 ? 'ruim' : undefined}><b>{s.igd.valor.toFixed(2).replace('.', ',')}</b><small>IGD-M{estado ? ' (média das cidades)' : ''}: quanto maior, mais o MDS repassa para a gestão (vai de 0 a 1)</small></div>}
        {s.atualizacao_cadastral != null && <div><b>{pct(s.atualizacao_cadastral)}%</b><small>dos cadastros do CadÚnico atualizados</small></div>}
      </div>
      {s.igd?.piores?.length ? <p className="dica">Menor IGD-M: {s.igd.piores.map((x) => `${x.nome.charAt(0) + x.nome.slice(1).toLowerCase()} ${x.valor.toFixed(2).replace('.', ',')}`).join(' · ')}.</p> : null}</>}
    {s.bpc && <><p className="dp-sec">BPC (BENEFÍCIO DE PRESTAÇÃO CONTINUADA){s.bpc_mes ? ` · ${mesBR(s.bpc_mes)}` : ''}</p>
      <div className="dp-kpis">
        {s.bpc.idosos != null && <div><b>{n(s.bpc.idosos)}</b><small>idosos recebendo{s.bpc.idosos_valor ? ` (${reais(s.bpc.idosos_valor)} no mês)` : ''}</small></div>}
        {s.bpc.pcd != null && <div><b>{n(s.bpc.pcd)}</b><small>pessoas com deficiência recebendo{s.bpc.pcd_valor ? ` (${reais(s.bpc.pcd_valor)} no mês)` : ''}</small></div>}
        {s.bpc.judicial != null && <div><b>{n(s.bpc.judicial)}</b><small>benefícios conseguidos na Justiça</small></div>}
      </div></>}
    {rep.length > 0 && <><p className="dp-sec">DINHEIRO DO FUNDO NACIONAL DE ASSISTÊNCIA SOCIAL{s.repasses?.de ? ` · ${mesBR(String(s.repasses.de))} A ${mesBR(String(s.repasses.ate))}` : ''}</p>
      <Barras u="" max={Math.max(1, ...rep.map(([, v]) => Number(v)))} linhas={rep.map(([k, v]) => ({ nome: NOMES_SUAS[k] ?? k, valor: Number(v), texto: reais(Number(v)) }))} />
      {s.repasses?.total != null && <p className="dica">Total: {reais(Number(s.repasses.total))}.</p>}</>}
    {s.saldo?.total != null && s.saldo.total > 0 && <><p className="dp-sec">DINHEIRO PARADO NA CONTA DO FUNDO{s.saldo_mes ? ` · ${mesBR(s.saldo_mes)}` : ''}</p>
      <div className="dp-kpis"><div className="ruim"><b>{reais(s.saldo.total)}</b><small>de saldo sem gastar{estado ? ' (soma das cidades)' : ''}</small></div></div>
      {saldo.length > 0 && <Barras u="" max={Math.max(1, ...saldo.map(([, v]) => v))} linhas={saldo.map(([k, v]) => ({ nome: NOMES_SUAS[k] ?? k, valor: v, texto: reais(v) }))} />}
      <p className="dica">Saldo alto parado pode fazer o MDS reduzir os próximos repasses.</p></>}
  </>
}

/* ------------------------------------------------------------------ B1-13 Internações (SIH, robô do TABNET) */
type MesSih = { mes: string; internacoes: number | null; valor_total: number | null; valor_medio: number | null; media_dias: number | null; obitos: number | null; taxa_mortalidade: number | null; mes_rotulo?: string }
type CausaSih = { nome: string; ultimo: number; media: number | null; acima?: boolean }
type SihDados = { ultimo?: MesSih; mesmo_mes_ano_passado?: MesSih | null; media_taxa_mortalidade?: number | null; mortalidade_acima?: boolean; serie?: MesSih[]; causas?: CausaSih[]; causas_acima?: string[]; aviso?: string; coletado_em?: number; fonte?: string }
function Internacoes({ sh, estado }: { sh: SihDados | null; estado?: boolean }) {
  const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
  const u = sh?.ultimo
  const ap = sh?.mesmo_mes_ano_passado
  const dif = u?.internacoes && ap?.internacoes ? ((u.internacoes - ap.internacoes) / ap.internacoes) * 100 : null
  const serie = (sh?.serie ?? []).slice(-12)
  const max = Math.max(1, ...serie.map((m) => m.internacoes ?? 0))
  const causas = sh?.causas ?? []
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · SIH · INTERNAÇÕES{u?.mes_rotulo ? ` · ${u.mes_rotulo.toUpperCase()}` : ''}</p>
      <div className="dp-tit"><b>{estado ? 'Internações no estado' : 'Internações na cidade'}</b><small>hospitais do SUS, pelo local da internação, uma vez por semana</small></div>
      {!sh && <p className="dica">As internações aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {sh?.aviso && <p className="dp-aviso">{sh.aviso}</p>}
      {u && <>
        <div className="dp-kpis">
          <div><b>{n(u.internacoes)}</b><small>internações no mês</small></div>
          <div><b>{reais(u.valor_total ?? 0)}</b><small>pagos pelo SUS</small></div>
          <div><b>{u.media_dias != null ? num1(u.media_dias) : '-'}</b><small>dias internado, em média</small></div>
        </div>
        <div className="dp-kpis">
          <div><b>{reais(u.valor_medio ?? 0)}</b><small>por internação</small></div>
          <div className={sh?.mortalidade_acima ? 'ruim' : ''}><b>{u.taxa_mortalidade != null ? pct(u.taxa_mortalidade) + '%' : '-'}</b><small>mortalidade ({n(u.obitos)} óbitos)</small></div>
        </div>
        {dif != null && <p className={'dp-var' + (dif > 10 ? ' ruim' : '')}>{dif >= 0 ? `${pct(dif)}% a mais` : `${pct(-dif)}% a menos`} que em {ap?.mes_rotulo} ({n(ap?.internacoes)})</p>}
        {sh?.mortalidade_acima && <p className="dp-var ruim">Mortalidade acima da média dos 12 meses anteriores ({pct(sh.media_taxa_mortalidade ?? 0)}%)</p>}
        {causas.length > 0 && <>
          <p className="dp-sec">O QUE MAIS INTERNA</p>
          <VerTodos lista={causas} primeiros={5} nome="causas" art="a">{(vis) => vis.map((c) => (
            <div key={c.nome} className={'dp-vac' + (c.acima ? ' abaixo' : '')}>
              <div className="dp-t"><span>{c.nome}</span><b>{n(c.ultimo)}</b></div>
              <div className="dp-trilho"><i style={{ width: `${Math.max(3, (c.ultimo / Math.max(1, causas[0].ultimo)) * 100)}%` }} />{c.media != null && <s style={{ left: `${Math.min(100, (c.media / Math.max(1, causas[0].ultimo)) * 100)}%` }} />}</div>
              {c.acima && <small className="dp-doenca-r">acima da média de {n(c.media)} por mês</small>}
            </div>
          ))}</VerTodos>
          <small className="dp-doenca-r">Traço = média dos 12 meses anteriores.</small>
        </>}
        {serie.length > 1 && <>
          <p className="dp-sec">INTERNAÇÕES MÊS A MÊS</p>
          <div className="dp-semanas dp-meses" aria-label="Internações mês a mês">
            {serie.map((m, i) => <i key={m.mes} title={`${m.mes.slice(5)}/${m.mes.slice(0, 4)}: ${n(m.internacoes)}`} className={i === serie.length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, ((m.internacoes ?? 0) / max) * 100)}%` }} />)}
          </div>
          <small className="dp-doenca-r">{serie[0].mes.slice(5)}/{serie[0].mes.slice(0, 4)} a {serie[serie.length - 1].mes.slice(5)}/{serie[serie.length - 1].mes.slice(0, 4)}</small>
        </>}
        <Data em={sh?.coletado_em} fonte={sh?.fonte} d={sh} />
      </>}
    </section>
  )
}

/* ------------------------------------------------------------------ B1-14 Produção ambulatorial (SIA, robô do TABNET) */
type GrupoSia = { codigo: string; id: string | null; nome: string; ultimo: number; ano_passado: number | null; media: number | null; fora: 'acima' | 'abaixo' | null; valor: number | null; serie?: { mes: string; n: number }[] }
type SiaDados = { mes?: string; mes_rotulo?: string; ano_passado_rotulo?: string; principais?: GrupoSia[]; grupos?: GrupoSia[]; total_valor?: number | null; fora_da_media?: string[]; aviso?: string; coletado_em?: number; fonte?: string }
function Ambulatorial({ sa, estado }: { sa: SiaDados | null; estado?: boolean }) {
  const [ver, setVer] = useState(false)
  const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
  const comp = (g: GrupoSia) => (g.ano_passado ? ((g.ultimo - g.ano_passado) / g.ano_passado) * 100 : null)
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · SIA · AMBULATÓRIO{sa?.mes_rotulo ? ` · ${sa.mes_rotulo.toUpperCase()}` : ''}</p>
      <div className="dp-tit"><b>{estado ? 'Consultas, exames e remédios no estado' : 'Consultas, exames e remédios na cidade'}</b><small>produção ambulatorial do SUS, uma vez por semana</small></div>
      {!sa && <p className="dica">Os números aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {sa?.aviso && <p className="dp-aviso">{sa.aviso}</p>}
      {sa?.principais && <>
        {sa.principais.map((g) => {
          const d = comp(g)
          const max = Math.max(1, ...(g.serie ?? []).map((x) => x.n))
          return (
            <div key={g.codigo} className={'dp-doenca' + (g.fora ? ' acima' : '')}>
              <div className="dp-doenca-t"><b>{g.nome}</b>{g.fora ? <em>{g.fora} da média</em> : <span>dentro da média</span>}</div>
              <div className="dp-doenca-n">
                <div><b>{n(g.ultimo)}</b><small>no mês</small></div>
                <div><b>{d == null ? '-' : `${d >= 0 ? '+' : ''}${pct(d)}%`}</b><small>que em {sa.ano_passado_rotulo}</small></div>
                <div><b>{g.valor != null ? reais(g.valor) : '-'}</b><small>valor aprovado</small></div>
              </div>
              <div className="dp-semanas dp-meses" aria-label={`${g.nome} mês a mês`}>
                {(g.serie ?? []).map((x, i) => <i key={x.mes} title={`${x.mes.slice(5)}/${x.mes.slice(0, 4)}: ${n(x.n)}`} className={i === (g.serie ?? []).length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, (x.n / max) * 100)}%` }} />)}
                {g.media != null && <b className="dp-media" style={{ bottom: `${Math.min(100, (g.media / max) * 100)}%` }} />}
              </div>
              <small className="dp-doenca-r">13 meses · linha = média de {n(g.media)} por mês nos 12 meses anteriores</small>
            </div>
          )
        })}
        <button className="dp-mais" onClick={() => setVer(!ver)}>{ver ? 'Esconder os outros grupos' : 'Ver todos os grupos de procedimento'}</button>
        {ver && (sa.grupos ?? []).filter((g) => !g.id).map((g) => (
          <div key={g.codigo} className="dp-item"><span><b>{g.nome}</b><small>{g.ano_passado ? `${n(g.ano_passado)} em ${sa.ano_passado_rotulo}` : ''}</small></span><span className="dp-v"><b>{n(g.ultimo)}</b><small>no mês</small></span></div>
        ))}
        <Data em={sa.coletado_em} fonte={sa.fonte} d={sa} />
      </>}
    </section>
  )
}

/* ------------------------------------------------------------------ B1-15 Mortalidade (SIM, robô do TABNET) */
type CausaSim = { nome: string; ultimo: number; ano_anterior: number | null; media: number | null; acima?: boolean }
type SimDados = { ano?: number; total?: number; total_ano_anterior?: number | null; causas?: CausaSim[]; causas_acima?: string[]; meses?: { mes: string; n: number }[]; totais?: { ano: number; n: number }[]; aviso?: string; coletado_em?: number; fonte?: string }
function Mortalidade({ so, estado }: { so: SimDados | null; estado?: boolean }) {
  const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
  const d = so?.total && so.total_ano_anterior ? ((so.total - so.total_ano_anterior) / so.total_ano_anterior) * 100 : null
  const causas = so?.causas ?? []
  const max = Math.max(1, ...causas.map((c) => c.ultimo))
  const anos = so?.totais ?? []
  const maxAno = Math.max(1, ...anos.map((a) => a.n))
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · SIM · MORTALIDADE{so?.ano ? ` · ${so.ano}` : ''}</p>
      <div className="dp-tit"><b>{estado ? 'Óbitos de moradores do estado' : 'Óbitos de moradores da cidade'}</b><small>por causa, pelo local onde a pessoa morava, uma vez por semana</small></div>
      {!so && <p className="dica">Os óbitos aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {so?.aviso && <p className="dp-aviso">{so.aviso}</p>}
      {so?.ano && <>
        <div className="dp-kpis">
          <div><b>{n(so.total)}</b><small>óbitos em {so.ano}</small></div>
          <div><b>{d == null ? '-' : `${d >= 0 ? '+' : ''}${pct(d)}%`}</b><small>que em {so.ano - 1} ({n(so.total_ano_anterior)})</small></div>
        </div>
        {causas.length > 0 && <>
          <p className="dp-sec">PRINCIPAIS CAUSAS</p>
          <VerTodos lista={causas} primeiros={6} nome="causas" art="a">{(vis) => vis.map((c) => {
            const v = c.ano_anterior ? ((c.ultimo - c.ano_anterior) / c.ano_anterior) * 100 : null
            return (
              <div key={c.nome} className={'dp-vac' + (c.acima ? ' abaixo' : '')}>
                <div className="dp-t"><span>{c.nome}</span><b>{n(c.ultimo)}</b></div>
                <div className="dp-trilho"><i style={{ width: `${Math.max(3, (c.ultimo / max) * 100)}%` }} />{c.media != null && <s style={{ left: `${Math.min(100, (c.media / max) * 100)}%` }} />}</div>
                <small className="dp-doenca-r">{v == null ? '' : `${v >= 0 ? '+' : ''}${pct(v)}% que em ${so.ano! - 1}`}{c.acima ? ` · acima da média de ${n(c.media)} por ano` : ''}</small>
              </div>
            )
          })}</VerTodos>
          <small className="dp-doenca-r">Traço = média dos anos anteriores.</small>
        </>}
        {anos.length > 1 && <>
          <p className="dp-sec">ÓBITOS POR ANO</p>
          <div className="dp-semanas dp-meses dp-anos" aria-label="Óbitos por ano">
            {anos.map((a, i) => <i key={a.ano} title={`${a.ano}: ${n(a.n)}`} className={i === anos.length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, (a.n / maxAno) * 100)}%` }} />)}
          </div>
          <div className="dp-anos-r">{anos.map((a) => <span key={a.ano}>{a.ano}</span>)}</div>
        </>}
        <Data em={so.coletado_em} fonte={so.fonte} d={so} />
      </>}
    </section>
  )
}

/* ------------------------------------------------------------------ B1-16 Nascimentos (SINASC, robô do TABNET) */
type AnoSinasc = { ano: number; nascidos: number; baixo_peso_pct: number | null; prematuros_pct: number | null; prenatal7_pct: number | null; cesarea_pct: number | null; cesareas: number | null; normais: number | null }
type IndSinasc = { id: string; nome: string; valor: number | null; media: number | null; pior_quando: 'sobe' | 'cai'; fora: boolean }
type SinascDados = { ano?: number; ultimo?: AnoSinasc; ano_anterior?: AnoSinasc | null; indicadores?: IndSinasc[]; fora_da_media?: string[]; serie?: AnoSinasc[]; aviso?: string; coletado_em?: number; fonte?: string }
function Nascimentos({ nv, estado }: { nv: SinascDados | null; estado?: boolean }) {
  const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
  const u = nv?.ultimo
  const a = nv?.ano_anterior
  const d = u && a?.nascidos ? ((u.nascidos - a.nascidos) / a.nascidos) * 100 : null
  const serie = nv?.serie ?? []
  const max = Math.max(1, ...serie.map((x) => x.nascidos))
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · SINASC · NASCIMENTOS{nv?.ano ? ` · ${nv.ano}` : ''}</p>
      <div className="dp-tit"><b>{estado ? 'Nascimentos no estado' : 'Nascimentos na cidade'}</b><small>nascidos vivos de mães que moram {estado ? 'no estado' : 'na cidade'}, uma vez por semana</small></div>
      {!nv && <p className="dica">Os nascimentos aparecem aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {nv?.aviso && <p className="dp-aviso">{nv.aviso}</p>}
      {u && <>
        <div className="dp-kpis">
          <div><b>{n(u.nascidos)}</b><small>nascidos vivos em {u.ano}</small></div>
          <div><b>{d == null ? '-' : `${d >= 0 ? '+' : ''}${pct(d)}%`}</b><small>que em {u.ano - 1}</small></div>
          <div><b>{u.normais != null ? n(u.normais) : '-'}</b><small>partos normais ({n(u.cesareas)} cesáreas)</small></div>
        </div>
        <p className="dp-sec">INDICADORES DO NASCIMENTO</p>
        {(nv?.indicadores ?? []).filter((i) => i.valor != null).map((i) => (
          <div key={i.id} className={'dp-vac' + (i.fora ? ' abaixo' : '')}>
            <div className="dp-t"><span>{i.nome}</span><b>{pct(i.valor!)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, Math.min(100, i.valor!))}%` }} />{i.media != null && <s style={{ left: `${Math.min(100, i.media)}%` }} />}</div>
            <small className="dp-doenca-r">média de {pct(i.media ?? 0)}% nos anos anteriores{i.fora ? (i.pior_quando === 'sobe' ? ' · acima da média' : ' · abaixo da média') : ''}</small>
          </div>
        ))}
        <small className="dp-doenca-r">Traço = média dos anos anteriores. Baixo peso: menos de 2.500 g. Prematuro: menos de 37 semanas.</small>
        {serie.length > 1 && <>
          <p className="dp-sec">NASCIDOS VIVOS POR ANO</p>
          <div className="dp-semanas dp-meses dp-anos" aria-label="Nascidos vivos por ano">
            {serie.map((x, i) => <i key={x.ano} title={`${x.ano}: ${n(x.nascidos)}`} className={i === serie.length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, (x.nascidos / max) * 100)}%` }} />)}
          </div>
          <div className="dp-anos-r">{serie.map((x) => <span key={x.ano}>{x.ano}</span>)}</div>
        </>}
        <p className="dica">Os nascidos vivos também são a base da cobertura de vacina do bloco de Vacinação, como o Ministério faz.</p>
        <Data em={nv?.coletado_em} fonte={nv?.fonte} d={nv} />
      </>}
    </section>
  )
}

/* ------------------------------------------------------------------ B1-17 Rastreamento de câncer (SISCAN, robô do TABNET) */
type ExameSiscan = { id: string; nome: string; link: string; mes?: string; mes_rotulo?: string; ultimo?: number; mesmo_mes_ano_passado?: number | null; ultimos12?: number; anteriores12?: number | null; tres_meses?: number; tres_meses_ano_passado?: number | null; caiu?: boolean; serie?: { mes: string; n: number }[]; sem_serie?: boolean; desatualizado?: boolean }
type SiscanDados = { exames?: Record<string, ExameSiscan>; caiu?: string[]; aviso?: string; coletado_em?: number; fonte?: string }
const SISCAN_LINKS = [
  { id: 'mamografia', nome: 'Mamografias', link: 'http://tabnet.datasus.gov.br/cgi/dhdat.exe?siscan/mamografia_pacbr.def' },
  { id: 'citologia', nome: 'Citologias do colo do útero', link: 'http://tabnet.datasus.gov.br/cgi/dhdat.exe?siscan/cito_colo_pacbr.def' },
]
function Rastreamento({ sc, estado }: { sc: SiscanDados | null; estado?: boolean }) {
  const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
  const exames = SISCAN_LINKS.map((l) => sc?.exames?.[l.id] ?? { ...l, sem_serie: true })
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · SISCAN · RASTREAMENTO DE CÂNCER</p>
      <div className="dp-tit"><b>Mamografias e exames do colo do útero</b><small>exames das moradoras {estado ? 'do estado' : 'da cidade'}, uma vez por semana</small></div>
      {sc?.aviso && <p className="dp-aviso">{sc.aviso}</p>}
      {exames.map((e) => {
        if (e.sem_serie || !e.serie?.length) return (
          <a key={e.id} className="dp-item dp-link" href={e.link} target="_blank" rel="noreferrer"><span><b>{e.nome}</b><small>{sc ? 'a tela do TABNET não devolveu dados · abrir a consulta oficial' : 'aparece depois da primeira coleta · abrir a consulta oficial'}</small></span><span className="dp-v"><Icone n="seta" t={16} /></span></a>
        )
        const d = e.ultimos12 && e.anteriores12 ? ((e.ultimos12 - e.anteriores12) / e.anteriores12) * 100 : null
        const serie = e.serie.slice(-12)
        const max = Math.max(1, ...serie.map((x) => x.n))
        return (
          <div key={e.id} className={'dp-doenca' + (e.caiu ? ' acima' : '')}>
            <div className="dp-doenca-t"><b>{e.nome}</b>{e.caiu ? <em>abaixo da média</em> : <span>{e.desatualizado ? 'último número' : 'dentro da média'}</span>}</div>
            <div className="dp-doenca-n">
              <div><b>{n(e.ultimo)}</b><small>em {e.mes_rotulo}</small></div>
              <div><b>{n(e.ultimos12)}</b><small>nos últimos 12 meses</small></div>
              <div><b>{d == null ? '-' : `${d >= 0 ? '+' : ''}${pct(d)}%`}</b><small>que nos 12 meses antes</small></div>
            </div>
            <div className="dp-semanas dp-meses" aria-label={`${e.nome} mês a mês`}>
              {serie.map((x, i) => <i key={x.mes} title={`${x.mes.slice(5)}/${x.mes.slice(0, 4)}: ${n(x.n)}`} className={i === serie.length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, (x.n / max) * 100)}%` }} />)}
            </div>
            <small className="dp-doenca-r">Últimos 3 meses: {n(e.tres_meses)} (eram {n(e.tres_meses_ano_passado)} um ano antes) · <a href={e.link} target="_blank" rel="noreferrer">consulta oficial</a></small>
          </div>
        )
      })}
      {sc && <Data em={sc.coletado_em} fonte={sc.fonte} d={sc} />}
    </section>
  )
}

/* ------------------------------------------------------------------ B1-18 Estado nutricional (SISVAN, arquivo anual do OpenDataSUS) */
type FaixaSisvan = { id: string; nome: string; total: number; desnutricao: number; adequado: number; sobrepeso: number; obesidade: number; desnutricao_pct: number | null; adequado_pct: number | null; sobrepeso_pct: number | null; obesidade_pct: number | null }
type AnoSisvan = { ano: number; atendimentos: number; faixas?: FaixaSisvan[]; meses?: { mes: string; n: number }[] }
type SisvanDados = { ano?: number; ultimo?: AnoSisvan; anterior?: AnoSisvan | null; desnutricao_infantil_subiu?: boolean; obesidade_infantil_subiu?: boolean; aviso?: string; coletado_em?: number; fonte?: string }
const SITUACOES_SV = [
  { id: 'desnutricao', nome: 'Desnutrição ou baixo peso' },
  { id: 'adequado', nome: 'Adequado' },
  { id: 'sobrepeso', nome: 'Sobrepeso' },
  { id: 'obesidade', nome: 'Obesidade' },
] as const
function Nutricional({ sv, estado }: { sv: SisvanDados | null; estado?: boolean }) {
  const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
  const u = sv?.ultimo
  const cri = (u?.faixas ?? []).find((f) => f.id === 'criancas')
  const cri0 = (sv?.anterior?.faixas ?? []).find((f) => f.id === 'criancas')
  const dif = (k: 'desnutricao' | 'obesidade') => {
    const a = cri?.[`${k}_pct`], b = cri0?.[`${k}_pct`]
    return a == null || b == null ? null : a - b
  }
  const subiu = { desnutricao: sv?.desnutricao_infantil_subiu, obesidade: sv?.obesidade_infantil_subiu }
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">SAÚDE · SISVAN · ESTADO NUTRICIONAL{u ? ` · ${u.ano}` : ''}</p>
      <div className="dp-tit"><b>{estado ? 'Estado nutricional no estado' : 'Estado nutricional na cidade'}</b><small>peso e altura medidos na atenção básica, uma vez por semana</small></div>
      {!sv && <p className="dica">O estado nutricional aparece aqui depois da primeira coleta automática (uma vez por semana).</p>}
      {sv?.aviso && <p className="dp-aviso">{sv.aviso}</p>}
      {u && <>
        <div className="dp-kpis">
          <div><b>{n(u.atendimentos)}</b><small>atendimentos em {u.ano}</small></div>
          {(['desnutricao', 'obesidade'] as const).map((k) => (
            <div key={k} className={subiu[k] ? 'ruim' : ''}>
              <b>{cri?.[`${k}_pct`] == null ? '-' : `${pct(cri[`${k}_pct`]!)}%`}</b>
              <small>{k === 'desnutricao' ? 'crianças com desnutrição' : 'crianças com obesidade'}{dif(k) != null ? ` (${dif(k)! >= 0 ? '+' : ''}${pct(dif(k)!)} ponto${Math.abs(dif(k)!) >= 2 ? 's' : ''} desde ${sv!.anterior!.ano})` : ''}</small>
            </div>
          ))}
        </div>
        <p className="dp-sec">SITUAÇÃO POR FAIXA DE IDADE</p>
        <div className="dp-sv-leg">{SITUACOES_SV.map((s) => <span key={s.id}><i className={`sv-${s.id}`} />{s.nome}</span>)}</div>
        {(u.faixas ?? []).filter((f) => f.total > 0).map((f) => (
          <div key={f.id} className={'dp-sv' + (f.id === 'criancas' ? ' destaque' : '')}>
            <div className="dp-t"><span>{f.nome}</span><small>{n(f.total)} atendimentos</small></div>
            <div className="dp-sv-barra" role="img" aria-label={`${f.nome}: ${SITUACOES_SV.map((s) => `${s.nome} ${pct(f[`${s.id}_pct`] ?? 0)}%`).join(', ')}`}>
              {SITUACOES_SV.map((s) => (f[`${s.id}_pct`] ?? 0) > 0 && <i key={s.id} className={`sv-${s.id}`} style={{ width: `${f[`${s.id}_pct`]}%` }} title={`${s.nome}: ${pct(f[`${s.id}_pct`]!)}%`} />)}
            </div>
            <small className="dp-doenca-r">{SITUACOES_SV.filter((s) => !(f.id === 'idosos' && s.id === 'obesidade')).map((s) => `${s.nome.split(' ')[0]} ${pct(f[`${s.id}_pct`] ?? 0)}%`).join(' · ')}</small>
          </div>
        ))}
        <small className="dp-doenca-r">Porcentagens sobre os atendimentos com classificação. Crianças e adolescentes pelo IMC para a idade; idosos pela régua do SISVAN, em que sobrepeso inclui obesidade; gestantes pelo IMC por semana de gestação.</small>
        <Data em={sv?.coletado_em} fonte={sv?.fonte} d={sv} />
      </>}
    </section>
  )
}
