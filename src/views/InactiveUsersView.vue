<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import { timeAgo, daysSince } from '@/composables/useFormatters'
import type { Profile } from '@/types/database'
import AppSpinner from '@/components/AppSpinner.vue'
import AppButton from '@/components/AppButton.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'

const router = useRouter()
const toast = useToast()
const { log } = useAudit()

const users = ref<Profile[]>([])
const loading = ref(true)
const queuingId = ref<string | null>(null)
const minDays = ref(3)

const DEFAULT_MESSAGE = '¡Te extrañamos en Zapp! Volvé a la app y descubrí nuevos profesionales cerca tuyo.'

async function load() {
  loading.value = true
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('is_blocked', false)
    .order('last_seen_at', { ascending: true, nullsFirst: true })
  users.value = (data as Profile[]) ?? []
  loading.value = false
}

onMounted(load)

const inactiveUsers = computed(() =>
  users.value.filter(u => {
    const d = daysSince(u.last_seen_at)
    return d === null || d >= minDays.value
  })
)

async function queueNotification(user: Profile) {
  queuingId.value = user.id
  try {
    const { error } = await supabase.from('notification_queue').insert({
      user_id: user.id,
      title: '¡Te extrañamos!',
      message: DEFAULT_MESSAGE,
      type: 'inactivity'
    })
    if (error) throw new Error(error.message)
    await log('send_notification', user.id, { type: 'inactivity' })
    toast.success(`Notificación encolada para ${user.full_name}`)
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al encolar')
  } finally {
    queuingId.value = null
  }
}

async function queueAll() {
  for (const u of inactiveUsers.value) {
    await supabase.from('notification_queue').insert({
      user_id: u.id, title: '¡Te extrañamos!', message: DEFAULT_MESSAGE, type: 'inactivity'
    })
  }
  await log('send_notification', null, { type: 'inactivity_bulk', count: inactiveUsers.value.length })
  toast.success(`${inactiveUsers.value.length} notificaciones encoladas`)
}
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Usuarios inactivos</h1>
    <p class="text-sm text-azul-medio mb-6">
      Usuarios que no ingresan hace {{ minDays }}+ días. Encolá notificaciones push para reactivarlos.
    </p>

    <div class="flex items-center gap-3 mb-5">
      <label class="text-sm text-azul-medio">Inactivos hace al menos</label>
      <select v-model.number="minDays" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
        <option :value="3">3 días</option>
        <option :value="7">7 días</option>
        <option :value="15">15 días</option>
        <option :value="30">30 días</option>
      </select>
      <AppButton
        v-if="inactiveUsers.length"
        size="sm"
        class="ml-auto"
        @click="queueAll"
      >
        <AppIcon name="send" :size="14" />
        Encolar a todos ({{ inactiveUsers.length }})
      </AppButton>
    </div>

    <AppSpinner v-if="loading" class="py-16" />

    <AppEmptyState v-else-if="!inactiveUsers.length" icon="moon" title="No hay usuarios inactivos" :text="`Nadie lleva ${minDays} días o más sin entrar.`" />

    <div v-else class="bg-white rounded-xl border border-black/10 shadow-sm overflow-hidden">
      <table class="w-full text-sm">
        <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
          <tr>
            <th class="text-left font-semibold px-4 py-3">Usuario</th>
            <th class="text-left font-semibold px-4 py-3">Rol</th>
            <th class="text-left font-semibold px-4 py-3">Última conexión</th>
            <th class="text-right font-semibold px-4 py-3">Acción</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in inactiveUsers" :key="u.id" class="border-t border-azul-medio/10 hover:bg-crema/40 transition-colors">
            <td class="px-4 py-3">
              <button class="text-left font-medium text-dark hover:text-azul-acero" @click="router.push(`/users/${u.id}`)">
                {{ u.full_name }}
              </button>
              <p class="text-xs text-azul-medio">{{ u.email }}</p>
            </td>
            <td class="px-4 py-3">
              <AppBadge :color="u.role === 'professional' ? 'orange' : 'blue'">
                {{ u.role === 'professional' ? 'Profesional' : 'Cliente' }}
              </AppBadge>
            </td>
            <td class="px-4 py-3 text-azul-medio">{{ timeAgo(u.last_seen_at) }}</td>
            <td class="px-4 py-3 text-right">
              <AppButton size="sm" variant="ghost" :loading="queuingId === u.id" @click="queueNotification(u)">
                <AppIcon name="send" :size="14" />
                Notificar
              </AppButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
