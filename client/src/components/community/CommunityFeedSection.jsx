import { useCallback, useEffect, useMemo, useState } from 'react'
import { ImagePlus, Send, Users, X } from 'lucide-react'
import { PostCard } from '@/components/community/PostCard'
import { Button } from '@/components/ui/Button'
import { InteractiveCard } from '@/components/ui/InteractiveCard'
import { useAuth } from '@/contexts/AuthContext'
import {
  createCommunityPost,
  fetchCommunityPosts,
} from '@/services/communityApi'
import { showError, showSuccess } from '@/lib/toast'

export function CommunityFeedSection() {
  const { user } = useAuth()
  const [posts, setPosts] = useState([])
  const [content, setContent] = useState('')
  const [image, setImage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const loadPosts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setPosts(await fetchCommunityPosts())
    } catch (requestError) {
      setError(requestError.message || 'Could not load community posts.')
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

  async function handleSubmit(event) {
    event.preventDefault()
    if (!content.trim() && !image) {
      showError('Add text or choose an image before posting.')
      return
    }

    setSubmitting(true)
    try {
      const post = await createCommunityPost({ content, image })
      setPosts((current) => [post, ...current])
      setContent('')
      setImage(null)
      showSuccess('Added')
    } catch (requestError) {
      showError(requestError.message || 'Could not create the post.')
    } finally {
      setSubmitting(false)
    }
  }

  function updatePost(updatedPost) {
    setPosts((current) =>
      current.map((post) => (post.id === updatedPost.id ? updatedPost : post)),
    )
  }

  function removePost(postId) {
    setPosts((current) => current.filter((post) => post.id !== postId))
  }

  const previewUrl = useMemo(
    () => (image ? URL.createObjectURL(image) : null),
    [image],
  )
  const composerLabel = image ? 'Add Caption' : 'Add a Post'

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  return (
    <section aria-labelledby="community-feed-heading">
      <InteractiveCard panel hover="none" className="bg-white">
        <header className="flex items-center gap-3 border-b border-gray-100 px-6 py-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white">
            <Users className="size-5" strokeWidth={2} aria-hidden="true" />
          </span>
          <h2 id="community-feed-heading" className="text-lg font-bold text-gray-900">
            Community Feed
          </h2>
        </header>

        <form className="space-y-3 border-b border-gray-100 p-6" onSubmit={handleSubmit}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-600 hover:text-primary">
              <ImagePlus className="size-4" aria-hidden="true" />
              {image ? 'Replace Picture' : 'Add Picture'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => {
                  setImage(event.target.files?.[0] ?? null)
                  event.target.value = ''
                }}
              />
            </label>
            {image ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setImage(null)}
              >
                Remove Picture
              </Button>
            ) : null}
          </div>
          {previewUrl ? (
            <div className="w-fit max-w-full rounded-xl border border-gray-100 bg-gray-50 p-3">
              <img
                src={previewUrl}
                alt="Selected post preview"
                className="max-h-64 max-w-full rounded-xl object-contain"
              />
              <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">
                {content.trim() || 'Your caption preview will appear here.'}
              </p>
            </div>
          ) : null}
          <label
            className="block text-sm font-medium text-gray-700"
            htmlFor="community-post-content"
          >
            {composerLabel}
          </label>
          <textarea
            id="community-post-content"
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={3}
            maxLength={5000}
            placeholder={
              image
                ? 'Write a caption...'
                : 'Share advice, a suggestion, or a message...'
            }
            className="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-800 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={submitting || (!content.trim() && !image)}
              className="gap-2"
            >
              <Send className="size-4" aria-hidden="true" />
              {submitting ? 'Posting…' : 'Post'}
            </Button>
          </div>
        </form>

        <div className="space-y-4 p-6">
          {loading ? (
            <p className="py-8 text-center text-sm text-gray-500" role="status">
              Loading community posts…
            </p>
          ) : error ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm text-red-600" role="alert">{error}</p>
              <Button type="button" variant="outline" onClick={loadPosts}>
                Try again
              </Button>
            </div>
          ) : posts.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">
              No community posts yet. Share the first update.
            </p>
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUser={user}
                onUpdated={updatePost}
                onDeleted={removePost}
              />
            ))
          )}
        </div>
      </InteractiveCard>
    </section>
  )
}
