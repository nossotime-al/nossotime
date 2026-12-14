/*
 * Endereços dos outros apps da família Nosso Time, num lugar só.
 * Dono 07/12–08/12: os chamados (abrir e resolver) saíram do Time em Campo e ficam só no Time Resolve.
 * O Time em Campo ficou só com vistorias/inspeções; lá "#chamados" volta para o início.
 * Por isso todo atalho de chamado do Nosso Time usa LINK_CHAMADOS (trava em scripts/travas.mjs).
 */
export const SITE_CAMPO = 'https://timeemcampo.site/'
export const SITE_RESOLVE = 'https://timeresolve.site/'
/** Onde ficam os chamados das unidades. */
export const LINK_CHAMADOS = SITE_RESOLVE + '#chamados'
