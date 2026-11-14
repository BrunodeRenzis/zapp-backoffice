<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import { formatDate, formatCurrency } from '@/composables/useFormatters'
import type { JobPaymentDetail, JobPaymentStatus, PlatformSettings } from '@/types/database'
import AppSpinner from '@/components/AppSpinner.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'

// Pagos de trabajos (job_payments) y comisión de la plataforma (platform_settings).
// Lo que le queda a Zapp de cada pago es lo que pagó el cliente menos lo que le toca al
// profesional: ya descuenta los beneficios por referidos (supabase/sql/01, 04 y 18 de la app).
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { log } = useAudit()

type Period = 'month' | 'prev' | 'all'
type PaidStatus = Exclude<JobPaymentStatus, 'pending' | 'rejected'>

const payments = ref<JobPaymentDetail[]>([])
const settings = ref<PlatformSettings | null>(null)
const loading = ref(true)
// ?filtro=reembolsos (la tarjeta del Resumen): abre con el filtro de reembolsos pendientes
const desdeReembolsos = route.query.filtro === 'reembolsos'
const period = ref<Period>('all')
// refund_pending: trabajo cancelado con la plata todavía retenida (el reembolso falló)
const statusFilter = ref<'all' | PaidStatus | 'refund_pending'>(desdeReembolsos ? 'refund_pending' : 'all')
// Un reembolso pendiente se resuelve sin importar cuándo se pagó: se ven todos
watch(statusFilter, f => { if (f === 'refund_pending') period.value = 'all' })

// Edición de la comisión
const editing = ref(false)
const saving = ref(false)
const feeInput = ref<number | null>(null)
const premiumInput = ref<number | null>(null)

const statusBadge: Record<PaidStatus, { color: any; label: string }> = {
  approved: { color: 'yellow', label: 'En garantía' },
  released: { color: 'green',  label: 'Liberado' },
  refunded: { color: 'gray',   label: 'Devuelto' }
}

// Reembolso pendiente: el trabajo se canceló pero MercadoPago no devolvió el pago (el reembolso
// falló al cancelar desde la app o al resolver una denuncia). La plata es del cliente.
const isPendingRefund = (p: JobPaymentDetail) => p.status === 'approved' && p.job?.status === 'cancelled'
// Fecha del pago: cuando MercadoPago lo aprobó
const paidAt = (p: JobPaymentDetail) => p.approved_at ?? p.created_at
const zappKeeps = (p: JobPaymentDetail) => Number(p.amount_paid) - Number(p.professional_net)

const periodLabel = computed(() => ({ month: 'este mes', prev: 'el mes pasado', all: 'desde el principio' })[period.value])

const inPeriod = computed(() => {
  if (period.value === 'all') return payments.value
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth() - (period.value === 'prev' ? 1 : 0), 1)
  const to = new Date(now.getFullYear(), now.getMonth() + (period.value === 'prev' ? 0 : 1), 1)
  return payments.value.filter(p => {
    const d = new Date(paidAt(p))
    return d >= from && d < to
  })
})

const filtered = computed(() => {
  const f = statusFilter.value
  if (f === 'all') return inPeriod.value
  if (f === 'refund_pending') return inPeriod.value.filter(isPendingRefund)
  if (f === 'approved') return inPeriod.value.filter(p => p.status === 'approved' && !isPendingRefund(p))
  return inPeriod.value.filter(p => p.status === f)
})

const sum = (list: JobPaymentDetail[], fn: (p: JobPaymentDetail) => number) => list.reduce((acc, p) => acc + fn(p), 0)
const totals = computed(() => {
  const list = inPeriod.value
  const released = list.filter(p => p.status === 'released')
  // En garantía de verdad: los reembolsos pendientes van aparte
  const held = list.filter(p => p.status === 'approved' && !isPendingRefund(p))
  const refunded = list.filter(p => p.status === 'refunded')
  return {
    earned: sum(released, zappKeeps),
    discounts: sum(released, p => Number(p.discount_amount ?? 0)),
    releasedCount: released.length,
    held: sum(held, p => Number(p.amount_paid)),
    heldFee: sum(held, zappKeeps),
    heldCount: held.length,
    toPros: sum(released, p => Number(p.professional_net)),
    refunded: sum(refunded, p => Number(p.amount_paid)),
    refundedCount: refunded.length
  }
})

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

async function load() {
  loading.value = true
  const [{ data: paymentRows, error }, { data: settingsRow }] = await Promise.all([
    supabase
      .from('job_payments')
      .select(`
        id, job_id, client_id, professional_id, amount, discount_amount, amount_paid, platform_fee,
        professional_net, status, created_at, approved_at, released_at, refunded_at,
        job:jobs(id, title, status),
        client:profiles!job_payments_client_id_fkey(full_name, email),
        professional:profiles!job_payments_professional_id_fkey(full_name, email)
      `)
      // pending: checkouts que nunca se pagaron
      .in('status', ['approved', 'released', 'refunded'])
      .order('created_at', { ascending: false }),
    supabase.from('platform_settings').select('*').limit(1).maybeSingle()
  ])
  if (error) toast.error(`No se pudieron cargar los pagos: ${error.message}`)
  payments.value = (paymentRows as unknown as JobPaymentDetail[]) ?? []
  settings.value = (settingsRow as PlatformSettings) ?? null
  loading.value = false
}

onMounted(load)

function startEditing() {
  feeInput.value = Number(settings.value?.platform_fee_percent ?? 10)
  premiumInput.value = Number(settings.value?.premium_fee_percent ?? 5)
  editing.value = true
}

// Mismas reglas que admin_set_platform_fees en la base
const formError = computed(() => {
  const fee = feeInput.value
  const premium = premiumInput.value
  // Un campo vacío llega como '' (v-model.number solo convierte lo que es número)
  if (typeof fee !== 'number' || typeof premium !== 'number' || Number.isNaN(fee) || Number.isNaN(premium)) return 'Completá las dos comisiones'
  if (fee < 0 || fee > 50 || premium < 0 || premium > 50) return 'La comisión tiene que estar entre 0 y 50 %'
  if (premium > fee) return 'La comisión Premium no puede ser mayor que la general'
  return null
})

const formatPercent = (n: number | null | undefined) =>
  n == null ? '—' : `${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })} %`

async function saveFees() {
  if (formError.value) { toast.error(formError.value); return }
  saving.value = true
  const before = settings.value
    ? { platform_fee_percent: Number(settings.value.platform_fee_percent), premium_fee_percent: Number(settings.value.premium_fee_percent) }
    : null
  try {
    const { data, error } = await supabase.rpc('admin_set_platform_fees', {
      p_fee: feeInput.value,
      p_premium_fee: premiumInput.value
    })
    if (error) throw new Error(error.message)
    settings.value = data as PlatformSettings
    await log('update_platform_fees', null, {
      before,
      after: { platform_fee_percent: Number(settings.value.platform_fee_percent), premium_fee_percent: Number(settings.value.premium_fee_percent) }
    })
    toast.success('Comisión actualizada')
    editing.value = false
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'No se pudo guardar la comisión')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Pagos y comisiones</h1>
    <p class="text-sm text-azul-medio mb-6">Lo que pagan los clientes por los trabajos y lo que le queda a Zapp</p>

    <AppSpinner v-if="loading" class="py-16" />

    <template v-else>
      <!-- Comisión vigente -->
      <AppCard class="mb-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 class="font-semibold text-dark">Comisión de Zapp</h2>
            <p class="text-xs text-azul-medio mt-0.5">
              Se descuenta de lo que cobra el profesional. Vale para los pagos nuevos: los ya cobrados no cambian.
            </p>
          </div>
          <AppButton v-if="!editing" variant="ghost" size="sm" @click="startEditing">Cambiar</AppButton>
        </div>

        <div v-if="!editing" class="mt-4 flex flex-wrap gap-8">
          <div>
            <p class="text-3xl font-bold text-azul-acero">{{ formatPercent(settings?.platform_fee_percent) }}</p>
            <p class="text-sm text-azul-medio">Profesionales con plan gratis</p>
          </div>
          <div>
            <p class="text-3xl font-bold text-amarillo-dark">{{ formatPercent(settings?.premium_fee_percent) }}</p>
            <p class="text-sm text-azul-medio">Profesionales Premium</p>
          </div>
        </div>

        <form v-else class="mt-4" @submit.prevent="saveFees">
          <div class="flex flex-wrap gap-6">
            <label class="block">
              <span class="block text-sm font-medium text-dark mb-1">Plan gratis</span>
              <span class="flex items-center gap-2">
                <input v-model.number="feeInput" type="number" min="0" max="50" step="0.5" required
                  class="w-24 rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero" />
                <span class="text-sm text-azul-medio">%</span>
              </span>
            </label>
            <label class="block">
              <span class="block text-sm font-medium text-dark mb-1">Premium</span>
              <span class="flex items-center gap-2">
                <input v-model.number="premiumInput" type="number" min="0" max="50" step="0.5" required
                  class="w-24 rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero" />
                <span class="text-sm text-azul-medio">%</span>
              </span>
            </label>
          </div>
          <p v-if="formError" class="text-xs text-red-600 mt-2">{{ formError }}</p>
          <div class="flex gap-2 mt-4">
            <AppButton type="submit" size="sm" :loading="saving" :disabled="!!formError">Guardar</AppButton>
            <AppButton variant="ghost" size="sm" :disabled="saving" @click="editing = false">Cancelar</AppButton>
          </div>
        </form>

      </AppCard>

      <!-- Período -->
      <div class="flex flex-wrap gap-3 mb-4">
        <select v-model="period" aria-label="Período" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
          <option value="month">Este mes</option>
          <option value="prev">Mes pasado</option>
          <option value="all">Todo</option>
        </select>
        <select v-model="statusFilter" aria-label="Estado del pago" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
          <option value="all">Todos los estados</option>
          <option value="approved">En garantía</option>
          <option value="refund_pending">Reembolso pendiente</option>
          <option value="released">Liberados</option>
          <option value="refunded">Devueltos</option>
        </select>
      </div>

      <!-- Totales del período -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <AppCard>
          <p class="text-2xl font-bold text-green-600">{{ formatCurrency(totals.earned) }}</p>
          <p class="text-sm text-dark mt-1">Ganado por Zapp</p>
          <p class="text-xs text-azul-medio mt-0.5">
            Comisión de {{ plural(totals.releasedCount, 'trabajo liberado', 'trabajos liberados') }}<template v-if="totals.discounts"> · {{ formatCurrency(totals.discounts) }} en descuentos por referidos</template>
          </p>
        </AppCard>
        <AppCard>
          <p class="text-2xl font-bold text-amarillo-dark">{{ formatCurrency(totals.held) }}</p>
          <p class="text-sm text-dark mt-1">En garantía</p>
          <p class="text-xs text-azul-medio mt-0.5">
            {{ plural(totals.heldCount, 'trabajo', 'trabajos') }} · {{ formatCurrency(totals.heldFee) }} de comisión al liberarse
          </p>
        </AppCard>
        <AppCard>
          <p class="text-2xl font-bold text-azul-acero">{{ formatCurrency(totals.toPros) }}</p>
          <p class="text-sm text-dark mt-1">Liberado a profesionales</p>
          <p class="text-xs text-azul-medio mt-0.5">Pasa a su saldo para retirar</p>
        </AppCard>
        <AppCard>
          <p class="text-2xl font-bold text-azul-medio">{{ formatCurrency(totals.refunded) }}</p>
          <p class="text-sm text-dark mt-1">Devuelto a clientes</p>
          <p class="text-xs text-azul-medio mt-0.5">{{ plural(totals.refundedCount, 'trabajo cancelado', 'trabajos cancelados') }}</p>
        </AppCard>
      </div>

      <AppEmptyState v-if="!filtered.length" icon="credit-card" :title="`No hay pagos ${periodLabel} con ese filtro`" />

      <div v-else class="bg-white rounded-xl border border-black/10 shadow-sm overflow-hidden">
        <table class="w-full text-sm">
          <caption class="sr-only">Pagos de trabajos</caption>
          <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
            <tr>
              <th scope="col" class="text-left font-semibold px-4 py-3">Trabajo</th>
              <th scope="col" class="text-left font-semibold px-4 py-3">Cliente → Profesional</th>
              <th scope="col" class="text-right font-semibold px-4 py-3">Pagó</th>
              <th scope="col" class="text-right font-semibold px-4 py-3">Zapp</th>
              <th scope="col" class="text-right font-semibold px-4 py-3">Profesional</th>
              <th scope="col" class="text-left font-semibold px-4 py-3">Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in filtered"
              :key="p.id"
              class="border-t border-azul-medio/10 align-top hover:bg-crema/40 cursor-pointer transition-colors"
              @click="router.push(`/payments/${p.id}`)"
            >
              <td class="px-4 py-3">
                <RouterLink :to="`/payments/${p.id}`" class="block font-medium text-dark hover:underline focus-visible:underline" @click.stop>
                  {{ p.job?.title ?? 'Trabajo sin datos' }}
                </RouterLink>
                <p class="text-xs text-azul-medio">{{ formatDate(paidAt(p)) }}</p>
              </td>
              <td class="px-4 py-3">
                <RouterLink :to="`/users/${p.client_id}`" class="block w-fit text-dark hover:text-azul-acero" @click.stop>
                  {{ p.client?.full_name ?? '—' }}
                </RouterLink>
                <p class="text-xs text-azul-medio">
                  → <RouterLink :to="`/users/${p.professional_id}`" class="hover:text-azul-acero" @click.stop>{{ p.professional?.full_name ?? '—' }}</RouterLink>
                </p>
              </td>
              <td class="px-4 py-3 text-right text-dark whitespace-nowrap">
                {{ formatCurrency(Number(p.amount_paid)) }}
                <p v-if="Number(p.discount_amount) > 0" class="text-xs text-green-700">−{{ formatCurrency(Number(p.discount_amount)) }} referido</p>
              </td>
              <td class="px-4 py-3 text-right font-semibold whitespace-nowrap" :class="p.status === 'refunded' ? 'text-azul-medio/60 line-through' : 'text-dark'">
                {{ formatCurrency(zappKeeps(p)) }}
              </td>
              <td class="px-4 py-3 text-right text-dark whitespace-nowrap" :class="{ 'text-azul-medio/60 line-through': p.status === 'refunded' }">
                {{ formatCurrency(Number(p.professional_net)) }}
              </td>
              <td class="px-4 py-3">
                <AppBadge v-if="isPendingRefund(p)" color="red">Reembolso pendiente</AppBadge>
                <AppBadge v-else :color="statusBadge[p.status as PaidStatus]?.color ?? 'gray'">
                  {{ statusBadge[p.status as PaidStatus]?.label ?? p.status }}
                </AppBadge>
                <p v-if="p.released_at && p.status === 'released'" class="text-xs text-azul-medio mt-1">{{ formatDate(p.released_at) }}</p>
                <p v-if="p.refunded_at && p.status === 'refunded'" class="text-xs text-azul-medio mt-1">{{ formatDate(p.refunded_at) }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
