<script setup lang="ts">
import { computed } from 'vue'
import type { IconColor, IconName } from '@/utils/icons'

// Ícono de línea como imagen: src/assets/iconos/<name>-<color>.svg. Es decorativo (alt vacío):
// el texto de al lado o el aria-label del botón dice qué es.
const ICONOS = import.meta.glob<string>('../assets/iconos/*.svg', { eager: true, import: 'default' })

const props = withDefaults(defineProps<{ name: IconName; color?: IconColor; size?: number }>(), {
  color: 'azul-acero',
  size: 16
})

const src = computed(() => {
  const file = ICONOS[`../assets/iconos/${props.name}-${props.color}.svg`]
  if (!file && import.meta.env.DEV) {
    console.warn(`Falta el ícono ${props.name}-${props.color}.svg en src/assets/iconos`)
  }
  return file
})
</script>

<template>
  <img :src="src" alt="" :width="size" :height="size" class="shrink-0" />
</template>
