import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useScope } from '@/hooks/useScope';
import { usePermissions } from '@/hooks/usePermissions';
import { customerOrderScope, customerOrderStage, type CustomerOrderLine } from '@/lib/customerOrders';
import { accountClients, sitesOf } from '@/lib/clientSites';
import { readAllScopedRows } from '@/lib/scopedRows';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Plus, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
const db = supabase as any;
const fmt=(n:unknown)=>Number(n??0).toLocaleString('fr-FR',{maximumFractionDigits:0});
export function CustomerOrdersModule() {
 const {tenantId,countryId,scopeQuery}=useScope(); const {can}=usePermissions(); const qc=useQueryClient();
 const [params,setParams]=useSearchParams(); const search=params.get('bc_search')??'';
 const [open,setOpen]=useState(false); const [detail,setDetail]=useState<CustomerOrderLine|null>(null);
 const [form,setForm]=useState({reference:'',client_id:'',scope:'',order_date:new Date().toISOString().slice(0,10),notes:''});
 const [lines,setLines]=useState([{product_id:'',ordered_litres:''}]);
 const query=useQuery({queryKey:['customer-orders',tenantId,countryId],enabled:!!tenantId&&!!countryId,refetchInterval:30000,
  queryFn:async()=>{
   const [orders,clients,products,events]=await Promise.all([
    db.rpc('b2b_customer_order_overview',{_tenant:tenantId,_country:countryId}),
    readAllScopedRows<any>(()=>scopeQuery(db.from('clients').select('id,name,parent_client_id')).eq('is_active',true).order('name').order('id')),
    readAllScopedRows<any>(()=>scopeQuery(db.from('petroleum_products').select('id,name')).eq('status','active').order('name').order('id')),
    readAllScopedRows<any>(()=>scopeQuery(db.from('b2b_customer_order_events').select('*')).order('created_at').order('id')),
   ]);
   if(orders.error)throw new Error(orders.error.message);
   return {orders:(orders.data??[]) as CustomerOrderLine[],clients,products,events};
  }});
 const mutation=useMutation({mutationFn:async({action,data}:{action:string;data:any})=>{
   const r=await db.rpc('b2b_customer_order_action',{_action:action,_tenant:tenantId,_country:countryId,_data:data});
   if(r.error)throw new Error(r.error.message);return r.data;
  },onSuccess:()=>{void qc.invalidateQueries({queryKey:['customer-orders']});setOpen(false);toast.success('Bon de commande client enregistré');},onError:(e)=>toast.error(e.message)});
 const save=()=>{
  if(!form.reference.trim()||!form.client_id||!form.scope||lines.some(l=>!l.product_id||!Number.isFinite(Number(l.ordered_litres))||Number(l.ordered_litres)<=0))return toast.error('Renseignez le client, la portée du BC, la référence et les volumes positifs.');
  // A global order is held by the main account; a specific one by the chosen site.
  const global=form.scope==='global';
  mutation.mutate({action:'create',data:{reference:form.reference,order_date:form.order_date,notes:form.notes,client_id:global?form.client_id:form.scope,scope:global?'global':'site',lines}});
 };
 const transition=(o:CustomerOrderLine,action:string)=>{
  const reason=window.prompt('Motif (5 caractères minimum)');if(!reason)return;
  mutation.mutate({action,data:{id:o.customer_order_id,reason}});
 };
 const formSites=sitesOf(query.data?.clients??[],form.client_id);
 const rows=(query.data?.orders??[]).filter(o=>`${o.reference} ${o.account_name??''} ${o.client_name} ${o.product_name}`.toLowerCase().includes(search.toLowerCase()));
 return <div className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-display font-semibold">Bons de commande clients</h2><p className="text-sm text-muted-foreground">Commandé, réservé, livré et restant par client et produit.</p></div>
   <div className="flex gap-2"><Button variant="outline" onClick={()=>void query.refetch()}><RefreshCw className="w-4 h-4 mr-2"/>Actualiser</Button>{can('orders','create')&&<Button onClick={()=>{setForm({reference:'',client_id:'',scope:'',order_date:new Date().toISOString().slice(0,10),notes:''});setLines([{product_id:'',ordered_litres:''}]);setOpen(true);}}><Plus className="w-4 h-4 mr-2"/>Nouveau BC client</Button>}</div></div>
  <p className="text-sm text-muted-foreground">Un chargement B2B réserve le volume du BC. Seule la réception confirmée augmente le livré. Les conditions de crédit et les prix officiels restent gérés dans Clients B2B.</p>
  <Input aria-label="Rechercher un BC client" placeholder="Référence, client, produit…" value={search} onChange={e=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('bc_search',e.target.value);return next;})}/>
  {query.isLoading?<Skeleton className="h-64"/>:query.error?<p role="alert" className="text-destructive">{query.error.message}</p>:<div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm"><thead className="bg-secondary"><tr>{['BC / date','Client','Portée','Produit','Commandé (L)','Réservé (L)','Livré (L)','Reste à livrer (L)','Libre (L)','État','Actions'].map(h=><th key={h} className="p-3 text-left whitespace-nowrap">{h}</th>)}</tr></thead><tbody>
   {rows.map(o=><tr key={o.id} className="border-t border-border"><td className="p-3">{o.reference}<div className="text-muted-foreground text-xs">{o.order_date}</div></td><td className="p-3">{o.account_name??o.client_name}</td><td className="p-3">{customerOrderScope(o)}</td><td className="p-3">{o.product_name}</td>{[o.ordered_litres,o.reserved_litres,o.delivered_litres,o.remaining_litres,o.available_litres].map((n,i)=><td key={i} className="p-3 tabular-nums whitespace-nowrap">{fmt(n)}</td>)}<td className="p-3">{customerOrderStage(o)}</td><td className="p-3"><div className="flex gap-1"><Button size="sm" variant="outline" onClick={()=>setDetail(o)}>Livraisons & historique</Button>{can('orders','edit')&&(o.status==='active'?<><Button size="sm" variant="ghost" disabled={mutation.isPending||Number(o.reserved_litres)>0} onClick={()=>transition(o,'close')}>Clôturer</Button><Button size="sm" variant="ghost" disabled={mutation.isPending||Number(o.reserved_litres)>0||Number(o.delivered_litres)>0} onClick={()=>transition(o,'cancel')}>Annuler</Button></>:<Button size="sm" variant="ghost" disabled={mutation.isPending} onClick={()=>transition(o,'reopen')}>Réouvrir</Button>)}</div></td></tr>)}
   {!rows.length&&<tr><td colSpan={11} className="p-8 text-center text-muted-foreground">Aucun bon de commande client enregistré.</td></tr>}
  </tbody></table></div>}
  <Dialog open={open} onOpenChange={v=>{if(!mutation.isPending)setOpen(v);}}><DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Nouveau bon de commande client</DialogTitle></DialogHeader><div className="grid sm:grid-cols-2 gap-3">
   <div><Label htmlFor="customer-bc-ref">Référence BC client</Label><Input id="customer-bc-ref" value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})}/></div>
   <div><Label htmlFor="customer-bc-client">Client B2B</Label><Select value={form.client_id} onValueChange={v=>setForm({...form,client_id:v,scope:sitesOf(query.data?.clients??[],v).length?'':v})}><SelectTrigger id="customer-bc-client"><SelectValue placeholder="Choisir le client"/></SelectTrigger><SelectContent>{accountClients(query.data?.clients??[]).map(c=><SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
   {formSites.length>0&&<div><Label htmlFor="customer-bc-scope">Portée du BC</Label><Select value={form.scope} onValueChange={v=>setForm({...form,scope:v})}><SelectTrigger id="customer-bc-scope"><SelectValue placeholder="Global ou site précis"/></SelectTrigger><SelectContent><SelectItem value="global">Global — tous les sites du client</SelectItem><SelectItem value={form.client_id}>Site principal uniquement</SelectItem>{formSites.map(s=><SelectItem key={s.id} value={s.id}>Site : {s.name}</SelectItem>)}</SelectContent></Select><p className="text-xs text-muted-foreground mt-1">Un BC global est débité par les livraisons sur tous les sites ; un BC spécifique par un seul site.</p></div>}
   <div><Label htmlFor="customer-bc-date">Date du BC</Label><Input id="customer-bc-date" type="date" max={new Date().toISOString().slice(0,10)} value={form.order_date} onChange={e=>setForm({...form,order_date:e.target.value})}/></div>
  </div><div className="space-y-3">{lines.map((l,i)=><div key={i} className="grid sm:grid-cols-3 gap-2 items-end"><div><Label htmlFor={`customer-bc-product-${i}`}>Produit {i+1}</Label><Select value={l.product_id} onValueChange={v=>setLines(lines.map((x,j)=>j===i?{...x,product_id:v}:x))}><SelectTrigger id={`customer-bc-product-${i}`}><SelectValue placeholder="Choisir le produit"/></SelectTrigger><SelectContent>{query.data?.products.filter(p=>p.id===l.product_id||!lines.some(x=>x.product_id===p.id)).map(p=><SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select></div><div><Label htmlFor={`customer-bc-litres-${i}`}>Volume commandé {i+1} (L)</Label><Input id={`customer-bc-litres-${i}`} type="number" min="0" step="any" value={l.ordered_litres} onChange={e=>setLines(lines.map((x,j)=>j===i?{...x,ordered_litres:e.target.value}:x))}/></div>{lines.length>1&&<Button variant="ghost" onClick={()=>setLines(lines.filter((_,j)=>j!==i))}>Retirer le produit {i+1}</Button>}</div>)}<Button variant="outline" disabled={lines.length>=(query.data?.products.length??0)} onClick={()=>setLines([...lines,{product_id:'',ordered_litres:''}])}>Ajouter un produit</Button></div>
   <div><Label htmlFor="customer-bc-notes">Observations</Label><Textarea id="customer-bc-notes" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></div><DialogFooter><Button disabled={mutation.isPending} onClick={save}>Enregistrer le BC client</Button></DialogFooter></DialogContent></Dialog>
  <Dialog open={!!detail} onOpenChange={()=>setDetail(null)}><DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{detail?.reference} — Livraisons & historique</DialogTitle></DialogHeader><p>{detail?.account_name??detail?.client_name} · {detail&&customerOrderScope(detail)} · {detail?.product_name}</p>{detail?.deliveries.map(l=><div key={l.load_id} className="border-b border-border py-2 text-sm">{l.trip}{l.site?` · ${l.site}`:''} · prévu {fmt(l.planned_litres)} L · {l.delivered_litres===null?'En attente de réception':`livré ${fmt(l.delivered_litres)} L`} · Facture : {l.invoice??'Non facturée'}</div>)}{!detail?.deliveries.length&&<p>Aucune livraison rattachée.</p>}{query.data?.events.filter(e=>e.customer_order_id===detail?.customer_order_id).map(e=><p key={e.id} className="text-sm text-muted-foreground">{new Date(e.created_at).toLocaleString('fr-FR')} · {({create:'Création',close:'Clôture',cancel:'Annulation',reopen:'Réouverture'} as Record<string,string>)[e.action]} {e.reason}</p>)}</DialogContent></Dialog>
 </div>;
}
