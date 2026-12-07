<script setup lang="ts">
import { type IncomingRequest, useIncomingRequests } from '@/composable/useIncomingRequests'
import AttachmentGallery from '@/components/AttachmentGallery.vue'
import { formatStamp } from '@/utils/dateOrder'

// Top of the Requests page (ICT): employee requests waiting to be accepted as a TA or Corrective request

const { items, count } = useIncomingRequests()
const viewing = ref<IncomingRequest | null>(null)

function stamp(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')

  return formatStamp(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`)
}

// Accepting opens the TA or Corrective form filled in from the employee's request
const acceptRoute = (r: IncomingRequest, type: 'TA' | 'CM') => ({
  name: type === 'CM' ? 'cm-requests-new' : 'ta-requests-new',
  query: { from_request: String(r.id) },
})
</script>

<template>
  <VCard
    v-if="count > 0"
    class="mb-6 incoming"
  >
    <VCardText class="d-flex align-center gap-3 pb-2">
      <VAvatar
        color="warning"
        variant="tonal"
        rounded
      >
        <VIcon icon="mdi-inbox-arrow-down-outline" />
      </VAvatar>
      <div>
        <h5 class="text-h5 font-weight-bold">
          Incoming requests
          <VChip
            size="small"
            color="warning"
            class="ms-1"
          >
            {{ count }} pending
          </VChip>
        </h5>
        <p class="text-body-2 text-medium-emphasis mb-0">
          Sent by employees. Accept each one as a TA or Corrective request to give it a form number.
        </p>
      </div>
    </VCardText>

    <VTable class="text-no-wrap">
      <thead>
        <tr>
          <th>Request No.</th>
          <th>Priority</th>
          <th>Submitted</th>
          <th>Requested by</th>
          <th>Equipment</th>
          <th>Problem</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in items"
          :key="r.id"
          :class="{ 'priority-high': r.priority === 'high' }"
        >
          <td class="font-weight-medium">
            {{ r.reference }}
          </td>
          <td>
            <VChip
              v-if="r.priority === 'high'"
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
          <td>{{ stamp(r.submitted_at) }}</td>
          <td>
            <div>{{ r.requesting_personnel?.name ?? '-' }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ r.section_name ?? r.division_name ?? '' }}
            </div>
          </td>
          <td>{{ r.equipment || '-' }}</td>
          <td
            class="text-truncate"
            style="max-inline-size: 280px;"
          >
            <VChip
              v-if="r.attachments?.length"
              size="x-small"
              prepend-icon="mdi-camera-outline"
              class="me-1"
            >
              {{ r.attachments.length }}
            </VChip>
            {{ r.complaint }}
          </td>
          <td>
            <VChip
              size="small"
              color="warning"
            >
              Pending
            </VChip>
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
                  <VDivider class="my-1" />
                  <VListItem
                    prepend-icon="mdi-laptop"
                    title="Accept as TA"
                    :to="acceptRoute(r, 'TA')"
                  />
                  <VListItem
                    prepend-icon="mdi-wrench-outline"
                    title="Accept as Corrective"
                    :to="acceptRoute(r, 'CM')"
                  />
                </VList>
              </VMenu>
            </VBtn>
          </td>
        </tr>
      </tbody>
    </VTable>
  </VCard>

  <VDialog
    :model-value="!!viewing"
    max-width="640"
    @update:model-value="viewing = null"
  >
    <VCard v-if="viewing">
      <VCardTitle class="d-flex align-center flex-wrap gap-2 pa-5 pb-2">
        <span class="text-h5 font-weight-bold me-2">{{ viewing.reference }}</span>
        <VChip
          v-if="viewing.priority === 'high'"
          size="small"
          color="error"
          prepend-icon="mdi-flag"
          label
        >
          High priority
        </VChip>
        <VChip
          size="small"
          color="warning"
        >
          Pending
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
        <VRow dense>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Requested by
            </div>
            <div>{{ viewing.requesting_personnel?.name ?? '-' }}</div>
          </VCol>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Submitted
            </div>
            <div>{{ stamp(viewing.submitted_at) }}</div>
          </VCol>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Unit / Section
            </div>
            <div>{{ viewing.section_name ?? '-' }}</div>
          </VCol>
          <VCol
            cols="12"
            sm="6"
          >
            <div class="text-caption text-medium-emphasis">
              Division / Office
            </div>
            <div>{{ viewing.division_name ?? '-' }}</div>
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
              Photos from the employee
            </div>
            <AttachmentGallery :attachments="viewing.attachments" />
          </VCol>
        </VRow>
      </VCardText>
      <VCardActions class="pa-5 pt-0 gap-2">
        <VBtn
          variant="tonal"
          color="primary"
          prepend-icon="mdi-laptop"
          :to="acceptRoute(viewing, 'TA')"
        >
          Accept as TA
        </VBtn>
        <VBtn
          variant="tonal"
          color="warning"
          prepend-icon="mdi-wrench-outline"
          :to="acceptRoute(viewing, 'CM')"
        >
          Accept as Corrective
        </VBtn>
        <VSpacer />
        <VBtn
          variant="text"
          @click="viewing = null"
        >
          Close
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<style lang="scss" scoped>
.incoming {
  border-inline-start: 4px solid rgb(var(--v-theme-warning));
}

.priority-high > td {
  background: rgba(var(--v-theme-error), 0.05);
}

.priority-high > td:first-child {
  box-shadow: inset 4px 0 0 rgb(var(--v-theme-error));
}
</style>
