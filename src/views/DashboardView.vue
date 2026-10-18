<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import AppCard from '@/components/AppCard.vue'
import AppSpinner from '@/components/AppSpinner.vue'

const router = useRouter()
const loading = ref(true)
const stats = ref({
  clients: 0,
  professionals: 0,
  blocked: 0,
  pendingReports: 0,
  approvedCertifications: 0,
  rejectedCertifications: 0
})

onMounted(async () => {
  const [clients, pros, blocked, reports, approvedCerts, rejectedCerts] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'client'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'professional'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('is_blocked', true),
    supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('certifications').select('id', { count: 'exact', head: true })
      .eq('is_checked', true)
      .eq('is_active', true),
    supabase.from('certifications').select('id', { count: 'exact', head: true })
      .eq('is_checked', true)
      .eq('is_active', false)
  ])

  stats.value = {
    clients: clients.count ?? 0,
    professionals: pros.count ?? 0,
    blocked: blocked.count ?? 0,
    pendingReports: reports.count ?? 0,
    approvedCertifications: approvedCerts.count ?? 0,
    rejectedCertifications: rejectedCerts.count ?? 0
  }
  loading.value = false
})

const cards = (): { label: string; value: number; icon: string; to: string | null; color: string }[] => [
  { label: 'Clientes', value: stats.value.clients, icon: '🧑', to: '/users?role=client', color: 'text-azul-acero' },
  { label: 'Profesionales', value: stats.value.professionals, icon: '🔧', to: '/users?role=professional', color: 'text-terracota' },
  { label: 'Usuarios bloqueados', value: stats.value.blocked, icon: '🚫', to: '/users?status=blocked', color: 'text-red-500' },
  { label: 'Denuncias pendientes', value: stats.value.pendingReports, icon: '🚩', to: '/reports', color: 'text-amarillo-dark' },
  { label: 'Certificaciones aprobadas', value: stats.value.approvedCertifications, icon: '✅', to: null, color: 'text-green-600' },
  { label: 'Certificaciones rechazadas', value: stats.value.rejectedCertifications, icon: '❌', to: null, color: 'text-red-500' }
]
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Dashboard</h1>
    <p class="text-sm text-azul-medio mb-6">Resumen general de la plataforma</p>

    <AppSpinner v-if="loading" class="py-16" />

    <div v-else class="grid grid-cols-2 lg:grid-cols-3 gap-4">
      <AppCard
        v-for="card in cards()"
        :key="card.label"
        :class="card.to ? 'cursor-pointer hover:shadow-md transition-shadow' : ''"
        @click="card.to && router.push(card.to)"
      >
        <div class="flex items-center justify-between mb-2">
          <span class="text-2xl">{{ card.icon }}</span>
        </div>
        <p :class="['text-3xl font-bold', card.color]">{{ card.value }}</p>
        <p class="text-sm text-azul-medio mt-1">{{ card.label }}</p>
      </AppCard>
    </div>
  </div>
</template>