<script setup lang="ts">
import logo from '@/assets/logo-zapp.svg'

withDefaults(defineProps<{ size?: number; decorative?: boolean }>(), { size: 32, decorative: false })
</script>

<template>
  <img :src="logo" :alt="decorative ? '' : 'Zapp'" :width="size" :height="Math.round(size * 1609 / 1393)" />
</template>
