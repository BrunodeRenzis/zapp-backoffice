<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { IconColor, IconName } from '@/utils/icons'
import AppIcon from '@/components/AppIcon.vue'

// Tarjeta de un dato (Resumen, Premium): ícono en un círculo de color a la izquierda, el número en el
// color del texto y la etiqueta debajo. Con `to` es un enlace a esa pantalla y muestra la flecha.
export type StatTone = 'amarillo' | 'azul' | 'terracota' | 'verde' | 'rojo'

defineProps<{
  icon: IconName
  // Color del ícono y de su círculo
  tone: StatTone
  value: string | number
  label: string
  // Detalle opcional debajo de la etiqueta
  hint?: string
  // Pantalla que abre al tocarla
  to?: string
}>()

const TONES: Record<StatTone, { circle: string; icon: IconColor }> = {
  amarillo: { circle: 'bg-amarillo-dark/10', icon: 'amarillo-dark' },
  azul: { circle: 'bg-azul-acero/10', icon: 'azul-acero' },
  terracota: { circle: 'bg-terracota/10', icon: 'terracota' },
  verde: { circle: 'bg-green-600/10', icon: 'green-600' },
  rojo: { circle: 'bg-red-500/10', icon: 'red-500' }
}
</script>

<template>
  <!-- Centrado vertical: si en la fila hay una tarjeta más alta (con detalle), las demás quedan alineadas -->
  <component
    :is="to ? RouterLink : 'div'"
    :to="to"
    :class="[
      'flex items-center bg-white rounded-xl border border-black/10 p-4 shadow-sm',
      to ? 'hover:shadow-md transition-shadow' : ''
    ]"
  >
    <div class="flex w-full items-center gap-4">
      <span :class="['w-12 h-12 rounded-full flex items-center justify-center shrink-0', TONES[tone].circle]">
        <AppIcon :name="icon" :color="TONES[tone].icon" :size="22" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-2xl font-bold text-dark leading-tight">{{ value }}</p>
        <p class="text-sm text-azul-medio mt-0.5 leading-snug">{{ label }}</p>
        <p v-if="hint" class="text-xs text-azul-medio/80 mt-0.5">{{ hint }}</p>
      </div>
      <AppIcon v-if="to" name="chevron-right" color="azul-medio" :size="18" class="opacity-50" />
    </div>
  </component>
</template>
