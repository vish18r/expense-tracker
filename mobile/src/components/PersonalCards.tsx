import React from 'react';
import {View,Pressable,StyleSheet} from 'react-native';
import { space } from '../ui/designTokens';
import {Ionicons} from '@expo/vector-icons';
import {AppText as Text} from '../ui/AppText';
import {Card,Amount} from '../ui/kit';
import {useTheme} from '../themeMode';
import {scale} from '../typography';
import {formatMoney,monthLabel} from '../format';
import {label,readable,type Summary,type Friend,type Transfer,type Monthly,type Kind} from '../personal';

export const row={flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:space.xs} as const;
export function Action({title,press,danger=false}:{title:string;press:()=>void;danger?:boolean}){
 const c=useTheme();
 return <Pressable accessibilityRole="button" onPress={press} style={({pressed})=>({minHeight:44,justifyContent:'center',paddingHorizontal:6,maxWidth:'100%',opacity:pressed?0.6:1})}>
  <Text style={{color:danger?c.expense:c.primary,fontWeight:'700'}}>{title}</Text>
 </Pressable>;
}
export function Quick({choose}:{choose:(kind:Kind)=>void}){
 const c=useTheme();
 return <View style={row}>{(['MONEY_GIVEN','MONEY_RECEIVED'] as const).map((kind,i)=>
  <Pressable key={kind} accessibilityRole="button" onPress={()=>choose(kind)}
   style={({pressed})=>[row,{flex:1,minWidth:132,alignSelf:'stretch',gap:space.xxs,flexWrap:'nowrap',minHeight:50,justifyContent:'center',padding:space.xs,borderRadius:16,
    opacity:pressed?0.65:1,backgroundColor:c.card,borderWidth:1,borderColor:c.cardBorder}]}>
   <Ionicons name={i?'arrow-down-outline':'arrow-up-outline'} size={19} color={i?c.income:c.expense}/>
   <Text style={{flexShrink:1,textAlign:'center',fontWeight:'700',color:c.textPrimary}}>{i?'Receive Money':'Give Money'}</Text>
  </Pressable>)}</View>;
}
export function LoanSummary({data,open,history}:{data:Summary;open?:()=>void;history?:()=>void}){
 const c=useTheme();
 return <View style={{gap:12}}>
  <Card style={{gap:12}}>
   <View style={row}>
    <Ionicons name="wallet-outline" size={22} color={c.primary}/>
    <Text style={{color:c.textSecondary,flex:1}}>Outstanding balance</Text>
   </View>
   <Amount text={formatMoney(data.outstandingBalance)} style={{fontSize:scale.display}}/>
   <View style={[row,{alignItems:'stretch',borderTopColor:c.border,borderTopWidth:1,paddingTop:12}]}>
    {[data.totalMoneyGiven,data.totalMoneyReceived].map((n,i)=><View key={i} style={{flexGrow:1,flexBasis:120,gap:space.xxs,justifyContent:'space-between'}}>
     <Text style={{fontSize:scale.caption,color:c.textSecondary,textAlign:'right'}}>{i?'Total received':'Total given'}</Text>
     <Amount text={formatMoney(n)} kind={i?'income':'expense'} style={{fontSize:scale.heading}}/>
    </View>)}
   </View>
   <View style={[row,{justifyContent:'space-between',borderTopWidth:1,borderTopColor:c.border,paddingTop:space.xxs}]}>
    <Text style={{color:c.textSecondary,fontSize:scale.caption}}>{data.totalTransactions} {data.totalTransactions===1?'transaction':'transactions'}</Text>
    {open&&<Action title="View friends ?" press={open}/>}
    {history&&<Action title="All transactions ?" press={history}/>}
   </View>
  </Card>
  {!open&&<View style={row}>{['Total Friends','Pending Friends','Settled Friends','Overdue Friends'].map((title,i)=>
   <Card key={title} style={{flexGrow:1,flexBasis:'45%',minWidth:112,justifyContent:'space-between',gap:space.xxs,padding:14}}>
    <Text style={{fontSize:scale.caption,color:c.textSecondary}}>{title}</Text>
    <Text style={{fontSize:scale.title,fontWeight:'700',color:i===2?c.income:i===3&&data.overdueFriends?c.expense:c.textPrimary}}>
     {[data.totalFriends,data.pendingFriends,data.settledFriends,data.overdueFriends][i]}
    </Text>
   </Card>)}</View>}
 </View>;
}
export function FriendCard({friend:f,open,choose,edit,archive,erase,saving}:{friend:Friend;saving?:boolean;open?:()=>void;
 choose:(k:Kind)=>void;edit:()=>void;archive:()=>void;erase?:()=>void}){
 const c=useTheme();
 const tint=f.isOverdue?c.expense:f.outstandingBalance?c.textPrimary:c.income;
 return <Card style={{gap:space.xs}}>
  <Pressable disabled={!open} onPress={open} accessibilityRole={open?'button':undefined} style={{gap:10}}>
   <View style={row}>
    <View style={{backgroundColor:c.surface,borderWidth:1,borderColor:c.cardBorder,borderRadius:28,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}>
     <Text style={{fontWeight:'700',color:c.primary}}>{f.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}</Text>
    </View>
    <View style={{flex:1,minWidth:100}}>
     <Text style={{fontSize:scale.heading,fontWeight:'700',color:c.textPrimary}}>{f.name}</Text>
     <Text style={{color:tint,fontSize:scale.caption}}>{label(f.repaymentStatus)}{f.isOverdue?' · Overdue':''}{!f.active?' · Archived':''}</Text>
    </View>
    <Amount text={formatMoney(f.outstandingBalance)} style={{color:tint,fontSize:scale.heading}}/>
   </View>
   {!open&&<Text style={{color:c.textSecondary}}>{[f.phoneNumber,f.email,f.notes,'Added '+readable(f.createdAt)].filter(Boolean).join('\n')}</Text>}
   <View style={[row,{justifyContent:'space-between'}]}>
    <Amount kind="expense" text={'Given '+formatMoney(f.totalMoneyGiven)}/>
    <Amount kind="income" text={'Received '+formatMoney(f.totalMoneyReceived)}/>
   </View>
   <View style={{backgroundColor:c.trackBg,height:6,borderRadius:6}}>
    <View style={{width:`${f.repaymentPercentage}%`,height:6,borderRadius:6,backgroundColor:c.income}}/>
   </View>
   <Text style={{color:c.textSecondary,fontSize:scale.caption}}>{f.repaymentPercentage}% repaid · Last transaction {readable(f.lastTransactionDate)}</Text>
   {!!f.nextDueDate&&<Text style={{color:f.isOverdue?c.expense:c.textSecondary}}>Due {readable(f.nextDueDate)}</Text>}
  </Pressable>
  {saving?<Text accessibilityLiveRegion="polite" style={{color:c.textSecondary}}>Saving?</Text>:<>
  {f.active&&<Quick choose={choose}/>}
  <View style={[row,{justifyContent:'space-between'}]}>
   {open&&<Action title="View Details" press={open}/>}
   <Action title="Edit Friend" press={edit}/>
   {!open&&<Action title={f.active?'Archive':'Restore'} press={archive} danger={f.active}/>}
   {erase&&<Action title="Delete" press={erase} danger/>}
  </View>
  </>}
 </Card>;
}
export function TransferCard({item:t,month,actions,remove}:{item:Transfer;month?:Monthly;actions:()=>void;remove?:()=>void}){
 const c=useTheme(),received=t.transactionType==='MONEY_RECEIVED';
 return <View style={{gap:space.xs}}>
  {month&&<View style={{gap:space.xxs,marginTop:space.xs}}>
   <Text style={{fontSize:scale.heading,color:c.textPrimary,fontWeight:'700'}}>{monthLabel(month.month)}</Text>
   <View style={row}><Amount kind="expense" text={'Given '+formatMoney(month.given)}/><Amount kind="income" text={'Received '+formatMoney(month.received)}/></View>
  </View>}
  <Card style={{gap:6}}>
   <View style={row}>
    <Ionicons name={received?'arrow-down-circle':'arrow-up-circle'} color={received?c.income:c.expense} size={26}/>
    <Text style={{flex:1,minWidth:105,fontWeight:'700',color:c.textPrimary}}>{t.name}</Text>
    <Amount kind={received?'income':'expense'} text={formatMoney(t.amount)}/>
    {remove&&<Pressable accessibilityRole="button" accessibilityLabel="Delete transaction" style={styles.tap} onPress={remove}><Ionicons name="trash-outline" color={c.expense} size={20}/></Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel="Transaction actions" style={styles.tap} onPress={actions}><Ionicons name="ellipsis-horizontal" color={c.primary} size={22}/></Pressable>
   </View>
   <Text style={{color:c.textPrimary}}>{label(t.transactionType)} · {label(t.paymentMethod)}</Text>
   <Text style={{color:c.textSecondary}}>{readable(t.transactionDate)}{t.notes?' · '+t.notes:''}</Text>
   {t.expectedRepaymentDate&&<Text style={{color:t.isOverdue?c.expense:c.textSecondary}}>{t.unpaid?(t.isOverdue?'Overdue ':'Due ')+readable(t.expectedRepaymentDate):'Repaid'}</Text>}
   <Text selectable style={{fontSize:scale.small,color:c.textSecondary}}>ID {t.id}</Text>
   <Amount text={'Running balance '+formatMoney(t.runningBalance)}/>
  </Card>
 </View>;
}
const styles=StyleSheet.create({tap:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}});
