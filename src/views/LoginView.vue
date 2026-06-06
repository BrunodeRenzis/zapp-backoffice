<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store'
import { useToast } from '@/composables/useToast'
import AppInput from '@/components/AppInput.vue'
import AppButton from '@/components/AppButton.vue'

const router = useRouter()
const auth = useAuthStore()
const toast = useToast()

const email = ref('')
const password = ref('')

async function submit() {
  if (!email.value || !password.value) return
  try {
    await auth.login(email.value, password.value)
    router.push('/dashboard')
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'Error al iniciar sesión')
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-dark px-4">
    <div class="w-full max-w-md">
      <div class="text-center mb-8">
        <span class="text-amarillo text-4xl font-bold">Z</span>
        <h1 class="text-2xl font-bold text-white mt-2">Zapp Backoffice</h1>
        <p class="text-sm text-white/50 mt-1">Acceso exclusivo para administradores</p>
      </div>

      <div class="bg-white rounded-xl p-6 shadow-xl">
        <form class="flex flex-col gap-4" @submit.prevent="submit">
          <AppInput v-model="email" label="Email" type="email" placeholder="admin@zapp.com" required />
          <AppInput v-model="password" label="Contraseña" type="password" placeholder="••••••••" required />
          <AppButton type="submit" full size="lg" :loading="auth.loading" class="mt-2">
            Ingresar
          </AppButton>
        </form>
      </div>

      <p class="text-center text-xs text-white/30 mt-6">
        Si no tenés acceso, contactá a un super administrador.
      </p>
    </div>
  </div>
</template>
