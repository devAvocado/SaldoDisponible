export type Parametro = string | number | boolean | null;

export type Fila = Record<string, Parametro | null>;

export interface DriverPostgres {
  ejecuta(sql: string): Promise<void>;
  escribe(sql: string, parametros: readonly Parametro[]): Promise<readonly Fila[]>;
  lee(sql: string, parametros: readonly Parametro[]): Promise<readonly Fila[]>;
  cierra(): Promise<void>;
}