import {useState} from 'react';
import {useLanguage} from '@/hooks/useLanguage';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {useSearchParams} from 'react-router-dom';
import {supabase} from '@/integrations/supabase/client';
import {useScope} from '@/hooks/useScope';
import {usePermissions} from '@/hooks/usePermissions';
import {readAllScopedRows} from '@/lib/scopedRows';
import {exportProformaPdf,computeTotals} from '@/lib/proforma';
import {proformaStage,canConvertProforma,proformaQuantities,type CustomerProforma} from '@/lib/customerProformas';
import {openStoredFile} from '@/lib/storageFiles';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@/components/ui/select';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter} from '@/components/ui/dialog';
import {Skeleton} from '@/components/ui/skeleton';
import {toast} from 'sonner';
const db=supabase as any;
const today=()=>new Date().toISOString().slice(0,10);
export function ProformaModule() {
 const {language}=useLanguage();
 const {tenantId,countryId,scopeQuery}=useScope();const {can}=usePermissions();const qc=useQueryClient();
 const [params,setParams]=useSearchParams();const search=params.get('proforma_search')??'';
 const [open,setOpen]=useState(false);const [detail,setDetail]=useState<CustomerProforma|null>(null);const [convert,setConvert]=useState<CustomerProforma|null>(null);
 const blank=()=>({client_id:'',issue_date:today(),valid_until:today(),super:'',gasoil:''});const [form,setForm]=useState(blank);const [reference,setReference]=useState('');const [orderDate,setOrderDate]=useState(today);
 const q=useQuery({queryKey:['customer-proformas',tenantId,countryId],enabled:!!tenantId&&!!countryId,queryFn:async()=>{
  const [rows,clients,events]=await Promise.all([
   readAllScopedRows<CustomerProforma>(()=>scopeQuery(db.from('b2b_customer_proformas').select('*')).order('created_at',{ascending:false}).order('id')),
   db.rpc('customer_proforma_clients',{_tenant:tenantId,_country:countryId}),
   readAllScopedRows<any>(()=>scopeQuery(db.from('b2b_customer_proforma_events').select('*')).order('created_at').order('id'))]);
  if(clients.error)throw new Error(clients.error.message);return {rows,clients:clients.data as {id:string;name:string}[],events};}});
 const mutate=useMutation({mutationFn:async({action,data}:{action:string;data:any})=>{
  const r=await db.rpc('customer_proforma_action',{_action:action,_tenant:tenantId,_country:countryId,_data:data});if(r.error)throw new Error(r.error.message);return r.data as string;
 },onSuccess:()=>{void qc.invalidateQueries({queryKey:['customer-proformas']});void qc.invalidateQueries({queryKey:['customer-orders']});setOpen(false);setConvert(null);toast.success('Proforma enregistrée');},onError:e=>toast.error(e.message)});
 const [issuing,setIssuing]=useState(false);
 const issue=async(p:CustomerProforma)=>{setIssuing(true);try{
  const blob=exportProformaPdf(p.snapshot.lines,{number:p.number,date:p.issue_date,validUntil:p.valid_until,client:p.snapshot.client,structureLabel:p.snapshot.structureLabel,countryName:p.snapshot.countryName},p.snapshot.company,true);
  if(!blob)throw new Error('PDF non généré');
  const path=`${p.tenant_id}/${p.country_id}/${p.id}/document.pdf`;
  const r=await supabase.storage.from('customer-proformas').upload(path,blob,{contentType:'application/pdf',upsert:false});
  // A saved PDF can survive a lost issue response; never overwrite it on retry.
  if(r.error && !['409','Duplicate'].includes(String((r.error as any).statusCode)) && !r.error.message.toLowerCase().includes('already exists'))throw r.error;
  await mutate.mutateAsync({action:'issue',data:{id:p.id}});
 }catch(e){toast.error((e as Error).message);}finally{setIssuing(false);}};
 const save=()=>{try{if(!form.client_id)throw new Error('Sélectionnez un client créé.');const lines=proformaQuantities(form.super,form.gasoil);mutate.mutate({action:'create',data:{client_id:form.client_id,issue_date:form.issue_date,valid_until:form.valid_until,lines}});}catch(e){toast.error((e as Error).message);}};
 const busy=mutate.isPending||issuing;const rows=(q.data?.rows??[]).filter(p=>`${p.number} ${p.snapshot.client.name}`.toLowerCase().includes(search.toLowerCase()));
 return <div className="space-y-4"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-xl font-display font-semibold">Proformas clients</h2><p className="text-sm text-muted-foreground">Devis enregistrés, PDF conservés et conversion vers vos commandes clients. Aucun mouvement de stock.</p></div>{can('proforma.create')&&<Button onClick={()=>{setForm(blank());setOpen(true);}}>Nouvelle proforma client</Button>}</div>
 <Input aria-label="Rechercher une proforma" placeholder="Numéro ou client…" value={search} onChange={e=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('proforma_search',e.target.value);return next;})}/>
 {q.isLoading?<Skeleton className="h-64"/>:q.error?<p role="alert" className="text-destructive">{q.error.message}</p>:<div className="overflow-x-auto border rounded-lg"><table className="w-full text-sm"><thead className="bg-secondary"><tr>{['Numéro / date','Client','Validité','Total TTC','État','Actions'].map(h=><th key={h} className="p-3 text-left whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{rows.map(p=><tr key={p.id} className="border-t"><td className="p-3 whitespace-nowrap">{p.number}<div className="text-xs text-muted-foreground">{p.issue_date}</div></td><td className="p-3">{p.snapshot.client.name}</td><td className="p-3">{p.valid_until}</td><td className="p-3 whitespace-nowrap">{computeTotals(p.snapshot.lines).ttc.toLocaleString('fr-FR')} FCFA</td><td className="p-3">{proformaStage(p,today())}</td><td className="p-3"><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>setDetail(p)}>Détail & historique</Button>{p.status==='draft'&&p.valid_until>=today()&&can('proforma.create')&&<Button size="sm" disabled={busy} onClick={()=>void issue(p)}>Émettre et conserver le PDF</Button>}{p.pdf_path&&can('proforma.export')&&<Button size="sm" variant="outline" onClick={async()=>{if(!await openStoredFile('customer-proformas',p.pdf_path!,`${p.number}.pdf`))toast.error('Ouverture du PDF refusée');}}>PDF conservé</Button>}{p.pdf_path&&can('proforma.export')&&<Button size="sm" variant="outline" onClick={()=>exportProformaPdf(p.snapshot.lines,{number:p.number,date:p.issue_date,validUntil:p.valid_until,client:p.snapshot.client,structureLabel:p.snapshot.structureLabel,countryName:p.snapshot.countryName,presentationCopy:true},p.snapshot.company)}>{language==='en'?'PDF in current language':'PDF dans la langue actuelle'}</Button>}{p.status==='issued'&&p.valid_until>=today()&&can('proforma.edit')&&<Button size="sm" disabled={busy} onClick={()=>mutate.mutate({action:'accept',data:{id:p.id}})}>Marquer acceptée</Button>}{canConvertProforma(p,today())&&can('proforma.edit')&&can('orders.create')&&<Button size="sm" disabled={busy} onClick={()=>{setReference('');setOrderDate(today());setConvert(p);}}>Créer le BC client</Button>}{['draft','issued','accepted'].includes(p.status)&&can('proforma.edit')&&<Button size="sm" variant="ghost" disabled={busy} onClick={()=>{const reason=window.prompt('Motif d’annulation (5 caractères minimum)');if(reason)mutate.mutate({action:'cancel',data:{id:p.id,reason}});}}>Annuler</Button>}</div></td></tr>)}{!rows.length&&<tr><td colSpan={6} className="p-8 text-center text-muted-foreground">Aucune proforma client enregistrée.</td></tr>}</tbody></table></div>}
 <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Nouvelle proforma client</DialogTitle></DialogHeader><div><Label htmlFor="proforma-client">Client</Label><Select value={form.client_id} onValueChange={v=>setForm({...form,client_id:v})}><SelectTrigger id="proforma-client"><SelectValue placeholder="Choisir un client créé"/></SelectTrigger><SelectContent>{q.data?.clients.map(c=><SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>{[['issue_date','Date d’émission','date'],['valid_until','Valable jusqu’au','date'],['super','Volume Super (L)','number'],['gasoil','Volume Gasoil (L)','number']].map(([k,label,type])=><div key={k}><Label htmlFor={`proforma-${k}`}>{label}</Label><Input id={`proforma-${k}`} type={type} min={type==='number'?'0':undefined} step={type==='number'?'any':undefined} value={form[k as keyof typeof form]} onChange={e=>setForm({...form,[k]:e.target.value})}/></div>)}<p className="text-sm text-muted-foreground">Le prix et les taxes proviennent de la structure officielle active à la date d’émission. Le numéro est attribué automatiquement. Indiquez la validité souhaitée.</p><DialogFooter><Button disabled={busy} onClick={save}>Enregistrer le brouillon</Button></DialogFooter></DialogContent></Dialog>
 <Dialog open={!!convert} onOpenChange={()=>setConvert(null)}><DialogContent><DialogHeader><DialogTitle>Convertir {convert?.number} en BC client</DialogTitle></DialogHeader><Label htmlFor="proforma-bc-reference">Référence du BC reçu du client</Label><Input id="proforma-bc-reference" value={reference} onChange={e=>setReference(e.target.value)}/><Label htmlFor="proforma-bc-date">Date du BC client</Label><Input id="proforma-bc-date" type="date" value={orderDate} max={today()} onChange={e=>setOrderDate(e.target.value)}/><p className="text-sm text-muted-foreground">Les produits et volumes sont repris sans ressaisie. Une proforma ne réserve aucun stock ; seuls les chargements liés au BC le font.</p><Button disabled={busy||!reference.trim()} onClick={()=>mutate.mutate({action:'convert',data:{id:convert?.id,reference,order_date:orderDate}})}>Enregistrer le BC issu de la proforma</Button></DialogContent></Dialog>
 <Dialog open={!!detail} onOpenChange={()=>setDetail(null)}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{detail?.number} — Détail & historique</DialogTitle></DialogHeader><p>{detail?.snapshot.client.name}</p>{detail?.snapshot.lines.map(l=><p key={l.product}>{l.productLabel} · {l.quantity.toLocaleString('fr-FR')} L · {l.breakdown.ttc} FCFA/L · {(l.quantity*l.breakdown.ttc).toLocaleString('fr-FR')} FCFA</p>)}<p className="text-sm text-muted-foreground">Structure : {detail?.snapshot.structureLabel} · Valable jusqu’au {detail?.valid_until}</p>{detail?.customer_order_id&&<p>Bon de commande client créé et lié à cette proforma.</p>}{q.data?.events.filter(e=>e.proforma_id===detail?.id).map(e=><p key={e.id} className="text-sm">{new Date(e.created_at).toLocaleString('fr-FR')} · {({create:'Création',issue:'Émission',accept:'Acceptation',convert:'Conversion en BC',cancel:'Annulation'} as Record<string,string>)[e.action]} {e.reason}</p>)}</DialogContent></Dialog>
 </div>;
}
