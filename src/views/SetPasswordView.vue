<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/composables/useToast'
import AppInput from '@/components/AppInput.vue'
import AppButton from '@/components/AppButton.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import ZappLogo from '@/components/ZappLogo.vue'

const router = useRouter()
const toast = useToast()

const checking = ref(true)
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const submitted = ref(false)
const saving = ref(false)

function linkConError() {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const query = new URLSearchParams(window.location.search)
  return [hash, query].some((p) => p.has('error') || p.has('error_code'))
}

onMounted(async () => {
  if (!linkConError()) {
    const { data: { session } } = await supabase.auth.getSession()
    email.value = session?.user.email ?? ''
  }
  checking.value = false
})

const passwordError = computed(() => {
  if (!submitted.value) return ''
  if (password.value.length < 8 || !/[a-zA-Z]/.test(password.value) || !/\d/.test(password.value)) {
    return 'Al menos 8 caracteres, con letras y números'
  }
  return ''
})

const confirmError = computed(() => {
  if (!submitted.value) return ''
  return confirmPassword.value !== password.value ? 'Las contraseñas no coinciden' : ''
})

async function save() {
  submitted.value = true
  if (passwordError.value || confirmError.value) return
  saving.value = true
  try {
    const { error } = await supabase.auth.updateUser({ password: password.value })
    if (error) throw error
    toast.success('¡Listo! Ya podés usar tu contraseña para entrar')
    router.push('/dashboard')
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'No se pudo guardar la contraseña')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="min-h-screen flex items-center justify-center bg-azul-acero px-4">
    <div class="w-full max-w-md">
      <div class="text-center mb-8">
        <ZappLogo :size="56" decorative class="mx-auto" />
        <h1 class="text-2xl font-bold text-white mt-4">Creá tu contraseña</h1>
        <p class="text-sm text-white/75 mt-1">Para entrar al backoffice de Zapp</p>
      </div>

      <div class="bg-white rounded-xl p-6 shadow-xl">
        <AppSpinner v-if="checking" class="py-6" />

        <div v-else-if="!email" role="alert" class="flex flex-col gap-4">
          <p class="text-sm text-dark">
            El link venció o ya se usó. Pedile a un super admin que te invite de nuevo.
          </p>
          <AppButton variant="secondary" full @click="router.push('/login')">Ir a iniciar sesión</AppButton>
        </div>

        <form v-else novalidate class="flex flex-col gap-4" @submit.prevent="save">
          <p class="text-sm text-azul-medio">
            Cuenta: <span class="font-semibold text-dark">{{ email }}</span>
          </p>
          <AppInput
            v-model="password"
            label="Contraseña"
            type="password"
            placeholder="Mínimo 8 caracteres"
            :error="passwordError"
            required
          />
          <AppInput
            v-model="confirmPassword"
            label="Repetí la contraseña"
            type="password"
            :error="confirmError"
            required
          />
          <AppButton type="submit" full size="lg" :loading="saving" class="mt-2">
            Guardar y entrar
          </AppButton>
        </form>
      </div>
    </div>
  </main>
</template>
