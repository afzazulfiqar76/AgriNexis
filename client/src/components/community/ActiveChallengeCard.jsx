import { useCallback, useEffect, useState } from 'react'
import { TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PROGRESS_FILL, PROGRESS_TRACK, TRANSITION_UI } from '@/constants/uiClasses'
import {
  fetchActiveCommunityChallenge,
  submitCommunityContribution,
} from '@/services/communityApi'
import { showError, showSuccess } from '@/lib/toast'
import { cn } from '@/utils/cn'

export function ActiveChallengeCard({ onContributionSaved }) {
  const [challenge, setChallenge] = useState(null)
  const [liters, setLiters] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const loadChallenge = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchActiveCommunityChallenge()
      setChallenge(data)
      setLiters(data.myContribution ? String(data.myContribution) : '')
    } catch (requestError) {
      setError(requestError.message || 'Could not load the active challenge.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadChallenge()
    })
    return () => {
      active = false
    }
  }, [loadChallenge])

  async function handleSubmit(event) {
    event.preventDefault()
    const value = Number(liters)
    if (!Number.isInteger(value) || value <= 0) {
      showError('Enter a positive number of liters.')
      return
    }
    if (
      !window.confirm(
        `Are you sure you want to update your water contribution to ${value} liters?`,
      )
    ) {
      return
    }

    setSubmitting(true)
    try {
      await submitCommunityContribution(value)
      await loadChallenge()
      onContributionSaved?.()
      showSuccess('Your water contribution has been updated successfully!')
    } catch (requestError) {
      showError(requestError.message || 'Could not save your contribution.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <article
      className={cn(
        'rounded-2xl bg-primary p-6 text-white shadow-[0_4px_24px_rgba(0,0,0,0.08),0_1px_4px_rgba(0,0,0,0.04)]',
        TRANSITION_UI,
        'motion-safe:hover:shadow-lg motion-safe:hover:shadow-primary/25 motion-safe:hover:brightness-[1.02]',
      )}
    >
      <header className="flex items-center gap-2">
        <TrendingUp className="size-5" strokeWidth={2} aria-hidden="true" />
        <h2 className="text-sm font-semibold">Active Challenge</h2>
      </header>

      {loading ? (
        <p className="mt-4 text-sm text-white/90" role="status">Loading challenge…</p>
      ) : error ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-white" role="alert">{error}</p>
          <Button type="button" variant="outline" onClick={loadChallenge}>
            Try again
          </Button>
        </div>
      ) : challenge ? (
        <>
          <h3 className="mt-3 text-lg font-bold">{challenge.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-white/90">
            {challenge.description}
          </p>

          <div
            className={cn(PROGRESS_TRACK, 'mt-5 h-2.5 bg-white/25')}
            role="progressbar"
            aria-valuenow={challenge.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Challenge progress"
          >
            <div
              className={cn(PROGRESS_FILL, 'bg-gray-900')}
              style={{ width: `${challenge.progress}%` }}
            />
          </div>

          <p className="mt-2 text-sm font-medium text-white/90">
            {challenge.savedLiters}L / {challenge.targetLiters}L saved
            {' '}({challenge.progress}% · {challenge.participants} participants)
          </p>

          <form className="mt-5 space-y-2" onSubmit={handleSubmit}>
            <label htmlFor="community-liters" className="block text-sm font-medium">
              Your total liters saved
            </label>
            <input
              id="community-liters"
              type="number"
              min="1"
              step="1"
              value={liters}
              onChange={(event) => setLiters(event.target.value)}
              className="h-11 w-full rounded-lg border border-white/30 bg-white/10 px-3 text-white outline-none placeholder:text-white/70 focus:ring-2 focus:ring-white/60"
              placeholder="Enter liters"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={submitting || !liters}
              className="h-11 w-full text-sm"
            >
              {submitting
                ? 'Saving…'
                : challenge.myContribution
                  ? 'Update contribution'
                  : 'Join challenge'}
            </Button>
          </form>
        </>
      ) : null}
    </article>
  )
}
