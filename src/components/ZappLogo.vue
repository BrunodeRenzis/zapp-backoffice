<script setup lang="ts">
import logo from '@/assets/logo-zapp.svg'

// Logo de Zapp (la Z), el mismo de la app: zapp-pwa/src/assets/logo.svg
// decorative: cuando al lado ya dice "Zapp", así el lector de pantalla no lo repite
withDefaults(defineProps<{ size?: number; decorative?: boolean }>(), { size: 32, decorative: false })
</script>

<template>
  <img :src="logo" :alt="decorative ? '' : 'Zapp'" :width="size" :height="Math.round(size * 1609 / 1393)" />
</template>
