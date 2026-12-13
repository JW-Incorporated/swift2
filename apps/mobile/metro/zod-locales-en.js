// Stands in for zod's `locales/index.js` in the app bundle (metro.config.js): English only.
// zod re-exports ~50 error-message translations that nothing here reads; Metro cannot drop them.
export { default as en } from 'zod/v4/locales/en.js';
