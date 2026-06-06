import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase } from '@/lib/supabase'
import type { UserRole } from '@/types/database'

export const useAuthStore = defineStore('admin-auth', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const user = ref<any>(null)
  const roles = ref<UserRole[]>([])
  const fullName = ref<string>('')
  const initialized = ref(false)
  const loading = ref(false)

  const isAuthenticated = computed(() => !!user.value)
  const isAdmin = computed(() => roles.value.includes('admin') || roles.value.includes('super_admin'))
  const isSuperAdmin = computed(() => roles.value.includes('super_admin'))

  async function init() {
    const { data: { session } } = await supabase.auth.getSession()
    user.value = session?.user ?? null
    if (user.value) await fetchRoles()

    supabase.auth.onAuthStateChange(async (_event, session) => {
      user.value = session?.user ?? null
      if (user.value) {
        await fetchRoles()
      } else {
        roles.value = []
        fullName.value = ''
      }
    })

    initialized.value = true
  }

  async function fetchRoles() {
    if (!user.value) return
    const { data } = await supabase
      .from('user_roles')
      .select('role:roles(name), expires_at')
      .eq('user_id', user.value.id)
    const now = Date.now()
    roles.value = (data ?? [])
      .filter((r: any) => !r.expires_at || new Date(r.expires_at).getTime() > now)
      .map((r: any) => Array.isArray(r.role) ? r.role[0]?.name : r.role?.name)
      .filter(Boolean)

    // Nombre desde profiles (puede no existir si es admin puro)
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.value.id)
      .maybeSingle()
    fullName.value = profile?.full_name ?? user.value.email ?? 'Admin'
  }

  async function login(email: string, password: string) {
    loading.value = true
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      await fetchRoles()
      // Si no es admin, rechazar acceso al backoffice
      if (!isAdmin.value) {
        await supabase.auth.signOut()
        user.value = null
        roles.value = []
        throw new Error('No tenés permisos de administrador para acceder al backoffice.')
      }
    } finally {
      loading.value = false
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    user.value = null
    roles.value = []
    fullName.value = ''
  }

  return {
    user, roles, fullName, initialized, loading,
    isAuthenticated, isAdmin, isSuperAdmin,
    init, login, logout, fetchRoles
  }
})
