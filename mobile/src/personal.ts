export const methods=['CASH','UPI','BANK_TRANSFER','OTHER'] as const;
export type Method=typeof methods[number];
export type Kind='MONEY_GIVEN'|'MONEY_RECEIVED';
export type Summary={
 totalMoneyGiven:number;totalMoneyReceived:number;outstandingBalance:number;totalTransactions:number;
 totalFriends:number;pendingFriends:number;partiallyPaidFriends:number;settledFriends:number;overdueFriends:number;
};
export type Friend=Pick<Summary,'totalMoneyGiven'|'totalMoneyReceived'|'outstandingBalance'> & {
 id:string;name:string;phoneNumber?:string;email?:string;notes?:string;active:boolean;createdAt:string;reminders:boolean;
 repaymentStatus:'PENDING'|'PARTIALLY_PAID'|'SETTLED';repaymentPercentage:number;lastTransactionDate?:string;
 isOverdue:boolean;nextDueDate?:string;
};
export type Transfer={
 id:string;friendId:string;name:string;amount:number;transactionType:Kind;transactionDate:string;
 paymentMethod:Method;expectedRepaymentDate?:string;notes?:string;referenceNumber?:string;
 runningBalance:number;unpaid:number;isOverdue:boolean;active:boolean;
};
export type Monthly={month:string;given:number;received:number};
export type Page<T>={items:T[];page:number;hasNext:boolean};
export function query(params:Record<string,string|undefined>){
 return Object.entries(params).filter(([,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v!)).join('&');
}
export function validAmount(raw:string){
 return /^\d{1,14}(\.\d{1,2})?$/.test(raw)&&/[1-9]/.test(raw);
}
export function cashAfterLoans(local:number,summary?:Summary|null){
 // Match the phone's unsynced cash total to the server's receivable in whole paise.
 return (Math.round(local*100)-Math.round((summary?.outstandingBalance??0)*100))/100;
}
export const label=(v:string)=>v==='UPI'?v:v.toLowerCase().replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
export function readable(date?:string){
 return date?new Date(date.slice(0,10)+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'—';
}
