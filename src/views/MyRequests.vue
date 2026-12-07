<script setup lang="ts">
import axios from '@axios'
import { isAxiosError } from 'axios'
import { VForm } from 'vuetify/components/VForm'
import { getUser } from '@/utils/auth'
import AttachmentGallery from '@/components/AttachmentGallery.vue'
import { formatStamp } from '@/utils/dateOrder'
import { compressImage, formatSize } from '@/utils/imageCompress'
import { getEcho } from '@/utils/echo'
import { type RequestStatus, isoStamp, statusStyle } from '@/utils/requestStatus'

// Employees outside ICT: file a request to ICT and follow it until it is done

const API_URL = 'http://127.0.0.1:8001/api'

// Kinds of request an employee can file. Only Technical Assistance is open for now;
// ISRF and ISAF get their own forms later (set available: true and add the form then).
type RequestType = 'ta' | 'isrf' | 'isaf'

const requestTypes: { value: RequestType; title: string; short: string; description: string; icon: string; available: boolean }[] = [
  {
    value: 'ta',
    title: 'Technical Assistance',
    short: 'TA',
    description: 'Help with a computer, printer, network or other ICT equipment',
    icon: 'mdi-tools',
    available: true,
  },
  {
    value: 'isrf',
    title: 'Information System Request',
    short: 'ISRF',
    description: 'Request a new information system or a change to an existing one',
    icon: 'mdi-file-document-edit-outline',
    available: false,
  },
  {
    value: 'isaf',
    title: 'Information System Acceptance',
    short: 'ISAF',
    description: 'Accept a finished information system delivered by ICT',
    icon: 'mdi-file-check-outline',
    available: false,
  },
]

interface MyRequest {
  id: number
  type: RequestType
  reference: string
  status: RequestStatus
  priority: 'high' | 'normal'
  equipment: string | null
  brand_model: string | null
  complaint: string
  attachments: { id: number; name: string; size: number }[]
  submitted_at: string
  cancelled_at: string | null
  accepted_at: string | null
  form_no: string | null
  form_type: 'TA' | 'CM' | null
  it_personnel: string | null
  action_remarks: string | null
  completed_date: string | null
  completed_time: string | null
  source: 'employee' | 'ict'
  started_date: string | null
  started_time: string | null
  confirm_due_at: string | null
  auto_confirmed: boolean
  confirmed_at: string | null
  can_report: boolean
  report_until: string | null
  last_return: { kind: 'rejected' | 'reopened'; reason: string; at: string } | null
}

const user = getUser()

const typeLabel: Record<string, string> = { TA: 'Technical Assistance', CM: 'Corrective Maintenance' }

// ---------- List ----------
const viewing = ref<MyRequest | null>(null) // request open in the View dialog
const requests = ref<MyRequest[]>([])
const total = ref(0)
const page = ref(1)
const lastPage = ref(1)
const isLoading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

async function loadRequests(quiet = false) {
  if (!quiet)
    isLoading.value = true

  try {
    const { data } = await axios.get(`${API_URL}/my-requests`, { params: { page: page.value } })

    requests.value = data.data
    total.value = data.total

    // Keep an open View dialog in step with the list
    if (viewing.value)
      viewing.value = requests.value.find(r => r.id === viewing.value?.id) ?? viewing.value
    lastPage.value = data.last_page
    if (!quiet)
      errorMessage.value = ''
  }
  catch {
    if (!quiet)
      errorMessage.value = 'Cannot load your requests. Please make sure the server is running.'
  }
  finally {
    isLoading.value = false
  }
}

watch(page, () => loadRequests())

// Keep the statuses fresh while the page is open: live from the server, with a slow poll as a safety net
let refresher: ReturnType<typeof setInterval>
const liveNotice = ref('')
const MY_CHANNEL = user ? `employee.${user.id}` : ''
const PROGRESS_EVENT = '.request-progress.changed'

function onProgress(e: { action: string; formNo: string }) {
  loadRequests(true)

  if (e.action === 'completed')
    liveNotice.value = `ICT marked ${e.formNo} as done. Please check and tell us if it is fixed.`
  else if (e.action === 'started')
    liveNotice.value = `ICT started working on ${e.formNo}.`
}

onMounted(() => {
  loadRequests()
  refresher = setInterval(() => loadRequests(true), 30000)

  if (MY_CHANNEL) {
    try {
      getEcho().private(MY_CHANNEL).listen(PROGRESS_EVENT, onProgress)
    }
    catch {}
  }
})
onBeforeUnmount(() => {
  clearInterval(refresher)

  if (MY_CHANNEL) {
    try {
      getEcho().private(MY_CHANNEL).stopListening(PROGRESS_EVENT, onProgress) // the bell keeps the channel
    }
    catch {}
  }
})

// Requests waiting for this employee's answer, shown on top of the list
const awaitingAnswer = computed(() => requests.value.filter(r => r.status === 'for_confirmation'))

const localStamp = (date: string | null, time: string | null) =>
  date ? formatStamp(date.slice(0, 10), (time ?? '').slice(0, 5)) : ''

function submittedStamp(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')

  return formatStamp(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`)
}

// ---------- New request ----------
const isFormOpen = ref(false)
const formRef = ref<VForm>()
const isSaving = ref(false)
const formError = ref('')
const fieldErrors = ref<Record<string, string[]>>({})
const form = ref({ equipment: '', brand_model: '', complaint: '' })
const required = (v: unknown) => !!v || 'This field is required'

// ---------- Photos (optional, up to 3, 5 MB each after shrinking) ----------
const MAX_PHOTOS = 3
const MAX_BYTES = 5 * 1024 * 1024
const photos = ref<{ file: File; url: string }[]>([])
const photoInput = ref<HTMLInputElement>()
const isPreparingPhotos = ref(false)
const photoError = ref('')

function clearPhotos() {
  photos.value.forEach(p => URL.revokeObjectURL(p.url))
  photos.value = []
  photoError.value = ''
}

async function addPhotos(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  input.value = '' // so picking the same file again still triggers a change

  photoError.value = ''
  const room = MAX_PHOTOS - photos.value.length
  if (picked.length > room)
    photoError.value = `You can attach up to ${MAX_PHOTOS} photos.`

  isPreparingPhotos.value = true
  try {
    for (const original of picked.slice(0, Math.max(room, 0))) {
      if (!original.type.startsWith('image/')) {
        photoError.value = 'Only photos (JPG, PNG or WebP) can be attached.'
        continue
      }

      const file = await compressImage(original) // phone photos become much smaller
      if (file.size > MAX_BYTES) {
        photoError.value = `${original.name} is still larger than 5 MB.`
        continue
      }

      photos.value.push({ file, url: URL.createObjectURL(file) })
    }
  }
  finally {
    isPreparingPhotos.value = false
  }
}

function removePhoto(index: number) {
  URL.revokeObjectURL(photos.value[index].url)
  photos.value.splice(index, 1)
  photoError.value = ''
}

onBeforeUnmount(clearPhotos)

// Step 1 of "New Request": pick what kind of request
const isChooserOpen = ref(false)

function chooseType(type: RequestType) {
  if (!requestTypes.find(t => t.value === type)?.available)
    return

  isChooserOpen.value = false
  if (type === 'ta')
    openForm()
}

// Step 2: the Technical Assistance form
function openForm() {
  form.value = { equipment: '', brand_model: '', complaint: '' }
  formError.value = ''
  fieldErrors.value = {}
  clearPhotos()
  isFormOpen.value = true
}

async function submit() {
  formError.value = ''
  fieldErrors.value = {}

  const result = await formRef.value?.validate()
  if (!result?.valid)
    return

  isSaving.value = true
  try {
    // Sent as a form with files, so the photos go along with the text
    const body = new FormData()
    body.append('type', 'ta')
    if (form.value.equipment)
      body.append('equipment', form.value.equipment)
    if (form.value.brand_model)
      body.append('brand_model', form.value.brand_model)
    body.append('complaint', form.value.complaint)
    photos.value.forEach(p => body.append('images[]', p.file))

    const { data } = await axios.post<MyRequest>(`${API_URL}/my-requests`, body)

    isFormOpen.value = false
    clearPhotos()
    successMessage.value = `Your request ${data.reference} was sent to ICT. You will see its status here.`
    page.value === 1 ? await loadRequests() : (page.value = 1)
  }
  catch (error) {
    if (isAxiosError(error) && error.response?.status === 422) {
      fieldErrors.value = error.response.data?.errors ?? {}
      // Photo errors come back as images.0, images.1 ...
      const photoMessage = Object.entries(fieldErrors.value).find(([key]) => key.startsWith('images'))?.[1]?.[0]
      formError.value = photoMessage ?? error.response.data?.message ?? 'Please check the highlighted fields.'
    }
    else {
      formError.value = 'Cannot send the request. Please try again.'
    }
  }
  finally {
    isSaving.value = false
  }
}

// ---------- Is it fixed? ----------
const answering = ref<number | null>(null) // id while "Yes" is being sent

async function confirmFixed(r: MyRequest) {
  answering.value = r.id
  errorMessage.value = ''
  try {
    await axios.post(`${API_URL}/my-requests/${r.id}/confirm`)
    successMessage.value = `Thank you! ${r.form_no ?? r.reference} is now Completed.`
  }
  catch (error) {
    errorMessage.value = isAxiosError(error) && error.response?.data?.message
      ? error.response.data.message
      : 'Cannot send your answer. Please try again.'
  }
  finally {
    answering.value = null
    await loadRequests(true)
  }
}

// "Not yet" (while For confirmation) or "Report a problem" (after an auto-confirm): both need a reason
const turningBack = ref<{ request: MyRequest; mode: 'reject' | 'report' } | null>(null)
const turnBackReason = ref('')
const turnBackError = ref('')
const isTurningBack = ref(false)

function askTurnBack(request: MyRequest, mode: 'reject' | 'report') {
  turningBack.value = { request, mode }
  turnBackReason.value = ''
  turnBackError.value = ''
}

async function sendTurnBack() {
  if (!turningBack.value)
    return

  if (!turnBackReason.value.trim()) {
    turnBackError.value = 'Please tell ICT what is still wrong.'

    return
  }

  const { request, mode } = turningBack.value

  isTurningBack.value = true
  try {
    await axios.post(`${API_URL}/my-requests/${request.id}/${mode === 'reject' ? 'reject' : 'report-problem'}`, { reason: turnBackReason.value })
    successMessage.value = `${request.form_no ?? request.reference} was sent back to ICT. They will work on it again.`
    turningBack.value = null
  }
  catch (error) {
    if (isAxiosError(error) && error.response?.status === 422 && error.response.data?.errors) {
      turnBackError.value = Object.values(error.response.data.errors as Record<string, string[]>)[0]?.[0] ?? 'Please check your answer.'
    }
    else {
      turningBack.value = null
      errorMessage.value = isAxiosError(error) && error.response?.data?.message
        ? error.response.data.message
        : 'Cannot send your answer. Please try again.'
    }
  }
  finally {
    isTurningBack.value = false
    await loadRequests(true)
  }
}

// ---------- View and cancel ----------
const cancelling = ref<MyRequest | null>(null)
const isCancelling = ref(false)

async function confirmCancel() {
  if (!cancelling.value)
    return

  isCancelling.value = true
  try {
    await axios.post(`${API_URL}/my-requests/${cancelling.value.id}/cancel`)
    successMessage.value = `Request ${cancelling.value.reference} was cancelled.`
    viewing.value = null
    await loadRequests()
  }
  catch (error) {
    errorMessage.value = isAxiosError(error) && error.response?.data?.message
      ? error.response.data.message
      : 'Cannot cancel the request. Please try again.'
    await loadRequests() // ICT may have accepted it in the meantime
  }
  finally {
    isCancelling.value = false
    cancelling.value = null
  }
}
</script>

<template>
  <VCard>
    <VCardText class="d-flex flex-wrap align-center gap-4">
      <div>
        <h4 class="text-h4 font-weight-bold mb-1">
          My Requests
        </h4>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Ask ICT for help with a computer, printer, network or other ICT equipment
        </p>
      </div>
      <VSpacer />
      <VBtn
        color="primary"
        prepend-icon="mdi-plus-box-outline"
        @click="isChooserOpen = true"
      >
        New Request
      </VBtn>
    </VCardText>

    <VAlert
      v-if="successMessage"
      color="success"
      variant="tonal"
      closable
      class="mx-4 mb-4"
      @click:close="successMessage = ''"
    >
      {{ successMessage }}
    </VAlert>
    <VAlert
      v-if="errorMessage"
      color="error"
      variant="tonal"
      closable
      class="mx-4 mb-4"
      @click:close="errorMessage = ''"
    >
      {{ errorMessage }}
    </VAlert>

    <!-- ICT says it is done: ask the employee -->
    <VAlert
      v-for="r in awaitingAnswer"
      :key="`ask-${r.id}`"
      color="orange-darken-2"
      variant="tonal"
      icon="mdi-help-circle-outline"
      class="mx-4 mb-4"
    >
      <div class="font-weight-bold">
        ICT marked {{ r.form_no ?? r.reference }} as done. Is your problem fixed?
      </div>
      <div class="text-body-2">
        {{ r.equipment ? `${r.equipment}: ` : '' }}{{ r.complaint }}
      </div>
      <div
        v-if="r.action_remarks"
        class="text-body-2 mt-1"
      >
        <strong>What ICT did:</strong> {{ r.action_remarks }}
      </div>
      <div class="text-caption mt-1">
        If you do not answer, it will be marked as fixed on {{ isoStamp(r.confirm_due_at) }}.
      </div>
      <div class="d-flex flex-wrap gap-2 mt-3">
        <VBtn
          color="success"
          size="small"
          prepend-icon="mdi-check"
          :loading="answering === r.id"
          @click="confirmFixed(r)"
        >
          Yes, it's fixed
        </VBtn>
        <VBtn
          color="error"
          variant="outlined"
          size="small"
          prepend-icon="mdi-close"
          :disabled="answering === r.id"
          @click="askTurnBack(r, 'reject')"
        >
          Not yet
        </VBtn>
      </div>
    </VAlert>

    <VProgressLinear
      v-if="isLoading"
      indeterminate
      color="primary"
    />

    <VTable class="text-no-wrap">
      <thead>
        <tr>
          <th>Request No.</th>
          <th>Submitted</th>
          <th>Equipment</th>
          <th>Problem</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="!requests.length && !isLoading">
          <td
            colspan="6"
            class="text-center text-medium-emphasis py-8"
          >
            You have no requests yet. Click <strong>New Request</strong> to ask ICT for help.
          </td>
        </tr>
        <tr
          v-for="r in requests"
          :key="r.id"
        >
          <td class="font-weight-medium">
            {{ r.form_no ?? r.reference }}
            <div
              v-if="r.form_no"
              class="text-caption text-medium-emphasis"
            >
              {{ r.reference }}
            </div>
          </td>
          <td>{{ submittedStamp(r.submitted_at) }}</td>
          <td>{{ r.equipment || '-' }}</td>
          <td
            class="text-truncate"
            style="max-inline-size: 320px;"
          >
            {{ r.complaint }}
          </td>
          <td>
            <VChip
              size="small"
              :color="statusStyle[r.status].color"
              :prepend-icon="statusStyle[r.status].icon"
            >
              {{ statusStyle[r.status].text }}
            </VChip>
            <div
              v-if="r.status === 'completed' && r.auto_confirmed"
              class="text-caption text-medium-emphasis mt-1"
            >
              Auto-confirmed
            </div>
          </td>
          <td>
            <VBtn
              variant="tonal"
              color="primary"
              size="small"
              append-icon="mdi-chevron-down"
            >
              Actions
              <VMenu activator="parent">
                <VList density="compact">
                  <VListItem
                    prepend-icon="mdi-eye-outline"
                    title="View"
                    @click="viewing = r"
                  />
                  <template v-if="r.status === 'for_confirmation'">
                    <VDivider class="my-1" />
                    <VListItem
                      prepend-icon="mdi-check"
                      title="Yes, it's fixed"
                      class="text-success"
                      @click="confirmFixed(r)"
                    />
                    <VListItem
                      prepend-icon="mdi-close"
                      title="Not yet"
                      class="text-error"
                      @click="askTurnBack(r, 'reject')"
                    />
                  </template>
                  <template v-if="r.can_report">
                    <VDivider class="my-1" />
                    <VListItem
                      prepend-icon="mdi-alert-outline"
                      title="Report a problem"
                      class="text-error"
                      @click="askTurnBack(r, 'report')"
                    />
                  </template>
                  <template v-if="r.status === 'pending'">
                    <VDivider class="my-1" />
                    <VListItem
                      prepend-icon="mdi-close-circle-outline"
                      title="Cancel request"
                      class="text-error"
                      @click="cancelling = r"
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

  <!-- New request, step 1: what kind of request -->
  <VDialog
    v-model="isChooserOpen"
    max-width="760"
  >
    <VCard>
      <VCardItem>
        <VCardTitle>New request to ICT</VCardTitle>
        <VCardSubtitle>What kind of request is this?</VCardSubtitle>
        <template #append>
          <VBtn
            icon="mdi-close"
            variant="text"
            size="small"
            aria-label="Close"
            @click="isChooserOpen = false"
          />
        </template>
      </VCardItem>

      <VCardText>
        <VRow>
          <VCol
            v-for="t in requestTypes"
            :key="t.value"
            cols="12"
            md="4"
          >
            <VCard
              variant="outlined"
              class="type-option h-100"
              :class="{ 'is-disabled': !t.available }"
              :disabled="!t.available"
              @click="chooseType(t.value)"
            >
              <VCardText class="d-flex flex-column align-center text-center pa-5">
                <VAvatar
                  :color="t.available ? 'primary' : 'secondary'"
                  variant="tonal"
                  size="52"
                  rounded="lg"
                  class="mb-3"
                >
                  <VIcon
                    :icon="t.icon"
                    size="28"
                  />
                </VAvatar>
                <div class="text-subtitle-1 font-weight-bold mb-1">
                  {{ t.title }}
                </div>
                <div class="text-caption text-medium-emphasis mb-2">
                  ({{ t.short }})
                </div>
                <p class="text-body-2 text-medium-emphasis mb-0">
                  {{ t.description }}
                </p>
                <VChip
                  v-if="!t.available"
                  size="small"
                  color="secondary"
                  variant="tonal"
                  class="mt-3"
                >
                  Coming soon
                </VChip>
              </VCardText>
            </VCard>
          </VCol>
        </VRow>
      </VCardText>
    </VCard>
  </VDialog>

  <!-- New request, step 2: Technical Assistance form -->
  <VDialog
    v-model="isFormOpen"
    max-width="640"
    persistent
  >
    <VCard title="Technical Assistance request">
      <VCardText>
        <p class="text-body-2 text-medium-emphasis mb-4">
          <template v-if="user?.full_name || user?.username">
            Requested by <strong>{{ user?.full_name || user?.username }}</strong>.
          </template>
          Your unit and the date and time are filled in automatically.
        </p>

        <VAlert
          v-if="formError"
          color="error"
          variant="tonal"
          class="mb-4"
        >
          {{ formError }}
        </VAlert>

        <VForm
          ref="formRef"
          @submit.prevent="submit"
        >
          <VRow>
            <VCol
              cols="12"
              sm="6"
            >
              <VTextField
                v-model="form.equipment"
                label="Equipment (optional)"
                placeholder="e.g. Printer, Desktop computer"
                :error-messages="fieldErrors.equipment?.[0]"
              />
            </VCol>
            <VCol
              cols="12"
              sm="6"
            >
              <VTextField
                v-model="form.brand_model"
                label="Brand / Model (optional)"
                placeholder="e.g. Epson L3110"
                :error-messages="fieldErrors.brand_model?.[0]"
              />
            </VCol>
            <VCol cols="12">
              <VTextarea
                v-model="form.complaint"
                label="What is the problem? *"
                placeholder="Describe the problem, e.g. the printer shows a paper jam error"
                rows="4"
                auto-grow
                :rules="[required]"
                :error-messages="fieldErrors.complaint?.[0]"
              />
            </VCol>

            <!-- Optional photos, e.g. the error on screen -->
            <VCol cols="12">
              <div class="d-flex align-center flex-wrap gap-3">
                <VBtn
                  variant="tonal"
                  color="primary"
                  prepend-icon="mdi-camera-plus-outline"
                  :disabled="photos.length >= MAX_PHOTOS"
                  :loading="isPreparingPhotos"
                  @click="photoInput?.click()"
                >
                  Add photos
                </VBtn>
                <span class="text-caption text-medium-emphasis">
                  Optional. Up to {{ MAX_PHOTOS }} photos (JPG, PNG or WebP), 5 MB each. Large photos are made smaller automatically.
                </span>
                <input
                  ref="photoInput"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  hidden
                  @change="addPhotos"
                >
              </div>

              <div
                v-if="photos.length"
                class="d-flex flex-wrap gap-3 mt-3"
              >
                <div
                  v-for="(p, i) in photos"
                  :key="p.url"
                  class="photo-preview"
                >
                  <img
                    :src="p.url"
                    :alt="p.file.name"
                  >
                  <VBtn
                    icon="mdi-close"
                    size="x-small"
                    color="error"
                    class="remove"
                    @click="removePhoto(i)"
                  />
                  <span class="size">{{ formatSize(p.file.size) }}</span>
                </div>
              </div>

              <p
                v-if="photoError"
                class="text-caption text-error mt-2 mb-0"
              >
                {{ photoError }}
              </p>
            </VCol>
          </VRow>
        </VForm>
      </VCardText>
      <VCardActions class="pa-5 pt-0">
        <VSpacer />
        <VBtn
          variant="text"
          @click="isFormOpen = false"
        >
          Cancel
        </VBtn>
        <VBtn
          color="primary"
          variant="flat"
          prepend-icon="mdi-send-outline"
          :loading="isSaving"
          :disabled="isPreparingPhotos"
          @click="submit"
        >
          Send to ICT
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>

  <!-- View -->
  <VDialog
    :model-value="!!viewing"
    max-width="640"
    @update:model-value="viewing = null"
  >
    <VCard v-if="viewing">
      <VCardTitle class="d-flex align-center flex-wrap gap-2 pa-5 pb-2">
        <span class="text-h5 font-weight-bold me-2">{{ viewing.form_no ?? viewing.reference }}</span>
        <VChip
          size="small"
          :color="statusStyle[viewing.status].color"
          :prepend-icon="statusStyle[viewing.status].icon"
        >
          {{ statusStyle[viewing.status].text }}
        </VChip>
        <VSpacer />
        <VBtn
          icon="mdi-close"
          variant="text"
          size="small"
          @click="viewing = null"
        />
      </VCardTitle>
      <VCardText>
        <p class="text-body-2 text-medium-emphasis mb-4">
          {{ statusStyle[viewing.status].hint }}
        </p>
        <VRow dense>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Request No.
            </div>
            <div>{{ viewing.reference }}</div>
          </VCol>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Submitted
            </div>
            <div>{{ submittedStamp(viewing.submitted_at) }}</div>
          </VCol>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Equipment
            </div>
            <div>{{ viewing.equipment || '-' }}</div>
          </VCol>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Brand / Model
            </div>
            <div>{{ viewing.brand_model || '-' }}</div>
          </VCol>
          <VCol cols="12">
            <div class="text-caption text-medium-emphasis">
              Problem
            </div>
            <div style="white-space: pre-line;">
              {{ viewing.complaint }}
            </div>
          </VCol>
          <VCol
            v-if="viewing.attachments?.length"
            cols="12"
          >
            <div class="text-caption text-medium-emphasis mb-1">
              Photos
            </div>
            <AttachmentGallery :attachments="viewing.attachments" />
          </VCol>

          <template v-if="viewing.form_no">
            <VCol cols="12">
              <VDivider class="my-2" />
            </VCol>
            <VCol
              cols="12"
              sm="6"
            >
              <div class="text-caption text-medium-emphasis">
                Handled as
              </div>
              <div>{{ typeLabel[viewing.form_type ?? ''] ?? viewing.form_type }} ({{ viewing.form_no }})</div>
            </VCol>
            <VCol
              cols="12"
              sm="6"
            >
              <div class="text-caption text-medium-emphasis">
                ICT personnel
              </div>
              <div>{{ viewing.it_personnel || '-' }}</div>
            </VCol>
            <VCol cols="12">
              <div class="text-caption text-medium-emphasis">
                Action taken
              </div>
              <div style="white-space: pre-line;">
                {{ viewing.action_remarks || '-' }}
              </div>
            </VCol>
            <VCol
              v-if="viewing.started_date"
              cols="12"
              sm="6"
            >
              <div class="text-caption text-medium-emphasis">
                Started
              </div>
              <div>{{ localStamp(viewing.started_date, viewing.started_time) }}</div>
            </VCol>
            <VCol
              v-if="viewing.completed_date"
              cols="12"
              sm="6"
            >
              <div class="text-caption text-medium-emphasis">
                Completed
              </div>
              <div>{{ localStamp(viewing.completed_date, viewing.completed_time) }}</div>
            </VCol>
            <VCol
              v-if="viewing.status === 'completed' && viewing.confirmed_at"
              cols="12"
            >
              <div class="text-caption text-medium-emphasis">
                Confirmation
              </div>
              <div v-if="viewing.auto_confirmed">
                Marked as fixed automatically on {{ isoStamp(viewing.confirmed_at) }}, because there was no answer.
                <span v-if="viewing.can_report">If it is still not working, you can report a problem until {{ isoStamp(viewing.report_until) }}.</span>
              </div>
              <div v-else>
                You confirmed it is fixed on {{ isoStamp(viewing.confirmed_at) }}.
              </div>
            </VCol>
            <VCol
              v-if="viewing.last_return"
              cols="12"
            >
              <VAlert
                color="info"
                variant="tonal"
                density="compact"
              >
                You told ICT it was not fixed on {{ isoStamp(viewing.last_return.at) }}: "{{ viewing.last_return.reason }}". ICT is working on it again.
              </VAlert>
            </VCol>
          </template>
        </VRow>
      </VCardText>
      <VCardActions
        v-if="viewing.status === 'for_confirmation' || viewing.can_report"
        class="pa-5 pt-0 gap-2 flex-wrap"
      >
        <template v-if="viewing.status === 'for_confirmation'">
          <VBtn
            color="success"
            variant="flat"
            prepend-icon="mdi-check"
            :loading="answering === viewing.id"
            @click="confirmFixed(viewing)"
          >
            Yes, it's fixed
          </VBtn>
          <VBtn
            color="error"
            variant="tonal"
            prepend-icon="mdi-close"
            @click="askTurnBack(viewing, 'reject')"
          >
            Not yet
          </VBtn>
        </template>
        <VBtn
          v-else
          color="error"
          variant="tonal"
          prepend-icon="mdi-alert-outline"
          @click="askTurnBack(viewing, 'report')"
        >
          Report a problem
        </VBtn>
      </VCardActions>
      <VCardActions
        v-if="viewing.status === 'pending'"
        class="pa-5 pt-0"
      >
        <VBtn
          color="error"
          variant="tonal"
          prepend-icon="mdi-close-circle-outline"
          @click="cancelling = viewing"
        >
          Cancel request
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>

  <!-- "Not yet" / "Report a problem" -->
  <VDialog
    :model-value="!!turningBack"
    max-width="500"
    @update:model-value="turningBack = null"
  >
    <VCard :title="turningBack?.mode === 'report' ? 'Report a problem' : 'Not fixed yet?'">
      <VCardText>
        <p class="text-body-2 mb-4">
          {{ turningBack?.request.form_no ?? turningBack?.request.reference }} will go back to ICT so they can work on it again.
        </p>
        <VTextarea
          v-model="turnBackReason"
          label="What is still wrong? *"
          placeholder="e.g. The printer still jams after a few pages"
          rows="3"
          auto-grow
          autofocus
          :error-messages="turnBackError"
          @update:model-value="turnBackError = ''"
        />
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn
          variant="text"
          @click="turningBack = null"
        >
          Back
        </VBtn>
        <VBtn
          color="error"
          variant="flat"
          :loading="isTurningBack"
          @click="sendTurnBack"
        >
          Send to ICT
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>

  <VSnackbar
    :model-value="!!liveNotice"
    color="primary"
    location="top right"
    :timeout="8000"
    @update:model-value="liveNotice = ''"
  >
    {{ liveNotice }}
  </VSnackbar>

  <!-- Cancel confirmation -->
  <VDialog
    :model-value="!!cancelling"
    max-width="420"
    @update:model-value="cancelling = null"
  >
    <VCard title="Cancel this request?">
      <VCardText>
        Request <strong>{{ cancelling?.reference }}</strong> will be withdrawn and ICT will no longer see it.
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn
          variant="text"
          @click="cancelling = null"
        >
          Keep it
        </VBtn>
        <VBtn
          color="error"
          variant="flat"
          :loading="isCancelling"
          @click="confirmCancel"
        >
          Cancel request
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<style lang="scss" scoped>
.type-option {
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;

  &:hover:not(.is-disabled) {
    border-color: rgb(var(--v-theme-primary));
    box-shadow: 0 4px 14px rgba(var(--v-theme-primary), 0.15);
  }

  &.is-disabled {
    cursor: default;
  }
}

.photo-preview {
  position: relative;
  overflow: hidden;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
  block-size: 96px;
  inline-size: 128px;

  img {
    block-size: 100%;
    inline-size: 100%;
    object-fit: cover;
  }

  .remove {
    position: absolute;
    inset-block-start: 4px;
    inset-inline-end: 4px;
  }

  .size {
    position: absolute;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 60%);
    color: #fff;
    font-size: 11px;
    inset-block-end: 4px;
    inset-inline-start: 4px;
  }
}
</style>
