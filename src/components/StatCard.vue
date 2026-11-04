<script setup lang="ts">
import type { IconName } from '@/utils/icons'
import AppCard from '@/components/AppCard.vue'
import AppIcon from '@/components/AppIcon.vue'

// Tarjeta de un dato (Resumen, Premium): ícono en un círculo de color a la izquierda, el número en el
// color del texto y la etiqueta debajo. clickable: muestra la flecha (el clic lo maneja quien la usa).
withDefaults(defineProps<{
  icon: IconName
  // Clase de color del ícono, por ejemplo text-green-600
  color: string
  value: string | number
  label: string
  // Detalle opcional debajo de la etiqueta
  hint?: string
  clickable?: boolean
}>(), { clickable: false })
</script>

<template>
  <!-- Centrado vertical: si en la fila hay una tarjeta más alta (con detalle), las demás quedan alineadas -->
  <AppCard :class="['flex items-center', clickable ? 'cursor-pointer hover:shadow-md transition-shadow' : '']">
    <div class="flex w-full items-center gap-4">
      <span :class="['w-12 h-12 rounded-full bg-current/10 flex items-center justify-center shrink-0', color]">
        <AppIcon :name="icon" :size="22" />
      </span>
      <div class="min-w-0 flex-1">
        <p class="text-2xl font-bold text-dark leading-tight">{{ value }}</p>
        <p class="text-sm text-azul-medio mt-0.5 leading-snug">{{ label }}</p>
        <p v-if="hint" class="text-xs text-azul-medio/80 mt-0.5">{{ hint }}</p>
      </div>
      <AppIcon v-if="clickable" name="chevron-right" :size="18" class="text-azul-medio/50" />
    </div>
  </AppCard>
</template>
