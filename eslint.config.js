const { defineConfig, globalIgnores } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

/** What Node has and the phone's engine does not, so that the tests pass and the app breaks. */
const MISSING = 'The phone\'s JavaScript engine (Hermes) does not have it.';

module.exports = defineConfig([
  globalIgnores(['dist/*', '.expo/*']),
  expo,
  {
    rules: {
      'no-restricted-properties': ['error',
        { property: 'toSorted', message: `${MISSING} Use [...list].sort().` },
        { object: 'Array', property: 'fromAsync', message: MISSING },
        { object: 'Intl', property: 'Segmenter', message: MISSING }],
    },
  },
]);
