declare const process: {
  readonly env: {
    readonly [clave: string]: string | undefined;
  };
};

declare module 'expo-sqlite/localStorage/install';