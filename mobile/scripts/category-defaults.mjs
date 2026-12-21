// Run from mobile via node --import ./scripts/register-ts.mjs scripts/category-defaults.mjs
import {writeFileSync} from 'node:fs';
import {CATEGORY_GLYPHS,KEYWORD_RULES,DEFAULT_GLYPH} from '../src/categoryIcons.ts';
import {RULES,OTHER_COLOR,UNKNOWN_PALETTE} from '../src/categoryStyle.ts';
const rules = values=>values.map(([pattern,value])=>[pattern.source,value]);
writeFileSync('../backend/src/main/resources/category-defaults.json', JSON.stringify({
  icons:CATEGORY_GLYPHS, glyphRules:rules(KEYWORD_RULES), defaultIcon:DEFAULT_GLYPH,
  colors:rules(RULES), other:OTHER_COLOR, palette:UNKNOWN_PALETTE
},null,2)+'\n');
