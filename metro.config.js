const { getDefaultConfig } = require('expo/metro-config');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const config = getDefaultConfig(__dirname);
// General Sans is licensed for app embedding. Keep the standalone files out of git.
const installed = ['Regular', 'Italic', 'Bold'].every((weight) =>
  existsSync(join(__dirname, 'assets/fonts', 'GeneralSans-' + weight + '.otf')));
config.resolver.resolveRequest = (context, name, platform) => {
  if (!installed && name.startsWith('../../assets/fonts/GeneralSans-')) {
    name = name.endsWith('-Bold.otf') ? '../../assets/fonts/Quicksand-Bold.otf' : '../../assets/fonts/Quicksand-Medium.otf';
  }
  return context.resolveRequest(context, name, platform);
};
module.exports = config;
