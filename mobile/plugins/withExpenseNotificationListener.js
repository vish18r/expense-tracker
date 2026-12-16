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
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener;

/**
 * Written by plugins/withExpenseNotificationListener.js. Do not edit by hand; the build regenerates it.
 */
public class ExpenseNotificationListener extends RNAndroidNotificationListener {
  private static final String CAPTURE_TAG = "ExpenseCapture";

  @Override
  public void onNotificationPosted(StatusBarNotification sbn) {
    // Diagnostics only: package and time, never the payer's name or the amount.
    try {
      if (sbn != null && "com.paytm.business".equals(sbn.getPackageName())) {
        Notification n = sbn.getNotification();
        CharSequence title = n != null && n.extras != null ? n.extras.getCharSequence(Notification.EXTRA_TITLE) : null;
        boolean looksLikeReceived = title != null && title.toString().contains("Received from");
        Log.i(CAPTURE_TAG, "paytm posted at=" + sbn.getPostTime() + " received=" + looksLikeReceived);
      }
    } catch (Exception e) {
      Log.i(CAPTURE_TAG, "log failed: " + e.getClass().getSimpleName());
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
