import { api } from './client'

const COMMUNITY_API = '/api/community'
const MULTIPART_HEADERS = { headers: { 'Content-Type': 'multipart/form-data' } }

function postsPath(id) {
  return `${COMMUNITY_API}/posts/${encodeURIComponent(String(id))}/`
}

function createPostForm({ content = '', image, removeImage = false }) {
  const form = new FormData()
  form.append('content', content)
  form.append('remove_image', String(removeImage))
  if (image) {
    const extension = image.uri?.split('.').pop()?.split('?')[0] || 'jpg'
    form.append('image', {
      uri: image.uri,
      name: image.fileName || `community-${Date.now()}.${extension}`,
      type: image.mimeType || 'image/jpeg',
    })
  }
  return form
}

export async function fetchCommunityPosts(page = 1) {
  const { data } = await api.get(`${COMMUNITY_API}/posts/?page=${page}`)
  return data.results ?? data
}

export async function createCommunityPost(post) {
  const { data } = await api.post(
    `${COMMUNITY_API}/posts/`,
    createPostForm(post),
    MULTIPART_HEADERS,
  )
  return data
}

export async function updateCommunityPost(id, post) {
  const { data } = await api.patch(
    postsPath(id),
    createPostForm(post),
    MULTIPART_HEADERS,
  )
  return data
}

export function deleteCommunityPost(id) {
  return api.delete(postsPath(id))
}

export async function toggleCommunityLike(id, liked) {
  const { data } = await api.request({
    url: `${postsPath(id)}like/`,
    method: liked ? 'delete' : 'post',
  })
  return data
}

export async function fetchCommunityComments(id, page = 1) {
  const { data } = await api.get(`${postsPath(id)}comments/?page=${page}`)
  return data.results ?? data
}

export async function createCommunityComment(id, content) {
  const { data } = await api.post(`${postsPath(id)}comments/`, { content })
  return data
}

export async function updateCommunityComment(postId, commentId, content) {
  const { data } = await api.patch(
    `${postsPath(postId)}comments/${encodeURIComponent(String(commentId))}/`,
    { content },
  )
  return data
}

export function deleteCommunityComment(postId, commentId) {
  return api.delete(
    `${postsPath(postId)}comments/${encodeURIComponent(String(commentId))}/`,
  )
}

export async function fetchActiveCommunityChallenge() {
  const { data } = await api.get(`${COMMUNITY_API}/challenge/active/`)
  return data
}

export async function submitCommunityContribution(liters) {
  const { data } = await api.post(
    `${COMMUNITY_API}/challenge/contributions/`,
    { liters: Number(liters) },
  )
  return data
}

export async function fetchCommunityLeaderboard() {
  const { data } = await api.get(`${COMMUNITY_API}/leaderboard/`)
  return data
}

export async function fetchCommunityModerationPosts() {
  const { data } = await api.get(`${COMMUNITY_API}/moderation/posts/`)
  return data
}

export async function updateCommunityModerationStatus(id, status) {
  const { data } = await api.patch(
    `${COMMUNITY_API}/moderation/posts/${encodeURIComponent(String(id))}/`,
    { status },
  )
  return data
}

export function deleteCommunityModerationPost(id) {
  return api.delete(
    `${COMMUNITY_API}/moderation/posts/${encodeURIComponent(String(id))}/`,
  )
}
