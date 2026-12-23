import { useEffect, useMemo, useState } from 'react'
import {
  Heart,
  ImagePlus,
  MessageCircle,
  Pencil,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { InteractiveCard } from '@/components/ui/InteractiveCard'
import { showError, showSuccess } from '@/lib/toast'
import {
  createCommunityComment,
  deleteCommunityComment,
  deleteCommunityPost,
  fetchCommunityComments,
  toggleCommunityLike,
  updateCommunityComment,
  updateCommunityPost,
} from '@/services/communityApi'

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

async function copyTextToClipboard(value) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value)
      return
    } catch {
      // Fall through to the legacy copy method for restricted browser contexts.
    }
  }

  const input = document.createElement('textarea')
  input.value = value
  input.setAttribute('readonly', '')
  input.style.position = 'fixed'
  input.style.opacity = '0'
  document.body.appendChild(input)
  input.select()
  let copied
  try {
    copied = document.execCommand('copy')
  } finally {
    input.remove()
  }
  if (!copied) throw new Error('Clipboard access is unavailable.')
}

export function PostCard({ post, currentUser, onUpdated, onDeleted }) {
  const liked = post.isLiked
  const likeCount = post.likeCount
  const [liking, setLiking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState(post.content)
  const [editImage, setEditImage] = useState(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [saving, setSaving] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [comments, setComments] = useState([])
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentError, setCommentError] = useState('')
  const [commentText, setCommentText] = useState('')
  const [sendingComment, setSendingComment] = useState(false)
  const [editingCommentId, setEditingCommentId] = useState(null)
  const [editingCommentText, setEditingCommentText] = useState('')
  const [savingComment, setSavingComment] = useState(false)
  const commentCount = post.commentCount
  const canEdit = String(post.authorId) === String(currentUser?.id)
  const isModerator = ['ADMIN', 'MODERATOR'].includes(currentUser?.role)
  const canComment = post.status === 'approved'

  const editPreviewUrl = useMemo(
    () => (editImage ? URL.createObjectURL(editImage) : null),
    [editImage],
  )

  useEffect(() => {
    return () => {
      if (editPreviewUrl) URL.revokeObjectURL(editPreviewUrl)
    }
  }, [editPreviewUrl])

  useEffect(() => {
    if (!commentsOpen || !canComment) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setCommentsLoading(true)
      setCommentError('')
      return fetchCommunityComments(post.id)
        .then((items) => {
          if (active) setComments(items)
        })
        .catch((error) => {
          if (active) setCommentError(error.message || 'Could not load comments.')
        })
        .finally(() => {
          if (active) setCommentsLoading(false)
        })
    })

    return () => {
      active = false
    }
  }, [canComment, commentsOpen, post.id])

  async function handleLike() {
    setLiking(true)
    try {
      const result = await toggleCommunityLike(post.id, liked)
      onUpdated({ ...post, isLiked: result.isLiked, likeCount: result.likeCount })
    } catch (error) {
      showError(error.message || 'Could not update your like.')
    } finally {
      setLiking(false)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const updated = await updateCommunityPost(post.id, {
        content: editContent,
        image: editImage,
        removeImage,
      })
      onUpdated(updated)
      setEditing(false)
      setEditImage(null)
      setRemoveImage(false)
      showSuccess('Post updated.')
    } catch (error) {
      showError(error.message || 'Could not update the post.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this post? This cannot be undone.')) return
    try {
      await deleteCommunityPost(post.id)
      onDeleted(post.id)
      showSuccess('Post deleted.')
    } catch (error) {
      showError(error.message || 'Could not delete the post.')
    }
  }

  async function handleComment(event) {
    event.preventDefault()
    const content = commentText.trim()
    if (!content) return
    setSendingComment(true)
    try {
      const created = await createCommunityComment(post.id, content)
      setComments((current) => [...current, created])
      setCommentText('')
      onUpdated({ ...post, commentCount: created.commentCount })
    } catch (error) {
      showError(error.message || 'Could not add the comment.')
    } finally {
      setSendingComment(false)
    }
  }

  async function handleCommentDelete(comment) {
    try {
      const result = await deleteCommunityComment(post.id, comment.id)
      setComments((current) => current.filter((item) => item.id !== comment.id))
      onUpdated({ ...post, commentCount: result.commentCount })
    } catch (error) {
      showError(error.message || 'Could not delete the comment.')
    }
  }

  async function handleCommentEdit(event, comment) {
    event.preventDefault()
    const content = editingCommentText.trim()
    if (!content) {
      showError('A comment cannot be empty.')
      return
    }

    setSavingComment(true)
    try {
      const updated = await updateCommunityComment(post.id, comment.id, content)
      setComments((current) =>
        current.map((item) =>
          item.id === comment.id ? { ...item, ...updated } : item,
        ),
      )
      setEditingCommentId(null)
      setEditingCommentText('')
      showSuccess('Comment updated.')
    } catch (error) {
      showError(error.message || 'Could not update the comment.')
    } finally {
      setSavingComment(false)
    }
  }

  async function handleShare() {
    const url = `${window.location.origin}${window.location.pathname}#community-post-${post.id}`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'AgriNexis Community', url })
        showSuccess('Post shared.')
        return
      } catch (error) {
        if (error.name === 'AbortError') return
      }
    }

    try {
      await copyTextToClipboard(url)
      showSuccess('Post link copied.')
    } catch (error) {
      showError(error.message || 'Could not copy the post link.')
    }
  }

  async function handleCopyLink() {
    const url = `${window.location.origin}${window.location.pathname}#community-post-${post.id}`
    try {
      await copyTextToClipboard(url)
      showSuccess('Post link copied.')
    } catch (error) {
      showError(error.message || 'Could not copy the post link.')
    }
  }

  const displayName = post.authorName || 'Community member'
  const profileImage = post.authorProfileImage

  return (
    <InteractiveCard
      id={`community-post-${post.id}`}
      hover="none"
      className="bg-white p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {profileImage ? (
            <img
              src={profileImage}
              alt=""
              className="size-10 shrink-0 rounded-full object-cover"
            />
          ) : (
            <Avatar initials={post.initials} size="md" />
          )}
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-gray-900">{displayName}</h3>
            <time
              dateTime={post.createdAt}
              className="text-xs text-gray-400"
              title={formatDate(post.createdAt)}
            >
              {formatDate(post.createdAt)}
            </time>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {post.status !== 'approved' ? (
            <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-medium capitalize text-amber-700">
              {post.status.replace('_', ' ')}
            </span>
          ) : null}
          {canEdit || isModerator ? (
            <div className="flex gap-1">
              {canEdit ? (
                <Button
                  type="button"
                  variant="icon"
                  aria-label="Edit post"
                  onClick={() => {
                    setEditContent(post.content)
                    setEditing((value) => !value)
                  }}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
              ) : null}
              <Button
                type="button"
                variant="icon"
                aria-label="Delete post"
                onClick={handleDelete}
                className="text-red-600"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {editing ? (
        <form className="mt-4 space-y-3" onSubmit={handleSave}>
          <textarea
            value={editContent}
            onChange={(event) => setEditContent(event.target.value)}
            rows={3}
            maxLength={5000}
            aria-label="Edit post text"
            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary"
          />
          {editPreviewUrl || (post.image && !removeImage) ? (
            <img
              src={editPreviewUrl || post.image}
              alt="Post image preview"
              className="max-h-64 rounded-xl object-contain"
            />
          ) : null}
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-600 hover:text-primary">
              <ImagePlus className="size-4" aria-hidden="true" />
              Replace image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => {
                  setEditImage(event.target.files?.[0] ?? null)
                  setRemoveImage(false)
                }}
              />
            </label>
            {post.image && !removeImage ? (
              <button
                type="button"
                className="text-sm text-red-600 hover:underline"
                onClick={() => {
                  setEditImage(null)
                  setRemoveImage(true)
                }}
              >
                Remove image
              </button>
            ) : null}
            {removeImage ? (
              <button
                type="button"
                className="text-sm text-gray-600 hover:underline"
                onClick={() => setRemoveImage(false)}
              >
                Keep current image
              </button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={saving} className="gap-2">
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditing(false)
                setEditContent(post.content)
                setEditImage(null)
                setRemoveImage(false)
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          {post.content ? (
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">
              {post.content}
            </p>
          ) : null}
          {post.image ? (
            <img
              src={post.image}
              alt={`Image shared by ${displayName}`}
              className="mt-4 max-h-[32rem] w-full rounded-xl object-contain"
              loading="lazy"
            />
          ) : null}
        </>
      )}

      <div className="mt-4 flex items-center gap-4 border-t border-gray-100 pt-4">
        <Button
          type="button"
          variant="ghost-accent"
          disabled={liking || !canComment}
          onClick={handleLike}
          aria-pressed={liked}
          className={`h-auto gap-1.5 px-0 py-0 ${liked ? 'text-primary' : ''}`}
        >
          <Heart
            className={`size-4 ${liked ? 'fill-current' : 'fill-none'}`}
            strokeWidth={2}
            aria-hidden="true"
          />
          <span>{liked ? 'Unlike' : 'Like'}</span>
          {likeCount}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!canComment}
          onClick={() => setCommentsOpen((open) => !open)}
          className="h-auto gap-1.5 px-0 py-0 text-sm"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          <span>Comment</span>
          {commentCount}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={handleShare}
          className="h-auto gap-1.5 px-0 py-0 text-sm"
        >
          <Share2 className="size-4" aria-hidden="true" />
          Share
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={handleCopyLink}
          className="h-auto gap-1.5 px-0 py-0 text-sm"
        >
          Copy link
        </Button>
      </div>

      {commentsOpen ? (
        <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
          {commentsLoading ? (
            <p className="text-sm text-gray-500" role="status">Loading comments…</p>
          ) : commentError ? (
            <p className="text-sm text-red-600" role="alert">{commentError}</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-gray-500">No comments yet.</p>
          ) : (
            comments.map((comment) => {
              const canDeleteComment =
                String(comment.authorId) === String(currentUser?.id) || isModerator
              const isEditingComment = editingCommentId === comment.id
              return (
                <div key={comment.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-800">
                      {comment.authorName}
                      <time
                        dateTime={comment.createdAt}
                        className="ml-2 font-normal text-gray-400"
                      >
                        {formatDate(comment.createdAt)}
                      </time>
                    </p>
                    {isEditingComment ? (
                      <form
                        className="mt-2 flex flex-wrap gap-2"
                        onSubmit={(event) => handleCommentEdit(event, comment)}
                      >
                        <input
                          value={editingCommentText}
                          onChange={(event) => setEditingCommentText(event.target.value)}
                          maxLength={2000}
                          aria-label="Edit comment"
                          className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary"
                        />
                        <Button type="submit" disabled={savingComment || !editingCommentText.trim()}>
                          {savingComment ? 'Saving…' : 'Save'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={savingComment}
                          onClick={() => {
                            setEditingCommentId(null)
                            setEditingCommentText('')
                          }}
                        >
                          Cancel
                        </Button>
                      </form>
                    ) : (
                      <p className="whitespace-pre-wrap text-sm text-gray-600">
                        {comment.content}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {String(comment.authorId) === String(currentUser?.id) && !isEditingComment ? (
                      <button
                        type="button"
                        aria-label="Edit comment"
                        className="text-gray-400 hover:text-primary"
                        onClick={() => {
                          setEditingCommentId(comment.id)
                          setEditingCommentText(comment.content)
                        }}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </button>
                    ) : null}
                    {canDeleteComment && !isEditingComment ? (
                      <button
                        type="button"
                        aria-label="Delete comment"
                        className="text-gray-400 hover:text-red-600"
                        onClick={() => handleCommentDelete(comment)}
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            })
          )}
          <form className="flex gap-2" onSubmit={handleComment}>
            <input
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
              maxLength={2000}
              aria-label="Write a comment"
              placeholder="Add a comment..."
              className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary"
            />
            <Button
              type="submit"
              variant="primary"
              aria-label="Send comment"
              disabled={sendingComment || !commentText.trim()}
            >
              <Send className="size-4" aria-hidden="true" />
            </Button>
          </form>
        </div>
      ) : null}
    </InteractiveCard>
  )
}
