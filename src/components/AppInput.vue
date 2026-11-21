<script setup lang="ts">
import { ref, computed, useId } from 'vue'
import AppIcon from '@/components/AppIcon.vue'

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
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="error ? `${inputId}-error` : undefined"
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
        aria-label="Mostrar contraseña"
        :aria-pressed="showPassword"
        class="group absolute right-3 top-1/2 -translate-y-1/2 rounded"
        @click="showPassword = !showPassword"
      >
        <AppIcon
          :name="showPassword ? 'eye-off' : 'eye'"
          color="azul-medio"
          :size="16"
          class="opacity-50 group-hover:opacity-100"
        />
      </button>
    </div>
    <p v-if="error" :id="`${inputId}-error`" class="text-xs text-red-500">{{ error }}</p>
  </div>
</template>
