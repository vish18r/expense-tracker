import {GestureHandlerRootView} from 'react-native-gesture-handler';
import React from 'react';
import { Modal, StyleSheet, View, type ModalProps } from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Animated,{FadeIn,SlideInDown} from 'react-native-reanimated';
import {useAnimationsOn} from './useMotionOn';
import {MOTION} from '../motion';

export default function Overlay({children,animationType, ...props}:ModalProps){
 const safe=useSafeAreaInsets(),motion=useAnimationsOn();
 // Keep the dismiss backdrop full size while containing the dialog inside system bars.
 const style={paddingTop:safe.top,paddingBottom:safe.bottom,paddingLeft:safe.left,paddingRight:safe.right};
 return <Modal {...props} statusBarTranslucent navigationBarTranslucent animationType="none">
   <Animated.View style={styles.fill} entering={!motion||animationType==='none'?undefined:
     animationType==='slide'?SlideInDown.duration(MOTION.base):FadeIn.duration(MOTION.fast)}>
     <GestureHandlerRootView style={[styles.fill,style]}>{children}</GestureHandlerRootView>
   </Animated.View>
 </Modal>;
}
const styles=StyleSheet.create({fill:{flex:1}});
