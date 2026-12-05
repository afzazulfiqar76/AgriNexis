import { useState } from 'react'
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Trash2, X } from 'lucide-react-native'
import { FARM_TYPE_OPTIONS } from '../api/farmsApi'
import { colors, fontFamily } from '../constants/theme'
import { radius, spacing } from '../constants/spacing'
import { getErrorMessage } from '../utils/errors'
import { AppButton } from './AppButton'
import { InputField } from './InputField'

const EMPTY_FORM = {
  name: '',
  farmType: 'ROOFTOP',
  location: '',
  plantCount: '0',
  healthScore: '100',
}

function toFormValues(farm) {
  if (!farm) return EMPTY_FORM
  return {
    name: farm.name,
    farmType: farm.farmType,
    location: farm.location ?? '',
    plantCount: String(farm.plantCount),
    healthScore: String(farm.healthScore),
  }
}

/** Delete se pehle poochna (phone par Alert, web par window.confirm) */
function confirmDelete() {
  const title = 'Delete this farm?'
  const message = 'This cannot be undone.'
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(`${title} ${message}`))
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    )
  })
}

/** Farm add / edit karne ka bottom sheet. `farm` do to edit, na do to naya farm. */
export function FarmFormModal({ farm, onSave, onDelete, onClose }) {
  const insets = useSafeAreaInsets()
  const [values, setValues] = useState(() => toFormValues(farm))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isEditing = Boolean(farm)

  function setField(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }))
  }

  // Number wali fields mein sirf digits allow
  function setNumber(name, text) {
    setField(name, text.replace(/[^0-9]/g, ''))
  }

  async function handleSubmit() {
    const name = values.name.trim()
    if (!name) {
      setError('Farm name is required.')
      return
    }
    const score = Number(values.healthScore)
    if (values.healthScore === '' || score < 0 || score > 100) {
      setError('Health score must be between 0 and 100.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSave({ ...values, name })
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  async function handleDelete() {
    const confirmed = await confirmDelete()
    if (!confirmed) return
    setBusy(true)
    setError('')
    try {
      await onDelete()
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={styles.backdrop}
          onPress={busy ? undefined : onClose}
          accessibilityLabel="Close"
        />

        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>{isEditing ? 'Farm Details' : 'Add Farm'}</Text>
            <Pressable
              onPress={onClose}
              disabled={busy}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <X size={22} color={colors.gray500} strokeWidth={2} />
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.form}
          >
            <InputField
              label="FARM NAME"
              value={values.name}
              onChangeText={(text) => setField('name', text)}
              placeholder="e.g. Rooftop Garden A"
              autoCapitalize="words"
            />

            <Text style={styles.label}>FARM TYPE</Text>
            <View style={styles.chips}>
              {FARM_TYPE_OPTIONS.map((option) => {
                const selected = values.farmType === option.value
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setField('farmType', option.value)}
                    style={[styles.chip, selected && styles.chipSelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {option.label}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <InputField
              label="LOCATION"
              value={values.location}
              onChangeText={(text) => setField('location', text)}
              placeholder="e.g. Lahore, DHA"
              autoCapitalize="words"
            />

            <View style={styles.row}>
              <View style={styles.half}>
                <InputField
                  label="PLANTS"
                  value={values.plantCount}
                  onChangeText={(text) => setNumber('plantCount', text)}
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.half}>
                <InputField
                  label="HEALTH SCORE (0-100)"
                  value={values.healthScore}
                  onChangeText={(text) => setNumber('healthScore', text)}
                  keyboardType="number-pad"
                />
              </View>
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.row}>
              <AppButton
                title="Cancel"
                variant="secondary"
                onPress={onClose}
                disabled={busy}
                style={styles.flex}
              />
              <AppButton
                title="Save"
                onPress={handleSubmit}
                loading={busy}
                style={styles.flex}
              />
            </View>

            {isEditing ? (
              <AppButton
                title="Delete farm"
                variant="outline"
                onPress={handleDelete}
                disabled={busy}
                icon={<Trash2 size={16} color={colors.danger} strokeWidth={2} />}
                style={styles.deleteBtn}
                textStyle={styles.deleteText}
              />
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.base100,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '92%',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: { fontSize: 18, fontFamily: fontFamily.bold, color: colors.text },
  form: { paddingBottom: spacing.sm },
  label: {
    fontSize: 12,
    fontFamily: fontFamily.bold,
    color: colors.gray700,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.gray200,
    backgroundColor: colors.base100,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, fontFamily: fontFamily.medium, color: colors.gray700 },
  chipTextSelected: { color: '#fff', fontFamily: fontFamily.semibold },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  flex: { flex: 1 },
  error: { fontSize: 13, fontFamily: fontFamily.medium, color: colors.danger },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.gray100,
  },
  deleteBtn: { borderColor: '#fecaca' },
  deleteText: { color: colors.danger, fontFamily: fontFamily.semibold },
})