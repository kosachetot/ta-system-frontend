<script lang="ts" setup>
import avatar from '@images/avatars/default-user.png'
import axios from 'axios'
import { useRouter } from 'vue-router'
import { canViewAsEmployee, isViewingAsEmployee, setViewAsEmployee } from '@/utils/auth'
import { closeEcho } from '@/utils/echo'

interface StoredUser {
  id: number
  emp_id: number
  username: string
  email?: string | null
  level: string
  full_name?: string
  position?: string | null
  photo_url?: string | null
}

const API_URL = 'http://127.0.0.1:8001/api'

const router = useRouter()
const user = ref<StoredUser | null>(null)
const photoFailed = ref(false)

const photoSrc = computed(() =>
  !photoFailed.value && user.value?.photo_url ? user.value.photo_url : avatar,
)

onMounted(() => {
  const stored = localStorage.getItem('user')

  user.value = stored ? JSON.parse(stored) : null
})

async function logout() {
  try {
    // Burahin ang token sa server (ta_db)
    await axios.post(`${API_URL}/logout`)
  }
  catch {
    // Kahit mag-error ang server, ituloy ang logout sa frontend
  }
  finally {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('viewAs')
    delete axios.defaults.headers.common.Authorization
    closeEcho() // drop the live connection of this account

    await router.push({ name: 'login' })
  }
}
</script>

<template>
  <VAvatar class="cursor-pointer">
    <VImg
      :src="photoSrc"
      @error="photoFailed = true"
    />

    <VMenu activator="parent">
      <VList>
        <VListItem v-if="user">
          <VListItemTitle>{{ user.full_name || user.username }}</VListItemTitle>
          <VListItemSubtitle>{{ user.position || user.level }}</VListItemSubtitle>

          <template #append>
            <VAvatar size="40">
              <VImg
                :src="photoSrc"
                @error="photoFailed = true"
              />
            </VAvatar>
          </template>
        </VListItem>
        <VDivider class="mt-2" />

        <!-- Testing only (local development): try the employee side with this ICT account -->
        <VListItem
          v-if="canViewAsEmployee()"
          :prepend-icon="isViewingAsEmployee() ? 'mdi-account-tie' : 'mdi-account-switch-outline'"
          @click="setViewAsEmployee(!isViewingAsEmployee())"
        >
          <VListItemTitle>{{ isViewingAsEmployee() ? 'Back to ICT view' : 'View as employee' }}</VListItemTitle>
          <VListItemSubtitle>Testing only</VListItemSubtitle>
        </VListItem>

        <VDivider />
        <VListItem
          append-icon="mdi-logout"
          @click="logout"
        >
          <VListItemTitle>Logout</VListItemTitle>
        </VListItem>
      </VList>
    </VMenu>
  </VAvatar>
</template>
