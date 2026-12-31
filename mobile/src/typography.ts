export const FONT_SOURCE = 'tinos' as 'tinos' | 'custom';

// Four sizes only (design system): 28 main heading, 20 section heading, 16 body, 12 secondary/labels.
// Every screen reads its size from here, so changing a value here changes the whole app.
export const scale = {display:28, title:28, heading:20, body:16, caption:12, small:12} as const;
export const lineHeight = (size:number) => Math.ceil(size * 1.35);

const android = {regular:'Tinos_400Regular', bold:'Tinos_700Bold',
  italic:'Tinos_400Regular_Italic', boldItalic:'Tinos_700Bold_Italic'};
const ios = {regular:'Tinos-Regular', bold:'Tinos-Bold', italic:'Tinos-Italic', boldItalic:'Tinos-BoldItalic'};
const custom = {regular:'TimesNewRoman-Regular', bold:'TimesNewRoman-Bold',
  italic:'TimesNewRoman-Italic', boldItalic:'TimesNewRoman-BoldItalic'};
const customIOS = {regular:'TimesNewRomanPSMT',bold:'TimesNewRomanPS-BoldMT',
  italic:'TimesNewRomanPS-ItalicMT',boldItalic:'TimesNewRomanPS-BoldItalicMT'};

export function embeddedFaces(platform:string) {
  if(FONT_SOURCE==='custom')return platform==='ios'?customIOS:custom;
  return platform==='ios'?ios:android;
}
export function face(weight?:string|number,italic=false){
  const bold=weight==='bold'||Number(weight)>=500;
  return italic?(bold?'boldItalic':'italic'):(bold?'bold':'regular');
}
export function typeStyle(platform:string,loaded:boolean,weight?:string|number,italic=false){
  const key=face(weight,italic);
  return {
    fontFamily:loaded?embeddedFaces(platform)[key]:platform==='ios'?'Times New Roman':'serif',
    fontWeight:!loaded&&(key==='bold'||key==='boldItalic')?'700' as const:'400' as const,
    fontStyle:!loaded&&italic?'italic' as const:'normal' as const,
  };
}
export function navigationFonts(platform:string,loaded:boolean){
  const regular=typeStyle(platform,loaded,400),bold=typeStyle(platform,loaded,700);
  return {regular,medium:bold,bold,heavy:bold};
}
