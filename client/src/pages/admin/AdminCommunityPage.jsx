import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { AdminPageHeader } from '@/components/admin/ui/AdminPageHeader'
import { DataTable } from '@/components/admin/ui/DataTable'
import { StatusBadge } from '@/components/admin/ui/StatusBadge'
import { showError, showSuccess } from '@/lib/toast'
import {
  deleteCommunityModerationPost,
  fetchCommunityModerationPosts,
  updateCommunityModerationStatus,
} from '@/services/communityApi'

export function AdminCommunityPage() {
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadPosts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setPosts(await fetchCommunityModerationPosts())
    } catch (requestError) {
      setError(requestError.message || 'Could not load posts for moderation.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadPosts()
    })
    return () => {
      active = false
    }
  }, [loadPosts])

  async function updateStatus(id, status) {
    try {
      const updated = await updateCommunityModerationStatus(id, status)
      setPosts((current) =>
        current.map((post) => (post.id === updated.id ? updated : post)),
      )
      showSuccess(`Post ${status}.`)
    } catch (requestError) {
      showError(requestError.message || 'Could not update post status.')
    }
  }

  async function removePost(post) {
    if (!window.confirm('Permanently remove this post?')) return
    try {
      await deleteCommunityModerationPost(post.id)
      setPosts((current) => current.filter((item) => item.id !== post.id))
      showSuccess('Post removed.')
    } catch (requestError) {
      showError(requestError.message || 'Could not remove post.')
    }
  }

  const columns = [
    { key: 'author', header: 'Author', render: (r) => r.author },
    {
      key: 'content',
      header: 'Content',
      render: (r) => (
        <div className="max-w-xs space-y-2">
          <span className="line-clamp-2">{r.content || '(image post)'}</span>
          {r.image ? (
            <img src={r.image} alt="" className="max-h-20 rounded object-cover" />
          ) : null}
        </div>
      ),
    },
    { key: 'flags', header: 'Flags', render: (r) => r.flags },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    { key: 'date', header: 'Date', render: (r) => r.date },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex gap-2">
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => updateStatus(r.id, 'approved')}
          >
            Approve
          </button>
          <button
            type="button"
            className="text-xs font-medium text-red-600 hover:underline"
            onClick={() => updateStatus(r.id, 'hidden')}
          >
            Hide
          </button>
          <button
            type="button"
            className="text-xs font-medium text-red-700 hover:underline"
            onClick={() => removePost(r)}
          >
            Remove
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Community"
        subtitle="Moderate posts and challenges"
      />
      {loading ? (
        <p className="py-8 text-sm text-gray-500" role="status">Loading posts…</p>
      ) : error ? (
        <div className="space-y-3">
          <p className="text-sm text-red-600" role="alert">{error}</p>
          <Button type="button" variant="outline" onClick={loadPosts}>Try again</Button>
        </div>
      ) : posts.length ? (
        <DataTable columns={columns} rows={posts} />
      ) : (
        <p className="py-8 text-sm text-gray-500">No posts to moderate.</p>
      )}
    </div>
  )
}
