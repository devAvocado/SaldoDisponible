import { conformidadLocalStore } from '@saldo-disponible/storage/conformance-tests';
import { SqliteLocalStore } from '../src/sqlite.ts';
import { abrirSqliteMemoria } from './driver-node.ts';

conformidadLocalStore(() => new SqliteLocalStore(abrirSqliteMemoria()));