import SearchBar,{Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import {useState as useQueryState} from 'react';
import { memo, useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import AdminScreen, { ErrorNote } from '../components/admin/AdminScreen';
import { handleForbidden } from '../components/admin/adminFailure';
import { fetchAudit } from '../api/admin';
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

export default function AdminAuditScreen() {
  const [query,setQuery]=useQueryState('');
  const matches=matcher(query);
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
      <View style={styles.search}>
        <SearchBar onChange={setQuery} empty={!items.filter(x=>matches(Object.values(x).join(' '))).length}/>
      </View>
      <FlatList
        data={items.filter(x=>matches(Object.values(x).join(' ')))}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <Row query={query} item={item} />}
        contentContainerStyle={styles.list}
        refreshing={loading && items.length === 0}
        onRefresh={() => load(true)}
        ListEmptyComponent={
          loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : <EmptyState icon="document-text-outline" title="No audit entries yet" body="Actions taken by staff and admins will appear here." />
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
  search: { paddingHorizontal: 16 },
  list: { paddingHorizontal: 16, paddingTop: 8, gap: 12, paddingBottom: 40 },
  row: { padding: 16, gap: 6 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  action: { flexShrink: 1, fontFamily: fonts.semiBold, fontSize: 15, color: colors.primary },
  time: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  detail: { fontFamily: fonts.regular, fontSize: 15, color: colors.textPrimary },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  more: { marginTop: 8 },
});
