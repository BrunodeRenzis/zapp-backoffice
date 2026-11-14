<script setup lang="ts">
import { ref, useId, onMounted, onBeforeUnmount } from 'vue'

// Ventana de confirmación. Al abrirse lleva el foco adentro (al primer campo o, si no hay, a la
// ventana, así el lector de pantalla lee el título), lo mantiene adentro con Tab, se cierra con
// Escape o tocando afuera y, al cerrarse, devuelve el foco al botón que la abrió.
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()

const titleId = useId()
const panel = ref<HTMLElement | null>(null)
let opener: HTMLElement | null = null

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !panel.value) return
  const items = [...panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)]
  if (!items.length) {
    event.preventDefault()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement
  if (event.shiftKey && (active === first || active === panel.value)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || !panel.value.contains(active))) {
    event.preventDefault()
    first.focus()
  }
}

onMounted(() => {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const field = panel.value?.querySelector<HTMLElement>('input, select, textarea')
  ;(field ?? panel.value)?.focus()
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  // Si el botón ya no está (por ejemplo, la fila cambió de estado), el foco queda donde lo deje el navegador
  if (opener?.isConnected) opener.focus()
})
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40" @click.self="emit('close')">
    <div
      ref="panel"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="titleId"
      tabindex="-1"
      class="bg-white rounded-xl p-6 w-full max-w-md mx-4 shadow-xl focus:outline-none"
    >
      <h2 :id="titleId" class="text-lg font-bold text-dark mb-1">{{ title }}</h2>
      <slot />
    </div>
  </div>
</template>
