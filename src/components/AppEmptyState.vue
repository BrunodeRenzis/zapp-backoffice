<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue'
import type { IconName } from '@/utils/icons'

// Estado vacío, el mismo de la app: ícono en círculo, título, texto opcional (prop o slot "text")
// y una acción opcional (slot por defecto). compact: dentro de una tarjeta, con menos aire.
withDefaults(defineProps<{ icon: IconName; title: string; text?: string; compact?: boolean }>(), { compact: false })
</script>

<template>
  <div class="flex flex-col items-center text-center" :class="compact ? 'px-6 py-6' : 'px-8 py-16'">
    <span
      class="rounded-full bg-azul-acero/10 flex items-center justify-center mb-3"
      :class="compact ? 'w-11 h-11' : 'w-14 h-14'"
    >
      <AppIcon :name="icon" color="azul-acero" :size="compact ? 20 : 26" />
    </span>
    <p class="font-semibold text-dark" :class="compact ? 'text-sm' : 'text-base'">{{ title }}</p>
    <p v-if="text || $slots.text" class="text-sm text-azul-medio mt-1 leading-relaxed max-w-xs">
      <slot name="text">{{ text }}</slot>
    </p>
    <div v-if="$slots.default" class="mt-4">
      <slot />
    </div>
  </div>
</template>
