<script setup lang="ts">
import { ref, nextTick, onBeforeUnmount } from 'vue'
import AppIcon from '@/components/AppIcon.vue'

// Rubros de un profesional en una celda de tabla. Si tiene uno, se muestra como texto; si tiene más,
// el primero es un desplegable que muestra los otros. La lista se dibuja fuera de la tabla (Teleport)
// para que no la corte el scroll de la tabla; se cierra con un clic afuera, Escape o al desplazarse.
defineProps<{ categories: string[] }>()

const open = ref(false)
const button = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const pos = ref({ top: 0, left: 0 })
// Nombre completo al pasar el mouse, solo si está cortado con "…" y con la lista cerrada
// (el cartel del navegador tapaba la lista)
const label = ref<HTMLElement | null>(null)
const hint = ref<string | undefined>(undefined)
function updateHint(name: string | undefined) {
  const el = label.value
  hint.value = !open.value && el && el.scrollWidth > el.clientWidth ? name : undefined
}

function onPointer(e: PointerEvent) {
  const target = e.target as Node
  if (panel.value?.contains(target) || button.value?.contains(target)) return
  close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
function listen(on: boolean) {
  const method = on ? 'addEventListener' : 'removeEventListener'
  document[method]('pointerdown', onPointer as EventListener)
  document[method]('keydown', onKey as EventListener)
  window[method]('scroll', close, true)
  window[method]('resize', close)
}

function close() {
  if (!open.value) return
  open.value = false
  listen(false)
}

async function toggle() {
  if (open.value) return close()
  const box = button.value?.getBoundingClientRect()
  if (!box) return
  pos.value = { top: box.bottom + 6, left: box.left }
  open.value = true
  hint.value = undefined
  listen(true)
  // Si no entra abajo, se abre hacia arriba
  await nextTick()
  const height = panel.value?.offsetHeight ?? 0
  if (pos.value.top + height > window.innerHeight - 8) pos.value = { top: box.top - height - 6, left: box.left }
}

onBeforeUnmount(() => listen(false))
</script>

<template>
  <span v-if="categories.length <= 1" class="block truncate" :title="categories[0]">{{ categories[0] ?? '—' }}</span>

  <button
    v-else
    ref="button"
    type="button"
    :aria-expanded="open"
    :aria-label="`${categories[0]}: ver los otros ${categories.length - 1} rubros`"
    :title="hint"
    class="flex max-w-full items-center gap-1 text-left transition-colors"
    :class="open ? 'text-azul-acero' : 'text-dark hover:text-azul-acero'"
    @click.stop="toggle"
    @mouseenter="updateHint(categories[0])"
  >
    <span ref="label" class="truncate">{{ categories[0] }}</span>
    <AppIcon
      name="chevron-right"
      :size="13"
      class="shrink-0 text-azul-acero transition-transform"
      :class="open ? '-rotate-90' : 'rotate-90'"
    />
  </button>

  <Teleport to="body">
    <div
      v-if="open"
      ref="panel"
      role="dialog"
      aria-label="Otros rubros del profesional"
      class="fixed z-50 min-w-44 max-w-64 rounded-xl border border-black/10 bg-white p-1.5 shadow-lg"
      :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
    >
      <p class="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-azul-medio">
        También ofrece
      </p>
      <ul>
        <li v-for="category in categories.slice(1)" :key="category" class="rounded-lg px-2.5 py-1.5 text-sm text-dark">
          {{ category }}
        </li>
      </ul>
    </div>
  </Teleport>
</template>
