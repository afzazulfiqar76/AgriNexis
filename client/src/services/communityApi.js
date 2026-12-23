import { apiRequest, parseJsonResponse } from '@/lib/apiClient'

const COMMUNITY_API = '/api/community'

async function request(path, options) {
  const response = await apiRequest(`${COMMUNITY_API}${path}`, options)
  return parseJsonResponse(response)
}

function createPostForm({ content = '', image, removeImage = false }) {
  const form = new FormData()
  form.append('content', content)
  form.append('remove_image', String(removeImage))
  if (image) form.append('image', image)
  return form
}

function postPath(id) {
  return `/posts/${encodeURIComponent(String(id))}/`
}

export async function fetchCommunityPosts(page = 1) {
  const data = await request(`/posts/?page=${page}`, { method: 'GET' })
  return data.results ?? data
}

export function createCommunityPost(post) {
  return request('/posts/', {
    method: 'POST',
    body: createPostForm(post),
  })
}

export function updateCommunityPost(id, post) {
  return request(postPath(id), {
    method: 'PATCH',
    body: createPostForm(post),
  })
}

export function deleteCommunityPost(id) {
  return request(postPath(id), { method: 'DELETE' })
}

export async function toggleCommunityLike(id, liked) {
  return request(`${postPath(id)}like/`, { method: liked ? 'DELETE' : 'POST' })
}

export async function fetchCommunityComments(id, page = 1) {
  const data = await request(`${postPath(id)}comments/?page=${page}`, {
    method: 'GET',
  })
  return data.results ?? data
}

export function createCommunityComment(id, content) {
  return request(`${postPath(id)}comments/`, {
    method: 'POST',
    body: { content },
  })
}

export function updateCommunityComment(postId, commentId, content) {
  return request(
    `${postPath(postId)}comments/${encodeURIComponent(String(commentId))}/`,
    {
      method: 'PATCH',
      body: { content },
    },
  )
}

export function deleteCommunityComment(postId, commentId) {
  return request(
    `${postPath(postId)}comments/${encodeURIComponent(String(commentId))}/`,
    { method: 'DELETE' },
  )
}

export function fetchActiveCommunityChallenge() {
  return request('/challenge/active/', { method: 'GET' })
}

export function submitCommunityContribution(liters) {
  return request('/challenge/contributions/', {
    method: 'POST',
    body: { liters: Number(liters) },
  })
}

export function fetchCommunityLeaderboard() {
  return request('/leaderboard/', { method: 'GET' })
}

export function fetchCommunityModerationPosts() {
  return request('/moderation/posts/', { method: 'GET' })
}

export function updateCommunityModerationStatus(id, status) {
  return request(`/moderation/posts/${encodeURIComponent(String(id))}/`, {
    method: 'PATCH',
    body: { status },
  })
}

export function deleteCommunityModerationPost(id) {
  return request(`/moderation/posts/${encodeURIComponent(String(id))}/`, {
    method: 'DELETE',
  })
}
