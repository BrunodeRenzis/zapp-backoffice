<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import type { Report, ReportStatus } from '@/types/database'
import { timeAgo } from '@/composables/useFormatters'
import { RESPUESTA_PROFESIONAL, groupReportsByJob, withPeople } from '@/composables/useJobReports'
import { useToast } from '@/composables/useToast'
import AppSpinner from '@/components/AppSpinner.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'

const router = useRouter()
const toast = useToast()
const reports = ref<Report[]>([])
const loading = ref(true)
const statusFilter = ref<'all' | ReportStatus>('all')

const statusBadge: Record<string, { color: any; label: string }> = {
  pending:             { color: 'yellow', label: 'Pendiente' },
  under_review:        { color: 'blue',   label: 'En revisión' },
  resolved:            { color: 'green',  label: 'Resuelta' },
  resolved_blocked:    { color: 'red',    label: 'Resuelta — bloqueado' },
  resolved_dismissed:  { color: 'gray',   label: 'Desestimada' }
}

// Las denuncias de un mismo trabajo (la del cliente y la versión del profesional) van en una sola fila
const rows = computed(() => groupReportsByJob(reports.value))
const filteredRows = computed(() =>
  statusFilter.value === 'all' ? rows.value : rows.value.filter(row => row.status === statusFilter.value)
)

async function load() {
  loading.value = true
  const { data, error } = await supabase
    .from('reports')
    .select('*, job:jobs(id, title, status)')
    .order('created_at', { ascending: false })

  // Si falla, que se vea: si no, la lista queda vacía como si no hubiera denuncias
  if (error) toast.error(`No se pudieron cargar las denuncias: ${error.message}`)
  reports.value = await withPeople((data as Report[]) ?? [])
  loading.value = false
}

onMounted(load)
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Denuncias</h1>
    <p class="text-sm text-azul-medio mb-6">{{ filteredRows.length }} {{ filteredRows.length === 1 ? 'denuncia' : 'denuncias' }}</p>

    <div class="flex gap-3 mb-5">
      <select v-model="statusFilter" aria-label="Estado de la denuncia" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
        <option value="all">Todas</option>
        <option value="pending">Pendientes</option>
        <option value="under_review">En revisión</option>
        <option value="resolved">Resueltas</option>
        <option value="resolved_blocked">Resueltas — bloqueado</option>
        <option value="resolved_dismissed">Desestimadas</option>
      </select>
    </div>

    <AppSpinner v-if="loading" class="py-16" />

    <AppEmptyState v-else-if="!filteredRows.length" icon="flag" title="No hay denuncias con ese filtro" />

    <div v-else class="bg-white rounded-xl border border-black/10 shadow-sm overflow-hidden">
      <table class="w-full text-sm">
        <caption class="sr-only">Denuncias, una fila por trabajo</caption>
        <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
          <tr>
            <th scope="col" class="text-left font-semibold px-4 py-3">Denunciante</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Denunciado</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Motivo</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Fecha</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Estado</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in filteredRows"
            :key="row.main.id"
            class="border-t border-azul-medio/10 hover:bg-crema/40 cursor-pointer transition-colors"
            @click="router.push(`/reports/${row.main.id}`)"
          >
            <td class="px-4 py-3 text-dark">{{ (row.main as any).reporter?.full_name ?? '—' }}</td>
            <td class="px-4 py-3 text-dark font-medium">
              <RouterLink :to="`/reports/${row.main.id}`" :aria-label="`Ver la denuncia a ${(row.main as any).reported?.full_name ?? 'sin nombre'}`" class="hover:underline focus-visible:underline" @click.stop>
                {{ (row.main as any).reported?.full_name ?? '—' }}
              </RouterLink>
            </td>
            <td class="px-4 py-3 text-azul-medio">
              {{ row.main.reason === RESPUESTA_PROFESIONAL ? 'Versión del profesional' : row.main.reason }}
              <span v-if="row.main.job_id" class="block text-xs text-azul-medio/70 mt-0.5">
                Trabajo: {{ (row.main as any).job?.title ?? 'sin datos' }}
              </span>
              <AppBadge v-if="row.hasResponse" color="blue" class="mt-1">Con la versión del profesional</AppBadge>
            </td>
            <td class="px-4 py-3 text-azul-medio">{{ timeAgo(row.main.created_at) }}</td>
            <td class="px-4 py-3">
              <AppBadge :color="statusBadge[row.status].color">{{ statusBadge[row.status].label }}</AppBadge>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
