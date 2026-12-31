const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Dependency-free shared code: the shift client and the starter list for the stock.
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../../packages/shift'), path.resolve(__dirname, '../../packages/owner')];
module.exports = config;
