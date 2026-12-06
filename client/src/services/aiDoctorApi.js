import { tokenStorage } from '@/lib/apiClient'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/$/, '')
const AI_DOCTOR_BASE = '/api/ai-doctor'

async function request(path, { method = 'GET', body } = {}) {
  const accessToken = tokenStorage.getAccessToken()
  const headers = { Accept: 'application/json' }

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  const response = await fetch(`${API_BASE_URL}${AI_DOCTOR_BASE}${path}`, {
    method,
    headers,
    body,
  })

  let data
  try {
    data = await response.json()
  } catch {
    data = {}
  }

  if (!response.ok) {
    const error = new Error(
      data.detail || data.message || `AI Doctor request failed (${response.status}).`,
    )
    error.status = response.status
    error.data = data
    error.errorCode = data.error_code
    throw error
  }

  return data
}

export function predictPlantDisease(imageFile, plantName) {
  const formData = new FormData()
  formData.append('image', imageFile)
  formData.append('selected_plant_name', plantName)

  return request('/predict/', { method: 'POST', body: formData })
}

export async function fetchPredictionHistory() {
  const data = await request('/history/')
  return Array.isArray(data) ? data : data.results ?? []
}

export function fetchPredictionDetail(id) {
  return request(`/history/${encodeURIComponent(id)}/`)
}

export async function fetchDiseases() {
  const data = await request('/diseases/')
  return Array.isArray(data) ? data : data.results ?? []
}
