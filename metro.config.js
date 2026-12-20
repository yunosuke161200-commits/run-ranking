// Web版の試作（expo start --web）で expo-sqlite の wasm を読めるようにする
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');
module.exports = config;
