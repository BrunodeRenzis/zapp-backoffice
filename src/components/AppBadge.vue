<script setup lang="ts">
type Color = 'green' | 'red' | 'yellow' | 'blue' | 'gray' | 'orange'

withDefaults(defineProps<{ color?: Color }>(), { color: 'gray' })

const map: Record<Color, string> = {
  green:  'bg-green-100 text-green-700',
  red:    'bg-red-100 text-red-700',
  yellow: 'bg-amarillo/15 text-amarillo-dark',
  blue:   'bg-blue-100 text-azul-acero',
  gray:   'bg-azul-medio/10 text-azul-medio',
  orange: 'bg-orange-100 text-terracota'
}
</script>

<template>
  <span :class="['inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold', map[color]]">
    <slot />
  </span>
</template>
