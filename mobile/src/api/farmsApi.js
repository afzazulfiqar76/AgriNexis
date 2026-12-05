import { api } from './client'

export const FARM_TYPE_OPTIONS = [
  { value: 'ROOFTOP', label: 'Rooftop' },
  { value: 'BALCONY', label: 'Balcony' },
  { value: 'INDOOR', label: 'Indoor' },
  { value: 'COMMUNITY', label: 'Community' },
]

// Farm card ki upar wali line ka rang, farm type ke hisaab se
const ACCENT_BY_TYPE = {
  ROOFTOP: '#00a36c',
  BALCONY: '#3b82f6',
  INDOOR: '#7c3aed',
  COMMUNITY: '#f97316',
}

/** API (snake_case) -> jo shape FarmCard use karta hai (camelCase) */
export function mapApiFarm(farm) {
  return {
    id: farm.id,
    name: farm.name,
    type: farm.farm_type_display,
    farmType: farm.farm_type,
    location: farm.location,
    plantCount: farm.plant_count,
    healthScore: farm.health_score,
    status: farm.status,
    accentColor: ACCENT_BY_TYPE[farm.farm_type] ?? '#00a36c',
  }
}

/** Form ki values -> API body */
function toApiBody(values) {
  return {
    name: values.name,
    farm_type: values.farmType,
    location: values.location,
    plant_count: Number(values.plantCount) || 0,
    health_score: Number(values.healthScore) || 0,
  }
}

export async function fetchFarms() {
  const { data } = await api.get('/api/farms/')
  return data.map(mapApiFarm)
}

export async function createFarm(values) {
  const { data } = await api.post('/api/farms/', toApiBody(values))
  return mapApiFarm(data)
}

export async function updateFarm(id, values) {
  const { data } = await api.patch(`/api/farms/${id}/`, toApiBody(values))
  return mapApiFarm(data)
}

export async function deleteFarm(id) {
  await api.delete(`/api/farms/${id}/`)
}

export async function fetchFarmSummary() {
  const { data } = await api.get('/api/farms/summary/')
  return data
}

/** "View Analytics" screen ki poori report */
export async function fetchFarmAnalytics() {
  const { data } = await api.get('/api/farms/analytics/')
  return data
}