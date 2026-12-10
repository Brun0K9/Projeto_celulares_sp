/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base da API (opcional; padrão '/api' relativo, via proxy do backend). */
  readonly VITE_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
