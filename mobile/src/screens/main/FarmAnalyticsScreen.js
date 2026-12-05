import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { fetchFarmAnalytics } from '../../api/farmsApi'
import { AppButton } from '../../components/AppButton'
import { AppCard } from '../../components/AppCard'
import { ProgressBar } from '../../components/ProgressBar'
import { ScreenContainer } from '../../components/ScreenContainer'
import { colors, fontFamily } from '../../constants/theme'
import { spacing } from '../../constants/spacing'
import { getErrorMessage } from '../../utils/errors'

const BAND_STYLES = [
  { key: 'excellent', label: 'Excellent (80-100)', color: '#10b981' },
  { key: 'good', label: 'Good (50-79)', color: '#f59e0b' },
  { key: 'needs_attention', label: 'Needs attention (0-49)', color: '#ef4444' },
]

function Metric({ label, value }) {
  return (
    <AppCard style={styles.metric} padding={spacing.md}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </AppCard>
  )
}

function FarmRow({ farm }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {farm.name}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {farm.farm_type_display}
          {farm.location ? ` · ${farm.location}` : ''}
        </Text>
      </View>
      <Text style={styles.rowScore}>{farm.health_score}%</Text>
    </View>
  )
}

/** "View Analytics" screen: /api/farms/analytics/ ka data (website jaisi hi report) */
export function FarmAnalyticsScreen() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await fetchFarmAnalytics())
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (loading) {
    return (
      <ScreenContainer edges={['left', 'right', 'bottom']}>
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </ScreenContainer>
    )
  }

  if (error || !data) {
    return (
      <ScreenContainer edges={['left', 'right', 'bottom']}>
        <AppCard>
          <Text style={styles.errorText}>{error || 'Could not load analytics.'}</Text>
          <AppButton
            title="Try again"
            variant="secondary"
            onPress={load}
            style={styles.retryBtn}
          />
        </AppCard>
      </ScreenContainer>
    )
  }

  const { totals, by_type: byType, health_bands: bands, top_farms: topFarms } = data
  const { needs_attention: needsAttention, monthly } = data

  if (totals.total_farms === 0) {
    return (
      <ScreenContainer edges={['left', 'right', 'bottom']}>
        <AppCard>
          <Text style={styles.cardTitle}>No data to show yet</Text>
          <Text style={styles.rowSub}>
            Add a farm from the dashboard and your analytics will appear here.
          </Text>
        </AppCard>
      </ScreenContainer>
    )
  }

  const maxMonthly = Math.max(1, ...monthly.map((m) => m.farms))

  return (
    <ScreenContainer edges={['left', 'right', 'bottom']}>
      <View style={styles.metricsRow}>
        <Metric label="Total farms" value={totals.total_farms} />
        <Metric label="Total plants" value={totals.total_plants} />
      </View>
      <View style={styles.metricsRow}>
        <Metric label="Active farms" value={totals.active_farms} />
        <Metric label="Average health" value={`${totals.average_health}%`} />
      </View>

      <AppCard style={styles.section}>
        <Text style={styles.cardTitle}>Health overview</Text>
        {BAND_STYLES.map((band) => (
          <View key={band.key} style={styles.barRow}>
            <View style={styles.barHead}>
              <Text style={styles.rowSub}>{band.label}</Text>
              <Text style={styles.rowScore}>{bands[band.key]}</Text>
            </View>
            <ProgressBar
              value={(bands[band.key] / totals.total_farms) * 100}
              fillColor={band.color}
            />
          </View>
        ))}
      </AppCard>

      <AppCard style={styles.section}>
        <Text style={styles.cardTitle}>By farm type</Text>
        {byType.map((row) => (
          <View key={row.farm_type} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{row.label}</Text>
              <Text style={styles.rowSub}>
                {row.farms} farms · {row.plants} plants
              </Text>
            </View>
            <Text style={styles.rowScore}>{row.farms ? `${row.average_health}%` : '-'}</Text>
          </View>
        ))}
      </AppCard>

      <AppCard style={styles.section}>
        <Text style={styles.cardTitle}>Top farms</Text>
        {topFarms.map((farm) => (
          <FarmRow key={farm.id} farm={farm} />
        ))}
      </AppCard>

      {needsAttention.length > 0 ? (
        <AppCard style={styles.section}>
          <Text style={styles.cardTitle}>Needs attention</Text>
          {needsAttention.map((farm) => (
            <FarmRow key={farm.id} farm={farm} />
          ))}
        </AppCard>
      ) : null}

      <AppCard style={styles.section}>
        <Text style={styles.cardTitle}>Farms added (last 6 months)</Text>
        {monthly.map((m) => (
          <View key={m.month} style={styles.barRow}>
            <View style={styles.barHead}>
              <Text style={styles.rowSub}>{m.label}</Text>
              <Text style={styles.rowScore}>{m.farms}</Text>
            </View>
            <ProgressBar value={(m.farms / maxMonthly) * 100} fillColor={colors.primary} />
          </View>
        ))}
      </AppCard>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  loader: { paddingVertical: spacing.xl },
  errorText: { fontSize: 14, fontFamily: fontFamily.medium, color: colors.danger, lineHeight: 20 },
  retryBtn: { alignSelf: 'flex-start', marginTop: spacing.md },
  metricsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  metric: { flex: 1 },
  metricLabel: { fontSize: 12, fontFamily: fontFamily.medium, color: colors.gray500 },
  metricValue: { fontSize: 26, fontFamily: fontFamily.bold, color: colors.text, marginTop: 4 },
  section: { marginTop: spacing.sm },
  cardTitle: { fontSize: 16, fontFamily: fontFamily.bold, color: colors.text, marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.gray100,
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontFamily: fontFamily.semibold, color: colors.text },
  rowSub: { fontSize: 13, fontFamily: fontFamily.regular, color: colors.gray500, marginTop: 2 },
  rowScore: { fontSize: 14, fontFamily: fontFamily.semibold, color: colors.text },
  barRow: { marginTop: spacing.sm },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
})