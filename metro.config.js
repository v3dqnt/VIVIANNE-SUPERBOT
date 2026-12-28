const { getDefaultConfig } = require('expo/metro-config');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const config = getDefaultConfig(__dirname);
// General Sans is licensed for app embedding. Keep the standalone files out of git.
const installed = ['Regular', 'Italic'].every((weight) =>
  existsSync(join(__dirname, 'assets/fonts', 'GeneralSans-' + weight + '.otf')));
config.resolver.resolveRequest = (context, name, platform) => {
  if (!installed && name.startsWith('../../assets/fonts/GeneralSans-')) {
    name = '../../assets/fonts/Quicksand-Medium.otf';
  }
  return context.resolveRequest(context, name, platform);
};
module.exports = config;
