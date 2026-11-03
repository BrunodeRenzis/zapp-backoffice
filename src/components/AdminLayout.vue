<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const navItems = computed(() => [
  { name: 'dashboard', to: '/dashboard', icon: '📊', label: 'Dashboard' },
  { name: 'users', to: '/users', icon: '👥', label: 'Usuarios' },
  { name: 'profile-validation', to: '/profile-validation', icon: '📄', label: 'Validacion de perfil y certificaciones' },
  { name: 'reports', to: '/reports', icon: '🚩', label: 'Denuncias' },
  { name: 'withdrawals', to: '/withdrawals', icon: '💸', label: 'Retiros' },
  { name: 'inactive', to: '/inactive', icon: '😴', label: 'Inactivos' },
  ...(auth.isSuperAdmin ? [{ name: 'admins', to: '/admins', icon: '🛡️', label: 'Administradores' }] : [])
])

function isActive(name: string): boolean {
  return String(route.name ?? '').startsWith(name)
}

async function logout() {
  await auth.logout()
  router.push('/login')
}
</script>

<template>
  <div class="flex min-h-screen">
    <!-- Sidebar -->
    <aside class="w-60 bg-dark text-white flex flex-col shrink-0">
      <div class="px-5 py-5 border-b border-white/10">
        <div class="flex items-center gap-2">
          <span class="text-amarillo text-2xl font-bold">Z</span>
          <div>
            <p class="font-bold leading-tight">Zapp Admin</p>
            <p class="text-[10px] text-white/50">Backoffice</p>
          </div>
        </div>
      </div>

      <nav class="flex-1 py-4 px-3 flex flex-col gap-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          :class="[
            'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
            isActive(item.name)
              ? 'bg-azul-acero text-white'
              : 'text-white/60 hover:text-white hover:bg-white/5'
          ]"
        >
          <span class="text-lg">{{ item.icon }}</span>
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="px-3 py-4 border-t border-white/10">
        <div class="px-3 mb-2">
          <p class="text-sm font-medium truncate">{{ auth.fullName }}</p>
          <p class="text-[10px] text-amarillo">
            {{ auth.isSuperAdmin ? 'Super Admin' : 'Admin' }}
          </p>
        </div>
        <button
          class="w-full text-left px-3 py-2 rounded-lg text-sm text-white/60 hover:text-white hover:bg-white/5 transition-colors"
          @click="logout"
        >
          🚪 Cerrar sesión
        </button>
      </div>
    </aside>

    <!-- Content -->
    <main class="flex-1 overflow-y-auto scrollbar-thin">
      <RouterView />
    </main>
  </div>
</template>
