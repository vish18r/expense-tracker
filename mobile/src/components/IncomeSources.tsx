import {scale as typeScale} from '../typography';
import { AppText as Text, AppTextInput as TextInput } from '../ui/AppText';
import { space } from '../ui/designTokens';
import { KeyboardAvoidingView, Platform } from 'react-native';
import Overlay from '../ui/Overlay';
import Animated from 'react-native-reanimated';
import { SheetHandle, useSheetDrag } from '../ui/sheetDrag';
import {useState} from 'react';
import { Alert, Pressable, View } from 'react-native';
import {randomUUID} from 'expo-crypto';
import {incomeDefaults,sourceIcons} from './IncomeSheet';
import {type IncomeSource,writeSources} from '../incomeStore';
import {collectionColors,fonts} from '../theme';
import {useTheme} from '../themeMode';
import type {Role} from '../menuItems';
import Button from './Button';

export function IncomeSources({items,role,close,refresh}:{items:IncomeSource[];role:Role|undefined;close:()=>void;refresh:()=>void}){
  const c=useTheme();
  const [id,setId]=useState('');
  const [name,setName]=useState('');
  const [icon,setIcon]=useState(sourceIcons[0]);
  const [color,setColor]=useState(collectionColors[0]);
  const [busy,setBusy]=useState(false);
  const line={flexDirection:'row' as const,gap:space.xs,alignItems:'center' as const,flexWrap:'wrap' as const};
  const label={color:c.textPrimary,fontSize: typeScale.body,fontWeight:fonts.medium};
  const heading={color:c.textPrimary,fontSize: typeScale.heading,fontWeight:fonts.semiBold};
  function edit(item?:IncomeSource){
    setId(item?.clientId??'');setName(item?.name??'');setIcon(item?.icon??sourceIcons[0]);setColor(item?.color??collectionColors[0]);
  }
  async function commit(rows:IncomeSource[]){
    if(busy)return;
    setBusy(true);
    try{await writeSources(rows,role);edit();refresh();}
    catch{Alert.alert('Could not update sources');}
    finally{setBusy(false);}
  }
  function save(){
    const trimmed=name.trim();
    if(!trimmed||[...incomeDefaults,...items].some(x=>x.clientId!==id&&x.name.toLowerCase()===trimmed.toLowerCase()))
      return Alert.alert('Choose a unique source name');
    const existing=items.find(x=>x.clientId===id);
    void commit([{name:trimmed,icon,color,clientId:id||randomUUID(),sort:existing?.sort??items.length,
      updatedAt:existing?.updatedAt??0,deletedAt:existing?.deletedAt??null}]);
  }
  function move(index:number,delta:number){
    const next=items.slice();
    const target=index+delta;
    if(target<0||target>=items.length)return;
    [next[index],next[target]]=[next[target],next[index]];
    void commit(next.map((x,sort)=>({...x,sort})).filter(x=>items[x.sort].clientId!==x.clientId));
  }
  function action(text:string,fn:()=>void){
    return <Pressable accessibilityRole="button" onPress={fn} disabled={busy} style={{minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center'}}>
      <Text style={{color:c.primary,fontWeight:'700'}}>{text}</Text></Pressable>;
  }
  const { gesture: sheetPan, style: sheetDrag } = useSheetDrag(close);
  return <Overlay transparent animationType="slide" onRequestClose={close}>
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={{flex:1,backgroundColor:c.overlay,justifyContent:'flex-end'}}>
      <Animated.ScrollView keyboardShouldPersistTaps="handled" style={[{maxHeight:'90%',backgroundColor:c.card,borderTopLeftRadius:24,borderTopRightRadius:24},sheetDrag]}
        contentContainerStyle={{padding:20,gap:12,paddingBottom:space.md}}>
        <SheetHandle gesture={sheetPan} color={c.border} />
        <View style={{...line,justifyContent:'space-between'}}><Text style={heading}>Manage sources</Text>{action('Done',close)}</View>
        <TextInput accessibilityLabel="Source name" placeholder="Custom source name" placeholderTextColor={c.textSecondary} value={name}
          maxLength={60} onChangeText={setName} style={{...label,backgroundColor:c.inputBackground,borderWidth:1,borderColor:c.cardBorder,padding:14,borderRadius:16}}/>
        <View style={line}>{sourceIcons.map(x=><Pressable key={x} onPress={()=>setIcon(x)} style={{padding:12,borderRadius:12,backgroundColor:icon===x?c.primaryPale:c.inputBackground}}>
          <Text style={{color,fontSize: typeScale.heading}}>{x}</Text></Pressable>)}</View>
        <View style={line}>{collectionColors.map(x=><Pressable key={x} accessibilityLabel={'Colour '+x} onPress={()=>setColor(x)}
          style={{backgroundColor:x,width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'}}>
          <Text style={{color:c.white,fontSize: typeScale.heading}}>{color===x?'✓':''}</Text></Pressable>)}</View>
        <Button label={id?'Save changes':'Add source'} onPress={save} disabled={busy}/>
        {!!id&&action('Cancel edit',()=>edit())}
        <Text style={heading}>Custom sources</Text>
        {items.map((x,i)=><View key={x.clientId} style={line}>
          <Pressable style={{flex:1,minHeight:44,justifyContent:'center'}} onPress={()=>edit(x)}>
            <Text style={{...label,color:x.color}}>{x.icon} {x.name}</Text>
            <Text style={{color:c.textSecondary}}>Edit</Text>
          </Pressable>
          {action('↑',()=>move(i,-1))}{action('↓',()=>move(i,1))}
          {action(x.deletedAt?'Show':'Hide',()=>void commit([{...x,deletedAt:x.deletedAt?null:Date.now()}]))}
        </View>)}
      </Animated.ScrollView>
    </KeyboardAvoidingView>
  </Overlay>;
}
