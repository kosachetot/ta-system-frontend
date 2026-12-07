<script setup lang="ts">
import axios from '@axios'

// Thumbnails of the photos attached to an employee's request; click one to see it full size.
// Photos are not public, so each one is downloaded with the login token and shown from memory.

const props = defineProps<{ attachments: { id: number; name: string; size: number }[] }>()

const API_URL = 'http://127.0.0.1:8001/api'

const urls = ref<Record<number, string>>({})
const failed = ref<Record<number, boolean>>({})
const opened = ref<{ id: number; name: string } | null>(null)

async function load() {
  for (const a of props.attachments) {
    if (urls.value[a.id] || failed.value[a.id])
      continue

    try {
      const { data } = await axios.get(`${API_URL}/attachments/${a.id}`, { responseType: 'blob' })
      urls.value = { ...urls.value, [a.id]: URL.createObjectURL(data) }
    }
    catch {
      failed.value = { ...failed.value, [a.id]: true }
    }
  }
}

watch(() => props.attachments.map(a => a.id).join(','), load, { immediate: true })

onBeforeUnmount(() => Object.values(urls.value).forEach(u => URL.revokeObjectURL(u)))
</script>

<template>
  <div class="d-flex flex-wrap gap-3">
    <div
      v-for="a in attachments"
      :key="a.id"
      class="thumb"
      :title="a.name"
      @click="urls[a.id] && (opened = a)"
    >
      <img
        v-if="urls[a.id]"
        :src="urls[a.id]"
        :alt="a.name"
      >
      <div
        v-else
        class="d-flex flex-column align-center justify-center h-100 text-caption text-medium-emphasis"
      >
        <VIcon
          :icon="failed[a.id] ? 'mdi-image-broken-variant' : 'mdi-image-outline'"
          class="mb-1"
        />
        {{ failed[a.id] ? 'Cannot load' : 'Loading...' }}
      </div>
    </div>
  </div>

  <VDialog
    :model-value="!!opened"
    max-width="1100"
    @update:model-value="opened = null"
  >
    <VCard v-if="opened">
      <VCardTitle class="d-flex align-center pa-4">
        <span class="text-body-1 text-truncate">{{ opened.name }}</span>
        <VSpacer />
        <VBtn
          icon="mdi-open-in-new"
          variant="text"
          size="small"
          :href="urls[opened.id]"
          target="_blank"
        />
        <VBtn
          icon="mdi-close"
          variant="text"
          size="small"
          @click="opened = null"
        />
      </VCardTitle>
      <img
        :src="urls[opened.id]"
        :alt="opened.name"
        class="full"
      >
    </VCard>
  </VDialog>
</template>

<style lang="scss" scoped>
.thumb {
  overflow: hidden;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
  block-size: 96px;
  cursor: zoom-in;
  inline-size: 128px;

  img {
    block-size: 100%;
    inline-size: 100%;
    object-fit: cover;
  }
}

.full {
  display: block;
  max-block-size: 80vh;
  margin-inline: auto;
  max-inline-size: 100%;
  object-fit: contain;
}
</style>
