import { describe, expect, it, vi } from 'vitest';
import { readAllScopedRows } from './scopedRows';
describe('lecture du registre complet', () => {
  it('lit aussi les mouvements au-delà du plafond serveur', async () => {
    const source = Array.from({length: 1201}, (_, id) => ({id}));
    const range = vi.fn(async (a, b) => ({data: source.slice(a,b+1), error: null}));
    expect(await readAllScopedRows(() => ({range}))).toEqual(source);
    expect(range).toHaveBeenCalledTimes(3);
  });
  it('arrête les calculs quand une page échoue', async () => {
    await expect(readAllScopedRows(() => ({range: async () => ({error: {message:'Accès refusé'}})}))).rejects.toThrow('Accès refusé');
  });
});
