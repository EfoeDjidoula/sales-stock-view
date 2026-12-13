import {lazy,Suspense} from 'react';
import {useSearchParams} from 'react-router-dom';
import {usePermissions} from '@/hooks/usePermissions';
import {useModules} from '@/hooks/useModules';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Skeleton} from '@/components/ui/skeleton';
const Orders=lazy(()=>import('./CustomerOrdersModule').then(m=>({default:m.CustomerOrdersModule})));
const Proformas=lazy(()=>import('@/components/proforma/ProformaModule').then(m=>({default:m.ProformaModule})));
export function CustomerCommerceModule(){
 const {can}=usePermissions();const {isModuleEnabled}=useModules();const [params,setParams]=useSearchParams();
 const orders=can('orders.view'),proformas=can('proforma.view')&&isModuleEnabled('proforma');
 const selected=params.get('commerce')==='proformas'&&proformas?'proformas':orders?'orders':'proformas';
 return <Tabs value={selected} onValueChange={v=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('commerce',v);return next;})}>
 <TabsList aria-label="Commandes et proformas clients">{orders&&<TabsTrigger value="orders">Commandes & Livraisons</TabsTrigger>}{proformas&&<TabsTrigger value="proformas">Devis & Proformas</TabsTrigger>}</TabsList>
 <Suspense fallback={<Skeleton className="h-64"/>}>{orders&&<TabsContent value="orders"><Orders/></TabsContent>}{proformas&&<TabsContent value="proformas"><Proformas/></TabsContent>}</Suspense></Tabs>;
}
