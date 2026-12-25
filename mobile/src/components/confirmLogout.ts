import { Alert, Keyboard } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { apiFetch,clearToken } from '../api/client';
import { clearWhoAmI } from '../useRole';
import { closeSideMenu } from '../sideMenuStore';
import { isExiting,leaveSession,setExiting } from '../sessionExit';
import {askLogout} from '../logoutPrompt';
import '../api/notifications';

export async function exitAccount(close=()=>{},prepare=async()=>true){
  if(isExiting())return;
  setExiting(true);
  try{
    await leaveSession({
      prepare,
      stop:async()=>{
        Keyboard.dismiss();
        const jobs=await import('../syncTriggers');
        jobs.stopSessionTriggers();
        await Promise.all([(await import('../sync')).stopSyncForLogout(),(await import('../ledgerSync')).stopLedgerForLogout()]);
      },
      cancel:async()=>{
        await Promise.allSettled([Notifications.cancelAllScheduledNotificationsAsync(),
          Notifications.dismissAllNotificationsAsync(),Notifications.setBadgeCountAsync(0)]);
        Notifications.clearLastNotificationResponse();
      },
      revoke:async()=>{
        const abort=new AbortController();
        const timer=setTimeout(()=>abort.abort(),4000);
        try{await apiFetch('/api/auth/logout',{method:'POST',signal:abort.signal})}catch{}finally{clearTimeout(timer)}
      },
      clear:async()=>{await clearToken();clearWhoAmI()},
      close:()=>{close();closeSideMenu()},
      reset:()=>{
        requestAnimationFrame(()=>{
          if(router.canDismiss())router.dismissAll();
          router.replace('/login');
        });
      },
    });
  }catch{Alert.alert('Could not log out','Please try again.')}
  finally{setExiting(false)}
}
/** Opens the app's own "Do you want to log out?" sheet (see LogoutConfirmHost); logs out only on confirm. */
export function confirmLogout(close=()=>{},prepare=async()=>true){
  if(isExiting())return;
  askLogout(()=>void exitAccount(close,prepare));
}
