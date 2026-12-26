import {useTheme} from '../../themeMode';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import TabBar, { AiFab } from '../../ui/TabBar';
import RenamePayeeHost from '../../components/RenamePayeeHost';
import PermissionsHost from '../../components/PermissionsHost';
import MustChangeGate from '../../components/admin/MustChangeGate';
import { startSyncTriggers } from '../../syncTriggers';

import {useAnimationsOn} from '../../ui/useMotionOn';
export default function TabsLayout() {
  const colors=useTheme();
  const motion=useAnimationsOn();
  useEffect(() => startSyncTriggers(), []);

  return (
    <View style={{ flex: 1, backgroundColor:colors.blackTheme ? colors.background : undefined }}>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{ sceneStyle: colors.blackTheme ? {backgroundColor:colors.background} : undefined, headerShown: false, animation: motion?'fade':'none', transitionSpec: undefined }}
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
