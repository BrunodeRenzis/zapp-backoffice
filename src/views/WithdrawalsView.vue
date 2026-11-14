<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/composables/useToast'
import { useAudit } from '@/composables/useAudit'
import { timeAgo, formatDate, formatCurrency } from '@/composables/useFormatters'
import type { WithdrawalRequest, WithdrawalStatus } from '@/types/database'
import AppSpinner from '@/components/AppSpinner.vue'
import AppBadge from '@/components/AppBadge.vue'
import AppButton from '@/components/AppButton.vue'
import AppEmptyState from '@/components/AppEmptyState.vue'
import AppDialog from '@/components/AppDialog.vue'

// Pedidos de retiro de los profesionales: alguien de Zapp transfiere desde MercadoPago y lo marca acá.
// Al rechazar, el monto vuelve solo al saldo del profesional (supabase/sql/16 de la app).
const toast = useToast()
const { log } = useAudit()

const withdrawals = ref<WithdrawalRequest[]>([])
const loading = ref(true)
// Todos por defecto; la tarjeta del Resumen abre con ?filtro=por-transferir
const statusFilter = ref<'all' | WithdrawalStatus>(useRoute().query.filtro === 'por-transferir' ? 'requested' : 'all')
const processing = ref(false)
// Pedido y decisión que se están confirmando
const current = ref<WithdrawalRequest | null>(null)
const decision = ref<'paid' | 'rejected'>('paid')
const note = ref('')

const statusBadge: Record<WithdrawalStatus, { color: any; label: string }> = {
  requested: { color: 'yellow', label: 'Por transferir' },
  paid:      { color: 'green',  label: 'Transferido' },
  rejected:  { color: 'red',    label: 'Rechazado' }
}

const filtered = computed(() =>
  statusFilter.value === 'all' ? withdrawals.value : withdrawals.value.filter(w => w.status === statusFilter.value)
)
const pendingTotal = computed(() =>
  withdrawals.value.filter(w => w.status === 'requested').reduce((sum, w) => sum + Number(w.amount), 0)
)

async function load() {
  loading.value = true
  const { data } = await supabase
    .from('withdrawal_requests')
    .select('*, professional:profiles(full_name, email)')
    .order('created_at', { ascending: false })
  withdrawals.value = (data as WithdrawalRequest[]) ?? []
  loading.value = false
}

onMounted(load)

async function copyDestination(destination: string) {
  try {
    await navigator.clipboard.writeText(destination)
    toast.success('CVU o alias copiado')
  } catch {
    toast.error('No se pudo copiar')
  }
}

function open(withdrawal: WithdrawalRequest, chosen: 'paid' | 'rejected') {
  current.value = withdrawal
  decision.value = chosen
  note.value = ''
}

async function confirm() {
  if (!current.value) return
  if (decision.value === 'rejected' && !note.value.trim()) {
    toast.error('Escribí el motivo del rechazo')
    return
  }
  processing.value = true
  try {
    const { error } = await supabase.rpc('admin_resolve_withdrawal', {
      p_id: current.value.id,
      p_decision: decision.value,
      p_note: note.value.trim() || null
    })
    if (error) throw new Error(error.message)

    await log('resolve_withdrawal', current.value.professional_id, {
      withdrawal_id: current.value.id, decision: decision.value, amount: current.value.amount
    })
    toast.success(decision.value === 'paid' ? 'Retiro marcado como transferido' : 'Retiro rechazado: el monto volvió al saldo')
    current.value = null
    await load()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : 'No se pudo resolver el retiro')
  } finally {
    processing.value = false
  }
}
</script>

<template>
  <div class="p-8">
    <h1 class="text-2xl font-bold text-dark mb-1">Retiros</h1>
    <p class="text-sm text-azul-medio mb-6">
      {{ filtered.length }} {{ filtered.length === 1 ? 'pedido' : 'pedidos' }} · {{ formatCurrency(pendingTotal) }} por transferir
    </p>

    <div class="flex gap-3 mb-5">
      <select v-model="statusFilter" aria-label="Estado del retiro" class="rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero">
        <option value="all">Todos</option>
        <option value="requested">Por transferir</option>
        <option value="paid">Transferidos</option>
        <option value="rejected">Rechazados</option>
      </select>
    </div>

    <AppSpinner v-if="loading" class="py-16" />

    <AppEmptyState v-else-if="!filtered.length" icon="wallet" title="No hay pedidos de retiro con ese filtro" />

    <div v-else class="bg-white rounded-xl border border-black/10 shadow-sm overflow-hidden">
      <table class="w-full text-sm">
        <caption class="sr-only">Pedidos de retiro</caption>
        <thead class="bg-crema-dark/50 text-azul-medio text-xs uppercase">
          <tr>
            <th scope="col" class="text-left font-semibold px-4 py-3">Profesional</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Monto</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">CVU o alias</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Pedido</th>
            <th scope="col" class="text-left font-semibold px-4 py-3">Estado</th>
            <th scope="col" class="px-4 py-3"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="w in filtered" :key="w.id" class="border-t border-azul-medio/10 align-top">
            <td class="px-4 py-3">
              <RouterLink :to="`/users/${w.professional_id}`" class="block font-medium text-dark hover:text-azul-acero">
                {{ w.professional?.full_name ?? '—' }}
              </RouterLink>
              <span class="block text-xs text-azul-medio">{{ w.professional?.email }}</span>
            </td>
            <td class="px-4 py-3 font-semibold text-dark">{{ formatCurrency(Number(w.amount)) }}</td>
            <td class="px-4 py-3">
              <span class="font-mono text-dark">{{ w.destination }}</span>
              <button
                type="button"
                class="ml-2 text-xs text-azul-acero hover:underline"
                :aria-label="`Copiar el CVU o alias de ${w.professional?.full_name ?? 'este pedido'}`"
                @click="copyDestination(w.destination)"
              >
                Copiar
              </button>
            </td>
            <td class="px-4 py-3 text-azul-medio">{{ timeAgo(w.created_at) }}</td>
            <td class="px-4 py-3">
              <AppBadge :color="statusBadge[w.status].color">{{ statusBadge[w.status].label }}</AppBadge>
              <p v-if="w.resolved_at" class="text-xs text-azul-medio mt-1">{{ formatDate(w.resolved_at) }}</p>
              <p v-if="w.admin_note" class="text-xs text-dark mt-0.5 italic">"{{ w.admin_note }}"</p>
            </td>
            <td class="px-4 py-3">
              <div v-if="w.status === 'requested'" class="flex gap-2 justify-end">
                <AppButton
                  variant="secondary"
                  size="sm"
                  :aria-label="`Marcar transferido el retiro de ${w.professional?.full_name ?? 'este pedido'}`"
                  @click="open(w, 'paid')"
                >
                  Marcar transferido
                </AppButton>
                <AppButton
                  variant="ghost"
                  size="sm"
                  :aria-label="`Rechazar el retiro de ${w.professional?.full_name ?? 'este pedido'}`"
                  @click="open(w, 'rejected')"
                >
                  Rechazar
                </AppButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Confirmación -->
    <AppDialog
      v-if="current"
      :title="decision === 'paid' ? 'Marcar como transferido' : 'Rechazar el retiro'"
      @close="current = null"
    >
      <p class="text-sm text-azul-medio mb-4">
        <template v-if="decision === 'paid'">
          Confirmá que ya transferiste {{ formatCurrency(Number(current.amount)) }} a <span class="font-mono">{{ current.destination }}</span>
          desde MercadoPago. Le avisamos a {{ current.professional?.full_name ?? 'el profesional' }}.
        </template>
        <template v-else>
          El monto de {{ formatCurrency(Number(current.amount)) }} vuelve al saldo de {{ current.professional?.full_name ?? 'el profesional' }}
          y le avisamos el motivo.
        </template>
      </p>
      <textarea
        v-model="note"
        rows="2"
        :placeholder="decision === 'paid' ? 'N.º de operación de MercadoPago (opcional)' : 'Motivo del rechazo (se lo avisamos al profesional)'"
        :aria-label="decision === 'paid' ? 'N.º de operación de MercadoPago (opcional)' : 'Motivo del rechazo'"
        class="w-full rounded-md border border-azul-medio/25 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-azul-acero resize-none mb-4"
      />
      <div class="flex gap-3">
        <AppButton variant="ghost" full @click="current = null">Cancelar</AppButton>
        <AppButton
          :variant="decision === 'paid' ? 'secondary' : 'danger'"
          full
          :loading="processing"
          :disabled="decision === 'rejected' && !note.trim()"
          @click="confirm"
        >
          {{ decision === 'paid' ? 'Ya lo transferí' : 'Rechazar' }}
        </AppButton>
      </div>
    </AppDialog>
  </div>
</template>
