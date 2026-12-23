import { useEffect, useState } from 'react'
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { AppButton } from '../AppButton'
import { colors, fontFamily } from '../../constants/theme'
import { spacing } from '../../constants/spacing'
import {
  createCommunityComment,
  deleteCommunityComment,
  fetchCommunityComments,
  updateCommunityComment,
} from '../../api/communityApi'

function messageFromError(error) {
  const data = error.response?.data
  const validationMessage = data && typeof data === 'object'
    ? Object.values(data).flat().find((value) => typeof value === 'string')
    : null
  return data?.detail || data?.message || validationMessage || error.message || 'Request failed.'
}

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

export function CommunityCommentsModal({
  visible,
  post,
  currentUser,
  onClose,
  onCommentCountChange,
}) {
  const [comments, setComments] = useState([])
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [editingCommentId, setEditingCommentId] = useState(null)
  const [editingContent, setEditingContent] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!visible || !post) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setLoading(true)
      setError('')
      return fetchCommunityComments(post.id)
        .then((items) => {
          if (active) setComments(items)
        })
        .catch((requestError) => {
          if (active) setError(messageFromError(requestError))
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    })
    return () => {
      active = false
    }
  }, [post?.id, visible])

  async function submitComment() {
    const trimmed = content.trim()
    if (!trimmed) return
    setSubmitting(true)
    setError('')
    try {
      const comment = await createCommunityComment(post.id, trimmed)
      setComments((current) => [...current, comment])
      setContent('')
      onCommentCountChange(comment.commentCount)
    } catch (requestError) {
      setError(messageFromError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  async function saveEditedComment(comment) {
    const trimmed = editingContent.trim()
    if (!trimmed) {
      setError('A comment cannot be empty.')
      return
    }

    setSavingEdit(true)
    setError('')
    try {
      const updated = await updateCommunityComment(post.id, comment.id, trimmed)
      setComments((current) =>
        current.map((item) =>
          item.id === comment.id ? { ...item, ...updated } : item,
        ),
      )
      setEditingCommentId(null)
      setEditingContent('')
      onCommentCountChange(updated.commentCount)
      Alert.alert('Comment updated', 'Your comment has been updated.')
    } catch (requestError) {
      setError(messageFromError(requestError))
    } finally {
      setSavingEdit(false)
    }
  }

  function confirmDelete(comment) {
    Alert.alert('Delete comment', 'Remove your comment?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const result = await deleteCommunityComment(post.id, comment.id)
            setComments((current) =>
              current.filter((item) => item.id !== comment.id),
            )
            onCommentCountChange(result.data.commentCount)
          } catch (requestError) {
            setError(messageFromError(requestError))
          }
        },
      },
    ])
  }

  const canModerate = ['ADMIN', 'MODERATOR'].includes(currentUser?.role)

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <Pressable onPress={onClose} accessibilityRole="button">
            <Text style={styles.close}>Close</Text>
          </Pressable>
          <Text style={styles.title}>Comments ({post?.commentCount ?? 0})</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <Text style={styles.muted}>Loading comments…</Text>
          ) : error ? (
            <Text style={styles.error} accessibilityRole="alert">{error}</Text>
          ) : comments.length === 0 ? (
            <Text style={styles.muted}>No comments yet.</Text>
          ) : (
            comments.map((comment) => {
              const isOwner =
                String(comment.authorId) === String(currentUser?.id)
              const isEditing = editingCommentId === comment.id
              return (
                <View key={comment.id} style={styles.comment}>
                  <View style={styles.commentHeader}>
                    <Text style={styles.author}>{comment.authorName}</Text>
                    <Text style={styles.date}>{formatDate(comment.createdAt)}</Text>
                  </View>
                  {isEditing ? (
                    <View style={styles.editForm}>
                      <TextInput
                        value={editingContent}
                        onChangeText={setEditingContent}
                        maxLength={2000}
                        multiline
                        style={styles.input}
                        accessibilityLabel="Edit comment"
                      />
                      <View style={styles.editActions}>
                        <AppButton
                          title="Save"
                          onPress={() => saveEditedComment(comment)}
                          loading={savingEdit}
                          disabled={!editingContent.trim() || savingEdit}
                        />
                        <AppButton
                          title="Cancel"
                          variant="outline-emerald"
                          onPress={() => {
                            setEditingCommentId(null)
                            setEditingContent('')
                          }}
                          disabled={savingEdit}
                        />
                      </View>
                    </View>
                  ) : (
                    <Text style={styles.commentText}>{comment.content}</Text>
                  )}
                  {isOwner || canModerate ? (
                    <View style={styles.commentActions}>
                      {isOwner && !isEditing ? (
                        <Pressable
                          onPress={() => {
                            setEditingCommentId(comment.id)
                            setEditingContent(comment.content)
                          }}
                          accessibilityRole="button"
                          accessibilityLabel="Edit comment"
                        >
                          <Text style={styles.edit}>Edit</Text>
                        </Pressable>
                      ) : null}
                      {!isEditing ? (
                        <Pressable
                          onPress={() => confirmDelete(comment)}
                          accessibilityRole="button"
                          accessibilityLabel="Delete comment"
                        >
                          <Text style={styles.delete}>Delete</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              )
            })
          )}
        </ScrollView>

        <View style={styles.composer}>
          {error && !loading ? (
            <Text style={styles.error} accessibilityRole="alert">{error}</Text>
          ) : null}
          <TextInput
            value={content}
            onChangeText={setContent}
            placeholder="Write a comment..."
            placeholderTextColor={colors.gray400}
            maxLength={2000}
            multiline
            style={styles.input}
            accessibilityLabel="Write a comment"
          />
          <AppButton
            title="Send"
            onPress={submitComment}
            loading={submitting}
            disabled={!content.trim() || submitting}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base100 },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  close: { color: colors.primary, fontSize: 15, fontFamily: fontFamily.medium },
  title: { color: colors.text, fontSize: 16, fontFamily: fontFamily.bold },
  headerSpacer: { width: 48 },
  list: { flex: 1 },
  listContent: { padding: spacing.md, gap: spacing.sm },
  muted: { color: colors.gray500, fontSize: 14, fontFamily: fontFamily.regular },
  error: { color: colors.danger, fontSize: 13, fontFamily: fontFamily.medium },
  comment: {
    padding: spacing.md,
    backgroundColor: colors.gray50,
    borderRadius: 12,
    gap: spacing.xs,
  },
  commentActions: { flexDirection: 'row', gap: spacing.md },
  edit: { color: colors.primary, fontSize: 12, fontFamily: fontFamily.medium },
  editForm: { gap: spacing.sm },
  editActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  commentHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  author: { color: colors.text, fontSize: 14, fontFamily: fontFamily.semibold },
  date: { color: colors.gray500, fontSize: 11, fontFamily: fontFamily.regular },
  commentText: { color: colors.gray700, fontSize: 14, fontFamily: fontFamily.regular },
  delete: { color: colors.danger, fontSize: 12, fontFamily: fontFamily.medium },
  composer: {
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  input: {
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontSize: 14,
    fontFamily: fontFamily.regular,
  },
})
