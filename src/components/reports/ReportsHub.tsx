import {lazy,Suspense} from 'react';
import {useSearchParams} from 'react-router-dom';
import {usePermissions} from '@/hooks/usePermissions';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Skeleton} from '@/components/ui/skeleton';
const Reports=lazy(()=>import('./PeriodicReportsModule'));
const Pro=lazy(()=>import('@/components/pro/ProSuiteModule'));
export function ReportsHub(){const {can}=usePermissions();const [params,setParams]=useSearchParams();const reports=can('periodic_reports.view'),pro=can('pro_suite.view');const selected=params.get('report_section')==='pro'&&pro?'pro':reports?'reports':'pro';
 return <Tabs value={selected} onValueChange={v=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('report_section',v);return next;})}><TabsList aria-label="Rapports et outils">{reports&&<TabsTrigger value="reports">Rapports périodiques</TabsTrigger>}{pro&&<TabsTrigger value="pro">Outils & Suite Pro</TabsTrigger>}</TabsList><Suspense fallback={<Skeleton className="h-64"/>}>{reports&&<TabsContent value="reports"><Reports/></TabsContent>}{pro&&<TabsContent value="pro"><Pro/></TabsContent>}</Suspense></Tabs>;
}
