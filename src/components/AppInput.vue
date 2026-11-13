<script setup lang="ts">
import { ref, computed, useId } from 'vue'

const props = defineProps<{
  modelValue?: string | number
  label?: string
  placeholder?: string
  type?: string
  error?: string
  disabled?: boolean
  required?: boolean
}>()

defineEmits<{ 'update:modelValue': [value: string] }>()

const inputId = useId()
const showPassword = ref(false)
const isPassword = computed(() => props.type === 'password')
const resolvedType = computed(() =>
  isPassword.value ? (showPassword.value ? 'text' : 'password') : props.type ?? 'text'
)
</script>

<template>
  <div class="flex flex-col gap-1">
    <label v-if="label" :for="inputId" class="text-sm font-medium text-azul-medio">
      {{ label }}
      <span v-if="required" class="text-terracota ml-0.5">*</span>
    </label>
    <div class="relative">
      <input
        :id="inputId"
        :type="resolvedType"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
        :class="[
          'w-full rounded-md border bg-white px-3 py-2.5 text-sm text-dark placeholder:text-azul-medio/40 transition focus:outline-none focus:ring-2 focus:ring-azul-acero disabled:bg-crema-dark',
          isPassword ? 'pr-10' : '',
          error ? 'border-red-400 focus:ring-red-400' : 'border-azul-medio/25 hover:border-azul-medio/40'
        ]"
        @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      />
      <button
        v-if="isPassword"
        type="button"
        tabindex="-1"
        :aria-label="showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        :aria-pressed="showPassword"
        class="absolute right-3 top-1/2 -translate-y-1/2 text-azul-medio/50 hover:text-azul-medio"
        @click="showPassword = !showPassword"
      >
        <svg v-if="!showPassword" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
        </svg>
        <svg v-else class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
          <line x1="1" y1="1" x2="23" y2="23"/>
        </svg>
      </button>
    </div>
    <p v-if="error" class="text-xs text-red-500">{{ error }}</p>
  </div>
</template>
