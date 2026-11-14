<script setup lang="ts">
import spinner from '@/assets/iconos/spinner-azul-acero.svg'

withDefaults(defineProps<{ size?: 'sm' | 'md' }>(), { size: 'md' })
</script>

<template>
  <!-- role="status": el lector de pantalla avisa que está cargando -->
  <div class="flex justify-center" role="status">
    <img :src="spinner" alt="" :class="['animate-spin', size === 'sm' ? 'h-5 w-5' : 'h-8 w-8']" />
    <span class="sr-only">Cargando…</span>
  </div>
</template>
