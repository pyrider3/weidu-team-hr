/// <reference types="vite/client" />

declare global {
  // eslint-disable-next-line no-var
  var Temporal: typeof import('temporal-polyfill').Temporal;
}

export {};
