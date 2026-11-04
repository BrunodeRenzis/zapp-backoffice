<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/types/database'
import AppBadge from '@/components/AppBadge.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import { useAudit } from '@/composables/useAudit'
import { useToast } from '@/composables/useToast'
import AppIcon from '@/components/AppIcon.vue'

type Row = Record<string, unknown>
type ProfessionalProfile = Profile & Row
// expired: aprobada pero vencida (la marca la tarea diaria de la app, supabase/sql/09)
type CertificationStatus = 'pending' | 'approved' | 'rejected' | 'expired'
type ProfileStatus = 'pending' | 'approved' | 'rejected'

// TODO Agregar en el dashboard cuantas certificaciones se rechazaron y cuantas se aprobaron

interface PendingCertification {
  id: string
  name: string
  category: string
  accreditationType: string
  issuingInstitution: string
  registrationNumber: string | null
  professionalCategoryNumber: string | null
  issuingDate: string | null
  expirationDate: string | null
  verificationLink: string | null
  documentUrl: string | null
  createdAt: string | null
  status: CertificationStatus
}

interface ProfessionalWithCertifications {
  profile: ProfessionalProfile
  categories: string[]
  certifications: PendingCertification[]
}

const professionals = ref<ProfessionalWithCertifications[]>([])
const loading = ref(true)
const errorMessage = ref('')
const certificationNotice = ref('')
const search = ref('')
const categoryFilter = ref('all')
const expandedProfileIds = ref<string[]>([])
const processingIds = ref<string[]>([])
const toast = useToast()
const { log } = useAudit()

const categories = computed(() => [...new Set(
  professionals.value.flatMap(({ categories, certifications }) => [
    ...categories,
    ...certifications.map(certification => certification.category)
  ])
)].sort((left, right) => left.localeCompare(right, 'es')))

const filteredProfessionals = computed(() => professionals.value.filter(({ profile, categories, certifications }) => {
  const query = search.value.trim().toLocaleLowerCase('es')
  const matchesSearch = !query || [profile.full_name, profile.email, profile.phone, profile.professional_title]
    .some(value => (value as string | null)?.toLocaleLowerCase('es').includes(query))

  const matchesCategory =
    categoryFilter.value === 'all' ||
    categories.includes(categoryFilter.value) ||
    certifications.some(certification => certification.category === categoryFilter.value)

  return matchesSearch && matchesCategory
}))

function premiumLabel(profile: ProfessionalProfile): string {
  for (const key of ['is_premium', 'premium']) {
    if (typeof profile[key] === 'boolean') {
      return profile[key] ? 'Premium' : 'No'
    }
  }

  return textValue(profile, ['subscription_tier', 'plan', 'membership_type'], '—')
}

function toggleExpanded(profileId: string) {
  expandedProfileIds.value = expandedProfileIds.value.includes(profileId)
    ? expandedProfileIds.value.filter(id => id !== profileId)
    : [...expandedProfileIds.value, profileId]
}

function certificationGroups(certifications: PendingCertification[]) {
  return certifications.reduce<Record<string, PendingCertification[]>>((groups, certification) => {
    ;(groups[certification.category] ??= []).push(certification)
    return groups
  }, {})
}

function textValue(row: Row, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const value = row[key]

    if (typeof value === 'string' && value.trim()) {
      return value
    }
  }

  return fallback
}

function formatDate(value: string | null): string {
  if (!value) return '—'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('es-AR')
}

// Etiqueta y color del estado de revisión de cada certificación.
function statusLabel(status: CertificationStatus): string {
  if (status === 'approved') return 'Aprobada'
  if (status === 'rejected') return 'Rechazada'
  if (status === 'expired') return 'Vencida'
  return 'Pendiente'
}

function statusBadgeColor(status: CertificationStatus): 'green' | 'red' | 'yellow' | 'orange' {
  if (status === 'approved') return 'green'
  if (status === 'rejected') return 'red'
  if (status === 'expired') return 'orange'
  return 'yellow'
}

// Clases suaves para el fondo de la tarjeta, según el estado.
function statusCardClasses(status: CertificationStatus): string {
  if (status === 'approved') return 'border-green-200 bg-green-50/40'
  if (status === 'rejected') return 'border-red-200 bg-red-50/40'
  if (status === 'expired') return 'border-orange-200 bg-orange-50/40'
  return ''
}

// Perdió la verificación por vencimiento: tenía acreditaciones aprobadas y ya no le queda ninguna vigente
function lostByExpiry({ profile, certifications }: ProfessionalWithCertifications): boolean {
  return profile.is_verified == null &&
    certifications.some(c => c.status === 'expired') &&
    !certifications.some(c => c.status === 'approved')
}

// Etiqueta del perfil: "Acreditación vencida" explica por qué volvió a "en proceso"
function profileBadge(item: ProfessionalWithCertifications): { color: 'green' | 'red' | 'yellow' | 'orange'; label: string } {
  if (lostByExpiry(item)) return { color: 'orange', label: 'Acreditación vencida' }
  const status = profileStatus(item.profile)
  return { color: profileStatusBadgeColor(status), label: profileStatusLabel(status) }
}

// Estado de verificación del perfil del profesional, según is_verified:
// - true  → verificado
// - false → rechazado
// - null / undefined → en proceso (todavía sin revisar)
function profileStatus(profile: ProfessionalProfile): ProfileStatus {
  if (profile.is_verified === true) return 'approved'
  if (profile.is_verified === false) return 'rejected'
  return 'pending'
}

function profileStatusLabel(status: ProfileStatus): string {
  if (status === 'approved') return 'Verificado'
  if (status === 'rejected') return 'Rechazado'
  return 'En proceso'
}

function profileStatusBadgeColor(status: ProfileStatus): 'green' | 'red' | 'yellow' {
  if (status === 'approved') return 'green'
  if (status === 'rejected') return 'red'
  return 'yellow'
}

// Clases de cada botón de revisión del perfil: relleno sólido si es el estado activo,
// solo borde y texto de color si no lo es.
function profileButtonClasses(profile: ProfessionalProfile, target: ProfileStatus): string {
  const active = profileStatus(profile) === target

  if (target === 'approved') {
    return active
      ? 'border-green-700 bg-green-600 text-white'
      : 'border-green-700/30 text-green-700 hover:bg-green-50'
  }

  if (target === 'rejected') {
    return active
      ? 'border-red-700 bg-red-600 text-white'
      : 'border-red-700/30 text-red-700 hover:bg-red-50'
  }

  return active
    ? 'border-yellow-600 bg-yellow-500 text-white'
    : 'border-yellow-600/30 text-yellow-700 hover:bg-yellow-50'
}

function setProcessing(id: string, processing: boolean) {
  processingIds.value = processing
    ? [...processingIds.value, id]
    : processingIds.value.filter(processingId => processingId !== id)
}

async function reviewProfile(profile: ProfessionalProfile, decision: ProfileStatus) {
  if (processingIds.value.includes(profile.id)) return

  // Si ya está en ese estado, no hace falta pegarle a la base de datos.
  if (profileStatus(profile) === decision) return

  setProcessing(profile.id, true)

  try {
    // approved → true, rejected → false, pending ("en proceso") → null
    const nextValue: boolean | null =
      decision === 'approved' ? true : decision === 'rejected' ? false : null

    const { data, error } = await supabase
      .from('profiles')
      .update({ is_verified: nextValue })
      .eq('id', profile.id)
      .select()

    if (error) {
      console.error('Error de Supabase al actualizar perfil:', error)
      throw new Error(`${error.message}${error.hint ? ` — ${error.hint}` : ''}`)
    }

    if (!data || data.length === 0) {
      throw new Error('No se actualizó ningún perfil. Revisá la policy de UPDATE para admins en "profiles".')
    }

    await log('review_professional_profile', profile.id, { decision })

    profile.is_verified = nextValue

    toast.success(
      decision === 'approved'
        ? 'Perfil verificado'
        : decision === 'rejected'
          ? 'Perfil rechazado'
          : 'Perfil marcado como en proceso'
    )
  } catch (error: unknown) {
    console.error('Error al revisar perfil:', error)

    toast.error(
      error instanceof Error
        ? error.message
        : 'No se pudo actualizar el perfil'
    )
  } finally {
    setProcessing(profile.id, false)
  }
}

async function reviewCertification(
  item: ProfessionalWithCertifications,
  certification: PendingCertification,
  decision: 'approved' | 'rejected'
) {
  const { profile } = item
  const processingId = `certification-${certification.id}`

  if (processingIds.value.includes(processingId)) return

  // Si había perdido la verificación porque se le vencieron las acreditaciones, aprobar la renovada lo vuelve a verificar
  const reverify = decision === 'approved' && lostByExpiry(item)

  setProcessing(processingId, true)

  try {
    const update = {
      is_checked: true,
      is_active: decision === 'approved'
    }

    const { data, error } = await supabase
      .from('certifications')
      .update(update)
      .eq('id', Number(certification.id))
      .select()

    if (error) {
      console.error('Error de Supabase al actualizar certificación:', error)

      throw new Error(
        `${error.message}${error.hint ? ` — ${error.hint}` : ''}${error.code ? ` (código: ${error.code})` : ''}`
      )
    }

    if (!data || data.length === 0) {
      throw new Error(
        'La certificación no fue actualizada. Revisá las policies RLS de certifications.'
      )
    }

    await log('review_professional_certification', profile.id, {
      certification_id: certification.id,
      decision,
      category: certification.category
    })

    certification.status = decision

    if (reverify) {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ is_verified: true })
        .eq('id', profile.id)

      if (profileError) {
        throw new Error(`La certificación quedó aprobada, pero no se pudo volver a verificar el perfil: ${profileError.message}`)
      }

      profile.is_verified = true
      await log('review_professional_profile', profile.id, { decision: 'approved', reason: 'renewed_certification' })
    }

    toast.success(
      reverify
        ? 'Certificación aprobada y perfil verificado de nuevo'
        : decision === 'approved'
          ? 'Certificación aprobada'
          : 'Certificación rechazada'
    )
  } catch (error: unknown) {
    console.error('Error al revisar certificación:', error)

    toast.error(
      error instanceof Error
        ? error.message
        : 'No se pudo actualizar la certificación'
    )
  } finally {
    setProcessing(processingId, false)
  }
}

async function load() {
  loading.value = true
  errorMessage.value = ''
  certificationNotice.value = ''

  try {
    const { data: profileRows, error: profilesError } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'professional')
      .order('full_name')

    if (profilesError) {
      throw profilesError
    }

    const profiles = (profileRows ?? []) as ProfessionalProfile[]
    const profileIds = profiles.map(profile => profile.id)

    const [
      { data: categoryRows, error: categoryError },
      { data: serviceRows, error: servicesError }
    ] = await Promise.all([
      supabase
        .from('service_categories')
        .select('*'),
      profileIds.length
        ? supabase
            .from('professional_services')
            .select('professional_id, category:service_categories(id, name)')
            .in('professional_id', profileIds)
        : Promise.resolve({
            data: [],
            error: null
          })
    ])

    if (categoryError) {
      console.error('Error al cargar categorías:', categoryError)
    }

    const categoryNames = new Map<string, string>()

    for (const row of (categoryRows ?? []) as Row[]) {
      const id = textValue(row, ['id'])
      const name = textValue(row, ['name', 'title', 'label', 'category', 'rubro'])

      if (id && name) {
        categoryNames.set(id, name)
      }
    }

    const categoriesByProfile = new Map<string, string[]>()

    if (servicesError) {
      console.error('Error al cargar rubros de profesionales:', servicesError)
    } else {
      for (const row of (serviceRows ?? []) as any[]) {
        const professionalId = row.professional_id as string
        const categoryName = row.category?.name as string | undefined

        if (!professionalId || !categoryName) {
          continue
        }

        const current = categoriesByProfile.get(professionalId) ?? []

        if (!current.includes(categoryName)) {
          current.push(categoryName)
        }

        categoriesByProfile.set(professionalId, current)
      }
    }

    const certificationsByProfile = new Map<string, PendingCertification[]>()

    if (!profileIds.length) {
      professionals.value = []
      return
    }

    const { data: certificationRows, error: certificationsError } = await supabase
      .from('certifications')
      .select('*')
      .in('professional_id', profileIds)
      .order('created_at', { ascending: false })

    if (certificationsError) {
      certificationNotice.value =
        `No se pudieron cargar las certificaciones: ${certificationsError.message}`

      console.error(
        'Error al cargar certificaciones:',
        certificationsError
      )
    } else {
      console.log('Certificaciones recibidas por Supabase:', certificationRows)
      console.log('Cantidad de certificaciones:', certificationRows?.length ?? 0)

      for (const row of (certificationRows ?? []) as Row[]) {
        const profileId = textValue(row, ['professional_id'])
        const realId = row.id != null ? String(row.id) : ''

        if (!profileId || !profileIds.includes(profileId)) {
          console.warn('Certificación sin profesional válido:', row)
          continue
        }

        if (!realId) {
          console.warn('Certificación sin id:', row)
          continue
        }

        const categoryId = textValue(row, ['category_id'])
        const accreditationType = textValue(row, ['accreditation_type'])
        const accreditationTypeOther = textValue(row, ['accreditation_type_other'])
        const issuingInstitution = textValue(row, ['issuing_institution'])
        const issuingInstitutionOther = textValue(row, ['issuing_institution_other'])

        const status: CertificationStatus = row.is_checked === true
          ? (row.is_active === true ? (row.is_expired === true ? 'expired' : 'approved') : 'rejected')
          : 'pending'

        const certification: PendingCertification = {
          id: realId,
          name: textValue(row, ['professional_title'], 'Certificación'),
          category:
            categoryNames.get(categoryId) ??
            textValue(row, ['category', 'rubro'], categoryId || 'Sin rubro'),
          accreditationType:
            accreditationType === 'Otro'
              ? accreditationTypeOther || 'Otro (sin detalle)'
              : accreditationType || '—',
          issuingInstitution:
            issuingInstitution === 'Otro'
              ? issuingInstitutionOther || 'Otro (sin detalle)'
              : issuingInstitution || '—',
          registrationNumber:
            textValue(row, ['registration_number']) || null,
          professionalCategoryNumber:
            textValue(row, ['professional_category_number']) || null,
          issuingDate:
            textValue(row, ['issuing_date']) || null,
          expirationDate:
            textValue(row, ['expiration_date']) || null,
          verificationLink:
            textValue(row, ['verification_link']) || null,
          documentUrl:
            textValue(row, ['license_url']) || null,
          createdAt:
            textValue(row, ['created_at']) || null,
          status
        }

        const current = certificationsByProfile.get(profileId) ?? []
        current.push(certification)
        certificationsByProfile.set(profileId, current)
      }
    }

    professionals.value = profiles.map(profile => ({
      profile,
      categories: categoriesByProfile.get(profile.id) ?? [],
      certifications: certificationsByProfile.get(profile.id) ?? []
    }))

    console.log('Profesionales cargados:', professionals.value)
  } catch (error: unknown) {
    console.error('Error al cargar backoffice:', error)

    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'No se pudo cargar el listado de profesionales.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="p-8">
    <div class="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-dark mb-1">
          Validación de perfil y certificaciones
        </h1>
        <p class="text-sm text-azul-medio">
          {{ filteredProfessionals.length }} profesionales
        </p>
      </div>
      <div class="flex flex-wrap items-end gap-3">
        <label class="flex flex-col gap-1 text-xs font-medium text-azul-medio">
          Buscar profesional
          <input
            v-model="search"
            type="search"
            placeholder="Nombre, email o teléfono"
            class="min-w-60 rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-azul-acero"
          />
        </label>
        <label class="flex flex-col gap-1 text-xs font-medium text-azul-medio">
          Filtrar por rubro
          <select
            v-model="categoryFilter"
            class="min-w-52 rounded-md border border-azul-medio/25 bg-white px-3 py-2 text-sm text-dark focus:outline-none focus:ring-2 focus:ring-azul-acero"
          >
            <option value="all">Todos los rubros</option>
            <option
              v-for="category in categories"
              :key="category"
              :value="category"
            >
              {{ category }}
            </option>
          </select>
        </label>
      </div>
    </div>
    <AppSpinner v-if="loading" class="py-16" />
    <div
      v-else-if="errorMessage"
      class="border border-red-200 bg-red-50 p-4 text-sm text-red-700"
    >
      No se pudo cargar el listado de profesionales:
      {{ errorMessage }}
    </div>
    <div
      v-else-if="!filteredProfessionals.length"
      class="py-16 text-center text-azul-medio"
    >
      No se encontraron profesionales con esos filtros.
    </div>
    <div
      v-else
      class="mt-5 overflow-x-auto rounded-xl border border-black/10 bg-white shadow-sm"
    >
      <table class="w-full min-w-[1050px] text-sm">
        <thead class="bg-crema-dark/50 text-left text-xs uppercase text-azul-medio">
          <tr>
            <th class="px-4 py-3 font-semibold">Nombre</th>
            <th class="px-4 py-3 font-semibold">Contacto</th>
            <th class="px-4 py-3 font-semibold">Rubro(s)</th>
            <th class="px-4 py-3 font-semibold">Premium</th>
            <th class="px-4 py-3 font-semibold">Ubicación</th>
            <th class="px-4 py-3 font-semibold">Calificación</th>
            <th class="px-4 py-3 font-semibold">Certificaciones</th>
            <th class="px-4 py-3 font-semibold">Validación</th>
          </tr>
        </thead>
        <tbody>
          <template
            v-for="item in filteredProfessionals"
            :key="item.profile.id"
          >
            <tr
              class="cursor-pointer border-t align-top transition-colors"
              :class="
                expandedProfileIds.includes(item.profile.id)
                  ? 'border-l-4 border-l-azul-acero border-t-azul-medio/10 bg-azul-acero/[0.06] hover:bg-azul-acero/[0.09]'
                  : 'border-l-4 border-l-transparent border-t-azul-medio/10 hover:bg-crema/40'
              "
              @click="toggleExpanded(item.profile.id)"
            >
              <td class="px-4 py-3">
                <p class="font-medium text-dark">{{ item.profile.full_name }}</p>
                <p class="mt-1 text-xs text-azul-medio">{{ item.profile.professional_title || 'Profesional' }}</p>
              </td>
              <td class="px-4 py-3 text-azul-medio">
                <p>{{ item.profile.email || '—' }}</p>
                <p class="mt-1">{{ item.profile.phone || '—' }}</p>
              </td>
              <td class="max-w-64 px-4 py-3 text-dark">
                {{ item.categories.join(', ') || '—' }}
              </td>
              <td class="px-4 py-3">
                <AppBadge
                  :color="
                    premiumLabel(item.profile) !== 'No' &&
                    premiumLabel(item.profile) !== '—'
                      ? 'yellow'
                      : 'gray'
                  "
                >
                  {{ premiumLabel(item.profile) }}
                </AppBadge>
              </td>
              <td class="px-4 py-3 text-azul-medio">
                {{
                  [item.profile.city, item.profile.province]
                    .filter(Boolean)
                    .join(', ') || '—'
                }}
              </td>
              <td class="px-4 py-3 text-dark">
                {{ Number(item.profile.rating_avg ?? 0).toFixed(1) }}
                ({{ item.profile.rating_count ?? 0 }})
              </td>
              <td class="px-4 py-3">
                <button
                  v-if="item.certifications.length"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                  :class="
                    expandedProfileIds.includes(item.profile.id)
                      ? 'border-azul-acero bg-azul-acero text-white'
                      : 'border-azul-acero/30 bg-azul-acero/5 text-azul-acero hover:bg-azul-acero/10'
                  "
                  @click.stop="toggleExpanded(item.profile.id)"
                >
                  {{ item.certifications.length }} {{ item.certifications.length === 1 ? 'certificación' : 'certificaciones' }}
                  <span class="text-[10px]">
                    {{ expandedProfileIds.includes(item.profile.id) ? '▲' : '▼' }}
                  </span>
                </button>
                <span v-else class="text-azul-medio">
                  Ninguna cargada
                </span>
              </td>
              <td class="px-4 py-3" @click.stop>
                <div class="flex items-center gap-2">
                  <AppBadge :color="profileBadge(item).color">
                    {{ profileBadge(item).label }}
                  </AppBadge>

                  <!-- Aprobar perfil -->
                  <button
                    type="button"
                    :disabled="processingIds.includes(item.profile.id)"
                    :aria-pressed="profileStatus(item.profile) === 'approved'"
                    :aria-label="`Aprobar perfil de ${item.profile.full_name}`"
                    title="Aprobar perfil"
                    class="grid size-8 place-items-center rounded-full border text-lg font-semibold transition-colors disabled:opacity-50"
                    :class="profileButtonClasses(item.profile, 'approved')"
                    @click="reviewProfile(item.profile, 'approved')"
                  >
                    <AppIcon name="check" :size="16" />
                  </button>

                  <!-- Marcar perfil como "en proceso" -->
                  <button
                    type="button"
                    :disabled="processingIds.includes(item.profile.id)"
                    :aria-pressed="profileStatus(item.profile) === 'pending'"
                    :aria-label="`Marcar en proceso el perfil de ${item.profile.full_name}`"
                    title="Marcar en proceso"
                    class="grid size-8 place-items-center rounded-full border transition-colors disabled:opacity-50"
                    :class="profileButtonClasses(item.profile, 'pending')"
                    @click="reviewProfile(item.profile, 'pending')"
                  >
                    <svg
                      class="size-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v5l3 2" />
                    </svg>
                  </button>

                  <!-- Rechazar perfil -->
                  <button
                    type="button"
                    :disabled="processingIds.includes(item.profile.id)"
                    :aria-pressed="profileStatus(item.profile) === 'rejected'"
                    :aria-label="`Rechazar perfil de ${item.profile.full_name}`"
                    title="Rechazar perfil"
                    class="grid size-8 place-items-center rounded-full border text-lg font-semibold transition-colors disabled:opacity-50"
                    :class="profileButtonClasses(item.profile, 'rejected')"
                    @click="reviewProfile(item.profile, 'rejected')"
                  >
                    <AppIcon name="x" :size="16" />
                  </button>
                </div>
              </td>
            </tr>
            <tr
              v-if="expandedProfileIds.includes(item.profile.id)"
              class="border-l-4 border-l-azul-acero bg-azul-acero/[0.04]"
            >
              <td colspan="8" class="px-5 py-5" @click.stop>
                <div class="mb-4 flex items-center gap-2">
                  <span class="h-2 w-2 rounded-full bg-azul-acero"></span>
                  <h3 class="text-xs font-bold uppercase tracking-wide text-azul-acero">
                    Certificaciones por rubro
                  </h3>
                </div>
                <p
                  v-if="!item.certifications.length"
                  class="text-sm text-azul-medio"
                >
                  Este profesional no tiene certificaciones cargadas.
                </p>
                <div
                  v-else
                  class="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
                >
                  <div
                    v-for="(certifications, category) in certificationGroups(item.certifications)"
                    :key="category"
                    class="rounded-xl border border-black/10 bg-white shadow-sm"
                  >
                    <div class="flex items-center justify-between border-b border-azul-medio/10 bg-azul-medio/5 px-4 py-2.5">
                      <h4 class="text-sm font-semibold text-dark">{{ category }}</h4>
                      <span class="text-[11px] font-medium text-azul-medio">
                        {{ certifications.length }}
                      </span>
                    </div>
                    <ul class="flex flex-col divide-y divide-azul-medio/10">
                      <li
                        v-for="certification in certifications"
                        :key="certification.id"
                        class="flex flex-col gap-3 px-4 py-3 transition-colors"
                        :class="statusCardClasses(certification.status)"
                      >
                        <div class="flex items-start justify-between gap-2">
                          <span class="text-sm font-medium text-dark">
                            {{ certification.name }}
                          </span>
                          <AppBadge :color="statusBadgeColor(certification.status)">
                            {{ statusLabel(certification.status) }}
                          </AppBadge>
                        </div>
                        <dl class="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-md bg-crema/40 px-3 py-2.5 text-xs">
                          <div class="col-span-2">
                            <dt class="font-semibold text-azul-medio">Tipo de acreditación</dt>
                            <dd class="text-dark">{{ certification.accreditationType }}</dd>
                          </div>
                          <div class="col-span-2">
                            <dt class="font-semibold text-azul-medio">Organismo emisor</dt>
                            <dd class="text-dark">{{ certification.issuingInstitution }}</dd>
                          </div>
                          <div>
                            <dt class="font-semibold text-azul-medio">N° de matrícula</dt>
                            <dd class="text-dark">{{ certification.registrationNumber ?? '—' }}</dd>
                          </div>
                          <div>
                            <dt class="font-semibold text-azul-medio">Categoría profesional</dt>
                            <dd class="text-dark">{{ certification.professionalCategoryNumber ?? '—' }}</dd>
                          </div>
                          <div>
                            <dt class="font-semibold text-azul-medio">Vigente desde</dt>
                            <dd class="text-dark">{{ formatDate(certification.issuingDate) }}</dd>
                          </div>
                          <div>
                            <dt class="font-semibold text-azul-medio">Vigente hasta</dt>
                            <dd class="text-dark">{{ formatDate(certification.expirationDate) }}</dd>
                          </div>
                        </dl>
                        <p class="text-[11px] text-azul-medio/70">
                          Cargada el {{ formatDate(certification.createdAt) }}
                        </p>
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div class="flex flex-wrap items-center gap-3">
                            <a
                              v-if="certification.documentUrl"
                              :href="certification.documentUrl"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="text-xs font-semibold text-azul-acero underline underline-offset-2"
                            >
                              Ver certificado
                            </a>
                            <a
                              v-if="certification.verificationLink"
                              :href="certification.verificationLink"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="text-xs font-semibold text-terracota underline underline-offset-2"
                            >
                              Ir al registro institucional
                            </a>
                            <span
                              v-if="!certification.documentUrl && !certification.verificationLink"
                              class="text-xs text-azul-medio/50"
                            >
                              Sin documento ni link de verificación
                            </span>
                          </div>
                          <div
                            v-if="certification.status === 'pending'"
                            class="flex items-center gap-1.5"
                          >
                            <button
                              type="button"
                              :disabled="processingIds.includes(`certification-${certification.id}`)"
                              :aria-label="`Aprobar ${certification.name}`"
                              title="Aprobar certificación"
                              class="grid size-7 place-items-center rounded-full border border-green-700/30 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-50"
                              @click="reviewCertification(item, certification, 'approved')"
                            >
                              <AppIcon name="check" :size="14" />
                            </button>
                            <button
                              type="button"
                              :disabled="processingIds.includes(`certification-${certification.id}`)"
                              :aria-label="`Rechazar ${certification.name}`"
                              title="Rechazar certificación"
                              class="grid size-7 place-items-center rounded-full border border-red-700/30 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                              @click="reviewCertification(item, certification, 'rejected')"
                            >
                              <AppIcon name="x" :size="14" />
                            </button>
                          </div>
                          <!-- Vencida: no se cambia; el profesional sube la renovada -->
                          <p
                            v-else-if="certification.status === 'expired'"
                            class="text-[11px] text-terracota"
                          >
                            Venció: el profesional tiene que subir la renovada.
                          </p>
                          <div
                            v-else
                            class="flex items-center gap-1.5"
                          >
                            <button
                              type="button"
                              :disabled="processingIds.includes(`certification-${certification.id}`)"
                              title="Volver a marcar como pendiente"
                              class="text-[11px] font-medium text-azul-medio/60 hover:text-azul-medio hover:underline disabled:opacity-50"
                              @click="reviewCertification(item, certification, certification.status === 'approved' ? 'rejected' : 'approved')"
                            >
                              Cambiar a {{ certification.status === 'approved' ? 'rechazada' : 'aprobada' }}
                            </button>
                          </div>
                        </div>
                      </li>
                    </ul>
                  </div>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <p
      v-if="certificationNotice && !loading && !errorMessage"
      class="mt-3 text-xs text-terracota-dark"
    >
      {{ certificationNotice }}
    </p>
  </div>
</template>