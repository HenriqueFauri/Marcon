import { dataISONoFuso, hojeISO } from "@/lib/format";

export const DIAS_PARADA = 7;

const DIA_MS = 24 * 60 * 60 * 1000;
const diasEntre = (de: string, ate: string) => Math.round((new Date(`${ate}T12:00:00`).getTime() - new Date(`${de}T12:00:00`).getTime()) / DIA_MS);

// Dias sem atividade, ou nulo quando a conta não está parada (plano de marketing, H3).
// Atividade = o último acesso (login) ou a última venda, o que for mais recente. last_sign_in_at só
// muda num login novo, por isso a venda entra junto: quem vende com a sessão aberta não conta como parada.
export function contaParada(o: { criadaEm: string; ultimoLogin: string | null | undefined; ultimaVenda: string | null | undefined }): number | null {
  const hoje = hojeISO();
  const criada = dataISONoFuso(new Date(o.criadaEm));
  // conta com menos de 7 dias ainda não teve tempo de parar
  if (diasEntre(criada, hoje) < DIAS_PARADA) return null;
  const ultimoAcesso = o.ultimoLogin ? dataISONoFuso(new Date(o.ultimoLogin)) : null;
  const ultima = [ultimoAcesso, o.ultimaVenda ?? null, criada].filter((d): d is string => !!d).sort().at(-1)!;
  const dias = diasEntre(ultima, hoje);
  return dias < DIAS_PARADA ? null : dias;
}
