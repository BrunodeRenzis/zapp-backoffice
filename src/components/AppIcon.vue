<script setup lang="ts">
import { computed } from 'vue'
import { ICONS, type IconName } from '@/utils/icons'

// Ícono de línea, el mismo componente que la app (en lugar de emojis). Tabla de trazos: utils/icons.ts
// filled: rellena la forma con el color del texto (estrella de calificación)
const props = withDefaults(defineProps<{ name: IconName; size?: number; filled?: boolean }>(), { size: 16 })

const markup = computed(() => ICONS[props.name])
</script>

<template>
  <!-- markup sale de la tabla fija de utils/icons.ts, nunca de datos del usuario -->
  <svg
    aria-hidden="true"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    :fill="filled ? 'currentColor' : 'none'"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    class="shrink-0"
    v-html="markup"
  />
</template>
