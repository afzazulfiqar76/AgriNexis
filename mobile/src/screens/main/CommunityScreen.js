import { useCallback, useState } from 'react'
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { Heart, Plus, Trophy } from 'lucide-react-native'
import { AppButton } from '../../components/AppButton'
import { AppCard } from '../../components/AppCard'
import { CommunityPostCard } from '../../components/community/CommunityPostCard'
import { CommunityPostComposer } from '../../components/community/CommunityPostComposer'
import { Header } from '../../components/Header'
import { ProgressBar } from '../../components/ProgressBar'
import { ScreenContainer } from '../../components/ScreenContainer'
import { useAuth } from '../../context/AuthContext'
import {
  createCommunityPost,
  fetchActiveCommunityChallenge,
  fetchCommunityLeaderboard,
  fetchCommunityPosts,
  submitCommunityContribution,
  updateCommunityPost,
} from '../../api/communityApi'
import { colors, fontFamily, typography } from '../../constants/theme'
import { spacing } from '../../constants/spacing'

function messageFromError(error) {
  const data = error.response?.data
  const validationMessage = data && typeof data === 'object'
    ? Object.values(data).flat().find((value) => typeof value === 'string')
    : null
  return data?.detail || data?.message || validationMessage || error.message || 'Request failed.'
}

export function CommunityScreen() {
  const { user } = useAuth()
  const [posts, setPosts] = useState([])
  const [challenge, setChallenge] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [postError, setPostError] = useState('')
  const [challengeError, setChallengeError] = useState('')
  const [leaderboardError, setLeaderboardError] = useState('')
  const [loading, setLoading] = useState(true)
  const [composerVisible, setComposerVisible] = useState(false)
  const [editingPost, setEditingPost] = useState(null)
  const [savingPost, setSavingPost] = useState(false)
  const [liters, setLiters] = useState('')
  const [savingContribution, setSavingContribution] = useState(false)

  const loadCommunity = useCallback(async () => {
    setLoading(true)
    const [postResult, challengeResult, leaderboardResult] = await Promise.allSettled([
      fetchCommunityPosts(),
      fetchActiveCommunityChallenge(),
      fetchCommunityLeaderboard(),
    ])

    if (postResult.status === 'fulfilled') {
      setPosts(postResult.value)
      setPostError('')
    } else {
      setPostError(messageFromError(postResult.reason))
    }

    if (challengeResult.status === 'fulfilled') {
      setChallenge(challengeResult.value)
      setLiters(
        challengeResult.value.myContribution
          ? String(challengeResult.value.myContribution)
          : '',
      )
      setChallengeError('')
    } else {
      setChallengeError(messageFromError(challengeResult.reason))
    }

    if (leaderboardResult.status === 'fulfilled') {
      setLeaderboard(leaderboardResult.value)
      setLeaderboardError('')
    } else {
      setLeaderboardError(messageFromError(leaderboardResult.reason))
    }
    setLoading(false)
  }, [])

  useFocusEffect(
    useCallback(() => {
      loadCommunity()
    }, [loadCommunity]),
  )

  async function savePost(payload) {
    setSavingPost(true)
    try {
      if (editingPost) {
        const updated = await updateCommunityPost(editingPost.id, payload)
        setPosts((current) =>
          current.map((post) => (post.id === updated.id ? updated : post)),
        )
        Alert.alert('Post updated', 'Your changes have been saved.')
      } else {
        const created = await createCommunityPost(payload)
        setPosts((current) => [created, ...current])
        Alert.alert('Added', 'Your post is now in the Community feed.')
      }
      setComposerVisible(false)
      setEditingPost(null)
    } catch (error) {
      Alert.alert('Could not save post', messageFromError(error))
    } finally {
      setSavingPost(false)
    }
  }

  function updatePost(updated) {
    setPosts((current) =>
      current.map((post) => (post.id === updated.id ? updated : post)),
    )
  }

  function saveContribution() {
    const value = Number(liters)
    if (!Number.isInteger(value) || value <= 0) {
      Alert.alert('Invalid amount', 'Enter a positive number of liters.')
      return
    }

    Alert.alert(
      'Confirm contribution',
      `Are you sure you want to update your water contribution to ${value} liters?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: () => {
            void confirmContribution(value)
          },
        },
      ],
    )
  }

  async function confirmContribution(value) {
    setSavingContribution(true)
    try {
      await submitCommunityContribution(value)
      Alert.alert(
        'Contribution updated',
        'Your water contribution has been updated successfully!',
      )
      const [challengeResult, leaderboardResult] = await Promise.allSettled([
        fetchActiveCommunityChallenge(),
        fetchCommunityLeaderboard(),
      ])
      if (challengeResult.status === 'fulfilled') {
        setChallenge(challengeResult.value)
        setLiters(String(challengeResult.value.myContribution || ''))
        setChallengeError('')
      } else {
        setChallengeError(messageFromError(challengeResult.reason))
      }
      if (leaderboardResult.status === 'fulfilled') {
        setLeaderboard(leaderboardResult.value)
        setLeaderboardError('')
      } else {
        setLeaderboardError(messageFromError(leaderboardResult.reason))
      }
    } catch (error) {
      Alert.alert('Could not update challenge', messageFromError(error))
    } finally {
      setSavingContribution(false)
    }
  }

  return (
    <ScreenContainer>
      <Header title="Community" subtitle="Connect with urban farmers" />

      <AppCard style={styles.challenge} padding={spacing.md}>
        <Text style={styles.challengeBadge}>Active challenge</Text>
        {loading && !challenge ? (
          <Text style={styles.muted}>Loading challenge…</Text>
        ) : challengeError ? (
          <View style={styles.errorBlock}>
            <Text style={styles.error} accessibilityRole="alert">{challengeError}</Text>
            <AppButton title="Retry" variant="outline-emerald" onPress={loadCommunity} />
          </View>
        ) : challenge ? (
          <>
            <Text style={styles.challengeTitle}>{challenge.title}</Text>
            <Text style={styles.challengeDesc}>{challenge.description}</Text>
            <Text style={styles.challengeMeta}>
              {challenge.savedLiters}/{challenge.targetLiters}L saved ·{' '}
              {challenge.participants} participants
              {challenge.prize ? ` · ${challenge.prize}` : ''}
            </Text>
            <View style={styles.progressWrap}>
              <ProgressBar value={challenge.progress} fillColor={colors.primary} />
              <Text style={styles.progressLabel}>
                {challenge.progress}% complete
                {challenge.isComplete ? ' · Goal reached!' : ''}
              </Text>
            </View>
            <Text style={styles.contributionLabel}>Your total liters saved</Text>
            <View style={styles.contributionRow}>
              <TextInput
                value={liters}
                onChangeText={setLiters}
                keyboardType="number-pad"
                placeholder="Liters"
                placeholderTextColor={colors.gray400}
                accessibilityLabel="Your contributed liters"
                style={styles.litersInput}
              />
              <AppButton
                title={challenge.myContribution ? 'Update' : 'Join'}
                onPress={saveContribution}
                loading={savingContribution}
                disabled={savingContribution || !liters}
                style={styles.joinButton}
              />
            </View>
          </>
        ) : null}
      </AppCard>

      <AppCard style={styles.leaderboard} padding={spacing.md}>
        <View style={styles.lbHead}>
          <Trophy size={20} color={colors.orange500} />
          <Text style={typography.h3}>Leaderboard</Text>
        </View>
        {leaderboardError ? (
          <View style={styles.errorBlock}>
            <Text style={styles.error} accessibilityRole="alert">{leaderboardError}</Text>
            <AppButton title="Retry" variant="outline-emerald" onPress={loadCommunity} />
          </View>
        ) : loading && leaderboard.length === 0 ? (
          <Text style={styles.muted}>Loading leaderboard…</Text>
        ) : leaderboard.length === 0 ? (
          <Text style={styles.muted}>No contributions yet. Join the challenge.</Text>
        ) : (
          leaderboard.map((entry) => (
            <View
              key={entry.id}
              style={[styles.lbRow, entry.isCurrentUser && styles.lbYou]}
            >
              <Text style={styles.rank}>#{entry.rank}</Text>
              <Text style={styles.lbName} numberOfLines={1}>
                {entry.isCurrentUser ? `You (${user?.name || entry.name})` : entry.name}
              </Text>
              <Text style={styles.points}>{entry.liters} L</Text>
            </View>
          ))
        )}
      </AppCard>

      <View style={styles.feedHeader}>
        <Text style={styles.feedTitle}>Community feed</Text>
        <AppButton
          title="Post"
          icon={<Plus size={17} color={colors.primaryContent} />}
          onPress={() => {
            setEditingPost(null)
            setComposerVisible(true)
          }}
        />
      </View>

      {postError ? (
        <View style={styles.errorBlock}>
          <Text style={styles.error} accessibilityRole="alert">{postError}</Text>
          <AppButton title="Retry" variant="outline-emerald" onPress={loadCommunity} />
        </View>
      ) : loading && posts.length === 0 ? (
        <Text style={styles.muted}>Loading posts…</Text>
      ) : posts.length === 0 ? (
        <AppCard style={styles.emptyCard} padding={spacing.md}>
          <Heart size={24} color={colors.primary} />
          <Text style={styles.muted}>No posts yet. Share the first update.</Text>
        </AppCard>
      ) : (
        posts.map((post) => (
          <CommunityPostCard
            key={post.id}
            post={post}
            currentUser={user}
            onEdit={(item) => {
              setEditingPost(item)
              setComposerVisible(true)
            }}
            onUpdated={updatePost}
            onDeleted={(id) =>
              setPosts((current) => current.filter((item) => item.id !== id))
            }
          />
        ))
      )}

      <CommunityPostComposer
        visible={composerVisible}
        post={editingPost}
        saving={savingPost}
        onClose={() => {
          setComposerVisible(false)
          setEditingPost(null)
        }}
        onSave={savePost}
      />
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  challenge: { marginBottom: spacing.md, backgroundColor: '#ecfdf5' },
  challengeBadge: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  challengeTitle: { fontSize: 18, fontFamily: fontFamily.bold, color: colors.text },
  challengeDesc: {
    marginTop: spacing.sm,
    fontSize: 14,
    fontFamily: fontFamily.regular,
    color: colors.gray600,
    lineHeight: 20,
  },
  challengeMeta: {
    marginTop: spacing.sm,
    fontSize: 13,
    fontFamily: fontFamily.medium,
    color: colors.gray500,
  },
  progressWrap: { marginTop: spacing.md },
  progressLabel: {
    marginTop: 4,
    fontSize: 12,
    fontFamily: fontFamily.medium,
    color: colors.primary,
    textAlign: 'right',
  },
  contributionLabel: {
    marginTop: spacing.md,
    color: colors.gray700,
    fontSize: 12,
    fontFamily: fontFamily.semibold,
  },
  contributionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  litersInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontFamily: fontFamily.regular,
  },
  joinButton: { minWidth: 92 },
  leaderboard: { marginBottom: spacing.md },
  lbHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.gray100,
  },
  lbYou: {
    backgroundColor: 'rgba(0,163,108,0.06)',
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
  },
  rank: { width: 36, fontSize: 14, fontFamily: fontFamily.bold, color: colors.gray500 },
  lbName: { flex: 1, fontSize: 14, fontFamily: fontFamily.medium, color: colors.text },
  points: { fontSize: 13, fontFamily: fontFamily.semibold, color: colors.primary },
  feedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  feedTitle: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.text },
  emptyCard: { alignItems: 'center', gap: spacing.sm },
  muted: { marginVertical: spacing.sm, color: colors.gray500, fontSize: 13, fontFamily: fontFamily.regular },
  errorBlock: { gap: spacing.sm, marginVertical: spacing.sm },
  error: { color: colors.danger, fontSize: 13, fontFamily: fontFamily.medium },
})
