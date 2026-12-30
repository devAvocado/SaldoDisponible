const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// La raíz del monorepo vive fuera de apps/mobile: ahí están el
// storage.config.json que lee src/storage.ts y el paquete workspace
// @saldo-disponible/storage-adapter-backend. Metro solo vigila el project
// root por defecto, así que se appendea la raíz sobre los watchFolders
// que ya auto-configura Expo.
const raizMonorepo = path.resolve(__dirname, '..', '..');
config.watchFolders = [...config.watchFolders, raizMonorepo];

module.exports = config;