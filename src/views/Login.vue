<script setup lang="ts">
import bagongPilipinasLogo from '@images/logos/bagong-pilipinas.png'
import { homeRouteName } from '@/utils/auth'
import dohLogo from '@images/logos/doh-logo.png'
import doh12Logo from '@images/logos/doh12-logo.png'
import axios from 'axios'
import { useRouter } from 'vue-router'
import { VForm } from 'vuetify/components/VForm'

const API_URL = 'http://127.0.0.1:8001/api'

// Edit these texts anytime
const SYSTEM_NAME = 'ICT Service Request System'
const AGENCY_NAME = 'DEPARTMENT OF HEALTH'
const OFFICE_NAME = 'CENTER FOR HEALTH DEVELOPMENT SOCCSKSARGEN REGION'

type LoginResponse = {
  token: string
  user: {
    id: number
    emp_id: number
    username: string
    email: string | null
    level: string
  }
}

const router = useRouter()

const loginForm = ref<VForm>()
const showPassword = ref(false)
const isLoading = ref(false)
const errorMessage = ref('')

const loginData = ref({
  username: '',
  password: '',
})

async function handleLogin() {
  errorMessage.value = ''

  const result = await loginForm.value?.validate()
  if (!result?.valid)
    return

  isLoading.value = true

  try {
    const { data } = await axios.post<LoginResponse>(
      `${API_URL}/login`,
      loginData.value,
      { headers: { Accept: 'application/json' } },
    )

    // Sanctum token: needed for every protected API call (Authorization: Bearer ...)
    localStorage.setItem('token', data.token)
    localStorage.setItem('user', JSON.stringify(data.user))
    axios.defaults.headers.common.Authorization = `Bearer ${data.token}`

    // ICT staff start at the dashboard, other employees at their own requests
    await router.push({ name: homeRouteName() })
  }
  catch (error) {
    if (axios.isAxiosError(error) && error.response)
      errorMessage.value = error.response.data?.message || 'Login failed. Please try again.'
    else
      errorMessage.value = 'Cannot reach the server. Please try again later.'
  }
  finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="auth-wrapper login-page">
    <!-- Portrait card on a plain light background -->
    <VCard
      class="login-card"
      max-width="420"
      width="100%"
      elevation="0"
    >
      <!-- Header band -->
      <div class="card-header d-flex flex-column align-center text-center">
        <div class="d-flex align-center justify-center gap-3 mb-5">
          <div class="logo-circle">
            <img
              :src="dohLogo"
              alt="DOH logo"
            >
          </div>
          <div class="logo-circle">
            <img
              :src="doh12Logo"
              alt="DOH XII logo"
            >
          </div>
          <img
            class="logo-flat"
            :src="bagongPilipinasLogo"
            alt="Bagong Pilipinas logo"
          >
        </div>

        <h6 class="text-subtitle-1 font-weight-bold text-white mb-0">
          {{ AGENCY_NAME }}
        </h6>
        <p class="text-caption text-white header-office mb-0">
          {{ OFFICE_NAME }}
        </p>

        <div class="header-glow" />
      </div>

      <!-- Form -->
      <div class="pa-6 pa-sm-8">
        <div class="text-center mb-6">
          <div class="icon-badge mx-auto mb-3">
            <VIcon
              icon="mdi-monitor-dashboard"
              size="30"
              color="white"
            />
          </div>
          <h5 class="text-h5 font-weight-bold welcome-title mb-1">
            {{ SYSTEM_NAME }}
          </h5>
          <p class="text-body-2 text-medium-emphasis mb-0">
            Sign in to continue
          </p>
        </div>

        <VAlert
          v-if="errorMessage"
          color="error"
          variant="tonal"
          icon="mdi-alert-circle-outline"
          class="mb-6"
        >
          {{ errorMessage }}
        </VAlert>

        <VForm
          ref="loginForm"
          @submit.prevent="handleLogin"
        >
          <VTextField
            v-model="loginData.username"
            label="Username"
            color="#0891b2"
            prepend-inner-icon="mdi-account-outline"
            :rules="[v => !!v || 'Username is required']"
            class="mb-4"
          />

          <VTextField
            v-model="loginData.password"
            :type="showPassword ? 'text' : 'password'"
            label="Password"
            color="#0891b2"
            prepend-inner-icon="mdi-lock-outline"
            :rules="[v => !!v || 'Password is required']"
            :append-inner-icon="showPassword ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
            class="mb-6"
            @click:append-inner="showPassword = !showPassword"
          />

          <VBtn
            block
            size="large"
            type="submit"
            class="login-btn"
            :loading="isLoading"
          >
            Login
          </VBtn>
        </VForm>

        <p class="text-caption text-medium-emphasis text-center mt-6 mb-0">
          &copy; 2026 {{ AGENCY_NAME }} - ICT
        </p>
      </div>
    </VCard>
  </div>
</template>

<style lang="scss">
@use "@styles/pages/auth";
</style>

<style lang="scss" scoped>
$navy-900: #06142b;
$navy-700: #0b2a55;
$cyan-600: #0891b2;

// Plain light gray page so the white card and the navy header stand out
.login-page {
  padding: 1rem;
  background: #f3f5f8;
}

.login-card {
  overflow: hidden;
  border: 1px solid #e3e8ef;
  border-radius: 16px;
  box-shadow:
    0 1px 3px rgba(15, 23, 42, 6%),
    0 12px 32px rgba(15, 23, 42, 8%);
}

.card-header {
  position: relative;
  overflow: hidden;
  background: linear-gradient(135deg, $navy-900, $navy-700);
  padding-block: 1.75rem 1.5rem;
  padding-inline: 1.5rem;
}

.header-office {
  opacity: 0.85;
}

// Thin accent line under the header
.header-glow {
  position: absolute;
  background: $cyan-600;
  block-size: 3px;
  inset-block-end: 0;
  inset-inline: 0;
}

.logo-circle {
  display: flex;
  align-items: center;
  justify-content: center;
  block-size: 72px;
  inline-size: 72px;

  img {
    border-radius: 50%;
    max-block-size: 100%;
    max-inline-size: 100%;
    object-fit: contain;
  }
}

.logo-flat {
  display: block;
  block-size: 80px;
  inline-size: auto;
  object-fit: contain;
}

.icon-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16px;
  background: linear-gradient(135deg, $navy-700, $cyan-600);
  block-size: 56px;
  box-shadow: 0 6px 16px rgba(8, 145, 178, 35%);
  inline-size: 56px;
}

.welcome-title {
  color: $navy-700;
  line-height: 1.3;
}

.login-btn {
  background: linear-gradient(90deg, $navy-700, $cyan-600);
  color: #fff;
  font-weight: 600;
  letter-spacing: 0.5px;
}
</style>
