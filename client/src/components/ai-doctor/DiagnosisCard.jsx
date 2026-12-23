import { useState } from 'react'
import { Calendar, ChevronRight, Leaf } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { InteractiveCard } from '@/components/ui/InteractiveCard'
import { fetchPredictionDetail } from '@/services/aiDoctorApi'
import { cn } from '@/utils/cn'

const STATUS_VARIANTS = {
  PENDING: {
    label: 'Pending',
    className: 'bg-orange-100 text-orange-600',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-green-100 text-green-600',
  },
  FAILED: {
    label: 'Failed',
    className: 'bg-amber-100 text-amber-600',
  },
}

function formatConfidence(value) {
  const confidence = Number(value)
  return Number.isFinite(confidence) ? `${confidence.toFixed(2)}%` : 'Unavailable'
}

export function DiagnosisCard({ id, plantName, condition, status, confidence, date }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [detail, setDetail] = useState(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState('')
  const statusStyle = STATUS_VARIANTS[status] ?? {
    label: status || 'Unknown',
    className: 'bg-gray-100 text-gray-600',
  }

  async function toggleDetails() {
    if (isExpanded) {
      setIsExpanded(false)
      return
    }
    setIsExpanded(true)
    if (detail || isLoadingDetail) return

    setIsLoadingDetail(true)
    setDetailError('')
    try {
      setDetail(await fetchPredictionDetail(id))
    } catch (error) {
      setDetailError(error.message || 'Unable to load diagnosis details.')
    } finally {
      setIsLoadingDetail(false)
    }
  }

  return (
    <InteractiveCard hover="none" className="overflow-hidden rounded-xl bg-white">
      <div className="relative flex items-start gap-3 p-4">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-lg',
            'bg-green-100 text-green-600',
          )}
        >
          <Leaf className="size-5" strokeWidth={2} aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1 pr-20">
          <h3 className="text-sm font-bold text-gray-900">{plantName}</h3>
          <p className="mt-0.5 text-sm text-gray-500">{condition}</p>
          <p className="mt-1 text-xs text-gray-500">
            Confidence: {formatConfidence(confidence)}
          </p>
        </div>

        <span
          className={cn(
            'absolute right-4 top-4 rounded-full px-2.5 py-0.5 text-xs font-semibold',
            statusStyle.className,
          )}
        >
          {statusStyle.label}
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3">
        <p className="flex items-center gap-1.5 text-xs text-gray-500">
          <Calendar className="size-3.5" strokeWidth={2} aria-hidden="true" />
          {date}
        </p>
        <Button
          type="button"
          variant="ghost-link"
          className="h-auto gap-0.5 px-0 py-0"
          onClick={toggleDetails}
          aria-expanded={isExpanded}
        >
          {isExpanded ? 'Hide Details' : 'View Details'}
          <ChevronRight
            className={cn('size-3.5 transition-transform', isExpanded && 'rotate-90')}
            strokeWidth={2}
            aria-hidden="true"
          />
        </Button>
      </div>
      {isExpanded ? (
        <div className="border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
          {isLoadingDetail ? (
            <p>Loading diagnosis details...</p>
          ) : detailError ? (
            <p role="alert" className="text-amber-800">{detailError}</p>
          ) : detail?.disease_information ? (
            <div className="space-y-2">
              <p>{detail.disease_information.description}</p>
              <p>
                <span className="font-semibold text-gray-700">Symptoms:</span>{' '}
                {detail.disease_information.symptoms}
              </p>
              <p>
                <span className="font-semibold text-gray-700">Treatment:</span>{' '}
                {detail.disease_information.treatment}
              </p>
              <p>
                <span className="font-semibold text-gray-700">Prevention:</span>{' '}
                {detail.disease_information.prevention}
              </p>
            </div>
          ) : (
            <p>No additional disease information is available for this diagnosis.</p>
          )}
        </div>
      ) : null}
    </InteractiveCard>
  )
}
