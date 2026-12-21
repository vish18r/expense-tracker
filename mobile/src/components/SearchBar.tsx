import {useEffect,useRef,useState} from 'react';
import {Animated,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import {collectionViewer} from '../api/client';
import {useStyles, useTheme} from '../themeMode';
import {fonts, type Palette} from '../theme';
import {fold} from '../search';
import Chip from '../ui/Chip';

export function Highlight({text,query}:{text:string;query:string}){
  const styles=useStyles(makeStyles);
  const hay=fold(text);
  const mask=new Set<number>();
  for(const word of fold(query).split(/\s+/).filter(Boolean)){
    for(let i=hay.indexOf(word);i>=0;i=hay.indexOf(word,i+word.length)){
      for(let n=i;n<i+word.length;n++)mask.add(n);
    }
  }
  const parts=[];
  for(let i=0;i<text.length;){
    const on=mask.has(i);
    let end=i+1;
    while(end<text.length&&mask.has(end)===on)end++;
    parts.push(<Text key={i} style={on?styles.hit:undefined}>{text.slice(i,end)}</Text>);
    i=end;
  }
  return <Text>{parts}</Text>;
}

export default function SearchBar({onChange,empty=false,initial='',label='Search'}:{
  onChange:(q:string)=>void;empty?:boolean;initial?:string;label?:string;
}){
  const c=useTheme();
  const styles=useStyles(makeStyles);
  const [value,set]=useState(initial);
  const [focus,setFocus]=useState(false);
  const [recent,setRecent]=useState<string[]>([]);
  const route=label.replace(/[^a-z0-9-]/gi,'-');
  const key=useRef('');
  const input=useRef<React.ElementRef<typeof TextInput>>(null);
  const space=useRef(new Animated.Value(8)).current;
  useEffect(()=>{
    let alive=true;
    collectionViewer().then(async id=>{
      const k='search.history.'+id+'.'+route;
      const history=JSON.parse(await SecureStore.getItemAsync(k)??'[]');
      if(alive){key.current=k;setRecent(history);}
    }).catch(()=>{});
    return ()=>{alive=false;};
  },[route]);
  useEffect(()=>{
    const timer=setTimeout(()=>onChange(value.trim()),250);
    return ()=>clearTimeout(timer);
  },[value,onChange]);
  useEffect(()=>{
    Animated.timing(space,{toValue:focus?0:8,duration:180,useNativeDriver:false}).start();
  },[focus,space]);
  function store(items:string[]){
    setRecent(items);
    if(key.current)void SecureStore.setItemAsync(key.current,JSON.stringify(items)).catch(()=>{});
  }
  function submit(){
    const q=value.trim();
    if(q)store([q,...recent.filter(s=>s!==q)].slice(0,8));
    onChange(q);
  }
  function clear(){set('');onChange('');}
  return <Animated.View style={{marginHorizontal:space,marginVertical:8}}>
    <View style={styles.field}>
      <Ionicons name="search" color={c.textSecondary} size={20}/>
      <TextInput ref={input} style={styles.input} placeholder={label}
        accessibilityLabel={label} placeholderTextColor={c.textSecondary} value={value} maxLength={100} onChangeText={set}
        onFocus={()=>setFocus(true)} onBlur={()=>{setFocus(false);submit();}} returnKeyType="search" onSubmitEditing={submit}/>
      {!!value&&<Pressable accessibilityLabel="Clear search" onPress={clear} style={styles.clearBtn}>
        <Ionicons name="close-circle" size={22} color={c.textSecondary}/></Pressable>}
    </View>
    {focus&&!value&&recent.length>0&&<ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recent}>
      {recent.map(q=><Chip key={q} label={q} selected={false} style={styles.recentChip} onPress={()=>{set(q);onChange(q);}}/>)}
      <Pressable onPress={()=>store([])} style={styles.clearChip}><Text style={styles.clearText}>Clear</Text></Pressable>
    </ScrollView>}
    {empty&&!!value.trim()&&<Pressable onPress={clear} style={styles.emptyRow}>
      <Text style={styles.emptyText}>No results for “{value}” · Clear</Text></Pressable>}
  </Animated.View>;
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  hit: { backgroundColor: colors.primaryPale, color: colors.primaryPressed, fontFamily: fonts.bold },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.inputBackground, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, paddingLeft: 16, minHeight: 52 },
  input: { flex: 1, color: colors.textPrimary, fontFamily: fonts.regular, fontSize: 15, minHeight: 52, paddingHorizontal: 4 },
  clearBtn: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  recent: { gap: 8, paddingTop: 8 },
  recentChip: { minHeight: 36 },
  clearChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  clearText: { fontFamily: fonts.medium, fontSize: 13, color: colors.primary },
  emptyRow: { minHeight: 44, justifyContent: 'center', paddingTop: 4 },
  emptyText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
});
