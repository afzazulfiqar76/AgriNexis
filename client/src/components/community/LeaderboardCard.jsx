import { useCallback, useEffect, useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { LeaderboardItem } from '@/components/community/LeaderboardItem'
import { Button } from '@/components/ui/Button'
import { InteractiveCard } from '@/components/ui/InteractiveCard'
import { useAuth } from '@/contexts/AuthContext'
import { fetchCommunityLeaderboard } from '@/services/communityApi'

export function LeaderboardCard({ refreshKey = 0 }) {
  const { user } = useAuth()
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadLeaderboard = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setEntries(await fetchCommunityLeaderboard())
    } catch (requestError) {
      setError(requestError.message || 'Could not load the leaderboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadLeaderboard()
    })
    return () => {
      active = false
    }
  }, [loadLeaderboard, refreshKey])

  return (
    <InteractiveCard hover="none" className="bg-white p-6">
      <header className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600">
          <BarChart3 className="size-5" strokeWidth={2} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-bold text-gray-900">Leaderboard</h2>
          <p className="text-xs text-gray-500">Top eco-friendly farmers</p>
        </div>
      </header>

      <div className="mt-4 space-y-2">
        {loading ? (
          <p className="py-4 text-sm text-gray-500" role="status">
            Loading leaderboard…
          </p>
        ) : error ? (
          <div className="space-y-2">
            <p className="text-sm text-red-600" role="alert">{error}</p>
            <Button type="button" variant="outline" onClick={loadLeaderboard}>
              Try again
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">
            No contributions yet. Join the challenge to appear here.
          </p>
        ) : entries.map((entry) => (
          <LeaderboardItem
            key={entry.id}
            rank={entry.rank}
            name={entry.isCurrentUser ? `You (${user?.name ?? entry.name})` : entry.name}
            score={entry.liters}
            badgeClassName={
              entry.rank === 1
                ? 'bg-orange-100 text-orange-600'
                : entry.rank === 2
                  ? 'bg-sky-100 text-sky-600'
                  : 'bg-primary/10 text-primary'
            }
            isCurrentUser={entry.isCurrentUser}
          />
        ))}
      </div>
    </InteractiveCard>
  )
}
