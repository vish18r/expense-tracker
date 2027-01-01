import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import {Highlight} from '../components/SearchBar';
import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import AdminScreen, { ErrorNote } from '../components/admin/AdminScreen';
import { handleForbidden } from '../components/admin/adminFailure';
import { fetchAuditCached as fetchAudit } from '../api/offlineReads';
import { failureText } from '../api/authedRequest';
import { formatDateTimeIST, shortId } from '../adminQuery';
import type { AuditEntry } from '../adminTypes';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import Button from '../components/Button';
import { Card, EmptyState } from '../ui/kit';

const Row = memo(function Row({ item,query }: {query:string; item: AuditEntry }) {
  const styles = useStyles(makeStyles);
  return (
    <Card style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={styles.action}><Highlight text={item.action} query={query}/></Text>
        <Text style={styles.time}>{formatDateTimeIST(item.occurredAt)}</Text>
      </View>
      {item.detail ? <Text style={styles.detail}><Highlight text={item.detail} query={query}/></Text> : null}
      <Text style={styles.meta}>
        By {shortId(item.actorId)}
        {item.targetId ? `  Target ${shortId(item.targetId)}` : ''}
        {item.ipAddress ? `  IP ${item.ipAddress}` : ''}
      </Text>
    </Card>
  );
});

function AdminAuditScreen() {
  const query = '';
  const colors = useTheme();
  const styles = useStyles(makeStyles);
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
        renderItem={({ item }) => <Row query={query} item={item} />}
        contentContainerStyle={styles.list}
        refreshing={loading && items.length === 0}
        onRefresh={() => load(true)}
        ListEmptyComponent={
          loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: space.md }} /> : <EmptyState icon="document-text-outline" title="No audit entries yet" body="Actions taken by staff and admins will appear here." />
        }
        ListFooterComponent={
          hasNext ? (
            <Button label={loading ? 'Loading...' : 'Load more'} variant="outline" onPress={() => load(false, page + 1)} style={styles.more} />
          ) : undefined
        }
      />
    </AdminScreen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  list: { paddingHorizontal: 20, paddingTop: space.xs, gap: 12, paddingBottom: space.md },
  row: { padding: space.sm, gap: 6 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: space.xs },
  action: { flexShrink: 1, fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.primary },
  time: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  detail: { fontWeight: fonts.regular, fontSize: typeScale.body, color: colors.textPrimary },
  meta: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  more: { marginTop: space.xs },
});

export default withScreen(AdminAuditScreen, { bottom:true });
