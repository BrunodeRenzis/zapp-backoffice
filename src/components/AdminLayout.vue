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
  ...(auth.isSuperAdmin ? [{ name: 'admins', to: '/admins', icon: 'shield' as IconName, label: 'Administradores' }] : [])
])

// Activo también en los detalles (/users/:id marca Usuarios); antes se comparaba el nombre de la
// ruta y user-detail o report-detail no marcaban su sección
function isActive(to: string): boolean {
  return route.path === to || route.path.startsWith(`${to}/`)
}

// "page" en la pantalla misma; "true" en un detalle de esa sección
function current(to: string): 'page' | 'true' | undefined {
  if (route.path === to) return 'page'
  return isActive(to) ? 'true' : undefined
}

async function logout() {
  await auth.logout()
  router.push('/login')
}
</script>

<template>
  <div class="flex min-h-screen">
    <!-- Con el teclado, el primer Tab muestra este enlace para saltear el menú -->
    <a
      href="#contenido"
      class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-amarillo focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-dark"
    >
      Ir al contenido
    </a>

    <!-- Sidebar: azul acero como las barras de la app -->
    <aside class="w-60 bg-azul-acero text-white flex flex-col shrink-0">
      <div class="px-5 py-5 border-b border-white/15">
        <div class="flex items-center gap-3">
          <ZappLogo :size="30" decorative />
          <div>
            <p class="font-bold leading-tight">Zapp Admin</p>
            <p class="text-[11px] text-white/70">Backoffice</p>
          </div>
        </div>
      </div>

      <nav aria-label="Menú principal" class="flex-1 py-4 px-3 flex flex-col gap-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          :class="[
            'group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors',
            // Activo: píldora amarilla, como la barra de navegación de la app
            isActive(item.to)
              ? 'bg-amarillo text-dark font-bold'
              : 'text-white/80 font-semibold hover:text-white hover:bg-white/10'
          ]"
          :aria-current="current(item.to)"
        >
          <!-- Inactivo: ícono blanco al 80 %, como el texto; al pasar el mouse, entero -->
          <AppIcon
            :name="item.icon"
            :color="isActive(item.to) ? 'dark' : 'blanco'"
            :size="20"
            :class="isActive(item.to) ? '' : 'opacity-80 group-hover:opacity-100'"
          />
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
          type="button"
          class="group w-full flex items-center gap-3 text-left px-3 py-2 rounded-xl text-sm font-semibold text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          @click="logout"
        >
          <AppIcon name="log-out" color="blanco" :size="18" class="opacity-80 group-hover:opacity-100" />
          Cerrar sesión
        </button>
      </div>
    </aside>

    <!-- Content -->
    <main id="contenido" tabindex="-1" class="flex-1 overflow-y-auto scrollbar-thin focus:outline-none">
      <RouterView />
    </main>
  </div>
</template>
