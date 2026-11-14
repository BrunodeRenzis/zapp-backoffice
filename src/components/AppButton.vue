<script setup lang="ts">
import spinnerDark from '@/assets/iconos/spinner-dark.svg'
import spinnerBlanco from '@/assets/iconos/spinner-blanco.svg'
import spinnerAzulMedio from '@/assets/iconos/spinner-azul-medio.svg'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

// Spinner de carga del color del texto de cada variante
const SPINNERS: Record<Variant, string> = {
  primary: spinnerDark,
  secondary: spinnerBlanco,
  danger: spinnerBlanco,
  ghost: spinnerAzulMedio
}

withDefaults(defineProps<{
  variant?: Variant
  size?: Size
  loading?: boolean
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  full?: boolean
}>(), {
  variant: 'primary',
  size: 'md',
  type: 'button'
})
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :class="[
      'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed rounded-button',
      full ? 'w-full' : '',
      {
        'bg-amarillo hover:bg-amarillo-dark text-dark focus-visible:ring-amarillo': variant === 'primary',
        'bg-azul-acero hover:bg-azul-acero-dark text-white focus-visible:ring-azul-acero': variant === 'secondary',
        'bg-transparent hover:bg-crema-dark text-azul-medio border border-current': variant === 'ghost',
        'bg-red-500 hover:bg-red-600 text-white focus-visible:ring-red-500': variant === 'danger',
        'px-3 py-1.5 text-sm': size === 'sm',
        'px-4 py-2.5 text-sm': size === 'md',
        'px-6 py-3.5 text-base': size === 'lg'
      }
    ]"
  >
    <img v-if="loading" :src="SPINNERS[variant]" alt="" class="animate-spin h-4 w-4 shrink-0" />
    <slot />
  </button>
</template>
