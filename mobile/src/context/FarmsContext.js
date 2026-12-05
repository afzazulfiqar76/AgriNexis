import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  createFarm,
  deleteFarm,
  fetchFarmSummary,
  fetchFarms,
  updateFarm,
} from '../api/farmsApi'
import { FarmFormModal } from '../components/FarmFormModal'
import { showSuccess } from '../lib/toast'
import { getErrorMessage } from '../utils/errors'
import { useAuth } from './AuthContext'

/**
 * User ke farms ek jagah rakhta hai, taake welcome banner ("Add New Farm"),
 * stat cards aur "My Urban Farms" list sab ek hi data aur ek hi form use karein.
 */
const FarmsContext = createContext(null)

export function FarmsProvider({ children }) {
  const { isAuthenticated } = useAuth()

  const [farms, setFarms] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Add / edit form: farm = null ka matlab "naya farm add karo"
  const [modal, setModal] = useState({ open: false, farm: null })

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    setError('')
    try {
      const [farmList, totals] = await Promise.all([fetchFarms(), fetchFarmSummary()])
      setFarms(farmList)
      setSummary(totals)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated) load()
  }, [isAuthenticated, load])

  const openAdd = useCallback(() => setModal({ open: true, farm: null }), [])
  const openEdit = useCallback((farm) => setModal({ open: true, farm }), [])
  const closeModal = useCallback(() => setModal({ open: false, farm: null }), [])

  async function handleSave(values) {
    if (modal.farm) {
      await updateFarm(modal.farm.id, values)
      showSuccess('Farm updated')
    } else {
      await createFarm(values)
      showSuccess('Farm added')
    }
    closeModal()
    load(false)
  }

  async function handleDelete() {
    await deleteFarm(modal.farm.id)
    showSuccess('Farm deleted')
    closeModal()
    load(false)
  }

  const value = useMemo(
    () => ({ farms, summary, loading, error, reload: load, openAdd, openEdit }),
    [farms, summary, loading, error, load, openAdd, openEdit],
  )

  return (
    <FarmsContext.Provider value={value}>
      {children}
      {modal.open ? (
        <FarmFormModal
          farm={modal.farm}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={closeModal}
        />
      ) : null}
    </FarmsContext.Provider>
  )
}

export function useFarms() {
  const ctx = useContext(FarmsContext)
  if (!ctx) throw new Error('useFarms must be used within FarmsProvider')
  return ctx
}