<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import { formatDate, formatCurrency } from '@/composables/useFormatters'
import { refundJobPayment } from '@/composables/useJobReports'
import type { JobPaymentStatus, JobStatus, Profile } from '@/types/database'
import AppSpinner from '@/components/AppSpinner.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'

// Detalle de un pago de Pagos y comisiones: el trabajo, las dos partes, los montos y, si el
// reembolso quedó pendiente, el botón para reintentarlo.
const props = defineProps<{ id: string }>()
const router = useRouter()
const toast = useToast()
const { log } = useAudit()

interface PaymentFull {
  id: string
  job_id: string
  client_id: string
  professional_id: string
  amount: number
  discount_amount: number
  amount_paid: number
  platform_fee: number
  professional_net: number
  status: JobPaymentStatus
  mp_payment_id: string | null
  created_at: string
  approved_at: string | null
  released_at: string | null
  refunded_at: string | null
  job: {
    id: string
    title: string
    description: string | null
    status: JobStatus
    created_at: string
    finished_at: string | null
    cancellation_reason: string | null
    category: { name: string } | null
  } | null
  client: Pick<Profile, 'id' | 'full_name' | 'email'> | null
  professional: Pick<Profile, 'id' | 'full_name' | 'email'> | null
}

const payment = ref<PaymentFull | null>(null)
// Denuncia del trabajo, si la hay (para ir a verla)
const reportId = ref<string | null>(null)
const loading = ref(true)
const retrying = ref(false)

const jobStatusLabel: Record<JobStatus, string> = {
  open: 'Publicado', quoted: 'Con presupuestos', accepted: 'Aceptado, sin pagar',
  in_progress: 'En curso', completed: 'Completado', cancelled: 'Cancelado'
}
const paymentBadge: Record<string, { color: any; label: string }> = {
  approved: { color: 'yellow', label: 'En garantía' },
  released: { color: 'green', label: 'Liberado' },
  refunded: { color: 'gray', label: 'Devuelto' },
  pending: { color: 'gray', label: 'Sin pagar' }
}

// El trabajo se canceló pero MercadoPago no devolvió el pago: la plata sigue retenida
const pendingRefund = computed(() => payment.value?.status === 'approved' && payment.value.job?.status === 'cancelled')
const badge = computed(() =>
  pendingRefund.value
    ? { color: 'red', label: 'Reembolso pendiente' }
    : paymentBadge[payment.value?.status ?? ''] ?? { color: 'gray', label: payment.value?.status ?? '' }
)
// Lo que le queda a Zapp: ya descuenta los beneficios por referidos
const zappKeeps = computed(() => payment.value ? Number(payment.value.amount_paid) - Number(payment.value.professional_net) : 0)

async function load() {
  loading.value = true
  const { data, error } = await supabase
    .from('job_payments')
    .select(`
      id, job_id, client_id, professional_id, amount, discount_amount, amount_paid, platform_fee,
      professional_net, status, mp_payment_id, created_at, approved_at, released_at, refunded_at,
      job:jobs(id, title, description, status, created_at, finished_at, cancellation_reason, category:service_categories(name)),
      client:profiles!job_payments_client_id_fkey(id, full_name, email),
      professional:profiles!job_payments_professional_id_fkey(id, full_name, email)
    `)
    .eq('id', props.id)
    .maybeSingle()
  if (error) toast.error(`No se pudo cargar el pago: ${error.message}`)
  payment.value = (data as unknown as PaymentFull) ?? null

  reportId.value = null
  if (payment.value) {
    const { data: reports } = await supabase
      .from('reports')
      .select('id')
      .eq('job_id', payment.value.job_id)
      .order('created_at')
      .limit(1)
    reportId.value = reports?.[0]?.id ?? null
  }
  loading.value = false
}

onMounted(load)

async function retryRefund() {
  if (!payment.value || retrying.value) return
  const p = payment.value
  retrying.value = true
  try {
    await refundJobPayment(p.job_id)
    await log('retry_refund', p.client_id, { job_id: p.job_id, payment_id: p.id, from: 'payment_detail' })
    toast.success(`Le devolvimos ${formatCurrency(Number(p.amount_paid))} a ${p.client?.full_name ?? 'el cliente'}`)
    await load()
  } catch (err: unknown) {
    toast.error(`El reembolso volvió a fallar: ${err instanceof Error ? err.message : 'error'}`)
  } finally {
    retrying.value = false
  }
}
</script>

<template>
  <div class="p-8 max-w-4xl">
    <button class="flex items-center gap-1 text-azul-medio text-sm mb-5" @click="router.push('/payments')">
      <AppIcon name="arrow-left" :size="16" />
      Pagos y comisiones
    </button>

    <AppSpinner v-if="loading" class="py-16" />

    <AppEmptyState v-else-if="!payment" icon="credit-card" title="No se encontró el pago" />

    <template v-else>
      <div class="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div class="min-w-0">
          <h1 class="text-2xl font-bold text-dark">{{ payment.job?.title ?? 'Trabajo sin datos' }}</h1>
          <p class="text-sm text-azul-medio mt-1">
            Pagado el {{ formatDate(payment.approved_at ?? payment.created_at) }}
            <template v-if="payment.job?.category"> · {{ payment.job.category.name }}</template>
          </p>
        </div>
        <AppBadge :color="badge.color">{{ badge.label }}</AppBadge>
      </div>

      <!-- Reembolso pendiente: la acción está acá y no en la lista -->
      <AppCard v-if="pendingRefund" class="mb-5 !border-red-200 !bg-red-50">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-start gap-3 min-w-0">
            <span class="w-9 h-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
              <AppIcon name="alert-triangle" :size="18" />
            </span>
            <div>
              <h2 class="font-semibold text-dark">Reembolso pendiente</h2>
              <p class="text-xs text-azul-medio mt-0.5 max-w-lg">
                El trabajo se canceló, pero MercadoPago no devolvió el pago y la plata sigue retenida.
                Reintentá el reembolso; si vuelve a fallar, revisá el pago en MercadoPago.
              </p>
            </div>
          </div>
          <AppButton variant="danger" :loading="retrying" @click="retryRefund">Reintentar reembolso</AppButton>
        </div>
      </AppCard>

      <div class="grid md:grid-cols-2 gap-5 mb-5">
        <!-- Montos -->
        <AppCard>
          <h2 class="text-sm font-semibold text-dark mb-3">Pago</h2>
          <dl class="flex flex-col gap-2 text-sm">
            <div class="flex justify-between gap-3"><dt class="text-azul-medio">Presupuesto</dt><dd class="text-dark">{{ formatCurrency(Number(payment.amount)) }}</dd></div>
            <div v-if="Number(payment.discount_amount) > 0" class="flex justify-between gap-3">
              <dt class="text-azul-medio">Descuento por referido</dt><dd class="text-green-700">−{{ formatCurrency(Number(payment.discount_amount)) }}</dd>
            </div>
            <div class="flex justify-between gap-3"><dt class="text-azul-medio">Pagó el cliente</dt><dd class="font-semibold text-dark">{{ formatCurrency(Number(payment.amount_paid)) }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-azul-medio">Para Zapp</dt><dd class="text-dark">{{ formatCurrency(zappKeeps) }}</dd></div>
            <div class="flex justify-between gap-3"><dt class="text-azul-medio">Para el profesional</dt><dd class="text-dark">{{ formatCurrency(Number(payment.professional_net)) }}</dd></div>
            <div class="border-t border-azul-medio/10 my-1" />
            <div v-if="payment.released_at" class="flex justify-between gap-3"><dt class="text-azul-medio">Liberado</dt><dd class="text-dark">{{ formatDate(payment.released_at) }}</dd></div>
            <div v-if="payment.refunded_at" class="flex justify-between gap-3"><dt class="text-azul-medio">Devuelto</dt><dd class="text-dark">{{ formatDate(payment.refunded_at) }}</dd></div>
            <div class="flex justify-between gap-3">
              <dt class="text-azul-medio">N.º de pago en MercadoPago</dt>
              <dd class="text-dark font-mono text-xs">{{ payment.mp_payment_id ?? 'Sin número' }}</dd>
            </div>
          </dl>
        </AppCard>

        <!-- Trabajo -->
        <AppCard>
          <div class="flex items-center justify-between gap-2 mb-3">
            <h2 class="text-sm font-semibold text-dark">Trabajo</h2>
            <AppBadge v-if="payment.job" color="blue">{{ jobStatusLabel[payment.job.status] ?? payment.job.status }}</AppBadge>
          </div>
          <template v-if="payment.job">
            <p v-if="payment.job.description" class="text-sm text-azul-medio leading-relaxed">{{ payment.job.description }}</p>
            <dl class="flex flex-col gap-2 text-sm mt-3">
              <div class="flex justify-between gap-3"><dt class="text-azul-medio">Publicado</dt><dd class="text-dark">{{ formatDate(payment.job.created_at) }}</dd></div>
              <div v-if="payment.job.finished_at" class="flex justify-between gap-3"><dt class="text-azul-medio">Finalizado por el profesional</dt><dd class="text-dark">{{ formatDate(payment.job.finished_at) }}</dd></div>
            </dl>
            <p v-if="payment.job.cancellation_reason" class="text-xs text-dark mt-3">
              <span class="text-azul-medio">Motivo de la cancelación:</span> {{ payment.job.cancellation_reason }}
            </p>
            <button
              v-if="reportId"
              class="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-azul-acero hover:underline"
              @click="router.push(`/reports/${reportId}`)"
            >
              <AppIcon name="flag" :size="15" />
              Ver la denuncia de este trabajo
            </button>
          </template>
          <p v-else class="text-sm text-azul-medio">No se encontraron los datos del trabajo.</p>
        </AppCard>
      </div>

      <!-- Las dos partes -->
      <div class="grid md:grid-cols-2 gap-5">
        <AppCard>
          <p class="text-xs text-azul-medio uppercase font-semibold mb-2">Cliente</p>
          <button class="text-left" @click="router.push(`/users/${payment.client_id}`)">
            <span class="block font-semibold text-dark hover:text-azul-acero">{{ payment.client?.full_name ?? '—' }}</span>
            <span class="block text-sm text-azul-medio">{{ payment.client?.email }}</span>
          </button>
        </AppCard>
        <AppCard>
          <p class="text-xs text-azul-medio uppercase font-semibold mb-2">Profesional</p>
          <button class="text-left" @click="router.push(`/users/${payment.professional_id}`)">
            <span class="block font-semibold text-dark hover:text-azul-acero">{{ payment.professional?.full_name ?? '—' }}</span>
            <span class="block text-sm text-azul-medio">{{ payment.professional?.email }}</span>
          </button>
        </AppCard>
      </div>
    </template>
  </div>
</template>
