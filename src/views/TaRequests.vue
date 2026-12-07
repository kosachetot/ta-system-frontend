<script setup lang="ts">
import axios from '@axios'
import { isAxiosError } from 'axios';
import IncomingRequests from '@/components/IncomingRequests.vue'
import RequestViewDialog from '@/components/RequestViewDialog.vue'
import { getEcho } from '@/utils/echo'
import { type RequestStatus, statusStyle } from '@/utils/requestStatus'

const API_URL = 'http://127.0.0.1:8001/api'

interface LinkedForm { id: number; form_no: string }

interface TaForm {
  id: number
  type: 'TA' | 'CM' | 'PM'
  priority: 'high' | 'normal'
  form_no: string
  request_date: string
  request_time: string
  equipment: string | null
  complaint: string
  action_taken_date: string | null
  completed_date: string | null
  status: RequestStatus
  action_remarks: string | null
  findings: string | null
  returns_count: number
  reclassified_to_id: number | null
  reclassified_from_id: number | null
  reclassified_to: LinkedForm | null
  reclassified_from: LinkedForm | null
}

// Type filter dropdown
const typeOptions = [
  { value: 'ALL', title: 'All types' },
  { value: 'TA', title: 'TA' },
  { value: 'CM', title: 'Corrective' },
  { value: 'PM', title: 'Preventive' },
]

const typeColors: Record<string, string> = { TA: 'primary', CM: 'warning', PM: 'success' }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-11-18" -> "Nov 18, 2026" (read as text so the time zone cannot shift the day)
function formatDate(value: string | null) {
  const [y, m, d] = (value ?? '').slice(0, 10).split('-').map(Number)

  return y && m && d ? `${MONTHS[m - 1]} ${d}, ${y}` : ''
}

// "16:15:00" -> "04:15 PM"
function formatTime(value: string | null) {
  const [h, min] = (value ?? '').split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(min) || !value)
    return ''

  return `${String(h % 12 || 12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

const forms = ref<TaForm[]>([])
const search = ref('')
const typeFilter = ref('ALL')

// High priority = the requesting personnel holds one of the positions in the server's config/ta.php
const priorityFilter = ref('ALL')
const priorityOptions = [
  { value: 'ALL', title: 'All priorities' },
  { value: 'high', title: 'High' },
  { value: 'normal', title: 'Normal' },
]
const page = ref(1)
const lastPage = ref(1)
const total = ref(0)
const isLoading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

const deletingForm = ref<TaForm | null>(null)
const isDeleteOpen = ref(false)
const isDeleting = ref(false)

const convertingForm = ref<TaForm | null>(null)
const isConvertOpen = ref(false)
const isConverting = ref(false)

const generatingId = ref<number | null>(null)

// quiet: a background reload (live update) that keeps the table on screen
async function loadForms(quiet = false) {
  if (!quiet) {
    isLoading.value = true
    errorMessage.value = ''
  }

  try {
    const { data } = await axios.get(`${API_URL}/ta-forms`, {
      params: {
        q: search.value || undefined,
        type: typeFilter.value === 'ALL' ? undefined : typeFilter.value,
        priority: priorityFilter.value === 'ALL' ? undefined : priorityFilter.value,
        page: page.value,
      },
    })

    forms.value = data.data
    lastPage.value = data.last_page
    total.value = data.total
  }
  catch {
    if (!quiet)
      errorMessage.value = 'Cannot load the requests. Please make sure the server is running.'
  }
  finally {
    isLoading.value = false
  }
}

function status(form: TaForm) {
  return statusStyle[form.reclassified_to_id ? 'reclassified' : (form.status ?? 'accepted')]
}

// ---------- Start and Complete (the server records the time; it cannot be typed or edited) ----------
const startingForm = ref<TaForm | null>(null)
const isStarting = ref(false)

async function confirmStart() {
  if (!startingForm.value)
    return

  isStarting.value = true
  successMessage.value = ''
  try {
    const { data } = await axios.post(`${API_URL}/ta-forms/${startingForm.value.id}/start`)

    successMessage.value = `${data.form_no} started at ${formatTime(data.action_taken_time)}.`
    startingForm.value = null
    await loadForms(true)
  }
  catch (error) {
    startingForm.value = null
    errorMessage.value = isAxiosError(error) && error.response?.data?.message
      ? error.response.data.message
      : 'Cannot start the request. Please try again.'
    await loadForms(true)
  }
  finally {
    isStarting.value = false
  }
}

const completingForm = ref<TaForm | null>(null)
const completeRemarks = ref('')
const completeFindings = ref('')
const completeError = ref('')
const isCompleting = ref(false)

function askComplete(form: TaForm) {
  completingForm.value = form
  completeRemarks.value = form.action_remarks ?? ''
  completeFindings.value = form.findings ?? ''
  completeError.value = ''
}

async function confirmComplete() {
  if (!completingForm.value)
    return

  if (!completeRemarks.value.trim()) {
    completeError.value = 'Please write what was done.'

    return
  }

  isCompleting.value = true
  successMessage.value = ''
  try {
    const isCm = completingForm.value.type === 'CM'

    const { data } = await axios.post(`${API_URL}/ta-forms/${completingForm.value.id}/complete`, {
      action_remarks: completeRemarks.value,
      findings: isCm ? (completeFindings.value || null) : undefined,
    })

    successMessage.value = `${data.form_no} completed at ${formatTime(data.completed_time)}. Waiting for the employee to confirm it is fixed.`
    completingForm.value = null
    await loadForms(true)
  }
  catch (error) {
    if (isAxiosError(error) && error.response?.status === 422 && error.response.data?.errors) {
      completeError.value = Object.values(error.response.data.errors as Record<string, string[]>)[0]?.[0] ?? 'Please check the form.'
    }
    else {
      completingForm.value = null
      errorMessage.value = isAxiosError(error) && error.response?.data?.message
        ? error.response.data.message
        : 'Cannot complete the request. Please try again.'
      await loadForms(true)
    }
  }
  finally {
    isCompleting.value = false
  }
}

// ---------- Live: the employee confirmed, said "Not yet", or reported a problem ----------
const liveNotice = ref<{ text: string; color: string } | null>(null)
const PROGRESS_EVENT = '.request-progress.changed'

function onProgress(e: { action: string; formNo: string }) {
  loadForms(true)

  // "Confirmed" pops up from the navbar bell on every page instead
  const notices: Record<string, { text: string; color: string }> = {
    rejected: { text: `The employee said ${e.formNo} is NOT fixed yet. It is back to In progress.`, color: 'error' },
    reopened: { text: `The employee reported a problem on ${e.formNo}. It is back to In progress.`, color: 'error' },
  }

  if (notices[e.action])
    liveNotice.value = notices[e.action]
}

onMounted(() => {
  try {
    getEcho().private('ict.incoming-requests').listen(PROGRESS_EVENT, onProgress)
  }
  catch {}
})

onBeforeUnmount(() => {
  try {
    // Only this page's listener; the bell keeps the channel for its own event
    getEcho().private('ict.incoming-requests').stopListening(PROGRESS_EVENT, onProgress)
  }
  catch {}
})

// A request that is part of a conversion stays on record
const isLinked = (form: TaForm) => !!(form.reclassified_to_id || form.reclassified_from_id)
const canConvert = (form: TaForm) => (form.type === 'TA' || form.type === 'CM') && !form.reclassified_to_id

function askDelete(form: TaForm) {
  deletingForm.value = form
  isDeleteOpen.value = true
}

async function confirmDelete() {
  if (!deletingForm.value)
    return

  isDeleting.value = true
  successMessage.value = ''

  try {
    await axios.delete(`${API_URL}/ta-forms/${deletingForm.value.id}`)
    isDeleteOpen.value = false

    // Last item on this page: go back one page (the page watcher reloads)
    if (forms.value.length === 1 && page.value > 1)
      page.value -= 1
    else
      await loadForms()
  }
  catch (error) {
    isDeleteOpen.value = false
    errorMessage.value = isAxiosError(error) && error.response?.data?.message
      ? error.response.data.message
      : 'Cannot delete the request. Please try again.'
  }
  finally {
    isDeleting.value = false
  }
}

// TA <-> Corrective: each converts to the other
const typeLabel = (type: string) => (type === 'CM' ? 'Corrective' : type === 'PM' ? 'Preventive' : 'TA')
const convertTarget = computed(() => (convertingForm.value?.type === 'CM' ? 'TA' : 'CM'))

function askConvert(form: TaForm) {
  convertingForm.value = form
  isConvertOpen.value = true
}

async function confirmConvert() {
  if (!convertingForm.value)
    return

  isConverting.value = true
  successMessage.value = ''

  try {
    const { data } = await axios.post(`${API_URL}/ta-forms/${convertingForm.value.id}/convert`)

    isConvertOpen.value = false
    successMessage.value = `Converted. A new ${typeLabel(data.type)} request ${data.form_no} was created.`
    await loadForms()
  }
  catch (error) {
    isConvertOpen.value = false
    errorMessage.value = isAxiosError(error) && error.response?.data?.message
      ? error.response.data.message
      : 'Cannot convert the request. Please try again.'
  }
  finally {
    isConverting.value = false
  }
}

// The PDF route needs the login token, so fetch it first, then open the file
// Request shown in the View dialog
const viewingId = ref<number | null>(null)

async function generatePdf(form: Pick<TaForm, 'id'>) {
  const win = window.open('', '_blank') // open now so the popup is not blocked

  generatingId.value = form.id

  try {
    const { data } = await axios.get(`${API_URL}/ta-forms/${form.id}/pdf`, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))

    if (win)
      win.location.href = url
    else
      window.open(url, '_blank')
  }
  catch {
    win?.close()
    errorMessage.value = 'Cannot generate the PDF. Please try again.'
  }
  finally {
    generatingId.value = null
  }
}

// Search after the user stops typing
let timer: ReturnType<typeof setTimeout>

watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    loadForms()
  }, 400)
})

watch([typeFilter, priorityFilter], () => {
  page.value = 1
  loadForms()
})

watch(page, () => loadForms())

onMounted(() => loadForms())
</script>

<template>
  <div>
  <!-- Employee requests waiting to be accepted -->
  <IncomingRequests />

  <VCard>
    <VCardText class="d-flex flex-wrap align-center gap-4">
      <div>
        <h4 class="text-h4 font-weight-bold">
          Requests
        </h4>
        <p class="text-body-2 text-medium-emphasis mb-0">
          {{ total }} request(s)
        </p>
      </div>

      <VSpacer />

      <VTextField
        v-model="search"
        placeholder="Search form no., equipment, complaint"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        hide-details
        clearable
        style="min-inline-size: 280px;"
      />

      <VSelect
        v-model="typeFilter"
        :items="typeOptions"
        label="Type"
        density="compact"
        hide-details
        style="inline-size: 170px; flex: 0 0 auto;"
      />

      <VSelect
        v-model="priorityFilter"
        :items="priorityOptions"
        label="Priority"
        density="compact"
        hide-details
        style="inline-size: 170px; flex: 0 0 auto;"
      />

      <VBtn
        color="primary"
        prepend-icon="mdi-plus-box-outline"
        append-icon="mdi-menu-down"
      >
        New Request
        <VMenu activator="parent">
          <VList>
            <VListItem
              title="TA Request"
              :to="{ name: 'ta-requests-new' }"
            />
            <VListItem
              title="Corrective Request"
              :to="{ name: 'cm-requests-new' }"
            />
            <VListItem
              title="Preventive Request (coming soon)"
              disabled
            />
          </VList>
        </VMenu>
      </VBtn>
    </VCardText>


    <VAlert
      v-if="errorMessage"
      color="error"
      variant="tonal"
      class="mx-4 mt-4"
      closable
      @click:close="errorMessage = ''"
    >
      {{ errorMessage }}
    </VAlert>

    <VAlert
      v-if="successMessage"
      color="success"
      variant="tonal"
      class="mx-4 mt-4"
      closable
      @click:close="successMessage = ''"
    >
      {{ successMessage }}
    </VAlert>

    <VTable class="mt-4">
      <thead>
        <tr>
          <th>Type</th>
          <th>Priority</th>
          <th>Form No.</th>
          <th>Date</th>
          <th>Time</th>
          <th>Equipment</th>
          <th>Complaint</th>
          <th>Status</th>
          <th>
            Actions
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="isLoading">
          <td
            colspan="9"
            class="text-center py-6"
          >
            Loading...
          </td>
        </tr>
        <tr v-else-if="!forms.length">
          <td
            colspan="9"
            class="text-center py-6 text-medium-emphasis"
          >
            No requests found.
          </td>
        </tr>
        <tr
          v-for="form in forms"
          v-else
          :key="form.id"
          :class="{ 'text-disabled': form.reclassified_to_id, 'priority-high': form.priority === 'high' && !form.reclassified_to_id }"
        >
          <td>
            <VChip
              size="small"
              variant="outlined"
              :color="typeColors[form.type]"
            >
              {{ form.type }}
            </VChip>
          </td>
          <td>
            <VChip
              v-if="form.priority === 'high'"
              size="small"
              color="error"
              prepend-icon="mdi-flag"
              label
            >
              High
            </VChip>
            <span
              v-else
              class="text-medium-emphasis"
            >Normal</span>
          </td>
          <td class="font-weight-medium">
            {{ form.form_no }}
            <div
              v-if="form.reclassified_to"
              class="text-caption"
            >
              Converted to {{ form.reclassified_to.form_no }}
            </div>
            <div
              v-if="form.reclassified_from"
              class="text-caption text-medium-emphasis"
            >
              Converted from {{ form.reclassified_from.form_no }}
            </div>
          </td>
          <td>{{ formatDate(form.request_date) }}</td>
          <td>{{ formatTime(form.request_time) }}</td>
          <td>{{ form.equipment || '-' }}</td>
          <td style="max-inline-size: 320px;">
            <span class="text-truncate d-block">{{ form.complaint }}</span>
          </td>
          <td>
            <VChip
              size="small"
              :color="status(form).color"
            >
              {{ status(form).text }}
            </VChip>
            <div
              v-if="form.returns_count"
              class="text-caption text-error mt-1"
              title="Times the employee said it was not fixed"
            >
              <VIcon
                icon="mdi-undo-variant"
                size="14"
              />
              Returned {{ form.returns_count }}x
            </div>
          </td>
          <td class="text-no-wrap action-cell">
            <!-- All actions in one menu -->
            <VBtn
              variant="tonal"
              color="primary"
              size="small"
              append-icon="mdi-chevron-down"
              :loading="generatingId === form.id"
            >
              Actions
              <VMenu activator="parent">
                <VList density="compact">
                  <template v-if="!form.reclassified_to_id">
                    <VListItem
                      v-if="form.status === 'accepted'"
                      prepend-icon="mdi-play-circle-outline"
                      title="Start"
                      class="text-info"
                      @click="startingForm = form"
                    />
                    <VListItem
                      v-if="form.status === 'in_progress'"
                      prepend-icon="mdi-check-circle-outline"
                      title="Complete"
                      class="text-success"
                      @click="askComplete(form)"
                    />
                  </template>
                  <VListItem
                    prepend-icon="mdi-eye-outline"
                    title="View"
                    @click="viewingId = form.id"
                  />
                  <VListItem
                    prepend-icon="mdi-file-pdf-box"
                    title="Generate PDF"
                    @click="generatePdf(form)"
                  />
                  <VListItem
                    v-if="!form.reclassified_to_id"
                    prepend-icon="mdi-pencil-outline"
                    title="Edit"
                    :to="{ name: form.type === 'CM' ? 'cm-requests-edit' : 'ta-requests-edit', params: { id: form.id } }"
                  />
                  <VListItem
                    v-if="canConvert(form)"
                    prepend-icon="mdi-swap-horizontal"
                    :title="form.type === 'CM' ? 'Convert to TA' : 'Convert to Corrective'"
                    @click="askConvert(form)"
                  />
                  <template v-if="!isLinked(form)">
                    <VDivider class="my-1" />
                    <VListItem
                      prepend-icon="mdi-delete-outline"
                      title="Delete"
                      class="text-error"
                      @click="askDelete(form)"
                    />
                  </template>
                </VList>
              </VMenu>
            </VBtn>
          </td>
        </tr>
      </tbody>
    </VTable>

    <VCardText
      v-if="lastPage > 1"
      class="d-flex justify-center"
    >
      <VPagination
        v-model="page"
        :length="lastPage"
        :total-visible="5"
      />
    </VCardText>
  </VCard>

  <VDialog
    v-model="isDeleteOpen"
    max-width="420"
  >
    <VCard title="Delete request?">
      <VCardText>
        Form No. <strong>{{ deletingForm?.form_no }}</strong> will be permanently deleted. This cannot be undone.
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn
          variant="outlined"
          color="secondary"
          @click="isDeleteOpen = false"
        >
          Cancel
        </VBtn>
        <VBtn
          variant="flat"
          color="error"
          :loading="isDeleting"
          @click="confirmDelete"
        >
          Delete
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>

  <VDialog
    v-model="isConvertOpen"
    max-width="480"
  >
    <VCard :title="`Convert to ${typeLabel(convertTarget)}?`">
      <VCardText>
        <strong>{{ convertingForm?.form_no }}</strong> will be marked as "Reclassified" and a new {{ typeLabel(convertTarget) }}
        request will be created with the same details. The old number stays on record.
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn
          variant="outlined"
          color="secondary"
          @click="isConvertOpen = false"
        >
          Cancel
        </VBtn>
        <VBtn
          variant="flat"
          color="primary"
          :loading="isConverting"
          @click="confirmConvert"
        >
          Convert
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>

  <!-- Start -->
  <VDialog
    :model-value="!!startingForm"
    max-width="460"
    @update:model-value="startingForm = null"
  >
    <VCard :title="`Start ${startingForm?.form_no}?`">
      <VCardText>
        The time now will be recorded as the <strong>Action taken</strong> time. It cannot be changed afterwards.
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn
          variant="outlined"
          color="secondary"
          @click="startingForm = null"
        >
          Cancel
        </VBtn>
        <VBtn
          variant="flat"
          color="info"
          prepend-icon="mdi-play"
          :loading="isStarting"
          @click="confirmStart"
        >
          Start now
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>

  <!-- Complete -->
  <VDialog
    :model-value="!!completingForm"
    max-width="560"
    @update:model-value="completingForm = null"
  >
    <VCard :title="`Complete ${completingForm?.form_no}?`">
      <VCardText>
        <p class="text-body-2 mb-4">
          The time now will be recorded as the <strong>Completed</strong> time and cannot be changed.
          The employee will then be asked to confirm that it is fixed. If they say it is not, the request goes back
          to In progress and the time keeps running.
        </p>
        <VTextarea
          v-model="completeRemarks"
          :label="completingForm?.type === 'CM' ? 'Action taken *' : 'Action / Remarks *'"
          rows="3"
          auto-grow
          autofocus
          :error-messages="completeError"
          @update:model-value="completeError = ''"
        />
        <VTextarea
          v-if="completingForm?.type === 'CM'"
          v-model="completeFindings"
          label="Findings / Recommendation (optional)"
          rows="2"
          auto-grow
          class="mt-3"
        />
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn
          variant="outlined"
          color="secondary"
          @click="completingForm = null"
        >
          Cancel
        </VBtn>
        <VBtn
          variant="flat"
          color="success"
          prepend-icon="mdi-check"
          :loading="isCompleting"
          @click="confirmComplete"
        >
          Complete now
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>

  <VSnackbar
    :model-value="!!liveNotice"
    :color="liveNotice?.color"
    location="top right"
    :timeout="8000"
    @update:model-value="liveNotice = null"
  >
    {{ liveNotice?.text }}
  </VSnackbar>

  <RequestViewDialog
    :form-id="viewingId"
    @close="viewingId = null"
    @pdf="id => generatePdf({ id })"
  />
  </div>
</template>

<style lang="scss" scoped>
// High priority rows: red bar on the left and a light red tint, besides the "High" chip
.priority-high > td {
  background: rgba(var(--v-theme-error), 0.05);
}

.priority-high > td:first-child {
  box-shadow: inset 4px 0 0 rgb(var(--v-theme-error));
}
</style>
