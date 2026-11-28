/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Absolute API origin for deployments; empty in local development. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
