<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { RESPUESTA_PROFESIONAL } from '@/composables/useJobReports'
import { formatCurrency } from '@/composables/useFormatters'
import type { IconName } from '@/utils/icons'
import AppCard from '@/components/AppCard.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import AppIcon from '@/components/AppIcon.vue'

const router = useRouter()
const loading = ref(true)
const stats = ref({
  clients: 0,
  professionals: 0,
  blocked: 0,
  pendingReports: 0,
  pendingWithdrawals: 0,
  approvedCertifications: 0,
  rejectedCertifications: 0,
  expiredCertifications: 0,
  earnedThisMonth: 0,
  activePremium: 0
})

onMounted(async () => {
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  const [clients, pros, blocked, reports, approvedCerts, rejectedCerts, withdrawals, expiredCerts, released, premium] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'client'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'professional'),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('is_blocked', true),
    // La versión del profesional va junto con la denuncia del cliente: no se cuenta aparte
    supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending').neq('reason', RESPUESTA_PROFESIONAL),
    // Aprobadas y vigentes (las vencidas van aparte)
    supabase.from('certifications').select('id', { count: 'exact', head: true })
      .eq('is_checked', true)
      .eq('is_active', true)
      .or('is_expired.is.null,is_expired.eq.false'),
    supabase.from('certifications').select('id', { count: 'exact', head: true })
      .eq('is_checked', true)
      .eq('is_active', false),
    supabase.from('withdrawal_requests').select('id', { count: 'exact', head: true }).eq('status', 'requested'),
    supabase.from('certifications').select('id', { count: 'exact', head: true })
      .eq('is_checked', true)
      .eq('is_active', true)
      .eq('is_expired', true),
    // Lo que le quedó a Zapp de los pagos de este mes ya liberados (como en Pagos y comisiones)
    supabase.from('job_payments').select('amount_paid, professional_net')
      .eq('status', 'released')
      .gte('approved_at', monthStart),
    // Premium vigente (la cancelada sigue hasta vencer, pero ya no renueva)
    supabase.from('user_subscriptions').select('id', { count: 'exact', head: true })
      .eq('status', 'active')
      .gt('ends_at', now.toISOString())
  ])

  stats.value = {
    clients: clients.count ?? 0,
    professionals: pros.count ?? 0,
    blocked: blocked.count ?? 0,
    pendingReports: reports.count ?? 0,
    pendingWithdrawals: withdrawals.count ?? 0,
    approvedCertifications: approvedCerts.count ?? 0,
    rejectedCertifications: rejectedCerts.count ?? 0,
    expiredCertifications: expiredCerts.count ?? 0,
    earnedThisMonth: (released.data ?? []).reduce((acc, p) => acc + Number(p.amount_paid) - Number(p.professional_net), 0),
    activePremium: premium.count ?? 0
  }
  loading.value = false
})

const cards = (): { label: string; value: number | string; icon: IconName; to: string | null; color: string }[] => [
  { label: 'Clientes', value: stats.value.clients, icon: 'user', to: '/users?role=client', color: 'text-azul-acero' },
  { label: 'Profesionales', value: stats.value.professionals, icon: 'wrench', to: '/users?role=professional', color: 'text-terracota' },
  { label: 'Usuarios bloqueados', value: stats.value.blocked, icon: 'ban', to: '/users?status=blocked', color: 'text-red-500' },
  { label: 'Denuncias pendientes', value: stats.value.pendingReports, icon: 'flag', to: '/reports', color: 'text-amarillo-dark' },
  { label: 'Retiros por transferir', value: stats.value.pendingWithdrawals, icon: 'wallet', to: '/withdrawals', color: 'text-azul-acero' },
  { label: 'Ganado por Zapp este mes', value: formatCurrency(stats.value.earnedThisMonth), icon: 'credit-card', to: '/payments', color: 'text-green-600' },
  { label: 'Premium activos', value: stats.value.activePremium, icon: 'bolt', to: '/subscriptions', color: 'text-amarillo-dark' },
  { label: 'Certificaciones aprobadas', value: stats.value.approvedCertifications, icon: 'check-circle', to: null, color: 'text-green-600' },
  { label: 'Certificaciones rechazadas', value: stats.value.rejectedCertifications, icon: 'x-circle', to: null, color: 'text-red-500' },
  { label: 'Certificaciones vencidas', value: stats.value.expiredCertifications, icon: 'hourglass', to: '/profile-validation', color: 'text-terracota' }
]
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Resumen</h1>
    <p class="text-sm text-azul-medio mb-6">Resumen general de la plataforma</p>

    <AppSpinner v-if="loading" class="py-16" />

    <div v-else class="grid grid-cols-2 lg:grid-cols-3 gap-4">
      <AppCard
        v-for="card in cards()"
        :key="card.label"
        :class="card.to ? 'cursor-pointer hover:shadow-md transition-shadow' : ''"
        @click="card.to && router.push(card.to)"
      >
        <!-- Ícono en un círculo del color de la tarjeta, como en la app -->
        <span :class="['w-10 h-10 mb-3 rounded-full bg-current/10 flex items-center justify-center', card.color]">
          <AppIcon :name="card.icon" :size="20" />
        </span>
        <p :class="['text-3xl font-bold', card.color]">{{ card.value }}</p>
        <p class="text-sm text-azul-medio mt-1">{{ card.label }}</p>
      </AppCard>
    </div>
  </div>
</template>