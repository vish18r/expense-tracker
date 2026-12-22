export type Balance={id:string;name:string;shop_name:string;total:number;paid:number;received:number;waived:number;due:number;
 status:string;overdue:number;last_payment?:string;last_reminder?:string;failed?:number};
export type Payment={id:string;amount_paise:number;type:'PAYMENT'|'WAIVER'|'REVERSAL';method:string;
 recorder:string;paid_at:string;reason?:string;reversed_reason?:string};
export type Ledger={balance:Balance;payments:Payment[]};
export const rupees=(paise:number)=>'₹'+(paise/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const when=(date?:string)=>date?new Date(date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}):'Never';
export function parsePaise(input:string){
 if(!/^\d{1,13}(\.\d{1,2})?$/.test(input))return 0;
 const [whole,part='']=input.split('.');
 return Number(whole)*100+Number(part.padEnd(2,'0'));
}
export const statusLabel=(status:string)=>status==='PAID'?'Paid':status==='PARTIALLY_PAID'?'Partially paid':'Open';
export const progress=(b:Balance)=>b.total?Math.max(0,Math.min(1,b.paid/b.total)):0;
