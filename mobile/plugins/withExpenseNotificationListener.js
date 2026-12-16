const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');

const APP_PACKAGE = 'com.nextenti.expensetracker';
const LIBRARY_LISTENER = 'com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener';
const OUR_LISTENER_NAME = '.ExpenseNotificationListener';

// Same behaviour as the library's listener, plus an automatic reconnect. Some phones (OPPO/ColorOS) disconnect
// notification listeners in the background; without this, payment notifications arriving while disconnected are lost.
const JAVA_SOURCE = `package ${APP_PACKAGE};

import android.content.ComponentName;
import android.service.notification.NotificationListenerService;
import com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener;

/**
 * Written by plugins/withExpenseNotificationListener.js. Do not edit by hand; the build regenerates it.
 */
public class ExpenseNotificationListener extends RNAndroidNotificationListener {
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
