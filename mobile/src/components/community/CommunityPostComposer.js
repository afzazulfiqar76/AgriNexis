import { useEffect, useState } from 'react'
import {
  Alert,
  Image,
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
import * as ImagePicker from 'expo-image-picker'
import { ImagePlus } from 'lucide-react-native'
import { AppButton } from '../AppButton'
import { colors, fontFamily } from '../../constants/theme'
import { spacing } from '../../constants/spacing'

export function CommunityPostComposer({
  visible,
  post,
  saving,
  onClose,
  onSave,
}) {
  const [content, setContent] = useState('')
  const [image, setImage] = useState(null)
  const [removeImage, setRemoveImage] = useState(false)

  useEffect(() => {
    setContent(post?.content ?? '')
    setImage(null)
    setRemoveImage(false)
  }, [post, visible])

  async function pickFromLibrary() {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Allow photo access to choose a post image.')
        return
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
      })
      if (!result.canceled) {
        setImage(result.assets[0])
        setRemoveImage(false)
      }
    } catch (error) {
      Alert.alert('Gallery unavailable', error.message || 'Could not open the gallery.')
    }
  }

  async function takePhoto() {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync()
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Allow camera access to take a post photo.')
        return
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
      })
      if (!result.canceled) {
        setImage(result.assets[0])
        setRemoveImage(false)
      }
    } catch (error) {
      Alert.alert('Camera unavailable', error.message || 'Could not open the camera.')
    }
  }

  function handleSave() {
    if (!content.trim() && !image && !(post?.image && !removeImage)) {
      Alert.alert('Add a post', 'Write something or attach an image.')
      return
    }

    const payload = { content, image, removeImage }
    if (!post) {
      onSave(payload)
      return
    }

    Alert.alert(
      'Save post changes?',
      'Save these changes to your community post?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save changes',
          onPress: () => onSave(payload),
        },
      ],
    )
  }

  const previewUri = image?.uri || (post?.image && !removeImage ? post.image : null)
  const composerLabel = previewUri ? 'Add Caption' : 'Add a Post'

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <Pressable onPress={onClose} accessibilityRole="button">
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
          <Text style={styles.title}>
            {post ? 'Edit post' : 'Create a post'}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.pickerActions}>
            <AppButton
              title={image || (post?.image && !removeImage) ? 'Replace Picture' : 'Add Picture'}
              icon={<ImagePlus size={16} color={colors.primary} />}
              variant="outline-emerald"
              onPress={pickFromLibrary}
              style={styles.pickerButton}
            />
            <AppButton
              title="Camera"
              variant="outline-emerald"
              onPress={takePhoto}
              style={styles.pickerButton}
            />
          </View>
          <Text style={styles.help}>JPEG, PNG, or WebP images up to 5 MB.</Text>

          {previewUri ? (
            <View style={styles.previewWrap}>
              <Image source={{ uri: previewUri }} style={styles.preview} />
              <Text style={styles.previewCaption}>
                {content.trim() || 'Your caption preview will appear here.'}
              </Text>
              <Pressable
                onPress={() => {
                  setImage(null)
                  if (post?.image) setRemoveImage(true)
                }}
                style={styles.removeImage}
                accessibilityRole="button"
                accessibilityLabel="Remove Picture"
              >
                <Text style={styles.removeImageText}>Remove Picture</Text>
              </Pressable>
            </View>
          ) : null}

          <Text style={styles.captionLabel}>{composerLabel}</Text>
          <TextInput
            value={content}
            onChangeText={setContent}
            placeholder={
              previewUri
                ? 'Write a caption...'
                : 'Share advice, a suggestion, or a message...'
            }
            placeholderTextColor={colors.gray400}
            multiline
            maxLength={5000}
            textAlignVertical="top"
            style={styles.input}
            accessibilityLabel={composerLabel}
          />
          <AppButton
            title={post ? 'Save changes' : 'Post'}
            onPress={handleSave}
            loading={saving}
            disabled={saving}
            style={styles.submit}
          />
        </ScrollView>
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
  cancel: { color: colors.primary, fontSize: 15, fontFamily: fontFamily.medium },
  title: { color: colors.text, fontSize: 17, fontFamily: fontFamily.bold },
  headerSpacer: { width: 48 },
  content: { padding: spacing.md, gap: spacing.md },
  captionLabel: {
    color: colors.text,
    fontSize: 14,
    fontFamily: fontFamily.medium,
  },
  input: {
    minHeight: 150,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    color: colors.text,
    fontSize: 15,
    fontFamily: fontFamily.regular,
  },
  previewWrap: { position: 'relative' },
  preview: {
    width: '100%',
    height: 260,
    borderRadius: 12,
    backgroundColor: colors.gray100,
  },
  previewCaption: {
    marginTop: spacing.sm,
    color: colors.gray700,
    fontSize: 14,
    fontFamily: fontFamily.regular,
    lineHeight: 20,
  },
  removeImage: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingVertical: spacing.xs,
  },
  removeImageText: { color: colors.danger, fontSize: 13, fontFamily: fontFamily.medium },
  pickerActions: { flexDirection: 'row', gap: spacing.sm },
  pickerButton: { flex: 1 },
  help: { color: colors.gray500, fontSize: 12, fontFamily: fontFamily.regular },
  submit: { marginTop: spacing.sm },
})
