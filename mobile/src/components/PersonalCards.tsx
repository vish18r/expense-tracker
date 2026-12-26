import React from 'react';
import {View,Pressable,StyleSheet} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {AppText as Text} from '../ui/AppText';
import {Card,Amount} from '../ui/kit';
import {useTheme} from '../themeMode';
import {scale} from '../typography';
import {formatMoney,monthLabel} from '../format';
import {label,readable,type Summary,type Friend,type Transfer,type Monthly,type Kind} from '../personal';

export const row={flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8} as const;
export function Action({title,press,danger=false}:{title:string;press:()=>void;danger?:boolean}){
 const c=useTheme();
 return <Pressable accessibilityRole="button" onPress={press} style={({pressed})=>({minHeight:44,justifyContent:'center',paddingHorizontal:6,opacity:pressed?0.6:1})}>
  <Text style={{color:danger?c.expense:c.primary,fontWeight:'700'}}>{title}</Text>
 </Pressable>;
}
export function Quick({choose}:{choose:(kind:Kind)=>void}){
 const c=useTheme();
 return <View style={row}>{(['MONEY_GIVEN','MONEY_RECEIVED'] as const).map((kind,i)=>
  <Pressable key={kind} accessibilityRole="button" onPress={()=>choose(kind)}
   style={({pressed})=>[row,{flex:1,minWidth:132,alignSelf:'stretch',gap:4,flexWrap:'nowrap',minHeight:50,justifyContent:'center',padding:8,borderRadius:16,
    opacity:pressed?0.65:1,backgroundColor:i?c.primaryPale:c.expensePale}]}>
   <Ionicons name={i?'arrow-down-outline':'arrow-up-outline'} size={19} color={i?c.income:c.expense}/>
   <Text style={{flexShrink:1,textAlign:'center',fontWeight:'700',color:i?c.income:c.expense}}>{i?'Receive Money':'Give Money'}</Text>
  </Pressable>)}</View>;
}
export function LoanSummary({data,open}:{data:Summary;open?:()=>void}){
 const c=useTheme();
 return <View style={{gap:12}}>
  <View style={{borderRadius:24,backgroundColor:c.ink,...(c.blackTheme && {borderWidth:1,borderColor:c.cardBorder}),padding:20,gap:12}}>
   <View style={row}>
    <Text style={{color:c.onInkMuted,flex:1}}>Outstanding Balance</Text>
    <Ionicons name="wallet-outline" size={22} color={c.onInk}/>
   </View>
   <Amount text={formatMoney(data.outstandingBalance)} style={{color:c.onInk,fontSize:scale.display}}/>
   <View style={[row,{borderTopColor:c.onDarkFaint,borderTopWidth:1,paddingTop:12}]}>
    {[data.totalMoneyGiven,data.totalMoneyReceived].map((n,i)=><View key={i} style={{flex:1,minWidth:120,gap:4}}>
     <Text style={{fontSize:scale.caption,color:c.onInkMuted}}>{i?'Total Money Received':'Total Money Given'}</Text>
     <Amount text={formatMoney(n)} style={{color:i?c.incomeFill:c.expenseFill,fontSize:scale.heading}}/>
    </View>)}
   </View>
   <View style={[row,{justifyContent:'space-between'}]}>
    <Text style={{color:c.onInk}}>{data.totalTransactions} personal transactions</Text>
    {open&&<Pressable accessibilityRole="button" onPress={open} style={styles.tap}><Text style={{color:c.incomeFill}}>View friends →</Text></Pressable>}
   </View>
  </View>
  {!open&&<View style={row}>{['Total Friends','Pending Friends','Settled Friends','Overdue Friends'].map((title,i)=>
   <View key={title} style={{flexGrow:1,flexBasis:'45%',borderRadius:16,padding:14,backgroundColor:c.card,borderColor:c.cardBorder,borderWidth:1}}>
    <Text style={{fontSize:scale.caption,color:c.textSecondary}}>{title}</Text>
    <Text style={{fontSize:scale.title,fontWeight:'700',color:i===0?c.textPrimary:i===2?c.income:c.expense}}>
     {[data.totalFriends,data.pendingFriends,data.settledFriends,data.overdueFriends][i]}
    </Text>
   </View>)}</View>}
 </View>;
}
export function FriendCard({friend:f,open,choose,edit,archive,erase}:{friend:Friend;open?:()=>void;
 choose:(k:Kind)=>void;edit:()=>void;archive:()=>void;erase?:()=>void}){
 const c=useTheme();
 const tint=f.outstandingBalance?c.expense:c.income;
 return <Card style={{gap:8}}>
  <Pressable disabled={!open} onPress={open} accessibilityRole={open?'button':undefined} style={{gap:10}}>
   <View style={row}>
    <View style={{backgroundColor:c.primaryPale,borderRadius:28,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}>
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
  {f.active&&<Quick choose={choose}/>}
  <View style={[row,{justifyContent:'space-between'}]}>
   {open&&<Action title="View Details" press={open}/>}
   <Action title="Edit Friend" press={edit}/>
   {!open&&<Action title={f.active?'Archive':'Restore'} press={archive} danger={f.active}/>}
   {erase&&<Action title="Delete" press={erase} danger/>}
  </View>
 </Card>;
}
export function TransferCard({item:t,month,actions,remove}:{item:Transfer;month?:Monthly;actions:()=>void;remove?:()=>void}){
 const c=useTheme(),received=t.transactionType==='MONEY_RECEIVED';
 return <View style={{gap:8}}>
  {month&&<View style={{gap:4,marginTop:8}}>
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
