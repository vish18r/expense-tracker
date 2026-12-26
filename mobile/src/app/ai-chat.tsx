import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import {incomeRows} from '../incomeStore';
import {incomeQuestion,incomeStats} from '../incomeStats';
import {useRole} from '../useRole';
import {apiFetch,collectionViewer} from '../api/client';
import {getSyncMeta,setSyncMeta} from '../db';
import type {Hit} from '../search';
import {Highlight} from '../components/SearchBar';
import {matcher} from '../search';
import { shopQuestion, salesTotal, dayRange, istDateKey, sourceKey } from '../collectionStats';
import { listCollectionBetween } from '../db';
import { formatMoney } from '../format';
import { AI_NAME } from '../brand';
import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import Chip from '../ui/Chip';
import { router,useLocalSearchParams,useFocusEffect } from 'expo-router';
import {fetchNotifications,changeNotices,useInbox} from '../api/notifications';
import {targetOf} from '../noticeModel';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStyles, useTheme } from '../themeMode';
import { fonts, type Palette } from '../theme';
import PressableScale from '../ui/PressableScale';
import { haptic } from '../ui/motion';
import Bubble from '../components/chat/Bubble';
import ThinkingDots from '../components/chat/ThinkingDots';
import { fetchHistory, newMessageId, sendChat, type ChatMessage } from '../api/ai';
import { AuthError } from '../api/client';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { isSpeechAvailable, loadVoiceReplies, saveVoiceReplies, speakText, stopSpeaking } from '../voice';

const SUGGESTIONS = ['Create a budget', 'How can I save more?', 'Analyze spending'];
const OFFLINE_TEXT = "I couldn't reach the server. Check your connection and try again.";
const SESSION_TEXT = 'Your session has expired. Please log in again.';

function AiChatScreen() {
  const role=useRole();
  const query = '';
  const {notice,thread='personal'}=useLocalSearchParams<{notice?:string;thread?:string}>();
  const {rows}=useInbox();
  const [responded,setResponded]=useState(false);
  const insight=rows.find(n=>n.id===notice);
  useFocusEffect(useCallback(()=>{
    let active=true;
    const read=(list:typeof rows)=>{
      if(active)changeNotices('read',list.filter(n=>n.type==='AI_INSIGHT'&&(targetOf(n).conversationId||'personal')===thread));
    };
    read(rows);
    void fetchNotifications('ai').then(list=>{
      read(list);
      if(active&&notice&&!list.some(n=>n.id===notice))router.replace('/notifications');
    }).catch(()=>{});
    return ()=>{active=false};
  },[thread,notice]));
  const matches=matcher(query);
  const colors = useTheme();
  const styles = useStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [animateId, setAnimateId] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Voice: speak to the assistant with the mic, and hear her replies read aloud.
  const [voiceOn, setVoiceOn] = useState(true);
  const [listening, setListening] = useState(false);
  const sendRef = useRef<(text: string) => void>(() => {});
  useEffect(() => {
    let live = true;
    void loadVoiceReplies().then((on) => { if (live) setVoiceOn(on); });
    return () => { live = false; stopSpeaking(); };
  }, []);
  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results[0]?.transcript;
    if (!transcript) return;
    setInput(transcript);
    if (event.isFinal) {
      setListening(false);
      sendRef.current(transcript);
    }
  });
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', () => setListening(false));
  const toggleListening = async () => {
    if (listening) {
      ExpoSpeechRecognitionModule.stop();
      setListening(false);
      return;
    }
    stopSpeaking();
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', `Allow microphone access to talk to ${AI_NAME}.`);
      return;
    }
    setListening(true);
    ExpoSpeechRecognitionModule.start({ lang: 'en-IN', interimResults: true });
  };
  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    void saveVoiceReplies(next);
    if (!next) stopSpeaking();
    else if (!isSpeechAvailable()) {
      Alert.alert('Voice replies', `${AI_NAME}'s voice needs the latest app update. You can still talk to her with the mic.`);
    }
  };

  // The latest assistant reply decides the bottom chips. A clarify reply shows its chips inline instead.
  const lastReply = [...messages].reverse().find((m) => m.role === 'assistant' && !m.error);
  const bottomChips =
    lastReply?.replyType === 'CLARIFY'
      ? []
      : lastReply?.suggestions && lastReply.suggestions.length > 0
        ? lastReply.suggestions
        : SUGGESTIONS;

  useEffect(() => {
    let live=true;
    void collectionViewer().then(async id=>{
      const key='chat-search:'+id;
      const cached=await getSyncMeta(key);
      if(live&&cached)setMessages(JSON.parse(cached));
      const current=await fetchHistory(50);
      if(live&&await collectionViewer()===id){
        setMessages(current);
        await setSyncMeta(key,JSON.stringify(current));
      }
    }).catch(()=>{});
    return ()=>{live=false;};
  }, []);

  const [older,setOlder]=useState<ChatMessage[]>([]);
  useEffect(()=>{
    let live=true;
    setOlder([]);
    if(query)void apiFetch<Hit[]>('/api/search?scope=Chat&q='+encodeURIComponent(query)).then(rows=>{
      if(live)setOlder(rows.reverse().filter(r=>!messages.some(m=>m.text===r.title)).map(r=>({
        id:r.id,text:r.title,role:r.detail==='USER'?'user':'assistant'
      })));
    }).catch(()=>{});
    return ()=>{live=false;};
  },[query,messages]);
  const selected=insight&&messages.find(m=>m.id===targetOf(insight).id);
  const focus:ChatMessage[]=insight&&!selected&&!responded?[{id:'notice-'+insight.id,role:'assistant',text:insight.body}]:[];
  const shown=[...older,...messages.filter(x=>matches(x.text))];
  const scrollEnd = useCallback(() => listRef.current?.scrollToEnd({ animated: false }), []);
  const targetIndex=selected&&!responded?shown.indexOf(selected):-1;
  const position=()=>{
    if(targetIndex<0)scrollEnd();
    else listRef.current?.scrollToIndex({index:targetIndex,animated:false,viewPosition:0.5});
  };

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || thinking) return;
      stopSpeaking();
      haptic.light();
      // Tapping the send button takes focus away from the text box; take it back so the keyboard stays open.
      inputRef.current?.focus();
      setResponded(true);
      setInput('');
      setMessages((m) => [...m, { id: newMessageId(), role: 'user', text }]);
      setThinking(true);
      scrollEnd();
      try {
        if(/^(today['’]?s income|cash income this week)[?.!]?$/i.test(text)){
          setMessages(m=>[...m,{id:newMessageId(),role:'assistant',replyType:'CLARIFY',
            text:'Which income do you mean?',suggestions:['Shop '+text,'Personal '+text]}]);
          return;
        }
        const manual=incomeQuestion(text);
        if(manual){
          const rows=await incomeRows(role,manual.start,manual.end);
          const stats=incomeStats(manual.cash?rows.filter(r=>r.sourceId==='CASH'):rows);
          const period=manual.week&&role!=='STAFF'?'this week':'today';
          setMessages(m=>[...m,{id:newMessageId(),role:'assistant',
            text:(role==='STAFF'?'Your ':'Shop ')+(manual.cash?'cash ':'')+'daily income '+period+' · '+formatMoney(stats.total/100)}]);
          return;
        }
        const intent = shopQuestion(text);
        if (intent) {
          const {start,end} = dayRange(istDateKey(Date.now()));
          const rows = await listCollectionBetween(start,end);
          const value = salesTotal(intent === 'cash' ? rows.filter(r=>sourceKey(r)==='CASH') : rows);
          setMessages(m=>[...m,{id:newMessageId(),role:'assistant',
            text:`Shop ${intent === 'cash' ? 'cash' : 'collection'} today · ${formatMoney(value)}`}]);
          return;
        }
        const reply = await sendChat(text);
        const id = newMessageId();
        setAnimateId(id);
        if (voiceOn && reply.text) speakText(reply.text);
        setMessages((m) => [
          ...m,
          {
            id,
            role: 'assistant',
            text: reply.text || "I don't have an answer for that yet.",
            replyType: reply.replyType,
            suggestions: reply.suggestions,
            cards: reply.cards,
          },
        ]);
      } catch (e) {
        const text = e instanceof AuthError ? SESSION_TEXT : OFFLINE_TEXT;
        setMessages((m) => [...m, { id: newMessageId(), role: 'assistant', text, error: true }]);
      } finally {
        setThinking(false);
        scrollEnd();
      }
    },
    [thinking, scrollEnd, role, voiceOn],
  );
  sendRef.current = send;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScreenHeader style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close chat" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>{AI_NAME}</HeaderTitle>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={voiceOn ? `Turn off ${AI_NAME}'s voice` : `Turn on ${AI_NAME}'s voice`}
          onPress={toggleVoice}
          style={styles.iconBtn}
        >
          <Ionicons name={voiceOn ? 'volume-high' : 'volume-mute'} size={22} color={voiceOn ? colors.primary : colors.textSecondary} />
        </PressableScale>
      </ScreenHeader>

      <FlatList
        ref={listRef}
        data={[...shown,...focus]}
        onScrollToIndexFailed={({averageItemLength,index})=>{
          listRef.current?.scrollToOffset({offset:averageItemLength*index,animated:false});
        }}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={position}
        ListHeaderComponent={
          <View style={styles.divider}>
            <Text style={styles.dividerTitle}>TODAY</Text>
            <Text style={styles.dividerSub}>Your personal finance conversation</Text>
          </View>
        }
        renderItem={({ item }) => query?<Text style={{color:colors.textPrimary,padding:12}}><Highlight text={item.text} query={query}/></Text>:<Bubble message={item} animate={item.id === animateId} onSuggestion={send} />}
        ListFooterComponent={thinking ? <ThinkingDots /> : undefined}
        keyboardShouldPersistTaps="handled"
      />

      <View style={styles.chipRow}>
        {bottomChips.map((s) => (
          <Chip key={s} label={s} selected={false} onPress={() => send(s)} />
        ))}
      </View>

      <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={listening ? 'Stop listening' : `Talk to ${AI_NAME}`}
          onPress={() => void toggleListening()}
          style={[styles.plusBtn, listening && { backgroundColor: colors.primary, borderColor: colors.primary }]}
        >
          <Ionicons name={listening ? 'stop' : 'mic'} size={22} color={listening ? colors.onPrimary : colors.primary} />
        </PressableScale>
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder={`Ask ${AI_NAME}...`}
          placeholderTextColor={colors.textSecondary}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => send(input)}
          returnKeyType="send"
          blurOnSubmit={false}
          multiline={false}
          accessibilityLabel="Message"
        />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={!input.trim() || thinking}
          onPress={() => send(input)}
          style={[styles.sendBtn, (!input.trim() || thinking) && { opacity: 0.5 }]}
        >
          <Ionicons name="arrow-up" size={20} color={colors.onPrimary} />
        </PressableScale>
      </View>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  list: { paddingHorizontal: 20, paddingBottom: 16 },
  divider: { alignItems: 'center', marginVertical: 16 },
  dividerTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, letterSpacing: 1.2, color: colors.textSecondary },
  dividerSub: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 8, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.cardBorder },
  plusBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 20, fontWeight: fonts.regular, color: colors.textPrimary, fontSize: typeScale.body },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
});

export default withScreen(AiChatScreen);
