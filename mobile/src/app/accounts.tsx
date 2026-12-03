import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  type AccountResponse,
  type TransferResponse,
  createAccount,
  createTransfer,
  deleteAccount,
  fetchAccounts,
  fetchTransfers,
} from '../api/client';
import { formatMoney } from '../format';

export default function AccountsScreen() {
  const [accounts, setAccounts] = useState<AccountResponse[]>([]);
  const [transfers, setTransfers] = useState<TransferResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const [newName, setNewName] = useState('');
  const [newOpeningBalance, setNewOpeningBalance] = useState('0');

  const [fromAccountId, setFromAccountId] = useState<string | null>(null);
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  const [transferAmount, setTransferAmount] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [accts, trans] = await Promise.all([fetchAccounts(), fetchTransfers()]);
      setAccounts(accts);
      setTransfers(trans);
    } catch (e: any) {
      Alert.alert('Could not load accounts', e.message ?? 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handleAddAccount = async () => {
    if (!newName.trim()) return;
    try {
      await createAccount(newName.trim(), Number(newOpeningBalance) || 0);
      setNewName('');
      setNewOpeningBalance('0');
      await load();
    } catch (e: any) {
      Alert.alert('Could not add account', e.message ?? 'Unknown error');
    }
  };

  const handleDeleteAccount = (account: AccountResponse) => {
    Alert.alert('Delete account?', account.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount(account.id);
            await load();
          } catch (e: any) {
            Alert.alert('Could not delete account', e.message ?? 'Unknown error');
          }
        },
      },
    ]);
  };

  const handleTransfer = async () => {
    const amount = Number(transferAmount);
    if (!fromAccountId || !toAccountId || !amount || amount <= 0) {
      Alert.alert('Missing info', 'Pick both accounts and enter an amount greater than zero.');
      return;
    }
    if (fromAccountId === toAccountId) {
      Alert.alert('Invalid transfer', 'Transfer must be between two different accounts.');
      return;
    }
    try {
      await createTransfer(fromAccountId, toAccountId, amount, new Date().toISOString().slice(0, 10), '');
      setTransferAmount('');
      setFromAccountId(null);
      setToAccountId(null);
      await load();
    } catch (e: any) {
      Alert.alert('Transfer failed', e.message ?? 'Unknown error');
    }
  };

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'Unknown';

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={accounts}
      keyExtractor={(a) => a.id}
      refreshing={loading}
      onRefresh={load}
      ListHeaderComponent={
        <View>
          <Text style={styles.sectionTitle}>Your accounts</Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.accountRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.accountName}>{item.name}</Text>
            <Text style={styles.accountBalance}>{formatMoney(item.balance)}</Text>
          </View>
          <Pressable onPress={() => handleDeleteAccount(item)} hitSlop={8}>
            <Text style={styles.deleteText}>Delete</Text>
          </Pressable>
        </View>
      )}
      ListFooterComponent={
        <View>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Add account</Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="e.g. HDFC Bank"
              style={styles.input}
            />
            <TextInput
              value={newOpeningBalance}
              onChangeText={setNewOpeningBalance}
              placeholder="Opening balance"
              keyboardType="numeric"
              style={styles.input}
            />
            <Pressable onPress={handleAddAccount} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Add account</Text>
            </Pressable>
          </View>

          <View style={styles.panel}>
            <Text style={styles.panelTitle}>Transfer money</Text>
            <Text style={styles.label}>From</Text>
            <View style={styles.chipRow}>
              {accounts.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => setFromAccountId(a.id)}
                  style={[styles.chip, fromAccountId === a.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, fromAccountId === a.id && styles.chipTextActive]}>{a.name}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>To</Text>
            <View style={styles.chipRow}>
              {accounts.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => setToAccountId(a.id)}
                  style={[styles.chip, toAccountId === a.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, toAccountId === a.id && styles.chipTextActive]}>{a.name}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={transferAmount}
              onChangeText={setTransferAmount}
              placeholder="Amount"
              keyboardType="numeric"
              style={styles.input}
            />
            <Pressable onPress={handleTransfer} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Transfer</Text>
            </Pressable>
          </View>

          {transfers.length > 0 ? (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Recent transfers</Text>
              {transfers.map((t) => (
                <View key={t.id} style={styles.transferRow}>
                  <Text style={styles.transferText}>
                    {accountName(t.fromAccountId)} → {accountName(t.toAccountId)}
                  </Text>
                  <Text style={styles.transferAmount}>{formatMoney(t.amount)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f6f8fa' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111', marginBottom: 8 },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    padding: 14,
    marginBottom: 8,
  },
  accountName: { fontSize: 15, fontWeight: '700', color: '#111' },
  accountBalance: { fontSize: 14, color: '#1f6feb', marginTop: 2, fontWeight: '600' },
  deleteText: { color: '#cf222e', fontWeight: '600', fontSize: 13 },
  panel: {
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    padding: 14,
    marginTop: 16,
  },
  panelTitle: { fontSize: 15, fontWeight: '700', color: '#111', marginBottom: 10 },
  label: { fontSize: 12, color: '#57606a', marginBottom: 6, marginTop: 4 },
  input: {
    backgroundColor: '#f6f8fa',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#d0d7de',
    marginBottom: 8,
    color: '#111',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#d0d7de',
    backgroundColor: '#fff',
  },
  chipActive: { backgroundColor: '#1f6feb', borderColor: '#1f6feb' },
  chipText: { fontSize: 13, color: '#111' },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  primaryBtn: { backgroundColor: '#1f6feb', borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  transferRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eaeef2',
  },
  transferText: { fontSize: 13, color: '#111' },
  transferAmount: { fontSize: 13, fontWeight: '700', color: '#1f6feb' },
});
