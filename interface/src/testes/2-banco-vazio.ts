import { beforeEach } from 'vitest';
import { banco } from '../app/local/banco';

beforeEach(() => Promise.all(banco.tables.map((t) => t.clear())));
