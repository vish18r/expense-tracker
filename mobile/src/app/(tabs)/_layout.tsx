import { useEffect } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import TabBar, { AiFab } from '../../ui/TabBar';
import RenamePayeeHost from '../../components/RenamePayeeHost';
import PermissionsHost from '../../components/PermissionsHost';
import MustChangeGate from '../../components/admin/MustChangeGate';
import { startSyncTriggers } from '../../syncTriggers';

export default function TabsLayout() {
  useEffect(() => startSyncTriggers(), []);

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{ headerShown: false, animation: 'fade', transitionSpec: undefined }}
      >
        <Tabs.Screen name="home" />
        <Tabs.Screen name="dashboard" />
        <Tabs.Screen name="profile" />
      </Tabs>
      <AiFab />
      <RenamePayeeHost />
      <MustChangeGate />
      <PermissionsHost />
    </View>
  );
}
