<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'
import type { IconName } from '@/utils/icons'
import AppIcon from '@/components/AppIcon.vue'
import ZappLogo from '@/components/ZappLogo.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const navItems = computed((): { name: string; to: string; icon: IconName; label: string }[] => [
  { name: 'dashboard', to: '/dashboard', icon: 'layout-dashboard', label: 'Resumen' },
  { name: 'users', to: '/users', icon: 'users', label: 'Usuarios' },
  { name: 'profile-validation', to: '/profile-validation', icon: 'certificate', label: 'Validación de perfil y certificaciones' },
  { name: 'reports', to: '/reports', icon: 'flag', label: 'Denuncias' },
  { name: 'withdrawals', to: '/withdrawals', icon: 'wallet', label: 'Retiros' },
  { name: 'payments', to: '/payments', icon: 'credit-card', label: 'Pagos y comisiones' },
  { name: 'subscriptions', to: '/subscriptions', icon: 'bolt', label: 'Premium' },
  { name: 'inactive', to: '/inactive', icon: 'moon', label: 'Inactivos' },
  ...(auth.isSuperAdmin ? [{ name: 'admins', to: '/admins', icon: 'shield' as IconName, label: 'Administradores' }] : [])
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
    <!-- Sidebar: azul acero como las barras de la app -->
    <aside class="w-60 bg-azul-acero text-white flex flex-col shrink-0">
      <div class="px-5 py-5 border-b border-white/15">
        <div class="flex items-center gap-3">
          <ZappLogo :size="30" />
          <div>
            <p class="font-bold leading-tight">Zapp Admin</p>
            <p class="text-[11px] text-white/70">Backoffice</p>
          </div>
        </div>
      </div>

      <nav class="flex-1 py-4 px-3 flex flex-col gap-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          :class="[
            'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors',
            // Activo: píldora amarilla, como la barra de navegación de la app
            isActive(item.name)
              ? 'bg-amarillo text-dark font-bold'
              : 'text-white/80 font-semibold hover:text-white hover:bg-white/10'
          ]"
          :aria-current="isActive(item.name) ? 'page' : undefined"
        >
          <AppIcon :name="item.icon" :size="20" />
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="px-3 py-4 border-t border-white/15">
        <div class="px-3 mb-2">
          <p class="text-sm font-semibold truncate">{{ auth.fullName }}</p>
          <p class="text-[11px] font-semibold text-amarillo">
            {{ auth.isSuperAdmin ? 'Super Admin' : 'Admin' }}
          </p>
        </div>
        <button
          class="w-full flex items-center gap-3 text-left px-3 py-2 rounded-xl text-sm font-semibold text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          @click="logout"
        >
          <AppIcon name="log-out" :size="18" />
          Cerrar sesión
        </button>
      </div>
    </aside>

    <!-- Content -->
    <main class="flex-1 overflow-y-auto scrollbar-thin">
      <RouterView />
    </main>
  </div>
</template>
