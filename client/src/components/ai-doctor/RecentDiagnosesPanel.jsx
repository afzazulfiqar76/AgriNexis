import { useCallback, useEffect, useState } from 'react'
import { DiagnosisCard } from '@/components/ai-doctor/DiagnosisCard'
import { InteractiveCard } from '@/components/ui/InteractiveCard'
import { fetchPredictionHistory } from '@/services/aiDoctorApi'

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function RecentDiagnosesPanel({ refreshKey = 0 }) {
  const [diagnoses, setDiagnoses] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const loadHistory = useCallback(async () => {
    setIsLoading(true)
    setErrorMessage('')
    try {
      setDiagnoses(await fetchPredictionHistory())
    } catch (error) {
      setErrorMessage(error.message || 'Unable to load diagnosis history.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let isCurrent = true

    fetchPredictionHistory()
      .then((history) => {
        if (isCurrent) {
          setDiagnoses(history)
          setErrorMessage('')
        }
      })
      .catch((error) => {
        if (isCurrent) {
          setErrorMessage(error.message || 'Unable to load diagnosis history.')
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [refreshKey])

  return (
    <InteractiveCard
      as="section"
      panel
      hover="none"
      className="rounded-xl border-gray-100/60 bg-gray-50/40 p-5 shadow-none"
      aria-labelledby="recent-diagnoses-heading"
    >
      <header className="mb-5 flex items-center justify-between gap-3">
        <h2 id="recent-diagnoses-heading" className="text-lg font-bold text-gray-900">
          Recent Diagnoses
        </h2>
        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
          {diagnoses.length} Total
        </span>
      </header>

      <div className="space-y-4">
        {isLoading ? (
          <p className="py-6 text-center text-sm text-gray-500">Loading diagnosis history...</p>
        ) : errorMessage ? (
          <div className="rounded-lg bg-amber-50 px-3 py-3 text-sm text-amber-800" role="alert">
            <p>{errorMessage}</p>
            <button
              type="button"
              onClick={loadHistory}
              className="mt-2 font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        ) : diagnoses.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">
            No diagnoses yet. Upload a plant image to get started.
          </p>
        ) : (
          diagnoses.map((diagnosis) => (
            <DiagnosisCard
              key={diagnosis.id}
              id={diagnosis.id}
              plantName={diagnosis.selected_plant_name}
              condition={diagnosis.predicted_disease}
              status={diagnosis.status}
              confidence={diagnosis.confidence_score}
              date={formatDate(diagnosis.created_at)}
            />
          ))
        )}
      </div>
    </InteractiveCard>
  )
}
