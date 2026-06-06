<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth.store'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import { formatDate } from '@/composables/useFormatters'
import type { Report, Profile } from '@/types/database'
import AppCard from '@/components/AppCard.vue'
import AppButton from '@/components/AppButton.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppSpinner from '@/components/AppSpinner.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const { log } = useAudit()

const report = ref<Report | null>(null)
const reporter = ref<Profile | null>(null)
const reported = ref<Profile | null>(null)
const loading = ref(true)
const processing = ref(false)
const adminNotes = ref('')

const typeLabel: Record<string, string> = {
  abuse: 'Abuso / maltrato', fraud: 'Fraude', spam: 'Spam',
  inappropriate: 'Contenido inapropiado', no_show: 'No se presentó', other: 'Otro'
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
  }
  loading.value = false
}

onMounted(load)

async function resolve(action: 'block' | 'dismiss') {
  if (!report.value) return
  processing.value = true
  try {
    const newStatus = action === 'block' ? 'resolved_blocked' : 'resolved_dismissed'
    const { error } = await supabase.from('reports').update({
      status: newStatus,
      reviewed_by: auth.user!.id,
      reviewed_at: new Date().toISOString(),
      admin_notes: adminNotes.value.trim() || null,
      updated_at: new Date().toISOString()
    }).eq('id', report.value.id)
    if (error) throw new Error(error.message)

    // Si la acción es bloquear, bloqueamos al denunciado
    if (action === 'block' && reported.value) {
      await supabase.from('profiles').update({
        is_blocked: true,
        block_reason: `Tu cuenta fue suspendida tras una denuncia: ${report.value.reason}`,
        blocked_at: new Date().toISOString(),
        blocked_by: auth.user!.id
      }).eq('id', reported.value.id)
      await log('block_user', reported.value.id, { via_report: report.value.id })
    }
    await log('review_report', report.value.reported_id, { report_id: report.value.id, action })

    toast.success(action === 'block' ? 'Denuncia resuelta y usuario bloqueado' : 'Denuncia desestimada')
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al procesar')
  } finally {
    processing.value = false
  }
}
</script>

<template>
  <div class="p-8 max-w-4xl">
    <button class="flex items-center gap-1 text-azul-medio text-sm mb-5" @click="router.back()">
      ← Volver
    </button>

    <AppSpinner v-if="loading" class="py-16" />

    <template v-else-if="report">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-2xl font-bold text-dark">Denuncia</h1>
          <p class="text-sm text-azul-medio">{{ typeLabel[report.type] }} · {{ formatDate(report.created_at) }}</p>
        </div>
        <AppBadge :color="report.status === 'pending' ? 'yellow' : report.status === 'resolved_blocked' ? 'red' : 'gray'">
          {{ report.status }}
        </AppBadge>
      </div>

      <!-- Denunciante y denunciado -->
      <div class="grid grid-cols-2 gap-4 mb-5">
        <AppCard v-if="reporter">
          <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Denunciante</p>
          <button class="text-left w-full" @click="router.push(`/users/${reporter.id}`)">
            <p class="font-semibold text-dark hover:text-azul-acero">{{ reporter.full_name }}</p>
          </button>
          <p class="text-sm text-azul-medio">{{ reporter.email }}</p>
          <p class="text-xs text-azul-medio/60 mt-1">{{ reporter.role }} · DNI {{ reporter.dni ?? '—' }}</p>
        </AppCard>

        <AppCard v-if="reported">
          <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Denunciado</p>
          <button class="text-left w-full" @click="router.push(`/users/${reported.id}`)">
            <p class="font-semibold text-dark hover:text-azul-acero">
              {{ reported.full_name }}
              <AppBadge v-if="reported.is_blocked" color="red" class="ml-1">Bloqueado</AppBadge>
            </p>
          </button>
          <p class="text-sm text-azul-medio">{{ reported.email }}</p>
          <p class="text-xs text-azul-medio/60 mt-1">
            {{ reported.role }} · ⭐ {{ Number(reported.rating_avg ?? 0).toFixed(1) }} · {{ reported.cancelled_jobs_count }} cancelados
          </p>
        </AppCard>
      </div>

      <!-- Detalle -->
      <AppCard class="mb-5">
        <h2 class="text-sm font-semibold text-dark mb-2">Detalle de la denuncia</h2>
        <p class="text-sm font-medium text-dark">{{ report.reason }}</p>
        <p v-if="report.description" class="text-sm text-azul-medio mt-2 leading-relaxed">{{ report.description }}</p>

        <!-- Evidencia -->
        <div v-if="report.evidence_urls?.length" class="mt-4">
          <p class="text-xs uppercase text-azul-medio font-semibold mb-2">Evidencia</p>
          <div class="flex gap-2 flex-wrap">
            <a
              v-for="(url, i) in report.evidence_urls"
              :key="i"
              :href="url"
              target="_blank"
              class="block w-24 h-24 rounded-lg overflow-hidden border border-azul-medio/20"
            >
              <img :src="url" class="w-full h-full object-cover" :alt="`Evidencia ${i + 1}`" />
            </a>
          </div>
        </div>
      </AppCard>

      <!-- Acciones -->
      <AppCard v-if="report.status === 'pending' || report.status === 'under_review'">
        <h2 class="text-sm font-semibold text-dark mb-3">Resolución</h2>
        <textarea
          v-model="adminNotes"
          rows="2"
          placeholder="Notas internas (opcional)..."
          class="w-full rounded-md border border-azul-medio/25 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero resize-none mb-3"
        />
        <div class="flex gap-3">
          <AppButton variant="ghost" full :loading="processing" @click="resolve('dismiss')">
            Desestimar denuncia
          </AppButton>
          <AppButton variant="danger" full :loading="processing" @click="resolve('block')">
            🚫 Bloquear al denunciado
          </AppButton>
        </div>
      </AppCard>

      <!-- Ya resuelta -->
      <AppCard v-else>
        <p class="text-sm text-azul-medio">
          Denuncia resuelta el {{ formatDate(report.reviewed_at) }}.
        </p>
        <p v-if="report.admin_notes" class="text-sm text-dark mt-2 italic">"{{ report.admin_notes }}"</p>
      </AppCard>
    </template>
  </div>
</template>
