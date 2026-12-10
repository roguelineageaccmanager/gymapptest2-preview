// Single source of the app version. tests/unit/project.test.js checks that
// the Version file, sw.js and tools match it.
export const APP_VERSION = '5.5.2';
export const isPreviewSite = () => !!document.querySelector('script[src*="dev-panel.js"]');
export const isBundledVersion = version => /^\d+\.\d+\.0$/.test(version);
