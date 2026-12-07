import { useCallback, useEffect, useState } from 'react'
import { Alert, StyleSheet, Text, View } from 'react-native'
import { AppButton } from '../../components/AppButton'
import { AppCard } from '../../components/AppCard'
import { ScreenContainer } from '../../components/ScreenContainer'
import { AdminPageHeader } from '../../components/admin/AdminPageHeader'
import { StatusBadge } from '../../components/admin/StatusBadge'
import { ADMIN_PAGE_TITLES } from '../../constants/adminNavigation'
import { ADMIN_ROUTES } from '../../constants/adminRoutes'
import { colors, fontFamily } from '../../constants/theme'
import { spacing } from '../../constants/spacing'
import {
  deleteCommunityModerationPost,
  fetchCommunityModerationPosts,
  updateCommunityModerationStatus,
} from '../../api/communityApi'

const meta = ADMIN_PAGE_TITLES[ADMIN_ROUTES.COMMUNITY]

export function AdminCommunityScreen() {
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadPosts = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setPosts(await fetchCommunityModerationPosts())
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          requestError.message ||
          'Could not load posts.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPosts()
  }, [loadPosts])

  async function setStatus(id, nextStatus) {
    try {
      const updated = await updateCommunityModerationStatus(id, nextStatus)
      setPosts((current) =>
        current.map((post) => (post.id === updated.id ? updated : post)),
      )
    } catch (requestError) {
      Alert.alert(
        'Update failed',
        requestError.response?.data?.detail || requestError.message,
      )
    }
  }

  function confirmDelete(post) {
    Alert.alert('Remove post', 'Permanently remove this post?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCommunityModerationPost(post.id)
            setPosts((current) => current.filter((item) => item.id !== post.id))
          } catch (requestError) {
            Alert.alert(
              'Removal failed',
              requestError.response?.data?.detail || requestError.message,
            )
          }
        },
      },
    ])
  }

  return (
    <ScreenContainer edges={['left', 'right', 'bottom']}>
      <AdminPageHeader title={meta.title} subtitle={meta.subtitle} />
      {loading ? (
        <Text style={styles.message}>Loading posts…</Text>
      ) : error ? (
        <View style={styles.messageBlock}>
          <Text style={styles.error} accessibilityRole="alert">{error}</Text>
          <AppButton title="Retry" variant="outline-emerald" onPress={loadPosts} />
        </View>
      ) : posts.length === 0 ? (
        <Text style={styles.message}>No posts to moderate.</Text>
      ) : posts.map((post) => (
        <AppCard key={post.id} style={styles.card} padding={spacing.md}>
          <View style={styles.row}>
            <Text style={styles.author}>{post.author}</Text>
            <StatusBadge status={post.status} />
          </View>
          {post.content ? <Text style={styles.content}>{post.content}</Text> : null}
          {post.image ? <Text style={styles.imageLabel}>Image attached</Text> : null}
          <Text style={styles.meta}>
            Flags: {post.flags} · {post.date}
          </Text>
          <View style={styles.actions}>
            <AppButton title="Approve" variant="outline-emerald" style={styles.btn} onPress={() => setStatus(post.id, 'approved')} />
            <AppButton title="Hide" variant="outline" style={styles.btn} onPress={() => setStatus(post.id, 'hidden')} />
            <AppButton title="Remove" variant="outline" style={styles.btn} onPress={() => confirmDelete(post)} />
          </View>
        </AppCard>
      ))}
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, alignItems: 'center' },
  author: { flex: 1, fontSize: 15, fontFamily: fontFamily.bold, color: colors.text },
  content: { marginTop: spacing.sm, fontSize: 14, fontFamily: fontFamily.regular, color: colors.gray700, lineHeight: 20 },
  meta: { marginTop: spacing.sm, fontSize: 12, fontFamily: fontFamily.medium, color: colors.gray500 },
  imageLabel: { marginTop: spacing.xs, fontSize: 12, fontFamily: fontFamily.medium, color: colors.sky600 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  btn: { flexGrow: 1 },
  message: { marginVertical: spacing.md, fontSize: 14, color: colors.gray600, fontFamily: fontFamily.regular },
  messageBlock: { gap: spacing.sm, marginVertical: spacing.md },
  error: { color: colors.danger, fontSize: 13, fontFamily: fontFamily.medium },
})
