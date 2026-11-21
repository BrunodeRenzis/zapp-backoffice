<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth.store'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import { formatDate, formatCurrency } from '@/composables/useFormatters'
import { RESPUESTA_PROFESIONAL, isOpen, resolveJobReport, refundJobPayment, withPeople } from '@/composables/useJobReports'
import type { Report, Profile, Job, JobPayment, JobStatus, JobPaymentStatus } from '@/types/database'
import AppCard from '@/components/AppCard.vue'
import AppButton from '@/components/AppButton.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppDialog from '@/components/AppDialog.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const { log } = useAudit()

const report = ref<Report | null>(null)
const reporter = ref<Profile | null>(null)
const reported = ref<Profile | null>(null)
const jobReports = ref<Report[]>([])
const job = ref<Job | null>(null)
const payment = ref<JobPayment | null>(null)
const loading = ref(true)
const processing = ref(false)
const adminNotes = ref('')
const decision = ref<'release' | 'refund' | null>(null)
const alsoBlock = ref(false)
const signedEvidence = ref<Record<string, string>>({})

const roleLabel = (role: string) => (role === 'professional' ? 'Profesional' : role === 'client' ? 'Cliente' : role)

const typeLabel: Record<string, string> = {
  abuse: 'Abuso / maltrato', fraud: 'Fraude', spam: 'Spam',
  inappropriate: 'Contenido inapropiado', no_show: 'No se presentó', other: 'Otro'
}

const statusBadge: Record<string, { color: any; label: string }> = {
  pending:             { color: 'yellow', label: 'Pendiente' },
  under_review:        { color: 'blue',   label: 'En revisión' },
  resolved:            { color: 'green',  label: 'Resuelta' },
  resolved_blocked:    { color: 'red',    label: 'Resuelta — bloqueado' },
  resolved_dismissed:  { color: 'gray',   label: 'Desestimada' }
}

const jobStatusLabel: Record<JobStatus, string> = {
  open: 'Publicado', quoted: 'Con presupuestos', accepted: 'Aceptado, sin pagar',
  in_progress: 'En curso', completed: 'Completado', cancelled: 'Cancelado'
}

const paymentBadge: Record<JobPaymentStatus, { color: any; label: string }> = {
  pending:  { color: 'yellow', label: 'Pendiente de pago' },
  approved: { color: 'blue',   label: 'En garantía' },
  released: { color: 'green',  label: 'Liberado al profesional' },
  refunded: { color: 'gray',   label: 'Devuelto al cliente' },
  rejected: { color: 'red',    label: 'Rechazado' }
}

const group = computed(() => jobReports.value.length ? jobReports.value : report.value ? [report.value] : [])
const openReports = computed(() => group.value.filter(isOpen))
const canDecidePayment = computed(() => job.value?.status === 'in_progress' && payment.value?.status === 'approved')
const refundPending = computed(() => job.value?.status === 'cancelled' && payment.value?.status === 'approved')

const clientName = computed(() => nameOf(job.value?.client_id) ?? 'el cliente')
const proName = computed(() => nameOf(job.value?.selected_professional_id) ?? 'el profesional')

function nameOf(id: string | null | undefined): string | null {
  if (!id) return null
  if (reporter.value?.id === id) return reporter.value.full_name
  if (reported.value?.id === id) return reported.value.full_name
  return null
}

const EVIDENCE_PREFIX = '/storage/v1/object/public/reports/'

function evidencePath(url: string): string | null {
  const i = url.indexOf(EVIDENCE_PREFIX)
  return i < 0 ? null : decodeURIComponent(url.slice(i + EVIDENCE_PREFIX.length).split('?')[0])
}

const evidenceUrl = (url: string) => signedEvidence.value[url] ?? url

async function signEvidence(reports: Report[]) {
  const urls = [...new Set(reports.flatMap(r => r.evidence_urls ?? []))]
  const paths = [...new Set(urls.map(evidencePath).filter((p): p is string => !!p))]
  if (!paths.length) return
  const { data } = await supabase.storage.from('reports').createSignedUrls(paths, 60 * 60)
  const signedByPath = new Map((data ?? []).map(d => [d.path, d.signedUrl] as const))
  const signed: Record<string, string> = {}
  for (const url of urls) {
    const s = signedByPath.get(evidencePath(url))
    if (s) signed[url] = s
  }
  signedEvidence.value = signed
}

async function load() {
  loading.value = true
  const { data } = await supabase.from('reports').select('*').eq('id', props.id).single()
  report.value = data as Report
  adminNotes.value = report.value?.admin_notes ?? ''

  if (report.value) {
    const [{ data: rep }, { data: red }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', report.value.reporter_id).single(),
      supabase.from('profiles').select('*').eq('id', report.value.reported_id).single()
    ])
    reporter.value = rep as Profile
    reported.value = red as Profile

    if (report.value.job_id) {
      const [{ data: reports }, { data: jobRow }, { data: payments }] = await Promise.all([
        supabase.from('reports')
          .select('*')
          .eq('job_id', report.value.job_id)
          .order('created_at'),
        supabase.from('jobs')
          .select('id, title, description, status, client_id, selected_professional_id, photos, completion_photos, completion_message, finished_at, cancellation_reason, created_at, category:service_categories(name)')
          .eq('id', report.value.job_id)
          .maybeSingle(),
        supabase.from('job_payments')
          .select('id, job_id, amount_paid, professional_net, status, approved_at, released_at, refunded_at')
          .eq('job_id', report.value.job_id)
          .order('created_at', { ascending: false })
          .limit(1)
      ])
      jobReports.value = await withPeople((reports as Report[]) ?? [])
      job.value = jobRow as Job | null
      payment.value = (payments as JobPayment[] | null)?.[0] ?? null
    }
    await signEvidence(jobReports.value.length ? jobReports.value : [report.value])
  }
  loading.value = false
}

onMounted(load)

async function blockReported() {
  if (!report.value || !reported.value) return
  const { data, error } = await supabase.from('profiles').update({
    is_blocked: true,
    block_reason: `Tu cuenta fue suspendida tras una denuncia: ${report.value.reason}`,
    blocked_at: new Date().toISOString(),
    blocked_by: auth.user!.id
  }).eq('id', reported.value.id).select('id')
  if (error || !data?.length) {
    throw new Error(`No se pudo bloquear a ${reported.value.full_name}${error ? `: ${error.message}` : ''}`)
  }
  await log('block_user', reported.value.id, { via_report: report.value.id })
}

async function notifyReporters(action: 'block' | 'dismiss') {
  const reporters = [...new Set(openReports.value.filter(r => r.reason !== RESPUESTA_PROFESIONAL).map(r => r.reporter_id))]
  if (!reporters.length) return
  const about = job.value?.title ? ` sobre «${job.value.title}»` : ''
  const message = action === 'block'
    ? `Revisamos tu denuncia${about}, confirmamos el problema y suspendimos la cuenta denunciada. Gracias por avisarnos.`
    : `Revisamos tu denuncia${about} y no encontramos pruebas suficientes para tomar medidas, así que la cerramos sin cambios.`
  const { error } = await supabase.from('notification_queue').insert(reporters.map(user_id => ({
    user_id,
    title: action === 'block' ? 'Resolvimos tu denuncia' : 'Revisamos tu denuncia',
    message,
    type: 'report_resolved'
  })))
  if (error) toast.error('La denuncia quedó resuelta, pero no pudimos avisarle a quien la hizo.')
}

async function resolve(action: 'block' | 'dismiss') {
  if (!report.value) return
  processing.value = true
  try {
    const newStatus = action === 'block' ? 'resolved_blocked' : 'resolved_dismissed'
    if (action === 'block') await blockReported()
    const { error } = await supabase.from('reports').update({
      status: newStatus,
      reviewed_by: auth.user!.id,
      reviewed_at: new Date().toISOString(),
      admin_notes: adminNotes.value.trim() || null,
      updated_at: new Date().toISOString()
    }).in('id', openReports.value.map(r => r.id))
    if (error) throw new Error(error.message)

    await log('review_report', report.value.reported_id, { report_id: report.value.id, action })
    await notifyReporters(action)

    toast.success(action === 'block' ? 'Denuncia resuelta y usuario bloqueado' : 'Denuncia desestimada')
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al procesar')
  } finally {
    processing.value = false
  }
}

async function confirmDecision() {
  if (!report.value || !job.value || !decision.value) return
  const chosen = decision.value
  processing.value = true
  try {
    await resolveJobReport(job.value.id, chosen, adminNotes.value)
    let blockError: string | null = null
    if (alsoBlock.value) {
      try {
        await blockReported()
      } catch (err: unknown) {
        blockError = err instanceof Error ? err.message : 'No se pudo bloquear al denunciado'
      }
    }
    await log('resolve_job_report', report.value.reported_id, {
      report_id: report.value.id, job_id: job.value.id, decision: chosen, blocked: alsoBlock.value && !blockError
    })
    if (blockError) toast.error(`${blockError}. La decisión sobre el pago sí quedó guardada.`)

    if (chosen === 'refund') {
      try {
        await refundJobPayment(job.value.id)
        toast.success('Trabajo cancelado y pago devuelto al cliente')
      } catch (err: unknown) {
        toast.error(`El trabajo quedó cancelado, pero el reembolso falló: ${err instanceof Error ? err.message : 'error'}. Reintentalo desde esta pantalla.`)
      }
    } else {
      toast.success('Pago liberado al profesional')
    }
    decision.value = null
    alsoBlock.value = false
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'No se pudo resolver la denuncia')
  } finally {
    processing.value = false
  }
}

async function retryRefund() {
  if (!job.value) return
  processing.value = true
  try {
    await refundJobPayment(job.value.id)
    await log('retry_refund', report.value?.reported_id ?? null, { job_id: job.value.id })
    toast.success('Pago devuelto al cliente')
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'No se pudo reembolsar')
  } finally {
    processing.value = false
  }
}
</script>

<template>
  <div class="p-8 max-w-4xl">
    <button class="flex items-center gap-1 text-azul-medio text-sm mb-5" @click="router.back()">
      <AppIcon name="arrow-left" color="azul-medio" :size="16" />
      Volver
    </button>

    <AppSpinner v-if="loading" class="py-16" />

    <template v-else-if="report">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-2xl font-bold text-dark">{{ report.job_id ? 'Denuncia de un trabajo' : 'Denuncia' }}</h1>
          <p class="text-sm text-azul-medio">{{ typeLabel[report.type] }} · {{ formatDate(report.created_at) }}</p>
        </div>
        <AppBadge :color="statusBadge[report.status]?.color ?? 'gray'">
          {{ statusBadge[report.status]?.label ?? report.status }}
        </AppBadge>
      </div>

      <div class="grid grid-cols-2 gap-4 mb-5">
        <AppCard v-if="reporter">
          <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Denunciante</p>
          <RouterLink :to="`/users/${reporter.id}`" class="block font-semibold text-dark hover:text-azul-acero">
            {{ reporter.full_name }}
          </RouterLink>
          <p class="text-sm text-azul-medio">{{ reporter.email }}</p>
          <p class="text-xs text-azul-medio/60 mt-1">{{ roleLabel(reporter.role) }} · DNI {{ reporter.dni ?? '—' }}</p>
        </AppCard>

        <AppCard v-if="reported">
          <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Denunciado</p>
          <p class="font-semibold text-dark">
            <RouterLink :to="`/users/${reported.id}`" class="hover:text-azul-acero">{{ reported.full_name }}</RouterLink>
            <AppBadge v-if="reported.is_blocked" color="red" class="ml-1">Bloqueado</AppBadge>
          </p>
          <p class="text-sm text-azul-medio">{{ reported.email }}</p>
          <p class="text-xs text-azul-medio/60 mt-1">
            {{ roleLabel(reported.role) }} · <AppIcon name="star-filled" color="amarillo" :size="12" class="inline-block align-[-1px]" /> {{ Number(reported.rating_avg ?? 0).toFixed(1) }} · {{ reported.cancelled_jobs_count }} cancelados
          </p>
        </AppCard>
      </div>

      <div v-if="report.job_id" class="grid grid-cols-3 gap-4 mb-5">
        <AppCard class="col-span-2">
          <div class="flex items-start justify-between gap-3 mb-2">
            <div>
              <p class="text-xs uppercase text-azul-medio font-semibold">Trabajo</p>
              <p class="font-semibold text-dark">{{ job?.title ?? 'No se pudo cargar el trabajo' }}</p>
              <p v-if="job?.category" class="text-xs text-azul-medio">{{ job.category.name }}</p>
            </div>
            <AppBadge v-if="job" color="blue">{{ jobStatusLabel[job.status] ?? job.status }}</AppBadge>
          </div>
          <template v-if="job">
            <p class="text-sm text-azul-medio leading-relaxed">{{ job.description }}</p>
            <p class="text-xs text-azul-medio/80 mt-2">
              {{ job.finished_at ? `El profesional lo finalizó el ${formatDate(job.finished_at)}` : 'El profesional todavía no lo finalizó' }}
            </p>
            <p v-if="job.cancellation_reason" class="text-xs text-azul-medio/80 mt-1">Cancelación: {{ job.cancellation_reason }}</p>

            <div v-if="job.photos?.length" class="mt-4">
              <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Fotos al publicar</p>
              <div class="flex gap-2 flex-wrap">
                <a v-for="(url, i) in job.photos" :key="i" :href="url" target="_blank" class="block w-20 h-20 rounded-lg overflow-hidden border border-azul-medio/20">
                  <img :src="url" class="w-full h-full object-cover" :alt="`Foto inicial ${i + 1}`" />
                </a>
              </div>
            </div>
            <div v-if="job.completion_photos?.length" class="mt-4">
              <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Fotos del trabajo terminado</p>
              <div class="flex gap-2 flex-wrap">
                <a v-for="(url, i) in job.completion_photos" :key="i" :href="url" target="_blank" class="block w-20 h-20 rounded-lg overflow-hidden border border-azul-medio/20">
                  <img :src="url" class="w-full h-full object-cover" :alt="`Foto de finalización ${i + 1}`" />
                </a>
              </div>
              <p v-if="job.completion_message" class="text-sm text-dark mt-2 italic">"{{ job.completion_message }}"</p>
            </div>
          </template>
          <p v-else class="text-sm text-azul-medio">Para verlo hay que correr el SQL 15 (lectura de trabajos para admins).</p>
        </AppCard>

        <AppCard>
          <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Pago</p>
          <template v-if="payment">
            <AppBadge :color="paymentBadge[payment.status]?.color ?? 'gray'">{{ paymentBadge[payment.status]?.label ?? payment.status }}</AppBadge>
            <p class="text-sm text-azul-medio mt-3">Pagó el cliente</p>
            <p class="text-lg font-bold text-dark">{{ formatCurrency(payment.amount_paid) }}</p>
            <p class="text-sm text-azul-medio mt-2">Le corresponde al profesional</p>
            <p class="font-semibold text-dark">{{ formatCurrency(payment.professional_net) }}</p>
          </template>
          <p v-else class="text-sm text-azul-medio">Sin pago registrado para este trabajo.</p>
        </AppCard>
      </div>

      <template v-if="jobReports.length">
        <AppCard v-for="r in jobReports" :key="r.id" class="mb-4">
          <div class="flex items-center justify-between mb-2">
            <h2 class="text-sm font-semibold text-dark">
              {{ r.reason === RESPUESTA_PROFESIONAL ? 'Versión del profesional' : 'Denuncia' }}
              · {{ (r as any).reporter?.full_name ?? '—' }}
            </h2>
            <span class="text-xs text-azul-medio">{{ formatDate(r.created_at) }}</span>
          </div>
          <p v-if="r.reason !== RESPUESTA_PROFESIONAL" class="text-sm font-medium text-dark">{{ r.reason }}</p>
          <p v-if="r.description" class="text-sm text-azul-medio mt-1 leading-relaxed">{{ r.description }}</p>
          <div v-if="r.evidence_urls?.length" class="mt-3 flex gap-2 flex-wrap">
            <a v-for="(url, i) in r.evidence_urls" :key="i" :href="evidenceUrl(url)" target="_blank" class="block w-24 h-24 rounded-lg overflow-hidden border border-azul-medio/20">
              <img :src="evidenceUrl(url)" class="w-full h-full object-cover" :alt="`Prueba ${i + 1}`" />
            </a>
          </div>
        </AppCard>
      </template>

      <AppCard v-else class="mb-5">
        <h2 class="text-sm font-semibold text-dark mb-2">Detalle de la denuncia</h2>
        <p class="text-sm font-medium text-dark">{{ report.reason }}</p>
        <p v-if="report.description" class="text-sm text-azul-medio mt-2 leading-relaxed">{{ report.description }}</p>

        <div v-if="report.evidence_urls?.length" class="mt-4">
          <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Evidencia</p>
          <div class="flex gap-2 flex-wrap">
            <a
              v-for="(url, i) in report.evidence_urls"
              :key="i"
              :href="evidenceUrl(url)"
              target="_blank"
              class="block w-24 h-24 rounded-lg overflow-hidden border border-azul-medio/20"
            >
              <img :src="evidenceUrl(url)" class="w-full h-full object-cover" :alt="`Evidencia ${i + 1}`" />
            </a>
          </div>
        </div>
      </AppCard>

      <AppCard v-if="refundPending" class="mb-5 border-red-200 bg-red-50/40">
        <h2 class="text-sm font-semibold text-dark mb-1">El reembolso quedó pendiente</h2>
        <p class="text-sm text-azul-medio mb-3">
          El trabajo se canceló, pero el pago de {{ formatCurrency(payment?.amount_paid ?? null) }} sigue en garantía. Reintentá la devolución a {{ clientName }}.
        </p>
        <AppButton variant="danger" :loading="processing" @click="retryRefund">Reintentar reembolso</AppButton>
      </AppCard>

      <AppCard v-if="openReports.length && canDecidePayment">
        <h2 class="text-sm font-semibold text-dark mb-1">Resolución</h2>
        <p class="text-sm text-azul-medio mb-3">
          El pago de {{ formatCurrency(payment!.amount_paid) }} está en garantía. Decidí qué pasa con la plata: se resuelven
          {{ openReports.length > 1 ? `las ${openReports.length} denuncias del trabajo` : 'la denuncia' }} y les avisamos a los dos.
        </p>
        <textarea
          v-model="adminNotes"
          rows="2"
          placeholder="Notas internas (opcional)..."
          aria-label="Notas internas (opcional)"
          class="w-full rounded-md border border-azul-medio/25 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero resize-none mb-3"
        />
        <label v-if="reported" class="flex items-center gap-2 text-sm text-dark mb-4 cursor-pointer">
          <input v-model="alsoBlock" type="checkbox" class="rounded border-azul-medio/40" />
          Además, bloquear a {{ reported.full_name }}
        </label>
        <div class="flex gap-3">
          <AppButton variant="secondary" full :disabled="processing" @click="decision = 'release'">
            Liberar el pago a {{ proName }}
          </AppButton>
          <AppButton variant="danger" full :disabled="processing" @click="decision = 'refund'">
            Devolver el pago a {{ clientName }}
          </AppButton>
        </div>
      </AppCard>

      <AppCard v-else-if="openReports.length">
        <h2 class="text-sm font-semibold text-dark mb-3">Resolución</h2>
        <textarea
          v-model="adminNotes"
          rows="2"
          placeholder="Notas internas (opcional)..."
          aria-label="Notas internas (opcional)"
          class="w-full rounded-md border border-azul-medio/25 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero resize-none mb-3"
        />
        <div class="flex gap-3">
          <AppButton variant="ghost" full :loading="processing" @click="resolve('dismiss')">
            Desestimar denuncia
          </AppButton>
          <AppButton variant="danger" full :loading="processing" @click="resolve('block')">
            <AppIcon name="ban" color="blanco" :size="16" />
            Bloquear al denunciado
          </AppButton>
        </div>
      </AppCard>

      <AppCard v-else>
        <p class="text-sm text-azul-medio">
          Denuncia resuelta el {{ formatDate(report.reviewed_at) }}.
        </p>
        <p v-if="report.admin_notes" class="text-sm text-dark mt-2 italic">"{{ report.admin_notes }}"</p>
      </AppCard>
    </template>

    <AppDialog
      v-if="decision"
      :title="decision === 'release' ? 'Liberar el pago al profesional' : 'Devolver el pago al cliente'"
      @close="decision = null"
    >
      <p class="text-sm text-azul-medio mb-4">
        <template v-if="decision === 'release'">
          El trabajo pasa a completado y {{ proName }} recibe {{ formatCurrency(payment?.professional_net ?? null) }} en sus ganancias.
        </template>
        <template v-else>
          El trabajo se cancela y le devolvemos {{ formatCurrency(payment?.amount_paid ?? null) }} a {{ clientName }} por MercadoPago.
        </template>
        No se puede deshacer.
      </p>
      <div class="flex gap-3">
        <AppButton variant="ghost" full @click="decision = null">Cancelar</AppButton>
        <AppButton :variant="decision === 'release' ? 'secondary' : 'danger'" full :loading="processing" @click="confirmDecision">
          Confirmar
        </AppButton>
      </div>
    </AppDialog>
  </div>
</template>
