(function (global) {
  'use strict';

  function detectPlatform() {
    var hasCapacitor = Boolean(
      global.Capacitor &&
      typeof global.Capacitor.isNativePlatform === 'function' &&
      global.Capacitor.isNativePlatform()
    );
    var capPlatform = (global.Capacitor && typeof global.Capacitor.getPlatform === 'function')
      ? global.Capacitor.getPlatform()
      : '';

    if (hasCapacitor && capPlatform === 'android') {
      return {
        id: 'android-capacitor',
        label: 'Android APK (SAF + Media3)',
        isAndroid: true,
        isWindowsElectron: false,
        isWeb: false,
        supportsNativeFolderPicker: true
      };
    }

    if (global.quranDesktop && typeof global.quranDesktop.selectRootFolder === 'function') {
      return {
        id: 'windows-electron',
        label: 'Windows Desktop (Electron)',
        isAndroid: false,
        isWindowsElectron: true,
        isWeb: false,
        supportsNativeFolderPicker: true
      };
    }

    return {
      id: 'web',
      label: 'Offline Web Server',
      isAndroid: false,
      isWindowsElectron: false,
      isWeb: true,
      supportsNativeFolderPicker: false
    };
  }

  global.QuranPlatform = {
    detect: detectPlatform,
    info: detectPlatform()
  };
})(window);