// Native builds use the same source switch as the text components.
const fs = require('node:fs');
const path = require('node:path');
module.exports = ({ config }) => {
  // Native projects need the resolved version when Metro serves a dev client.
  if (config.runtimeVersion?.policy === 'appVersion') config.runtimeVersion = config.version;
  const source = fs.readFileSync(path.join(__dirname, 'src/typography.ts'), 'utf8');
  const choice = source.match(/export const FONT_SOURCE\s*=\s*['"](tinos|custom)['"]/);
  if (!choice) throw new Error('Set FONT_SOURCE in src/typography.ts');
  if (choice[1] === 'custom') {
    const fonts = ['Regular','Bold','Italic','BoldItalic'].map(face => './assets/fonts/TimesNewRoman-' + face + '.ttf');
    for (const file of fonts) {
      if (!fs.existsSync(path.join(__dirname,file))) throw new Error('Missing licensed font ' + file);
    }
    config.plugins = config.plugins.map(plugin => Array.isArray(plugin) && plugin[0] === 'expo-font'
      ? ['expo-font', {fonts}] : plugin);
  }
  return config;
};
