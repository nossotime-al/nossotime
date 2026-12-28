/** "3 de março de 2027", no horário de Maceió. */
export const dataLonga = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long', year: 'numeric' })
