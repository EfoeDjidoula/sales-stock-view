import {lazy,Suspense} from 'react';
import {useSearchParams} from 'react-router-dom';
import {usePermissions} from '@/hooks/usePermissions';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Skeleton} from '@/components/ui/skeleton';
const Directory=lazy(()=>import('./ClientsModule').then(m=>({default:m.ClientsModule})));
const B2B=lazy(()=>import('./B2BModule').then(m=>({default:m.B2BModule})));
export function ClientsHub(){
 const {can}=usePermissions();const [params,setParams]=useSearchParams();const directory=can('clients.view'),b2b=can('b2b.view');
 const selected=params.get('client_section')==='b2b'&&b2b?'b2b':directory?'directory':'b2b';
 return <div className="space-y-4"><h2 className="text-xl font-display font-semibold">Clients & B2B</h2><Tabs value={selected} onValueChange={v=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('client_section',v);return next;})}>
 <TabsList aria-label="Espace clients">{directory&&<TabsTrigger value="directory">Répertoire & Coordonnées</TabsTrigger>}{b2b&&<TabsTrigger value="b2b">Contrats & Facturation B2B</TabsTrigger>}</TabsList>
 <Suspense fallback={<Skeleton className="h-64"/>}>{directory&&<TabsContent value="directory"><Directory/></TabsContent>}{b2b&&<TabsContent value="b2b"><B2B/></TabsContent>}</Suspense></Tabs></div>;
}
