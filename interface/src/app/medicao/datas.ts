/** Datas locais usam o formato do campo datetime-local: 2026-12-18T20:15. */

export const fusoAtual = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function paraLocal(instante: Date, fuso: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(instante)
    .replace(' ', 'T');
}

export function paraInstante(local: string, fuso: string): Date {
  const alvo = Date.parse(local + 'Z');
  let instante = alvo;
  // A segunda volta corrige horários próximos a uma mudança de horário de verão.
  for (let i = 0; i < 2; i++) {
    const diferenca = Date.parse(paraLocal(new Date(instante), fuso) + 'Z') - instante;
    instante = alvo - diferenca;
  }
  return new Date(instante);
}

export function nomeDoDia(dia: string, hoje: string): string {
  if (dia === hoje) return 'Hoje';
  const data = new Date(dia + 'T00:00Z');
  if (Date.parse(hoje + 'T00:00Z') - data.getTime() === 86_400_000) return 'Ontem';
  const texto = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: dia.slice(0, 4) === hoje.slice(0, 4) ? undefined : 'numeric',
  }).format(data);
  return texto[0].toUpperCase() + texto.slice(1);
}
