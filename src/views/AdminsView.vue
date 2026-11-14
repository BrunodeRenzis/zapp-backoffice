<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth.store'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import AppCard from '@/components/AppCard.vue'
import AppButton from '@/components/AppButton.vue'
import AppInput from '@/components/AppInput.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import AppIcon from '@/components/AppIcon.vue'

interface AdminRow {
  user_id: string
  role_name: string
  full_name: string
  email: string
}

const auth = useAuthStore()
const toast = useToast()
const { log } = useAudit()

const admins = ref<AdminRow[]>([])
const loading = ref(true)
const granting = ref(false)
const grantEmail = ref('')

async function load() {
  loading.value = true
  const { data, error } = await supabase.rpc('get_admin_directory')
  if (error) {
    toast.error('Error al cargar administradores')
    admins.value = []
    loading.value = false
    return
  }
  admins.value = (data ?? []).map((row: any) => ({
    user_id: row.user_id,
    role_name: row.role_name,
    full_name: row.full_name ?? '(sin perfil en la app)',
    email: row.email
  }))
  loading.value = false
}

onMounted(load)

async function grantAdmin() {
  const email = grantEmail.value.trim().toLowerCase()
  if (!email) return
  granting.value = true
  try {
    // Buscar el usuario por email en profiles
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, full_name')
      .ilike('email', email)
      .maybeSingle()

    if (!profile) {
      throw new Error('No se encontró un usuario con ese email. Debe tener una cuenta en la app primero.')
    }

    const { data: role } = await supabase.from('roles').select('id').eq('name', 'admin').single()
    if (!role) throw new Error('No se encontró el rol admin.')

    const { error } = await supabase.from('user_roles').insert({
      user_id: profile.id,
      role_id: role.id,
      granted_by: auth.user!.id
    })
    if (error) {
      if (error.code === '23505') throw new Error('Ese usuario ya es administrador.')
      throw new Error(error.message)
    }

    await log('create_admin', profile.id, { granted_role: 'admin' })
    toast.success(`${profile.full_name} ahora es administrador`)
    grantEmail.value = ''
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al otorgar rol')
  } finally {
    granting.value = false
  }
}

async function revokeAdmin(row: AdminRow) {
  if (row.user_id === auth.user!.id) {
    toast.error('No podés revocarte el rol a vos mismo.')
    return
  }
  try {
    const { data: role } = await supabase.from('roles').select('id').eq('name', row.role_name).single()
    if (!role) throw new Error('No se encontró el rol.')
    const { error } = await supabase.from('user_roles')
      .delete().eq('user_id', row.user_id).eq('role_id', role.id)
    if (error) throw new Error(error.message)
    await log('revoke_admin', row.user_id, { revoked_role: row.role_name })
    toast.success('Rol revocado')
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al revocar')
  }
}
</script>

<template>
  <div class="p-8 max-w-3xl">
    <h1 class="text-2xl font-bold text-dark mb-1">Administradores</h1>
    <p class="text-sm text-azul-medio mb-6">Gestioná quién tiene acceso al backoffice</p>

    <!-- Otorgar rol -->
    <AppCard class="mb-6">
      <h2 class="text-sm font-semibold text-dark mb-1">Otorgar acceso de administrador</h2>
      <p class="text-xs text-azul-medio mb-3">
        El usuario debe tener una cuenta en la app. Ingresá su email para darle permisos de admin.
      </p>
      <form class="flex gap-3 items-end" @submit.prevent="grantAdmin">
        <div class="flex-1">
          <AppInput v-model="grantEmail" label="Email del usuario" type="email" placeholder="usuario@email.com" />
        </div>
        <AppButton type="submit" :loading="granting" :disabled="!grantEmail.trim()">
          Otorgar admin
        </AppButton>
      </form>
      <p class="flex items-start gap-1.5 text-[11px] text-azul-medio/80 mt-3">
        <AppIcon name="info" color="azul-medio" :size="14" class="mt-px opacity-80" />
        Para crear administradores nuevos sin cuenta en la app se necesita una Edge Function con service_role (pendiente).
      </p>
    </AppCard>

    <!-- Lista -->
    <AppSpinner v-if="loading" class="py-12" />

    <div v-else class="bg-white rounded-xl border border-black/10 shadow-sm overflow-hidden">
      <table class="w-full text-sm">
        <caption class="sr-only">Administradores</caption>
        <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
          <tr>
            <th scope="col" class="text-left font-semibold px-4 py-3">Nombre</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Email</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Rol</th>
            <th scope="col" class="text-right font-semibold px-4 py-3">Acción</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in admins" :key="row.user_id + row.role_name" class="border-t border-azul-medio/10">
            <td class="px-4 py-3 font-medium text-dark">{{ row.full_name }}</td>
            <td class="px-4 py-3 text-azul-medio">{{ row.email }}</td>
            <td class="px-4 py-3">
              <AppBadge :color="row.role_name === 'super_admin' ? 'yellow' : 'blue'">
                {{ row.role_name === 'super_admin' ? 'Super Admin' : 'Admin' }}
              </AppBadge>
            </td>
            <td class="px-4 py-3 text-right">
              <button
                v-if="row.role_name !== 'super_admin' && row.user_id !== auth.user!.id"
                class="text-xs text-red-500 hover:underline"
                @click="revokeAdmin(row)"
              >
                Revocar
              </button>
              <span v-else class="text-xs text-azul-medio/40">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
