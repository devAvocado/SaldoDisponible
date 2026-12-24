import { conformidadLocalStore } from '@saldo-disponible/storage/conformance-tests';
import { SqliteLocalStore } from '../src/sqlite.ts';
import { abrirSqliteMemoria } from '../src/node-driver.ts';

conformidadLocalStore(() => new SqliteLocalStore(abrirSqliteMemoria()));