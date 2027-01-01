import {scale as typeScale} from '../typography';
import { AppText as Text } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { withScreen } from '../ui/Screen';
import Overlay from '../ui/Overlay';
import Chip from '../ui/Chip';
import { useEffect, ReactNode, useCallback, useState } from 'react';
import Skeleton from '../ui/Skeleton';
import { Alert, FlatList, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import {takeDirectory,type DirectoryDraft} from '../assistantDirectory';
import {getToken} from '../api/client';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AdminScreen, { ErrorNote } from '../components/admin/AdminScreen';
import { handleForbidden } from '../components/admin/adminFailure';
import PasswordField from '../components/PasswordField';
import TextField from '../components/TextField';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import { createStaffUser, editAccount, deleteUser, resetUserPassword, setUserEnabled } from '../api/admin';
import { fetchAdminUsersCached as fetchAdminUsers } from '../api/offlineReads';
import { failureText } from '../api/authedRequest';
import { validatePasswordRules } from '../passwordRules';
import { roleLabel } from '../menuItems';
import type { AdminUser, Page } from '../adminTypes';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import Button from '../components/Button';
import { Card, EmptyState } from '../ui/kit';

type Dialog = {kind:'add'} | {kind:'reset'|'delete'|'edit'|'view';user:AdminUser} | null;
const clearFilters={role:'',status:'',created:''};

function statusOf(u:AdminUser){
  if(!u.enabled)return 'Disabled';
  if(u.lockedUntil && Date.parse(u.lockedUntil)>Date.now())return 'Locked';
  return u.verified===false?'Pending':'Active';
}

function UserRow({user,open}:{user:AdminUser;open:()=>void}){
  const styles=useStyles(makeStyles), c=useTheme();
  const status=statusOf(user);
  const initials=user.name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  return <PressableScale accessibilityRole="button" accessibilityLabel={'View details and actions for '+(user.name||user.email)} onPress={open}>
    <Card style={styles.row}>
      <View style={styles.rowTop}>
        <View style={[styles.addBtn,{backgroundColor:c.primaryPale}]}>
          <Text style={styles.roleText}>{initials||user.email[0]?.toUpperCase()}</Text>
        </View>
        <View style={{flex:1,gap:space.xxs}}>
          <Text style={{color:c.textPrimary,fontWeight:fonts.bold,fontSize:typeScale.body}}>{user.name||'Unnamed account'}</Text>
          <Text style={styles.meta}>{user.phone||'No mobile number'}</Text>
        </View>
        <Ionicons name="ellipsis-horizontal" size={22} color={c.textSecondary}/>
      </View>
      <Text style={styles.meta}>{user.email}</Text>
      <View style={styles.flags}>
        <Text style={[styles.flag,styles.roleText,{backgroundColor:c.primaryPale}]}>{roleLabel(user.role)}</Text>
        <Text style={[styles.flag,status==='Active'?{color:c.income,backgroundColor:c.incomePale}:status==='Pending'?{}:styles.flagBad]}>{status}</Text>
      </View>
    </Card>
  </PressableScale>;
}

function EditDialog({user,onClose,onDone}:{user:AdminUser;onClose:()=>void;onDone:()=>void}){
  const styles=useStyles(makeStyles);
  const [firstName,first]=useState(user.firstName??''),[lastName,last]=useState(user.lastName??'');
  const [phone,mobile]=useState(user.phone??''),[shopName,shop]=useState(user.shopName??'');
  const [busy,setBusy]=useState(false),[error,fail]=useState('');
  const submit=async()=>{
    if(busy)return;
    setBusy(true);
    try{
      const res=await editAccount(user.id,{firstName,lastName,phone,shopName});
      if(res.kind==='ok'){onDone();return}
      if(!handleForbidden(res))fail(failureText(res,'Unable to save. Check the account details.'));
    }catch{fail('Unable to save. Please retry.')}finally{setBusy(false)}
  };
  return <FormModal title="Edit account" onClose={onClose}>
    <Text style={styles.meta}>{user.email}</Text>
    <TextField label="First name" value={firstName} onChangeText={first} maxLength={80}/>
    <TextField label="Last name" value={lastName} onChangeText={last} maxLength={80}/>
    <TextField label="Mobile number" value={phone} onChangeText={mobile} keyboardType="phone-pad" maxLength={24}/>
    {phone!==(user.phone??'')&&<Text style={styles.hint}>Changing the mobile number signs this user out.</Text>}
    <TextField label="Shop name" value={shopName} onChangeText={shop} maxLength={120}/>
    {!!error&&<Text style={styles.error}>{error}</Text>}
    <SubmitButton label="Save changes" onPress={submit} busy={busy} disabled={busy||!firstName.trim()|| (phone!==(user.phone??'')&&!/^\d{10}$/.test(phone.trim()))}/>
  </FormModal>;
}

function ActionButton({ label, onPress, danger, disabled }: { label: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.action, danger && styles.actionDanger, disabled && {opacity:0.45}]}>
      <Text style={[styles.actionText, danger && { color: colors.expense }]}>{label}</Text>
    </PressableScale>
  );
}

function FormModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <Overlay visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </PressableScale>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Overlay>
  );
}

function SubmitButton({ label, onPress, disabled, busy, danger }: { label: string; onPress: () => void; disabled: boolean; busy: boolean; danger?: boolean }) {
  const styles = useStyles(makeStyles);
  return <Button label={label} onPress={onPress} disabled={disabled} loading={busy} style={danger ? styles.submitDanger : undefined} />;
}

function AdminUsersScreen(){
  return <AdminScreen title="All Users" backTo="/home"><Directory/></AdminScreen>;
}

function Directory(){
  const c=useTheme(),styles=useStyles(makeStyles);
  const [text,search]=useState(''),[q,setQuery]=useState('');
  const [filters,apply]=useState(clearFilters),[draft,change]=useState(clearFilters);
  const [filtering,showFilters]=useState(false);
  const [page,go]=useState(0),[revision,refresh]=useState(0);
  const [result,setResult]=useState<Page<AdminUser>>();
  const [loading,setLoading]=useState(true),[error,fail]=useState('');
  const [dialog,setDialog]=useState<Dialog>(null);
  const [staffDraft,prefill]=useState<DirectoryDraft>();
  useFocusEffect(useCallback(()=>{
    let active=true;
    void getToken().then(token=>{
      if(!active)return;
      const next=takeDirectory(token);
      if(next?.add){prefill(next);setDialog({kind:'add'});}
      else if(next)search(next.name);
    }).catch(()=>{});
    return ()=>{active=false;};
  },[]));
  const close=()=>{prefill(undefined);setDialog(null);};
  const reload=()=>{close();refresh(v=>v+1)};
  const filtered=!!q||Object.values(filters).some(Boolean);
  useEffect(()=>{
    const timer=setTimeout(()=>{go(0);setQuery(text.trim())},300);
    return ()=>clearTimeout(timer);
  },[text]);
  useFocusEffect(useCallback(()=>{
    let active=true;
    setLoading(true);fail('');
    const request=new AbortController();
    fetchAdminUsers(page,25,{q,...filters},request.signal).then(res=>{
      if(!active)return;
      if(res.kind==='ok'){
        if(page>0&&!res.data.items.length){go(Math.max(0,res.data.totalPages-1));return}
        setResult(res.data);
      }else{
        setResult(undefined);
        if(!handleForbidden(res))fail(failureText(res));
      }
    }).catch(()=>{if(active){setResult(undefined);fail('Unable to load accounts.')}})
      .finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false;request.abort();setDialog(null);showFilters(false);setResult(undefined)};
  },[page,q,filters,revision]));

  const toggle=(u:AdminUser)=>{
    const label=u.enabled?'Disable':'Enable';
    Alert.alert(label+' account?',u.enabled?'This user will be signed out and blocked from signing in.':'This user can sign in again.',[
      {text:'Cancel',style:'cancel'},
      {text:label,onPress:async()=>{
        const res=await setUserEnabled(u.id,!u.enabled);
        if(res.kind==='ok')reload();
        else if(!handleForbidden(res))Alert.alert('Could not update',failureText(res));
      }}
    ]);
  };
  const user=dialog?.kind==='view'?dialog.user:null;
  const dateValid=!draft.created||(/^\d{4}-\d{2}-\d{2}$/.test(draft.created)&&
    !Number.isNaN(Date.parse(draft.created))&&new Date(draft.created).toISOString().slice(0,10)===draft.created);
  return <>
    <View style={{paddingHorizontal:space.sm,gap:space.xs}}>
      <View style={styles.rowTop}>
        <Text style={styles.name}>{filtered?'Matching accounts':'Registered accounts'} ? {result?.totalItems??'?'}</Text>
        <PressableScale accessibilityRole="button" accessibilityLabel="Add staff user" onPress={()=>setDialog({kind:'add'})} style={styles.addBtn}>
          <Ionicons name="person-add-outline" size={20} color={c.onPrimary}/>
        </PressableScale>
      </View>
      <TextField label="Search accounts" placeholder="Name, mobile, email or shop" value={text} onChangeText={search}
        autoCapitalize="none" autoCorrect={false} maxLength={120}
        rightElement={<PressableScale accessibilityLabel="Filters" accessibilityRole="button" style={styles.closeBtn}
          onPress={()=>{change(filters);showFilters(true)}}><Ionicons name="options-outline" size={24} color={c.primary}/></PressableScale>}/>
      {filtered&&<View style={styles.rowTop}>
        <Text style={[styles.meta,{flex:1}]}>{[filters.role&&roleLabel(filters.role as AdminUser['role']),filters.status,filters.created].filter(Boolean).join(' ? ')}</Text>
        <ActionButton label="Clear" onPress={()=>{search('');setQuery('');apply(clearFilters);go(0)}}/>
      </View>}
    </View>
    {error?<ErrorNote message={error} expired={false} onRetry={reload}/>:null}
    <FlatList initialNumToRender={6} maxToRenderPerBatch={6} windowSize={5} key={page} data={result?.items??[]} keyExtractor={u=>u.id} contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled" refreshing={loading&&!!result} onRefresh={reload}
      renderItem={({item})=><UserRow user={item} open={()=>setDialog({kind:'view',user:item})}/>}
      ListEmptyComponent={loading?<View accessibilityLabel="Loading accounts" style={{gap:12}}><Skeleton height={108}/><Skeleton height={108}/><Skeleton height={108}/></View>:error?undefined:<EmptyState icon="people-outline" title="No accounts found" body="Try another search or clear the filters."/>}/>
    {result&&result.totalPages>1&&<View style={[styles.rowTop,{padding:10,flexWrap:'wrap'}]}>
      <ActionButton label="Previous" disabled={page===0} onPress={()=>go(Math.max(0,page-1))}/>
      <Text style={styles.meta}>{page+1} / {result.totalPages}</Text>
      <ActionButton label="Next" disabled={!result.hasNext} onPress={()=>{if(result.hasNext)go(page+1)}}/>
    </View>}
    {filtering&&<FormModal title="Filters" onClose={()=>showFilters(false)}>
      <Text style={styles.meta}>Role</Text>
      <View style={styles.flags}>{(['','SUPER_ADMIN','ADMIN','GENERAL_USER','USER','STAFF'] as const).map(role=>
        <Chip key={role} selected={draft.role===role} label={role?roleLabel(role):'All roles'} onPress={()=>change({...draft,role})}/>)}</View>
      <Text style={styles.meta}>Status</Text>
      <View style={styles.flags}>{['','active','pending','locked','disabled'].map(status=>
        <Chip key={status} selected={draft.status===status} label={status?status[0].toUpperCase()+status.slice(1):'All statuses'} onPress={()=>change({...draft,status})}/>)}</View>
      <TextField label="Created on (India time)" placeholder="YYYY-MM-DD" value={draft.created}
        onChangeText={created=>change({...draft,created})} maxLength={10} error={dateValid?null:'Enter a valid date as YYYY-MM-DD.'}/>
      <Button label="Apply filters" disabled={!dateValid} onPress={()=>{go(0);apply(draft);showFilters(false)}}/>
      <ActionButton label="Reset filters" onPress={()=>change(clearFilters)}/>
    </FormModal>}
    {user&&<FormModal title={user.name||'Account details'} onClose={close}>
      <Text selectable style={styles.meta}>{user.email}</Text>
      <Text selectable style={styles.meta}>{user.phone||'No mobile number'}</Text>
      <Text style={styles.meta}>{roleLabel(user.role)} ? {statusOf(user)}</Text>
      {!!user.shopName&&<Text style={styles.meta}>Shop ? {user.shopName}</Text>}
      <Text style={styles.meta}>Registered ? {new Date(user.createdAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</Text>
      <Text style={styles.meta}>Last login ? {user.lastLoginAt?new Date(user.lastLoginAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'Never'}</Text>
      {user.mustChangePassword&&<Text style={styles.hint}>Password change required</Text>}
      {user.role!=='SUPER_ADMIN'&&<>
        <Button label="Edit account" onPress={()=>setDialog({kind:'edit',user})}/>
        <ActionButton label={user.enabled?'Disable account':'Enable account'} onPress={()=>toggle(user)}/>
        <ActionButton label="Reset password" onPress={()=>setDialog({kind:'reset',user})}/>
        <ActionButton danger label="Delete account" onPress={()=>setDialog({kind:'delete',user})}/>
      </>}
    </FormModal>}
    {dialog?.kind==='edit'&&<EditDialog user={dialog.user} onClose={close} onDone={reload}/>}
    {dialog?.kind==='add'&&<AddStaffDialog draft={staffDraft} onClose={close} onDone={reload}/>}
    {dialog?.kind==='reset'&&<ResetDialog user={dialog.user} onClose={reload}/>}
    {dialog?.kind==='delete'&&<DeleteDialog user={dialog.user} onClose={close} onDone={reload}/>}
  </>;
}

function AddStaffDialog({ draft,onClose, onDone }: { draft?:DirectoryDraft; onClose: () => void; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const [name, setName] = useState(draft?.name??'');
  const [phone, setPhone] = useState(draft?.phone??'');
  const [email, setEmail] = useState(draft?.email??'');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = validatePasswordRules(password);
  const valid = name.trim().length > 0 && phone.trim().length > 0 && /\S+@\S+\.\S+/.test(email.trim()) && rules.ok;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await createStaffUser({ name: name.trim(), phone: phone.trim(), email: email.trim(), temporaryPassword: password });
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      Alert.alert('Staff user created', 'They must set a new password the first time they log in.');
      onDone();
      return;
    }
    if (handleForbidden(res)) return;
    setError(failureText(res, 'Could not create the user.'));
  };

  return (
    <FormModal title="Add staff user" onClose={onClose}>
      <TextField label="Name" value={name} onChangeText={setName} placeholder="Full name" />
      <TextField label="Phone" value={phone} onChangeText={setPhone} placeholder="Phone number" keyboardType="phone-pad" />
      <TextField label="Email" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" />
      <PasswordField label="Temporary password" value={password} onChangeText={setPassword} placeholder="At least 10 characters, letters and numbers" />
      {password.length > 0 && !rules.ok ? <Text style={styles.hint}>{rules.problems.join(', ')}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <SubmitButton label="Create staff user" onPress={submit} disabled={!valid} busy={busy} />
    </FormModal>
  );
}

function ResetDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = validatePasswordRules(password);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await resetUserPassword(user.id, password);
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      Alert.alert('Password reset', 'Give them the temporary password. They must change it at their next login.');
      onClose();
      return;
    }
    if (handleForbidden(res)) return;
    setError(failureText(res, 'Could not reset the password.'));
  };

  return (
    <FormModal title={`Reset password: ${user.name || user.email}`} onClose={onClose}>
      <PasswordField label="New temporary password" value={password} onChangeText={setPassword} placeholder="At least 10 characters, letters and numbers" />
      {password.length > 0 && !rules.ok ? <Text style={styles.hint}>{rules.problems.join(', ')}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <SubmitButton label="Reset password" onPress={submit} disabled={!rules.ok} busy={busy} />
    </FormModal>
  );
}

function DeleteDialog({ user, onClose, onDone }: { user: AdminUser; onClose: () => void; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await deleteUser(user.id, password, reason.trim());
    setBusy(false);
    if (res.kind === 'ok') {
      haptic.success();
      Alert.alert('User deleted', 'The account and its data were permanently deleted.');
      onDone();
      return;
    }
    if (handleForbidden(res)) return;
    setError(failureText(res, 'Could not delete the user.'));
  };

  return (
    <FormModal title={`Delete ${user.name || user.email}?`} onClose={onClose}>
      <Text style={styles.warn}>
        This permanently deletes this account and all of its data. Ledger entries they made stay in the books without their name. This cannot be undone.
      </Text>
      <TextField label="Reason" value={reason} onChangeText={setReason} placeholder="Why is this account being deleted?" maxLength={300} multiline />
      <PasswordField label="Your password" value={password} onChangeText={setPassword} placeholder="Your own admin password" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <SubmitButton label="Delete permanently" danger onPress={submit} disabled={reason.trim().length === 0 || password.length === 0} busy={busy} />
    </FormModal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  list: { width:'100%',maxWidth:840,alignSelf:'center', paddingHorizontal: 20, paddingTop: space.xs, gap: 12, paddingBottom: space.md },
  row: { padding: space.sm, gap: space.xs },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs },
  name: { flex: 1, fontWeight: fonts.semiBold, fontSize: typeScale.body, color: colors.textPrimary },
  roleText: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: colors.primaryDark },
  meta: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flag: { fontWeight: fonts.medium, fontSize: typeScale.caption, color: colors.textSecondary, backgroundColor: colors.surface, paddingHorizontal: space.xs, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  flagBad: { color: colors.expense, backgroundColor: colors.expensePale },
  action: { minHeight: 44, paddingHorizontal: 20, borderRadius: 16, backgroundColor: colors.primaryPale, alignItems: 'center', justifyContent: 'center' },
  actionDanger: { backgroundColor: colors.expensePale },
  actionText: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, color: colors.primaryDark },
  addBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
  more: { marginTop: space.xs },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: space.sm, maxHeight: '90%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs, gap: space.xs },
  sheetTitle: { flex: 1, fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  submitDanger: colors.blackTheme ? {backgroundColor:colors.card, borderColor:colors.expense} : {backgroundColor: colors.expense},
  hint: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary },
  error: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.expense },
  warn: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textPrimary, backgroundColor: colors.expensePale, padding: 12, borderRadius: 16 },
});

export default withScreen(AdminUsersScreen, { bottom:true });
