<script setup lang="ts">
import axios from '@axios'
import AttachmentGallery from '@/components/AttachmentGallery.vue'
import { formatStamp } from '@/utils/dateOrder'
import { type RequestStatus, isoStamp, statusStyle } from '@/utils/requestStatus'

// Read-only view of one TA or Corrective request, opened from the Requests list

const props = defineProps<{ formId: number | null }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'pdf', id: number): void }>()

const API_URL = 'http://127.0.0.1:8001/api'

interface Person { id: number; name: string; full_name?: string }

interface RequestDetail {
  id: number
  type: 'TA' | 'CM' | 'PM'
  priority: 'high' | 'normal'
  form_no: string
  request_date: string | null
  request_time: string | null
  equipment: string | null
  brand_model: string | null
  complaint: string | null
  action_remarks: string | null
  findings: string | null
  action_taken_date: string | null
  action_taken_time: string | null
  completed_date: string | null
  completed_time: string | null
  division_name: string | null
  section_name: string | null
  requesting_personnel: Person | null
  it_personnel: Person | null
  confirmed_by: Person | null
  noted_by: Person | null
  reclassified_to: { form_no: string; type: string } | null
  reclassified_from: { form_no: string; type: string } | null
  attachments?: { id: number; name: string; size: number }[]
  status: RequestStatus
  confirm_due_at: string | null
  confirmed_at: string | null
  auto_confirmed: boolean
  report_until: string | null
  from_employee_request: string | null
  returns: { kind: 'rejected' | 'reopened'; reason: string; completed_at: string | null; created_at: string }[]
}

const detail = ref<RequestDetail | null>(null)
const isLoading = ref(false)
const errorMessage = ref('')

const isOpen = computed({
  get: () => props.formId !== null,
  set: (open: boolean) => { if (!open) emit('close') },
})

watch(() => props.formId, async (id) => {
  detail.value = null
  errorMessage.value = ''
  if (id === null)
    return

  isLoading.value = true
  try {
    const { data } = await axios.get<RequestDetail>(`${API_URL}/ta-forms/${id}`)
    detail.value = data
  }
  catch {
    errorMessage.value = 'Cannot load the request. It may have been deleted.'
  }
  finally {
    isLoading.value = false
  }
})

const typeLabel: Record<string, string> = { TA: 'Technical Assistance', CM: 'Corrective Maintenance', PM: 'Preventive Maintenance' }
const typeColor: Record<string, string> = { TA: 'primary', CM: 'warning', PM: 'success' }

const stamp = (date: string | null, time: string | null) =>
  formatStamp((date ?? '').slice(0, 10), (time ?? '').slice(0, 5)) || '-'

const status = computed(() => {
  const d = detail.value
  if (!d)
    return null

  return statusStyle[d.reclassified_to ? 'reclassified' : (d.status ?? 'accepted')]
})

// Who confirmed that it is fixed, and when
const confirmation = computed(() => {
  const d = detail.value
  if (!d)
    return '-'
  if (d.status === 'for_confirmation')
    return `Waiting for the employee (confirms itself on ${isoStamp(d.confirm_due_at)} if there is no answer)`
  if (d.status !== 'completed' || !d.confirmed_at)
    return '-'
  if (d.auto_confirmed) {
    const until = d.report_until && new Date(d.report_until) > new Date() ? `; the employee can still report a problem until ${isoStamp(d.report_until)}` : ''

    return `Auto-confirmed on ${isoStamp(d.confirmed_at)} (no answer from the employee${until})`
  }

  return `Confirmed by the employee on ${isoStamp(d.confirmed_at)}`
})

const returnStamp = (value: string | null) => (value ? formatStamp(value.slice(0, 10), value.slice(11, 16)) : '')

// Label/value rows per section; fields that are not on this type's form are left out
const sections = computed(() => {
  const d = detail.value
  if (!d)
    return []

  const isCm = d.type === 'CM'
  const name = (p: Person | null) => p?.name ?? '-'

  return [
    {
      title: 'Request',
      rows: [
        { label: 'Date and time requested', value: stamp(d.request_date, d.request_time) },
        { label: 'Requesting personnel', value: name(d.requesting_personnel) },
        { label: isCm ? 'Unit / Section' : 'Division / Office', value: (isCm ? d.section_name : null) ?? d.division_name ?? '-' },
        ...(isCm && d.section_name && d.division_name ? [{ label: 'Division / Office', value: d.division_name }] : []),
        { label: 'Equipment', value: d.equipment || '-' },
        ...(isCm ? [{ label: 'Brand / Model', value: d.brand_model || '-' }] : []),
        { label: isCm ? 'Nature of complaint' : 'Complaint / Request', value: d.complaint || '-', long: true },
      ],
    },
    {
      title: 'Action taken',
      rows: [
        { label: isCm ? 'IT personnel' : 'ICT personnel', value: name(d.it_personnel) },
        { label: isCm ? 'Action taken' : 'Action / Remarks', value: d.action_remarks || '-', long: true },
        { label: isCm ? 'Started (Start button)' : 'Action taken date and time', value: stamp(d.action_taken_date, d.action_taken_time) },
        { label: isCm ? 'Date and time accomplished' : 'Date and time completed', value: stamp(d.completed_date, d.completed_time) },
        { label: 'Employee confirmation', value: confirmation.value, long: true },
        ...(isCm ? [{ label: 'Findings / Recommendation', value: d.findings || '-', long: true }] : []),
      ],
    },
    {
      title: 'Sign-off',
      rows: [
        ...(isCm ? [] : [{ label: 'Confirmed by', value: name(d.confirmed_by) }]),
        { label: 'Noted by', value: name(d.noted_by) },
      ],
    },
  ]
})

const editRoute = computed(() => detail.value
  ? { name: detail.value.type === 'CM' ? 'cm-requests-edit' : 'ta-requests-edit', params: { id: detail.value.id } }
  : undefined)
</script>

<template>
  <VDialog
    v-model="isOpen"
    max-width="820"
    scrollable
  >
    <VCard>
      <VCardTitle class="d-flex align-center flex-wrap gap-2 pa-5 pb-2">
        <span class="text-h5 font-weight-bold me-2">{{ detail?.form_no ?? 'Request' }}</span>
        <template v-if="detail">
          <VChip
            size="small"
            variant="outlined"
            :color="typeColor[detail.type]"
          >
            {{ typeLabel[detail.type] }}
          </VChip>
          <VChip
            v-if="detail.priority === 'high'"
            size="small"
            color="error"
            prepend-icon="mdi-flag"
            label
          >
            High priority
          </VChip>
          <VChip
            v-if="status"
            size="small"
            :color="status.color"
          >
            {{ status.text }}
          </VChip>
        </template>
        <VSpacer />
        <VBtn
          icon="mdi-close"
          variant="text"
          size="small"
          @click="emit('close')"
        />
      </VCardTitle>

      <VProgressLinear
        v-if="isLoading"
        indeterminate
        color="primary"
      />

      <VCardText class="pt-2">
        <VAlert
          v-if="errorMessage"
          color="error"
          variant="tonal"
        >
          {{ errorMessage }}
        </VAlert>

        <template v-if="detail">
          <p
            v-if="detail.reclassified_from || detail.reclassified_to"
            class="text-body-2 text-medium-emphasis mb-4"
          >
            <span v-if="detail.reclassified_from">Converted from {{ detail.reclassified_from.type }} {{ detail.reclassified_from.form_no }}. </span>
            <span v-if="detail.reclassified_to">Converted to {{ detail.reclassified_to.form_no }}; this request can no longer be edited.</span>
          </p>

          <section
            v-if="detail.attachments?.length"
            class="mb-5"
          >
            <h6 class="text-subtitle-1 font-weight-bold text-primary mb-2">
              Photos from the employee
            </h6>
            <AttachmentGallery :attachments="detail.attachments" />
          </section>

          <section
            v-for="section in sections"
            :key="section.title"
            class="mb-5"
          >
            <h6 class="text-subtitle-1 font-weight-bold text-primary mb-2">
              {{ section.title }}
            </h6>
            <VRow dense>
              <VCol
                v-for="row in section.rows"
                :key="row.label"
                cols="12"
                :sm="'long' in row && row.long ? 12 : 6"
              >
                <div class="text-caption text-medium-emphasis">
                  {{ row.label }}
                </div>
                <div
                  class="text-body-1"
                  style="white-space: pre-line;"
                >
                  {{ row.value }}
                </div>
              </VCol>
            </VRow>
          </section>

          <!-- Each time the employee turned a Complete back -->
          <section
            v-if="detail.returns?.length"
            class="mb-5"
          >
            <h6 class="text-subtitle-1 font-weight-bold text-error mb-2">
              Turned back by the employee ({{ detail.returns.length }}x)
            </h6>
            <VAlert
              v-for="(r, i) in detail.returns"
              :key="i"
              color="error"
              variant="tonal"
              density="compact"
              class="mb-2"
            >
              <div class="text-caption">
                {{ r.kind === 'rejected' ? 'Said "Not yet"' : 'Reported a problem after auto-confirm' }}
                on {{ isoStamp(r.created_at) }}<span v-if="r.completed_at">, for the Complete of {{ returnStamp(r.completed_at) }}</span>
              </div>
              <div style="white-space: pre-line;">
                {{ r.reason }}
              </div>
            </VAlert>
          </section>
        </template>
      </VCardText>

      <VCardActions
        v-if="detail"
        class="pa-5 pt-0 gap-2"
      >
        <VBtn
          variant="tonal"
          color="primary"
          prepend-icon="mdi-file-pdf-box"
          @click="emit('pdf', detail.id)"
        >
          Generate PDF
        </VBtn>
        <VBtn
          v-if="!detail.reclassified_to"
          variant="tonal"
          color="warning"
          prepend-icon="mdi-pencil-outline"
          :to="editRoute"
        >
          Edit
        </VBtn>
        <VSpacer />
        <VBtn
          variant="text"
          @click="emit('close')"
        >
          Close
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>
