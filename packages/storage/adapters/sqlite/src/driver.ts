export type Parametro = string | number | null;

export type Fila = Record<string, Parametro>;

export interface DriverSqlite {
  ejecuta(sql: string): void;
  escribe(sql: string, parametros: readonly Parametro[]): void;
  lee(sql: string, parametros: readonly Parametro[]): readonly Fila[];
  cierra(): void;
}