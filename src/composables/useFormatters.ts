import { formatDistanceToNow, format } from 'date-fns'
import { es } from 'date-fns/locale'

export function timeAgo(date: string | null): string {
  if (!date) return 'Nunca'
  return formatDistanceToNow(new Date(date), { addSuffix: true, locale: es })
}

export function formatDate(date: string | null): string {
  if (!date) return '—'
  return format(new Date(date), "d 'de' MMM yyyy, HH:mm", { locale: es })
}

export function daysSince(date: string | null): number | null {
  if (!date) return null
  const diff = Date.now() - new Date(date).getTime()
  return Math.floor(diff / (1000 * 60 * 60 * 24))
}

export function formatCurrency(amount: number | null): string {
  if (amount == null) return '—'
  // Sin centavos si es un monto redondo; con centavos si no (un retiro se transfiere exacto)
  const digits = Number.isInteger(amount) ? 0 : 2
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount)
}
