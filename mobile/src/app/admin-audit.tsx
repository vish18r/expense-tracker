import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import AdminScreen, { ErrorNote } from '../components/admin/AdminScreen';
import { handleForbidden } from '../components/admin/adminFailure';
import { fetchAudit } from '../api/admin';
import { failureText } from '../api/authedRequest';
import { formatDateTimeIST, shortId } from '../adminQuery';
import type { AuditEntry } from '../adminTypes';
import { colors } from '../theme/colors';
import PressableScale from '../ui/PressableScale';

const Row = memo(function Row({ item }: { item: AuditEntry }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={styles.action}>{item.action}</Text>
        <Text style={styles.time}>{formatDateTimeIST(item.occurredAt)}</Text>
      </View>
      {item.detail ? <Text style={styles.detail}>{item.detail}</Text> : null}
      <Text style={styles.meta}>
        By {shortId(item.actorId)}
        {item.targetId ? `  Target ${shortId(item.targetId)}` : ''}
        {item.ipAddress ? `  IP ${item.ipAddress}` : ''}
      </Text>
    </View>
  );
});

export default function AdminAuditScreen() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; expired: boolean } | null>(null);

  const load = useCallback(async (reset: boolean, nextPage = 0) => {
    setLoading(true);
    const res = await fetchAudit(nextPage, 50);
    setLoading(false);
    if (res.kind === 'ok') {
      setError(null);
      setItems((prev) => (reset ? res.data.items : [...prev, ...res.data.items]));
      setPage(res.data.page);
      setHasNext(res.data.hasNext);
      return;
    }
    if (handleForbidden(res)) return;
    setError({ text: failureText(res), expired: res.kind === 'expired' });
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(true);
    }, [load]),
  );

  return (
    <AdminScreen title="Audit log">
      {error ? <ErrorNote message={error.text} expired={error.expired} onRetry={() => load(true)} /> : null}
      <FlatList
        data={items}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <Row item={item} />}
        contentContainerStyle={styles.list}
        refreshing={loading && items.length === 0}
        onRefresh={() => load(true)}
        ListEmptyComponent={loading ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.empty}>No audit entries yet.</Text>}
        ListFooterComponent={
          hasNext ? (
            <PressableScale accessibilityRole="button" onPress={() => load(false, page + 1)} style={styles.more}>
              <Text style={styles.moreText}>{loading ? 'Loading...' : 'Load more'}</Text>
            </PressableScale>
          ) : undefined
        }
      />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10, paddingBottom: 40 },
  row: { backgroundColor: colors.card, borderRadius: 14, padding: 12, gap: 4 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  action: { fontSize: 13, fontWeight: '700', color: colors.primaryDark, flexShrink: 1 },
  time: { fontSize: 12, color: colors.textSecondary },
  detail: { fontSize: 13, color: colors.textPrimary },
  meta: { fontSize: 11, color: colors.textSecondary },
  empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 24 },
  more: { minHeight: 44, borderRadius: 22, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  moreText: { color: colors.primaryDark, fontWeight: '700' },
});
