import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {CustomerCommerceModule} from './CustomerCommerceModule';
const state=vi.hoisted(()=>({rights:new Set<string>(),enabled:true}));
vi.mock('@/hooks/usePermissions',()=>({usePermissions:()=>({can:(code:string)=>state.rights.has(code)})}));
vi.mock('@/hooks/useModules',()=>({useModules:()=>({isModuleEnabled:()=>state.enabled})}));
vi.mock('./CustomerOrdersModule',()=>({CustomerOrdersModule:()=> <p>Commandes autorisées</p>}));
vi.mock('@/components/proforma/ProformaModule',()=>({ProformaModule:()=> <p>Offres autorisées</p>}));
afterEach(()=>{cleanup();state.rights.clear();state.enabled=true;});
const mount=()=>render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/?commerce=proformas']}><CustomerCommerceModule/></MemoryRouter></QueryClientProvider>);
describe('permissions commandes et proformas',()=>{
 it('orders.view ne donne pas les proformas',async()=>{state.rights.add('orders.view');mount();expect(await screen.findByText('Commandes autorisées')).toBeInTheDocument();expect(screen.queryByText('Offres autorisées')).not.toBeInTheDocument();});
 it('proforma.view ne donne pas les commandes',async()=>{state.rights.add('proforma.view');mount();expect(await screen.findByText('Offres autorisées')).toBeInTheDocument();expect(screen.queryByText('Commandes autorisées')).not.toBeInTheDocument();});
 it('un module proforma désactivé ne se monte pas depuis un lien',async()=>{state.rights.add('orders.view');state.rights.add('proforma.view');state.enabled=false;mount();expect(await screen.findByText('Commandes autorisées')).toBeInTheDocument();expect(screen.queryByText('Offres autorisées')).not.toBeInTheDocument();});
});
