import { useState } from 'react'
import {
  Alert,
  Image,
  Pressable,
  Share as NativeShare,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Constants from 'expo-constants'
import * as Clipboard from 'expo-clipboard'
import {
  Copy,
  Heart,
  MessageCircle,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react-native'
import { AppCard } from '../AppCard'
import { CommunityCommentsModal } from './CommunityCommentsModal'
import { colors, fontFamily } from '../../constants/theme'
import { spacing } from '../../constants/spacing'
import { API_BASE } from '../../api/client'
import {
  deleteCommunityPost,
  toggleCommunityLike,
} from '../../api/communityApi'

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

export function CommunityPostCard({
  post,
  currentUser,
  onEdit,
  onUpdated,
  onDeleted,
}) {
  const liked = post.isLiked
  const likeCount = post.likeCount
  const commentCount = post.commentCount
  const [liking, setLiking] = useState(false)
  const [commentsVisible, setCommentsVisible] = useState(false)
  const owner = String(post.authorId) === String(currentUser?.id)
  const moderator = ['ADMIN', 'MODERATOR'].includes(currentUser?.role)
  const approved = post.status === 'approved'

  async function toggleLike() {
    setLiking(true)
    try {
      const result = await toggleCommunityLike(post.id, liked)
      onUpdated({
        ...post,
        isLiked: result.isLiked,
        likeCount: result.likeCount,
      })
    } catch (error) {
      Alert.alert('Like failed', error.response?.data?.detail || error.message)
    } finally {
      setLiking(false)
    }
  }

  async function sharePost() {
    const configuredWebBase = Constants.expoConfig?.extra?.webBaseUrl?.trim()
    const defaultWebBase = API_BASE.replace(/:8003\/?$/, ':8001')
    const webBase = (configuredWebBase || defaultWebBase).replace(/\/$/, '')
    const postUrl = `${webBase}/community#community-post-${post.id}`
    const message = [post.content?.trim(), postUrl].filter(Boolean).join('\n')

    try {
      const result = await NativeShare.share({
        message,
        title: 'AgriNexis Community',
        url: postUrl,
      })
      if (result.action === NativeShare.sharedAction) {
        Alert.alert('Shared', 'The community post was shared.')
      }
    } catch {
      await copyPostLink(postUrl)
    }
  }

  async function copyPostLink(postUrl) {
    try {
      await Clipboard.setStringAsync(postUrl)
      Alert.alert('Link copied', 'The community post link was copied.')
    } catch (clipboardError) {
      Alert.alert(
        'Share failed',
        clipboardError.message || 'Could not copy the post link.',
      )
    }
  }

  async function copyLink() {
    const configuredWebBase = Constants.expoConfig?.extra?.webBaseUrl?.trim()
    const defaultWebBase = API_BASE.replace(/:8003\/?$/, ':8001')
    const webBase = (configuredWebBase || defaultWebBase).replace(/\/$/, '')
    await copyPostLink(`${webBase}/community#community-post-${post.id}`)
  }

  function confirmDelete() {
    Alert.alert('Delete post', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCommunityPost(post.id)
            onDeleted(post.id)
          } catch (error) {
            Alert.alert('Delete failed', error.response?.data?.detail || error.message)
          }
        },
      },
    ])
  }

  return (
    <>
      <AppCard style={styles.card} padding={spacing.md}>
        <View style={styles.header}>
          {post.authorProfileImage ? (
            <Image source={{ uri: post.authorProfileImage }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarText}>{post.initials}</Text>
            </View>
          )}
          <View style={styles.authorInfo}>
            <Text style={styles.author}>{post.authorName}</Text>
            <Text style={styles.date}>{formatDate(post.createdAt)}</Text>
          </View>
          {post.status !== 'approved' ? (
            <Text style={styles.pending}>{post.status}</Text>
          ) : null}
        </View>

        {post.content ? <Text style={styles.body}>{post.content}</Text> : null}
        {post.image ? (
          <Image
            source={{ uri: post.image }}
            style={styles.postImage}
            resizeMode="contain"
            accessibilityLabel={`Image shared by ${post.authorName}`}
          />
        ) : null}

        <View style={styles.actions}>
          <Pressable
            onPress={toggleLike}
            disabled={liking || !approved}
            accessibilityRole="button"
            accessibilityLabel={liked ? 'Unlike post' : 'Like post'}
            style={styles.action}
          >
            <Heart
              size={18}
              color={liked ? colors.danger : colors.gray500}
              fill={liked ? colors.danger : 'transparent'}
            />
            <Text style={styles.actionText}>{liked ? 'Unlike' : 'Like'}</Text>
            <Text style={styles.actionText}>{likeCount}</Text>
          </Pressable>
          <Pressable
            onPress={() => setCommentsVisible(true)}
            disabled={!approved}
            accessibilityRole="button"
            accessibilityLabel="View comments"
            style={styles.action}
          >
            <MessageCircle size={18} color={colors.gray500} />
            <Text style={styles.actionText}>Comment</Text>
            <Text style={styles.actionText}>{commentCount}</Text>
          </Pressable>
          <Pressable
            onPress={sharePost}
            accessibilityRole="button"
            accessibilityLabel="Share post"
            style={styles.action}
          >
            <Share2 size={17} color={colors.gray500} />
            <Text style={styles.actionText}>Share</Text>
          </Pressable>
          <Pressable
            onPress={copyLink}
            accessibilityRole="button"
            accessibilityLabel="Copy post link"
            style={styles.action}
          >
            <Copy size={17} color={colors.gray500} />
            <Text style={styles.actionText}>Copy link</Text>
          </Pressable>
          {owner ? (
            <Pressable
              onPress={() => onEdit(post)}
              accessibilityRole="button"
              accessibilityLabel="Edit post"
              style={styles.action}
            >
              <Pencil size={17} color={colors.primary} />
              <Text style={styles.actionText}>Edit</Text>
            </Pressable>
          ) : null}
          {owner || moderator ? (
            <Pressable
              onPress={confirmDelete}
              accessibilityRole="button"
              accessibilityLabel="Delete post"
              style={styles.action}
            >
              <Trash2 size={17} color={colors.danger} />
              <Text style={[styles.actionText, styles.deleteText]}>Delete</Text>
            </Pressable>
          ) : null}
        </View>
      </AppCard>
      <CommunityCommentsModal
        visible={commentsVisible}
        post={post}
        currentUser={currentUser}
        onClose={() => setCommentsVisible(false)}
        onCommentCountChange={(count) => {
          onUpdated({ ...post, commentCount: count })
        }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.emerald100,
  },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.emerald700, fontSize: 14, fontFamily: fontFamily.bold },
  authorInfo: { flex: 1, minWidth: 0 },
  author: { color: colors.text, fontSize: 14, fontFamily: fontFamily.semibold },
  date: { marginTop: 2, color: colors.gray500, fontSize: 11, fontFamily: fontFamily.regular },
  pending: {
    color: colors.warning,
    fontSize: 11,
    fontFamily: fontFamily.semibold,
    textTransform: 'capitalize',
  },
  body: {
    marginTop: spacing.sm,
    color: colors.gray700,
    fontSize: 14,
    fontFamily: fontFamily.regular,
    lineHeight: 21,
  },
  postImage: {
    width: '100%',
    height: 280,
    marginTop: spacing.sm,
    borderRadius: 12,
    backgroundColor: colors.gray50,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.gray100,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36 },
  actionText: { color: colors.gray600, fontSize: 12, fontFamily: fontFamily.medium },
  deleteText: { color: colors.danger },
})
