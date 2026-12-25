package com.nextenti.expensetracker;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import com.facebook.react.HeadlessJsTaskService;
import com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener;
import com.lesimoes.androidnotificationlistener.RNAndroidNotificationListenerHeadlessJsTaskService;
import org.json.JSONObject;

/**
 * Written by plugins/withExpenseNotificationListener.js. Do not edit by hand; the build regenerates it.
 */
public class ExpenseNotificationListener extends RNAndroidNotificationListener {
  private static final String CAPTURE_TAG = "ExpenseCapture";
  private static final String PAYTM_BUSINESS = "com.paytm.business";

  private static String text(Bundle extras, String key) {
    if (extras == null) return "";
    CharSequence value = extras.getCharSequence(key);
    return value == null ? "" : value.toString();
  }

  @Override
  public void onNotificationPosted(StatusBarNotification sbn) {
    // Paytm for Business is sent to the background task built here, with its package name included, so it does not
    // depend on the library's own data format. Everything else goes through the library as before.
    if (sbn != null && PAYTM_BUSINESS.equals(sbn.getPackageName()) && sbn.getNotification() != null) {
      try {
        Bundle e = sbn.getNotification().extras;
        JSONObject o = new JSONObject();
        o.put("app", sbn.getPackageName());
        o.put("time", String.valueOf(sbn.getPostTime()));
        o.put("title", text(e, Notification.EXTRA_TITLE));
        o.put("titleBig", text(e, Notification.EXTRA_TITLE_BIG));
        o.put("text", text(e, Notification.EXTRA_TEXT));
        o.put("subText", text(e, Notification.EXTRA_SUB_TEXT));
        o.put("summaryText", text(e, Notification.EXTRA_SUMMARY_TEXT));
        o.put("bigText", text(e, Notification.EXTRA_BIG_TEXT));
        o.put("extraInfoText", text(e, Notification.EXTRA_INFO_TEXT));
        Intent service = new Intent(this, RNAndroidNotificationListenerHeadlessJsTaskService.class);
        service.putExtra("notification", o.toString());
        HeadlessJsTaskService.acquireWakeLockNow(this);
        startService(service);
        Log.i(CAPTURE_TAG, "paytm forwarded");
        return;
      } catch (Exception ex) {
        Log.i(CAPTURE_TAG, "paytm forward failed: " + ex.getClass().getSimpleName());
      }
    }
    super.onNotificationPosted(sbn);
  }

  @Override
  public void onListenerDisconnected() {
    super.onListenerDisconnected();
    // Ask Android to bind this listener again straight away.
    NotificationListenerService.requestRebind(new ComponentName(this, ExpenseNotificationListener.class));
  }
}
