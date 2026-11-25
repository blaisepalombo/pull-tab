// Expo detects npm workspaces itself (SDK 52+), so @app/shared resolves from source.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
