import React,{createContext,forwardRef,useContext} from 'react';
import {Platform,StyleSheet,Text,TextInput,type TextProps,type TextInputProps,type TextStyle,type StyleProp} from 'react-native';
import Animated from 'react-native-reanimated';
import {lineHeight,scale,typeStyle} from '../typography';
import {useFontsLoaded} from '../theme/FontContext';

type Inherited=Pick<TextStyle,'fontSize'|'fontWeight'|'fontStyle'>;
const Parent=createContext<Inherited>({});
function useType(style:StyleProp<TextStyle>){
  const parent=useContext(Parent);
  const loaded=useFontsLoaded();
  const flat=StyleSheet.flatten(style)??{};
  const fontSize=flat.fontSize??parent.fontSize??scale.body;
  const fontWeight=flat.fontWeight??parent.fontWeight;
  const fontStyle=flat.fontStyle??parent.fontStyle;
  const inherited={fontSize,fontWeight,fontStyle};
  const resolved:TextStyle={
    ...typeStyle(Platform.OS,loaded,fontWeight,fontStyle==='italic'),
    ...(flat.fontVariant?.includes('tabular-nums')&&!flat.textAlign?{textAlign:'right' as const}:{}),
    fontSize,lineHeight:Math.max(flat.lineHeight??0,lineHeight(fontSize)),
  };
  return {inherited,resolved};
}

// Keep whole Unicode runs intact for native fallback and Devanagari shaping.
export const AppText=forwardRef<React.ComponentRef<typeof Text>,TextProps>(function AppText({style,children,...props},ref){
  const {inherited,resolved}=useType(style);
  return <Text {...props} ref={ref} style={[style,resolved]}>
    {typeof children==='object'&&children!==null
      ?<Parent.Provider value={inherited}>{children}</Parent.Provider>:children}
  </Text>;
});

export const AppTextInput=forwardRef<React.ComponentRef<typeof TextInput>,TextInputProps>(function AppTextInput({style,...props},ref){
  const {resolved}=useType(style);
  return <TextInput {...props} ref={ref} style={[style,resolved]}/>;
});

export const AnimatedAppText=Animated.createAnimatedComponent(AppText);
