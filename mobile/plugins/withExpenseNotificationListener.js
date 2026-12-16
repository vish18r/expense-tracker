const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const APP_PACKAGE = 'com.nextenti.expensetracker';
const LIBRARY_LISTENER = 'com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener';
const OUR_LISTENER_NAME = '.ExpenseNotificationListener';

// Same behaviour as the library's listener, plus an automatic reconnect. Some phones (OPPO/ColorOS) disconnect
// notification listeners in the background; without this, payment notifications arriving while disconnected are lost.
const JAVA_SOURCE = `package ${APP_PACKAGE};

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
`;

function writeListenerSource(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const dir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...APP_PACKAGE.split('.'),
      );
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'ExpenseNotificationListener.java'), JAVA_SOURCE);
      return cfg;
    },
  ]);
}

function updateManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const application = manifest.application?.[0];
    if (!application) return cfg;

    const services = (application.service || []).filter((s) => s.$?.['android:name'] !== OUR_LISTENER_NAME);
    // Remove the library's own listener so only ours is registered (two would both receive every notification).
    services.push({ $: { 'android:name': LIBRARY_LISTENER, 'tools:node': 'remove' } });
    services.push({
      $: {
        'android:name': OUR_LISTENER_NAME,
        'android:label': 'Expense Tracker',
        'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        'android:exported': 'true',
      },
      'intent-filter': [
        { action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }] },
      ],
    });
    application.service = services;
    return cfg;
  });
}

module.exports = function withExpenseNotificationListener(config) {
  return updateManifest(writeListenerSource(config));
};
