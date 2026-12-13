import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {ClientsHub} from './ClientsHub';
const rights=vi.hoisted(()=>new Set<string>());
vi.mock('@/hooks/usePermissions',()=>({usePermissions:()=>({can:(code:string)=>rights.has(code)})}));
vi.mock('./ClientsModule',()=>({ClientsModule:()=> <p>Répertoire autorisé</p>}));
vi.mock('./B2BModule',()=>({B2BModule:()=> <p>Contrats autorisés</p>}));
afterEach(()=>{cleanup();rights.clear();});
const mount=()=>render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/?client_section=b2b']}><ClientsHub/></MemoryRouter></QueryClientProvider>);
describe('permissions espace client unifié',()=>{
 it('un lecteur de répertoire ne gagne pas les contrats B2B via un ancien lien',async()=>{rights.add('clients.view');mount();expect(await screen.findByText('Répertoire autorisé')).toBeInTheDocument();expect(screen.queryByText('Contrats autorisés')).not.toBeInTheDocument();});
 it('un lecteur B2B ne gagne pas la gestion des coordonnées',async()=>{rights.add('b2b.view');mount();expect(await screen.findByText('Contrats autorisés')).toBeInTheDocument();expect(screen.queryByText('Répertoire autorisé')).not.toBeInTheDocument();});
});
