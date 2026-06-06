<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import type { Report } from '@/types/database'
import { timeAgo } from '@/composables/useFormatters'
import AppSpinner from '@/components/AppSpinner.vue'
import AppBadge from '@/components/AppBadge.vue'

const router = useRouter()
const reports = ref<Report[]>([])
const loading = ref(true)
const statusFilter = ref<'all' | 'pending' | 'under_review' | 'resolved_blocked' | 'resolved_dismissed'>('all')

const statusBadge: Record<string, { color: any; label: string }> = {
  pending:             { color: 'yellow', label: 'Pendiente' },
  under_review:        { color: 'blue',   label: 'En revisión' },
  resolved_blocked:    { color: 'red',    label: 'Resuelta — bloqueado' },
  resolved_dismissed:  { color: 'gray',   label: 'Desestimada' }
}

async function load() {
  loading.value = true
  let query = supabase
    .from('reports')
    .select(`
      *,
      reporter:profiles!reports_reporter_id_fkey(full_name, role),
      reported:profiles!reports_reported_id_fkey(full_name, role)
    `)
    .order('created_at', { ascending: false })

  if (statusFilter.value !== 'all') query = query.eq('status', statusFilter.value)

  const { data } = await query
  reports.value = (data as Report[]) ?? []
  loading.value = false
}

onMounted(load)
watch(statusFilter, load)
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Denuncias</h1>
    <p class="text-sm text-azul-medio mb-6">{{ reports.length }} denuncias</p>

    <div class="flex gap-3 mb-5">
      <select v-model="statusFilter" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
        <option value="all">Todas</option>
        <option value="pending">Pendientes</option>
        <option value="under_review">En revisión</option>
        <option value="resolved_blocked">Resueltas — bloqueado</option>
        <option value="resolved_dismissed">Desestimadas</option>
      </select>
    </div>

    <AppSpinner v-if="loading" class="py-16" />

    <div v-else-if="!reports.length" class="text-center py-16 text-azul-medio">
      No hay denuncias con ese filtro.
    </div>

    <div v-else class="bg-white rounded-lg border border-azul-medio/20 overflow-hidden">
      <table class="w-full text-sm">
        <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
          <tr>
            <th class="text-left font-semibold px-4 py-3">Denunciante</th>
            <th class="text-left font-semibold px-4 py-3">Denunciado</th>
            <th class="text-left font-semibold px-4 py-3">Motivo</th>
            <th class="text-left font-semibold px-4 py-3">Fecha</th>
            <th class="text-left font-semibold px-4 py-3">Estado</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in reports"
            :key="r.id"
            class="border-t border-azul-medio/10 hover:bg-crema/40 cursor-pointer transition-colors"
            @click="router.push(`/reports/${r.id}`)"
          >
            <td class="px-4 py-3 text-dark">{{ (r as any).reporter?.full_name ?? '—' }}</td>
            <td class="px-4 py-3 text-dark font-medium">{{ (r as any).reported?.full_name ?? '—' }}</td>
            <td class="px-4 py-3 text-azul-medio">{{ r.reason }}</td>
            <td class="px-4 py-3 text-azul-medio">{{ timeAgo(r.created_at) }}</td>
            <td class="px-4 py-3">
              <AppBadge :color="statusBadge[r.status].color">{{ statusBadge[r.status].label }}</AppBadge>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
