<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/types/database'
import { timeAgo, daysSince } from '@/composables/useFormatters'
import AppSpinner from '@/components/AppSpinner.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'

const route = useRoute()
const router = useRouter()

const users = ref<Profile[]>([])
const loading = ref(true)
const search = ref('')

const roleFilter = ref<'all' | 'client' | 'professional'>(
  (route.query.role as any) ?? 'all'
)
const statusFilter = ref<'all' | 'active' | 'blocked'>(
  (route.query.status as any) ?? 'all'
)
// Sin entrar hace N días o más (los que nunca entraron también cuentan)
const lastSeenFilter = ref<'all' | '7' | '15' | '30'>('all')

async function load() {
  loading.value = true
  let query = supabase.from('profiles').select('*').order('created_at', { ascending: false })

  if (roleFilter.value !== 'all') query = query.eq('role', roleFilter.value)
  if (statusFilter.value === 'blocked') query = query.eq('is_blocked', true)
  if (statusFilter.value === 'active') query = query.eq('is_blocked', false)

  const { data } = await query
  users.value = (data as Profile[]) ?? []
  loading.value = false
}

onMounted(load)
watch([roleFilter, statusFilter], load)

const filtered = computed(() => {
  let list = users.value
  if (lastSeenFilter.value !== 'all') {
    const min = Number(lastSeenFilter.value)
    list = list.filter(u => {
      const d = daysSince(u.last_seen_at)
      return d === null || d >= min
    })
  }
  if (!search.value.trim()) return list
  const q = search.value.toLowerCase()
  return list.filter(u =>
    u.full_name?.toLowerCase().includes(q) ||
    u.email?.toLowerCase().includes(q) ||
    u.dni?.includes(q)
  )
})
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Usuarios</h1>
    <p class="text-sm text-azul-medio mb-6">{{ filtered.length }} {{ filtered.length === 1 ? 'usuario' : 'usuarios' }}</p>

    <!-- Filtros -->
    <div class="flex flex-wrap items-center gap-3 mb-5">
      <input
        v-model="search"
        type="text"
        placeholder="Buscar por nombre, email o DNI..."
        aria-label="Buscar usuarios por nombre, email o DNI"
        class="flex-1 min-w-60 rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero"
      />
      <select v-model="roleFilter" aria-label="Rol" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
        <option value="all">Todos los roles</option>
        <option value="client">Clientes</option>
        <option value="professional">Profesionales</option>
      </select>
      <select v-model="statusFilter" aria-label="Estado de la cuenta" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
        <option value="all">Todos los estados</option>
        <option value="active">Activos</option>
        <option value="blocked">Bloqueados</option>
      </select>
      <select v-model="lastSeenFilter" aria-label="Última conexión" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
        <option value="all">Cualquier última conexión</option>
        <option value="7">Sin entrar hace 7 días o más</option>
        <option value="15">Sin entrar hace 15 días o más</option>
        <option value="30">Sin entrar hace 30 días o más</option>
      </select>
    </div>

    <AppSpinner v-if="loading" class="py-16" />

    <AppEmptyState v-else-if="!filtered.length" icon="search" title="No se encontraron usuarios" text="Probá con otra búsqueda o con otros filtros." />

    <!-- Tabla -->
    <div v-else class="bg-white rounded-xl border border-black/10 shadow-sm overflow-hidden">
      <table class="w-full text-sm">
        <caption class="sr-only">Usuarios</caption>
        <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
          <tr>
            <th scope="col" class="text-left font-semibold px-4 py-3">Nombre</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Email</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">DNI</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Rol</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Puntaje</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Última conexión</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Estado</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="u in filtered"
            :key="u.id"
            class="border-t border-azul-medio/10 hover:bg-crema/40 cursor-pointer transition-colors"
            @click="router.push(`/users/${u.id}`)"
          >
            <td class="px-4 py-3 font-medium text-dark">
              <RouterLink :to="`/users/${u.id}`" class="hover:underline focus-visible:underline" @click.stop>{{ u.full_name }}</RouterLink>
            </td>
            <td class="px-4 py-3 text-azul-medio">{{ u.email }}</td>
            <td class="px-4 py-3 text-azul-medio whitespace-nowrap">{{ u.dni || '—' }}</td>
            <td class="px-4 py-3">
              <AppBadge :color="u.role === 'professional' ? 'orange' : 'blue'">
                {{ u.role === 'professional' ? 'Profesional' : 'Cliente' }}
              </AppBadge>
            </td>
            <td class="px-4 py-3 text-azul-medio"><span class="inline-flex items-center gap-1"><AppIcon name="star-filled" color="amarillo" :size="14" /> {{ Number(u.rating_avg ?? 0).toFixed(1) }}</span></td>
            <td class="px-4 py-3 text-azul-medio">{{ timeAgo(u.last_seen_at) }}</td>
            <td class="px-4 py-3">
              <AppBadge :color="u.is_blocked ? 'red' : 'green'">
                {{ u.is_blocked ? 'Bloqueado' : 'Activo' }}
              </AppBadge>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
