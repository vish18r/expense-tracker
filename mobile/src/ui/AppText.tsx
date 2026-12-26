import React,{createContext,forwardRef,useContext} from 'react';
import {Platform,StyleSheet,Text,TextInput,type TextProps,type TextInputProps,type TextStyle,type StyleProp} from 'react-native';
import Animated from 'react-native-reanimated';
import {lineHeight,scale,typeStyle} from '../typography';
import {useTheme} from '../themeMode';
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
  const colors=useTheme();
  const resolved:TextStyle={
    ...(colors.blackTheme && parent.fontSize===undefined && !flat.color ? {color:colors.textPrimary} : {}),
    ...typeStyle(Platform.OS,loaded,fontWeight,fontStyle==='italic'),
    ...(flat.fontVariant?.includes('tabular-nums')&&!flat.textAlign?{textAlign:'right' as const}:{}),
    fontSize,lineHeight:Math.max(flat.lineHeight??0,lineHeight(fontSize)),
  };
  return {inherited,resolved,colors};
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
  const {resolved,colors}=useType(style);
  const [focused,setFocused]=React.useState(false);
  const field=StyleSheet.flatten(style);
  const outlined=colors.blackTheme && !!field?.borderWidth && field.borderColor!==colors.error;
  const themed=colors.blackTheme ? {
    keyboardAppearance:'dark' as const, cursorColor:colors.primary,
    selectionColor:colors.primary+'55', selectionHandleColor:colors.primary,
    placeholderTextColor:colors.textSecondary,
  } : {};
  return <TextInput {...themed} {...props} ref={ref}
    onFocus={outlined ? event=>{setFocused(true);props.onFocus?.(event);} : props.onFocus}
    onBlur={outlined ? event=>{setFocused(false);props.onBlur?.(event);} : props.onBlur}
    style={[style,resolved,outlined && focused && {borderColor:colors.selected}]}/>;
});

export const AnimatedAppText=Animated.createAnimatedComponent(AppText);
