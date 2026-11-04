<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/composables/useToast'
import { formatDate, formatCurrency } from '@/composables/useFormatters'
import type { Plan, Profile, SubscriptionPayment, UserSubscription } from '@/types/database'
import AppSpinner from '@/components/AppSpinner.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'

// Suscripciones Premium: pase de 30 días que se paga con MercadoPago (supabase/sql/05 de la app).
// Cancelar no corta el Premium: sigue hasta el vencimiento. Los admins las leen con supabase/sql/18.
const router = useRouter()
const toast = useToast()

type Shown = 'active' | 'cancelled' | 'expired'
interface Row {
  sub: UserSubscription
  user: Pick<Profile, 'id' | 'full_name' | 'email' | 'role'> | null
  plan: Plan | null
  shown: Shown
  daysLeft: number | null
  paymentsCount: number
  paymentsTotal: number
}

const subscriptions = ref<UserSubscription[]>([])
const payments = ref<SubscriptionPayment[]>([])
const plans = ref<Map<string, Plan>>(new Map())
const users = ref<Map<string, Row['user']>>(new Map())
const loading = ref(true)
const filter = ref<'current' | 'expired' | 'all'>('current')

const badge: Record<Shown, { color: any; label: string }> = {
  active:    { color: 'green',  label: 'Activa' },
  cancelled: { color: 'orange', label: 'Cancelada' },
  expired:   { color: 'gray',   label: 'Vencida' }
}

const DAY = 24 * 60 * 60 * 1000

// La tarea que vence las suscripciones corre cada hora: lo vencido se muestra vencido aunque no haya pasado
function shownStatus(sub: UserSubscription): Shown {
  const ended = !sub.ends_at || new Date(sub.ends_at).getTime() <= Date.now()
  if (sub.status === 'expired' || sub.status === 'inactive' || ended) return 'expired'
  return sub.status === 'cancelled' ? 'cancelled' : 'active'
}

const rows = computed<Row[]>(() =>
  subscriptions.value.map(sub => {
    const mine = payments.value.filter(p => p.user_id === sub.user_id)
    const shown = shownStatus(sub)
    return {
      sub,
      user: users.value.get(sub.user_id) ?? null,
      plan: plans.value.get(sub.plan_id) ?? null,
      shown,
      daysLeft: shown === 'expired' || !sub.ends_at ? null : Math.ceil((new Date(sub.ends_at).getTime() - Date.now()) / DAY),
      paymentsCount: mine.length,
      paymentsTotal: mine.reduce((acc, p) => acc + Number(p.amount), 0)
    }
  })
)

const filtered = computed(() => {
  const list = filter.value === 'all'
    ? rows.value
    : rows.value.filter(r => (filter.value === 'expired') === (r.shown === 'expired'))
  // Las que vencen antes, primero; las vencidas, de la más reciente a la más vieja
  return [...list].sort((a, b) => {
    if ((a.shown === 'expired') !== (b.shown === 'expired')) return a.shown === 'expired' ? 1 : -1
    const ea = new Date(a.sub.ends_at ?? 0).getTime()
    const eb = new Date(b.sub.ends_at ?? 0).getTime()
    return a.shown === 'expired' ? eb - ea : ea - eb
  })
})

const stats = computed(() => {
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const thisMonth = payments.value.filter(p => new Date(p.created_at) >= monthStart)
  return {
    active: rows.value.filter(r => r.shown === 'active').length,
    cancelled: rows.value.filter(r => r.shown === 'cancelled').length,
    endingSoon: rows.value.filter(r => r.daysLeft != null && r.daysLeft <= 7).length,
    monthIncome: thisMonth.reduce((acc, p) => acc + Number(p.amount), 0),
    monthCount: thisMonth.length,
    totalIncome: payments.value.reduce((acc, p) => acc + Number(p.amount), 0)
  }
})

async function load() {
  loading.value = true
  // Por separado y se juntan acá: no dependen de cómo estén armadas las relaciones de user_subscriptions
  const [subsRes, paymentsRes, plansRes] = await Promise.all([
    supabase.from('user_subscriptions').select('*').order('created_at', { ascending: false }),
    supabase.from('subscription_payments').select('*').order('created_at', { ascending: false }),
    supabase.from('plans').select('id, name, price, is_active')
  ])
  const error = subsRes.error ?? paymentsRes.error ?? plansRes.error
  if (error) toast.error(`No se pudieron cargar las suscripciones: ${error.message}`)

  subscriptions.value = (subsRes.data as UserSubscription[]) ?? []
  payments.value = (paymentsRes.data as SubscriptionPayment[]) ?? []
  plans.value = new Map(((plansRes.data as Plan[]) ?? []).map(p => [p.id, p]))

  const ids = [...new Set([...subscriptions.value.map(s => s.user_id), ...payments.value.map(p => p.user_id)])]
  if (ids.length) {
    const { data } = await supabase.from('profiles').select('id, full_name, email, role').in('id', ids)
    users.value = new Map(((data as Row['user'][]) ?? []).map(u => [u!.id, u]))
  }
  loading.value = false
}

onMounted(load)

function endsLabel(row: Row): string {
  if (row.daysLeft == null) return row.sub.ends_at ? `Venció ${formatDate(row.sub.ends_at)}` : '—'
  if (row.daysLeft <= 1) return 'Vence hoy o mañana'
  return `En ${row.daysLeft} días`
}
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Premium</h1>
    <p class="text-sm text-azul-medio mb-6">Suscripciones de 30 días. Si se cancela, el Premium sigue hasta el vencimiento.</p>

    <AppSpinner v-if="loading" class="py-16" />

    <template v-else>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <AppCard>
          <p class="text-3xl font-bold text-amarillo-dark">{{ stats.active }}</p>
          <p class="text-sm text-azul-medio mt-1">Premium activos</p>
        </AppCard>
        <AppCard>
          <p class="text-3xl font-bold text-terracota">{{ stats.cancelled }}</p>
          <p class="text-sm text-azul-medio mt-1">Cancelados que siguen hasta vencer</p>
        </AppCard>
        <AppCard>
          <p class="text-3xl font-bold text-azul-acero">{{ stats.endingSoon }}</p>
          <p class="text-sm text-azul-medio mt-1">Vencen en los próximos 7 días</p>
        </AppCard>
        <AppCard>
          <p class="text-3xl font-bold text-green-600">{{ formatCurrency(stats.monthIncome) }}</p>
          <p class="text-sm text-azul-medio mt-1">Cobrado este mes ({{ stats.monthCount }} {{ stats.monthCount === 1 ? 'pago' : 'pagos' }})</p>
          <p class="text-xs text-azul-medio/80 mt-0.5">{{ formatCurrency(stats.totalIncome) }} desde el principio</p>
        </AppCard>
      </div>

      <div class="flex gap-3 mb-5">
        <select v-model="filter" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
          <option value="current">Vigentes</option>
          <option value="expired">Vencidas</option>
          <option value="all">Todas</option>
        </select>
      </div>

      <AppEmptyState v-if="!filtered.length" icon="bolt" title="No hay suscripciones con ese filtro" />

      <div v-else class="bg-white rounded-xl border border-black/10 shadow-sm overflow-hidden">
        <table class="w-full text-sm">
          <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
            <tr>
              <th class="text-left font-semibold px-4 py-3">Usuario</th>
              <th class="text-left font-semibold px-4 py-3">Plan</th>
              <th class="text-left font-semibold px-4 py-3">Estado</th>
              <th class="text-left font-semibold px-4 py-3">Desde</th>
              <th class="text-left font-semibold px-4 py-3">Vence</th>
              <th class="text-right font-semibold px-4 py-3">Pagos</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in filtered" :key="r.sub.id" class="border-t border-azul-medio/10 align-top">
              <td class="px-4 py-3">
                <button class="text-left" @click="router.push(`/users/${r.sub.user_id}`)">
                  <p class="font-medium text-dark hover:text-azul-acero">{{ r.user?.full_name ?? 'Usuario sin perfil' }}</p>
                  <p class="text-xs text-azul-medio">
                    {{ r.user?.email }}<template v-if="r.user?.role"> · {{ r.user.role === 'professional' ? 'Profesional' : 'Cliente' }}</template>
                  </p>
                </button>
              </td>
              <td class="px-4 py-3">
                <p class="text-dark">{{ r.plan?.name ?? '—' }}</p>
                <p v-if="r.plan" class="text-xs text-azul-medio">{{ formatCurrency(Number(r.plan.price)) }} / 30 días</p>
              </td>
              <td class="px-4 py-3">
                <AppBadge :color="badge[r.shown].color">{{ badge[r.shown].label }}</AppBadge>
              </td>
              <td class="px-4 py-3 text-azul-medio">{{ formatDate(r.sub.starts_at) }}</td>
              <td class="px-4 py-3">
                <p :class="r.daysLeft != null && r.daysLeft <= 7 ? 'text-terracota font-medium' : 'text-dark'">{{ endsLabel(r) }}</p>
                <p v-if="r.daysLeft != null && r.sub.ends_at" class="text-xs text-azul-medio">{{ formatDate(r.sub.ends_at) }}</p>
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap">
                <p class="text-dark">{{ formatCurrency(r.paymentsTotal) }}</p>
                <p class="text-xs text-azul-medio">{{ r.paymentsCount }} {{ r.paymentsCount === 1 ? 'pago' : 'pagos' }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
