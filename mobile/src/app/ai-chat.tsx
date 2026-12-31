import {useMicWindow} from '../useMicWindow';
import {scale as typeScale} from '../typography';
import { space } from '../ui/designTokens';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { withScreen, ScreenHeader, HeaderTitle } from '../ui/Screen';
import {incomeRows} from '../incomeStore';
import {incomeQuestion,incomeStats} from '../incomeStats';
import {useWhoAmI} from '../useRole';
import {cleanChatText,localizedAnswer,directEntry,plan,language,words,sensitive,type Lang} from '../assistantPlan';
import {interpret,type Conversation} from '../assistantConversation';
import {decision} from '../assistantTools';
import {prepare,type Review} from '../assistantActions';
import {useThemeMode} from '../themeMode';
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

const SUGGESTIONS = {
  'en-IN':['Show today’s expenses','Open Dashboard','Show my notes'],
  'hi-IN':['आज का खर्च दिखाओ','डैशबोर्ड खोलो','मेरे नोट'],
  'kn-IN':['ಇಂದು ಖರ್ಚು ತೋರಿಸಿ','ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಿರಿ','ನನ್ನ ಟಿಪ್ಪಣಿ']
};
const OFFLINE_TEXT = "I couldn't reach the server. Check your connection and try again.";
const SESSION_TEXT = 'Your session has expired. Please log in again.';

function displayHistory(rows:ChatMessage[]){
  let lang:Lang='en-IN';
  return rows.map(row=>{
    if(row.role==='user'){
      lang=language(row.text);
      return {...row,text:cleanChatText(row.text)};
    }
    return {...row,text:localizedAnswer(row.text,lang)};
  });
}

function AiChatScreen() {
  const who=useWhoAmI(),role=who.role;
  const {setColorTheme}=useThemeMode();
  const [locale,setLocale]=useState<Lang>('en-IN');
  const [pending,setPending]=useState<(Review & {request:ReturnType<typeof plan>;key:string;lang:Lang;repeated:boolean;expires:number;person?:string;destination?:'/transactions'|'/daily-income'})>();
  const busy=useRef(false),started=useRef(false);
  const memory=useRef<Conversation>({});
  const detected=useRef<Lang|undefined>(undefined);
  const recent=useRef(new Map<string,number>());
  const [retry,setRetry]=useState('');
  const [receipt,setReceipt]=useState<'/transactions'|'/daily-income'>();
  const focused=useRef(false);
  useEffect(()=>{
    memory.current={};recent.current.clear();started.current=false;
    setPending(undefined);setRetry('');setMessages([]);setInput('');setReceipt(undefined);
  },[role,who.email]);
  const [listening,setListening]=useState(false);
  const mic=useMicWindow(setListening,()=>{
    Alert.alert(words(locale,'Speech not recognized','आवाज़ समझ नहीं आई','ಮಾತು ಅರ್ಥವಾಗಲಿಲ್ಲ'),
      words(locale,'Check the selected language or type your request.','भाषा जांचें या लिखें।','ಭಾಷೆ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.'));
  });
  const listeningHere=mic.active;
  const speechScore=useRef<number|undefined>(undefined);
  useFocusEffect(useCallback(()=>{
    focused.current=true;
    return ()=>{
      focused.current=false;
      mic.cancel();
      setPending(undefined);stopSpeaking();
    };
  },[role,who.email]));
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
  const testing=useRef(false);
  const [micResult,setMicResult]=useState('');
  useEffect(()=>{setMicResult('');},[who.email]);

  const sendRef = useRef<(text: string) => void>(() => {});
  useEffect(() => {
    let live = true;
    void loadVoiceReplies().then((on) => { if (live) setVoiceOn(on); });
    return () => { live = false; stopSpeaking(); };
  }, []);
  useSpeechRecognitionEvent('languagedetection',event=>{
    if(!listeningHere.current||event.confidence<0.8)return;
    const code=event.detectedLanguage.split('-')[0];
    if(code==='hi'||code==='kn'||code==='en')detected.current=code==='hi'?'hi-IN':code==='kn'?'kn-IN':'en-IN';
  });
  useSpeechRecognitionEvent('result', (event) => {
    if(!listeningHere.current)return;
    const transcript = event.results[0]?.transcript;
    if (!transcript?.trim()) return;
    mic.result(event.isFinal);
    if(testing.current){
      if(event.isFinal){
        testing.current=false;
        const lang=language(transcript,detected.current??locale);
        detected.current=undefined;
        setLocale(lang);
        const heard=words(lang,'I heard','मैंने सुना','ನಾನು ಕೇಳಿದ್ದು');
        const result=sensitive(transcript)?words(lang,'Private speech hidden.','निजी जानकारी छिपाई गई।','ಖಾಸಗಿ ಮಾಹಿತಿ ಮರೆಮಾಡಲಾಗಿದೆ.'):heard+' “'+transcript+'”';
        setMicResult(result);
        if(voiceOn)speakText(words(lang,'I can hear you. Nothing was saved.','आपकी आवाज़ आ रही है। कुछ भी सेव नहीं किया।','ನಿಮ್ಮ ಮಾತು ಕೇಳಿಸುತ್ತಿದೆ. ಏನೂ ಉಳಿಸಿಲ್ಲ.'),lang);
      }
      return;
    }
    setInput(transcript);
    if (event.isFinal) {

      const confidence=event.results[0]?.confidence;
      speechScore.current=confidence>0&&confidence<=1?Math.round(confidence*100):undefined;
      sendRef.current(transcript);
      detected.current=undefined;
      speechScore.current=undefined;
    }
  });
  const toggleListening = async (testOnly=false) => {
    if (busy.current)return;
    if (listening) {
      mic.stop();
      return;
    }
    if(listeningHere.current)return;
    setMicResult('');
    stopSpeaking();
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', `Allow microphone access to talk to ${AI_NAME}.`);
      return;
    }
    if(!focused.current||listeningHere.current)return;
    testing.current=testOnly;
    detected.current=undefined;
    mic.start(()=>ExpoSpeechRecognitionModule.start({lang:locale,interimResults:true,androidIntentOptions:{
      EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS:1600,
      EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS:1100,
      EXTRA_ENABLE_LANGUAGE_SWITCH:'balanced',EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES:['en-IN','hi-IN','kn-IN']
    }}));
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
        : SUGGESTIONS[locale];

  useEffect(() => {
    let live=true;
    void collectionViewer().then(async id=>{
      const key='chat-search:'+id;
      const cached=await getSyncMeta(key);
      if(live&&!started.current&&cached)setMessages(displayHistory(JSON.parse(cached)));
      const current=await fetchHistory(50);
      if(live&&await collectionViewer()===id){
        if(!started.current)setMessages(displayHistory(current));
        await setSyncMeta(key,JSON.stringify(current));
      }
    }).catch(()=>{});
    return ()=>{live=false;};
  }, [role,who.email]);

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
    async (raw: string, suggestion=false) => {
      const text = raw.trim();
      if (!text || thinking || busy.current) return;
      busy.current=true;started.current=true;
      const english=/\b(spent|add|record|please|actually|change|make it|open|show|how much|what|another|returned|gave)\b/i.test(text);
      const lang=language(text,detected.current??(english?'en-IN':pending?.lang??locale));
      if(lang!==locale)setLocale(lang);
      const w=(en:string,hi:string,kn:string)=>words(lang,en,hi,kn);
      const context=memory.current;
      const replyLocal=(answer:string,speech=answer)=>{
        if(context!==memory.current)return;
        setMessages(m=>[...m,{id:newMessageId(),role:'assistant',text:answer}]);
        if(voiceOn&&speech)speakText(speech,lang);
      };
      let key=text.toLowerCase().replace(/[,.!?।]+(?=\s|$)/g,'').replace(/\s+/g,' ').trim();
      const confirm=!suggestion&&/^(yes|yes please|yes save|confirm|save|save it|हाँ|हां|पुष्टि|पुष्टि करें|ಹೌದು|ಉಳಿಸಿ|ದೃಢೀಕರಿಸಿ)$/.test(key);
      const cancel=/^(no|cancel|cancel that request|cancel that|never mind|नहीं|रद्द|रद्द करें|ಬೇಡ|ಇಲ್ಲ|ರದ್ದುಮಾಡಿ)$/.test(key);
      const recognized=speechScore.current;
      let action:ReturnType<typeof plan>;
      try {
        const turn=interpret(text,lang,role,{...context,pending:pending?.request?.kind==='payment'&&pending.expires>Date.now()?pending.request:undefined});
        action=turn.action;
        if(action?.kind==='payment')key=[action.book,action.name,action.amount,action.category,action.expense,action.payment,action.period].join('|').toLowerCase();
        const remember=(request:ReturnType<typeof plan>)=>{
          if(request?.kind==='payment'){
            context.previous=request;
            if(request.book==='personal')context.person=request.name;
            else {context.person=undefined;context.transfer=undefined;}
          }else if(request?.kind==='friend'){context.person=request.name;context.transfer=undefined;}
          else if(request?.kind==='change'&&context.previous){
            if(request.remove){context.previous=undefined;context.id=undefined;}
            else context.previous={...context.previous,amount:request.amount??context.previous.amount,
              category:request.category??context.previous.category,payment:(request.payment as typeof context.previous.payment)??context.previous.payment};
          }
        };
        stopSpeaking();
        haptic.light();
        if(action||confirm||cancel)inputRef.current?.blur();
        else inputRef.current?.focus();
        setReceipt(undefined);setRetry('');setMicResult('');
        setResponded(true);
        setInput('');
        setMessages((m) => [...m, { id: newMessageId(), role: 'user', text:sensitive(text)?w('Private request','निजी अनुरोध','ಖಾಸಗಿ ವಿನಂತಿ'):text }]);
        setThinking(true);
        scrollEnd();
        setPending(undefined);
        context.draft=cancel?undefined:turn.draft;
        if(turn.question&&!confirm&&!cancel){replyLocal(turn.question);return;}
        if(confirm||cancel){
          if(!pending||cancel||pending.expires<Date.now()){
            replyLocal(w('No action taken.','कोई बदलाव नहीं किया।','ಯಾವುದೇ ಬದಲಾವಣೆ ಆಗಿಲ್ಲ.'));return;
          }
          if(recognized!==undefined&&recognized<75){
            setPending(pending);replyLocal(w('Tap Confirm to continue.','पुष्टि बटन दबाएं।','ದೃಢೀಕರಣ ಬಟನ್ ಒತ್ತಿರಿ.'));return;
          }
          const result=await pending.run(pending.repeated);
          recent.current.set(pending.key,Date.now());
          if(context!==memory.current)return;
          remember(pending.request);
          if(pending.destination)setReceipt(pending.destination);
          replyLocal(result);return;
        }
        if(action){
          for(const [previous,at] of recent.current)if(Date.now()-at>=60000)recent.current.delete(previous);
          if(!/\banother\b|और एक|ಇನ್ನೊಂದು/i.test(text)&&recent.current.has(key)&&(action.kind==='payment'||action.kind==='change'||action.kind==='baki')){
            replyLocal(w('Already processed. No second entry added.','पहले ही दर्ज है। दोबारा नहीं जोड़ा।','ಈಗಾಗಲೇ ದಾಖಲಿಸಲಾಗಿದೆ. ಮತ್ತೆ ಸೇರಿಸಿಲ್ಲ.'));return;
          }
          if(recognized!==undefined&&decision(recognized,false)==='clarify'){
            replyLocal(w('Please repeat or type that command.','फिर से बोलें या लिखें।','ಮತ್ತೆ ಹೇಳಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.'));return;
          }
          const result=await prepare(action,lang,who,setColorTheme,id=>{context.id=id;},(id,friendId)=>{context.transfer={id,friendId};});
          if(typeof result==='string'){replyLocal(result);return;}
          const repeated=pending?.key===key&&action.kind==='payment';
          if(!focused.current||context!==memory.current)return;
          if(!suggestion&&action.kind==='open'&&decision(Math.min(result.score,recognized??100),false)==='execute'){
            context.page=action;await result.run(false);return;
          }
          if(!suggestion&&action.kind==='payment'&&action.book!=='personal'&&action.amount<10000&&
            (turn.confirmedFields||directEntry(action,text,recognized))&&decision(Math.min(turn.confirmedFields?92:result.score,recognized??100),false)==='execute'){
            const receiptText=await result.run(repeated);
            if(context!==memory.current)return;
            remember(action);
            recent.current.set(key,Date.now());
            setReceipt(action.book==='daily'?'/daily-income':'/transactions');
            replyLocal(receiptText);return;
          }
          const prompt=w('Shall I go ahead?','क्या मैं आगे बढ़ूँ?','ಮುಂದುವರಿಸಲೇ?');
          const note=repeated?w('One entry with a repeat note.','एक ही एंट्री में नोट जुड़ेगा।','ಒಂದೇ ದಾಖಲೆಗೆ ಟಿಪ್ಪಣಿ ಸೇರುತ್ತದೆ.'):'';
          setPending({...result,request:action,key,lang,repeated,
            person:action.kind==='friend'||(action.kind==='payment'&&action.book==='personal')?action.name:undefined,
            destination:action.kind==='payment'&&action.book!=='personal'?(action.book==='daily'?'/daily-income':'/transactions'):undefined,
            expires:Date.now()+120000});
          replyLocal([result.summary,note,prompt].filter(Boolean).join('\n'),
            result.private?prompt:result.summary+' '+note+' '+prompt);
          return;
        }
        if(/^(today['’]?s income|cash income this week)[?.!]?$/i.test(text)){
          setMessages(m=>[...m,{id:newMessageId(),role:'assistant',replyType:'CLARIFY',
            text:'Which income do you mean?',suggestions:['Shop '+text,'Personal '+text]}]);
          return;
        }
        const manual=incomeQuestion(text);
        if(manual){
          const rows=await incomeRows(role,manual.start,manual.end);
          const stats=incomeStats(manual.cash?rows.filter(r=>r.sourceId==='CASH'):rows);
          const period=manual.week&&role!=='STAFF'?w('this week','इस सप्ताह','ಈ ವಾರ'):w('today','आज','ಇಂದು');
          replyLocal((manual.cash?w('Cash','नकद','ನಗದು')+' ':'')+w('Daily income','दैनिक आय','ದೈನಂದಿನ ಆದಾಯ')+' · '+period+' · '+formatMoney(stats.total/100));
          return;
        }
        const intent = shopQuestion(text);
        if (intent) {
          const {start,end} = dayRange(istDateKey(Date.now()));
          const rows = await listCollectionBetween(start,end);
          const value = salesTotal(intent === 'cash' ? rows.filter(r=>sourceKey(r)==='CASH') : rows);
          replyLocal((intent==='cash'?w('Cash today','आज नकद','ಇಂದು ನಗದು'):w('Collection today','आज का संग्रह','ಇಂದಿನ ಸಂಗ್ರಹ'))+' · '+formatMoney(value));
          return;
        }
        const reply = await sendChat(text);
        if(context!==memory.current)return;
        const answer=localizedAnswer(reply.text,lang);
        const id = newMessageId();
        setAnimateId(id);
        if (voiceOn && answer) speakText(answer,lang);
        setMessages((m) => [
          ...m,
          {
            id,
            role: 'assistant',
            text: answer || "I don't have an answer for that yet.",
            replyType: reply.replyType,
            suggestions: reply.suggestions,
            cards: reply.cards,
          },
        ]);
      } catch (e) {
        if(context!==memory.current)return;
        if(!confirm&&!sensitive(text))setRetry(text);
        if(e instanceof Error&&e.message==='RECENT_ACTION'){
          replyLocal(w('Recent request detected. Check the ledger before retrying.','हाल ही में यह अनुरोध मिला। पहले रिकॉर्ड देखें।','ಹಿಂದಿನ ವಿನಂತಿ ಇದೆ. ಮೊದಲು ದಾಖಲೆ ಪರಿಶೀಲಿಸಿ.'));return;
        }
        if(action||confirm){replyLocal(w('Could not verify the action. Check the relevant screen before retrying.','फिर से प्रयास करने से पहले संबंधित स्क्रीन देखें।','ಮತ್ತೆ ಪ್ರಯತ್ನಿಸುವ ಮೊದಲು ಸಂಬಂಧಿತ ಪರದೆ ಪರಿಶೀಲಿಸಿ.'));return;}
        const errorText = e instanceof AuthError ? w(SESSION_TEXT,'फिर से लॉग इन करें।','ಮತ್ತೆ ಲಾಗಿನ್ ಮಾಡಿ.') : w(OFFLINE_TEXT,'सर्वर से संपर्क नहीं हुआ।','ಸರ್ವರ್ ಸಂಪರ್ಕ ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.');
        setMessages((m) => [...m, { id: newMessageId(), role: 'assistant', text:errorText, error: true }]);
      } finally {
        busy.current=false;
        setThinking(false);
        scrollEnd();
      }
    },
    [thinking, scrollEnd, role, voiceOn, pending, locale, who, setColorTheme],
  );
  sendRef.current = send;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScreenHeader style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale accessibilityRole="button" accessibilityLabel="Close chat" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={22} color={colors.textPrimary} />
        </PressableScale>
        <HeaderTitle>{AI_NAME}</HeaderTitle>
        <PressableScale accessibilityRole="button" accessibilityLabel="Test mic" disabled={listening||thinking}
          onPress={()=>void toggleListening(true)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:6}}>
          <Text style={{fontSize:typeScale.caption,color:colors.primary}}>{words(locale,'Test mic','माइक जाँचें','ಮೈಕ್ ಪರೀಕ್ಷೆ')}</Text>
        </PressableScale>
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
            <Text style={styles.dividerTitle}>{words(locale,'TODAY','आज','ಇಂದು')}</Text>
            <Text style={styles.dividerSub}>{words(locale,'Your personal finance conversation','आपकी वित्तीय बातचीत','ನಿಮ್ಮ ಹಣಕಾಸಿನ ಸಂಭಾಷಣೆ')}</Text>
          </View>
        }
        renderItem={({ item }) => query?<Text style={{color:colors.textPrimary,padding:12}}><Highlight text={item.text} query={query}/></Text>:<Bubble message={item} animate={item.id === animateId} onSuggestion={s=>void send(s,true)} />}
        ListFooterComponent={thinking ? <ThinkingDots /> : undefined}
        keyboardShouldPersistTaps="handled"
      />

      {!!micResult&&<View style={styles.chipRow}>
        <Text style={{color:colors.textPrimary,flex:1}} numberOfLines={3}>{micResult}</Text>
        <Chip selected={false} label={words(locale,'Done','ठीक है','ಸರಿ')} onPress={()=>{stopSpeaking();setMicResult('');}}/>
      </View>}
      {listening&&<View style={styles.chipRow}><ThinkingDots/><Text style={{color:colors.primary}}>
        {words(locale,'Listening…','सुन रही हूँ…','ಕೇಳುತ್ತಿದ್ದೇನೆ…')}</Text></View>}
      <View style={styles.chipRow}>
        {!!retry&&<Chip label={words(locale,'Review request','फिर से देखें','ಮತ್ತೆ ನೋಡಿ')} selected={false}
          onPress={()=>{setInput(retry);setRetry('');inputRef.current?.focus();}}/>}
        {pending?<><Chip label={words(pending.lang,'Confirm','पुष्टि करें','ದೃಢೀಕರಿಸಿ')} selected onPress={()=>send('confirm')}/>
          <Chip label={words(pending.lang,'Cancel','रद्द करें','ರದ್ದುಮಾಡಿ')} selected={false} onPress={()=>send('cancel')}/></>:receipt?<Chip selected label={words(locale,'View entries','एंट्री देखें','ದಾಖಲೆ ನೋಡಿ')} onPress={()=>router.push(receipt)}/>:bottomChips.map((s) => (
          <Chip key={s} label={s} selected={false} onPress={() => send(s,true)} />
        ))}
      </View>

      <View style={styles.chipRow}>
        {(['en-IN','hi-IN','kn-IN'] as const).map(l=><Chip key={l} selected={l===locale}
          label={words(l,'English','हिन्दी','ಕನ್ನಡ')} onPress={()=>{if(!listening)setLocale(l);}}/>)}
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
          placeholder={listening?words(locale,'Listening…','सुन रही हूँ…','ಕೇಳುತ್ತಿದ್ದೇನೆ…'):words(locale,'Ask '+AI_NAME+'…','आयरा से पूछें…','ಆಯ್ರಾಗೆ ಕೇಳಿ…')}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: space.xs },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: fonts.semiBold, fontSize: typeScale.heading, color: colors.textPrimary },
  list: { paddingHorizontal: 20, paddingBottom: space.sm },
  divider: { alignItems: 'center', marginVertical: space.sm },
  dividerTitle: { fontWeight: fonts.semiBold, fontSize: typeScale.caption, letterSpacing: 1.2, color: colors.textSecondary },
  dividerSub: { fontWeight: fonts.regular, fontSize: typeScale.caption, color: colors.textSecondary, marginTop: space.xxs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, paddingHorizontal: 20, paddingBottom: space.xs },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: 20, paddingTop: space.xs, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.cardBorder },
  plusBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 20, fontWeight: fonts.regular, color: colors.textPrimary, fontSize: typeScale.body },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryButton, alignItems: 'center', justifyContent: 'center' },
});

export default withScreen(AiChatScreen);
