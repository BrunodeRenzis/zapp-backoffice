<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth.store'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import { formatDate, timeAgo } from '@/composables/useFormatters'
import { withPeople } from '@/composables/useJobReports'
import type { Profile, Report } from '@/types/database'
import AppCard from '@/components/AppCard.vue'
import AppButton from '@/components/AppButton.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppDialog from '@/components/AppDialog.vue'

const props = defineProps<{ id: string }>()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const { log } = useAudit()

const user = ref<Profile | null>(null)
const reportsAgainst = ref<Report[]>([])
const loading = ref(true)
const processing = ref(false)
const showBlockModal = ref(false)
const blockReason = ref('')

// Estado de cada denuncia recibida, con los mismos nombres que el detalle de la denuncia
const reportStatus: Record<string, { color: 'yellow' | 'blue' | 'green' | 'red' | 'gray'; label: string }> = {
  pending: { color: 'yellow', label: 'Pendiente' },
  under_review: { color: 'blue', label: 'En revisión' },
  resolved: { color: 'green', label: 'Resuelta' },
  resolved_blocked: { color: 'red', label: 'Resuelta — bloqueado' },
  resolved_dismissed: { color: 'gray', label: 'Desestimada' }
}

async function load() {
  loading.value = true
  const [{ data: profile }, { data: reports }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', props.id).single(),
    supabase.from('reports').select('*')
      .eq('reported_id', props.id).order('created_at', { ascending: false })
  ])
  user.value = profile as Profile
  reportsAgainst.value = await withPeople((reports as Report[]) ?? [])
  loading.value = false
}

onMounted(load)

async function blockUser() {
  if (!user.value || !blockReason.value.trim()) return
  processing.value = true
  try {
    const { data, error } = await supabase.from('profiles').update({
      is_blocked: true,
      block_reason: blockReason.value.trim(),
      blocked_at: new Date().toISOString(),
      blocked_by: auth.user!.id
    }).eq('id', user.value.id).select('id')
    if (error) throw new Error(error.message)
    if (!data?.length) throw new Error('La base no dejó bloquear a este usuario')
    await log('block_user', user.value.id, { reason: blockReason.value.trim() })
    toast.success('Usuario bloqueado correctamente')
    showBlockModal.value = false
    blockReason.value = ''
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al bloquear')
  } finally {
    processing.value = false
  }
}

async function unblockUser() {
  if (!user.value) return
  processing.value = true
  try {
    const { data, error } = await supabase.from('profiles').update({
      is_blocked: false,
      block_reason: null,
      blocked_at: null,
      blocked_by: null
    }).eq('id', user.value.id).select('id')
    if (error) throw new Error(error.message)
    if (!data?.length) throw new Error('La base no dejó desbloquear a este usuario')
    await log('unblock_user', user.value.id, {})
    toast.success('Usuario desbloqueado')
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al desbloquear')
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

    <template v-else-if="user">
      <!-- Header -->
      <div class="flex items-start justify-between gap-4 mb-6">
        <div class="flex items-center gap-4">
          <div class="w-16 h-16 rounded-full bg-azul-acero/15 flex items-center justify-center text-2xl font-bold text-azul-acero">
            {{ user.full_name?.charAt(0)?.toUpperCase() ?? '?' }}
          </div>
          <div>
            <h1 class="text-2xl font-bold text-dark">{{ user.full_name }}</h1>
            <div class="flex items-center gap-2 mt-1">
              <AppBadge :color="user.role === 'professional' ? 'orange' : 'blue'">
                {{ user.role === 'professional' ? 'Profesional' : 'Cliente' }}
              </AppBadge>
              <AppBadge :color="user.is_blocked ? 'red' : 'green'">
                {{ user.is_blocked ? 'Bloqueado' : 'Activo' }}
              </AppBadge>
            </div>
          </div>
        </div>

        <AppButton v-if="!user.is_blocked" variant="danger" :loading="processing" @click="showBlockModal = true">
          <AppIcon name="ban" color="blanco" :size="16" />
          Bloquear usuario
        </AppButton>
        <AppButton v-else variant="secondary" :loading="processing" @click="unblockUser">
          <AppIcon name="lock-open" color="blanco" :size="16" />
          Desbloquear
        </AppButton>
      </div>

      <!-- Aviso de bloqueo -->
      <div v-if="user.is_blocked" class="mb-5 p-4 bg-red-50 border border-red-200 rounded-xl">
        <p class="font-semibold text-red-700 text-sm">Usuario bloqueado</p>
        <p class="text-sm text-red-600 mt-1">Motivo: {{ user.block_reason }}</p>
        <p class="text-xs text-red-400 mt-1">Bloqueado el {{ formatDate(user.blocked_at) }}</p>
      </div>

      <div class="grid grid-cols-2 gap-4 mb-6">
        <!-- Datos -->
        <AppCard>
          <h2 class="text-sm font-semibold text-dark mb-3">Información</h2>
          <dl class="flex flex-col gap-2 text-sm">
            <div class="flex justify-between"><dt class="text-azul-medio">Email</dt><dd class="text-dark">{{ user.email }}</dd></div>
            <div class="flex justify-between"><dt class="text-azul-medio">Teléfono</dt><dd class="text-dark">{{ user.phone ?? '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-azul-medio">DNI</dt><dd class="text-dark">{{ user.dni ?? '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-azul-medio">Ciudad</dt><dd class="text-dark">{{ [user.city, user.province].filter(Boolean).join(', ') || '—' }}</dd></div>
            <div v-if="user.professional_title" class="flex justify-between"><dt class="text-azul-medio">Título</dt><dd class="text-dark">{{ user.professional_title }}</dd></div>
          </dl>
        </AppCard>

        <!-- Métricas -->
        <AppCard>
          <h2 class="text-sm font-semibold text-dark mb-3">Métricas</h2>
          <dl class="flex flex-col gap-2 text-sm">
            <div class="flex justify-between"><dt class="text-azul-medio">Calificación</dt><dd class="flex items-center gap-1 text-dark"><AppIcon name="star-filled" color="amarillo" :size="14" /> {{ Number(user.rating_avg ?? 0).toFixed(1) }} ({{ user.rating_count }})</dd></div>
            <div class="flex justify-between"><dt class="text-azul-medio">Trabajos cancelados</dt><dd class="text-dark">{{ user.cancelled_jobs_count }}</dd></div>
            <div class="flex justify-between"><dt class="text-azul-medio">Última conexión</dt><dd class="text-dark">{{ timeAgo(user.last_seen_at) }}</dd></div>
            <div class="flex justify-between"><dt class="text-azul-medio">Registrado</dt><dd class="text-dark">{{ formatDate(user.created_at) }}</dd></div>
          </dl>
        </AppCard>
      </div>

      <!-- Denuncias recibidas -->
      <AppCard>
        <h2 class="text-sm font-semibold text-dark mb-3">
          Denuncias recibidas
          <span class="text-azul-medio font-normal">({{ reportsAgainst.length }})</span>
        </h2>
        <AppEmptyState v-if="!reportsAgainst.length" compact icon="flag" title="Sin denuncias" text="Este usuario no recibió ninguna denuncia." />
        <div v-else class="flex flex-col gap-2">
          <RouterLink
            v-for="r in reportsAgainst"
            :key="r.id"
            :to="`/reports/${r.id}`"
            class="flex items-center justify-between gap-3 p-3 rounded-lg border border-azul-medio/15 hover:bg-crema/40 text-left transition-colors"
          >
            <span class="block">
              <span class="block text-sm font-medium text-dark">{{ r.reason }}</span>
              <span class="block text-xs text-azul-medio">
                Por {{ (r as any).reporter?.full_name ?? 'usuario' }} · {{ timeAgo(r.created_at) }}
              </span>
            </span>
            <AppBadge :color="reportStatus[r.status]?.color ?? 'gray'">
              {{ reportStatus[r.status]?.label ?? r.status }}
            </AppBadge>
          </RouterLink>
        </div>
      </AppCard>
    </template>

    <!-- Modal bloqueo -->
    <AppDialog v-if="showBlockModal" title="Bloquear usuario" @close="showBlockModal = false">
      <p class="text-sm text-azul-medio mb-4">
        El usuario verá este mensaje al intentar ingresar. Escribí el motivo del bloqueo:
      </p>
      <textarea
        v-model="blockReason"
        rows="3"
        placeholder="Ej: Tu cuenta fue suspendida por incumplir las normas de la comunidad..."
        aria-label="Motivo del bloqueo"
        class="w-full rounded-md border border-azul-medio/25 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero resize-none mb-4"
      />
      <div class="flex gap-3">
        <AppButton variant="ghost" full @click="showBlockModal = false">Cancelar</AppButton>
        <AppButton variant="danger" full :loading="processing" :disabled="!blockReason.trim()" @click="blockUser">
          Bloquear
        </AppButton>
      </div>
    </AppDialog>
  </div>
</template>
