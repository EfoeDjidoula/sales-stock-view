import { useState } from "react";
import { useClients, Client, ClientInsert } from "@/hooks/useClients";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Plus, Trash2, Pencil, Users, Loader2, AlertTriangle, MapPin, CornerDownRight, Link2, Unlink } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { accountClients, attachableClients, clientsBySite, sitesOf } from "@/lib/clientSites";
import { toast } from "sonner";
import { GpsFields } from "@/components/stations/GpsFields";
import { gpsFieldText, parseGps } from "@/lib/gpsCoords";

const emptyForm = (): ClientInsert => ({
  name: "",
  contact_name: "",
  phone: "",
  email: "",
  address: "",
  tax_id: "",
  notes: "",
  parent_client_id: null,
  is_active: true,
});

const validateClient = (f: ClientInsert): string[] => {
  const errors: string[] = [];
  if (!f.name?.trim()) errors.push("Le nom du client est obligatoire.");
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) errors.push("L'adresse email n'est pas valide.");
  return errors;
};

export const ClientsModule = () => {
  const { clients, loading, createClient, updateClient, deleteClient } = useClients();
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<ClientInsert>(emptyForm());
  const [errors, setErrors] = useState<string[]>([]);
  const [gps, setGps] = useState({ lat: "", lng: "" });
  const [deleting, setDeleting] = useState<Client | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [attachId, setAttachId] = useState("");
  const [pendingAttach, setPendingAttach] = useState<Client | null>(null);
  const [linking, setLinking] = useState(false);

  const openCreate = () => {
    setEditingId(null);
    setFormData(emptyForm());
    setGps({ lat: "", lng: "" });
    setErrors([]);
    setAttachId("");
    setIsOpen(true);
  };

  const openCreateSite = (account: Client) => {
    openCreate();
    setFormData({ ...emptyForm(), parent_client_id: account.id });
  };

  const openEdit = (c: Client) => {
    setEditingId(c.id);
    setFormData({
      name: c.name,
      contact_name: c.contact_name || "",
      phone: c.phone || "",
      email: c.email || "",
      address: c.address || "",
      tax_id: c.tax_id || "",
      notes: c.notes || "",
      parent_client_id: c.parent_client_id ?? null,
      is_active: c.is_active,
    });
    setGps({ lat: gpsFieldText(c.gps_lat), lng: gpsFieldText(c.gps_lng) });
    setErrors([]);
    setAttachId("");
    setIsOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const coords = parseGps(gps.lat, gps.lng);
    const v = validateClient(formData);
    if (!coords.ok && coords.error) v.push(coords.error);
    setErrors(v);
    if (v.length > 0) {
      toast.error("Veuillez corriger les erreurs du formulaire");
      return;
    }
    setSubmitting(true);
    const payload = { ...formData, gps_lat: coords.lat, gps_lng: coords.lng };
    const ok = editingId
      ? await updateClient(editingId, payload)
      : await createClient(payload);
    setSubmitting(false);
    if (ok) {
      setIsOpen(false);
      setFormData(emptyForm());
      setEditingId(null);
    }
  };

  const rows = clientsBySite(clients);
  const editing = editingId ? clients.find((c) => c.id === editingId) : undefined;
  const editingSite = !!editing?.parent_client_id;
  const accounts = accountClients(clients).filter((c) => c.id !== editingId);
  const parentAccount = formData.parent_client_id ? clients.find((c) => c.id === formData.parent_client_id) : undefined;
  const mySites = editingId && !editingSite ? sitesOf(clients, editingId) : [];
  const attachable = editingId && !editingSite ? attachableClients(clients, editingId) : [];

  const setParent = async (client: Client, parentId: string | null) => {
    setLinking(true);
    await updateClient(client.id, { parent_client_id: parentId });
    setLinking(false);
  };

  if (loading && clients.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-display font-semibold">Gestion des clients</h2>
          <p className="text-sm text-muted-foreground">
            Créez et gérez votre portefeuille de clients
          </p>
        </div>
        <Dialog open={isOpen} onOpenChange={(open) => { setIsOpen(open); if (!open) setErrors([]); }}>
          <DialogTrigger asChild>
            <Button className="gap-2" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              Nouveau client
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                {editingId ? "Modifier le client" : formData.parent_client_id ? "Ajouter un site de livraison" : "Enregistrer un client"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              {errors.length > 0 && (
                <Alert variant="destructive">
                  <AlertTriangle className="w-4 h-4" />
                  <AlertTitle>Erreurs de saisie</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc pl-4 space-y-1">
                      {errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}

              {!editingId && parentAccount && (
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                  <MapPin className="w-4 h-4 text-primary shrink-0" />
                  <span>Site de livraison de</span>
                  <strong>{parentAccount.name}</strong>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">{formData.parent_client_id ? "Nom du site" : "Nom / Raison sociale"}</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder={formData.parent_client_id ? "Ex: Chantier Adounko" : "Ex: Société ABC"}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact_name">Personne de contact</Label>
                  <Input
                    id="contact_name"
                    value={formData.contact_name || ""}
                    onChange={(e) => setFormData({ ...formData, contact_name: e.target.value })}
                    placeholder="Ex: Jean Doe"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phone">Téléphone</Label>
                  <Input
                    id="phone"
                    value={formData.phone || ""}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="Ex: +229 ..."
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email || ""}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="Ex: contact@abc.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="tax_id">Identifiant fiscal (IFU)</Label>
                  <Input
                    id="tax_id"
                    value={formData.tax_id || ""}
                    onChange={(e) => setFormData({ ...formData, tax_id: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">Adresse</Label>
                  <Input
                    id="address"
                    value={formData.address || ""}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  />
                </div>
              </div>

              {!editingId && !parentAccount && (
                <p className="text-xs text-muted-foreground">
                  Ce client sera un compte principal. Pour lui ajouter des sites de livraison, enregistrez-le puis ouvrez sa fiche (crayon) : vous pourrez y rattacher des clients déjà créés.
                </p>
              )}

              {editingSite && (
                <div className="space-y-2">
                  <Label htmlFor="parent_client">Compte principal</Label>
                  <Select
                    value={formData.parent_client_id ?? "none"}
                    onValueChange={(v) => setFormData({ ...formData, parent_client_id: v === "none" ? null : v })}
                  >
                    <SelectTrigger id="parent_client"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucun — client principal indépendant</SelectItem>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Les bons de commande globaux, le crédit et les factures restent sur le compte principal.
                  </p>
                </div>
              )}

              {editingId && !editingSite && (
                <div className="space-y-3 rounded-md border border-border p-3" data-testid="client-sites">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <MapPin className="w-4 h-4 text-primary" />
                    <span>Sites de livraison rattachés</span>
                    <Badge variant="secondary">{mySites.length}</Badge>
                  </div>
                  {mySites.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Aucun site rattaché pour l'instant.</p>
                  ) : (
                    <ul className="space-y-1">
                      {mySites.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2"><CornerDownRight className="w-4 h-4 text-muted-foreground" />{s.name}</span>
                          <Button type="button" variant="ghost" size="sm" className="gap-1" disabled={linking} aria-label={`Détacher ${s.name}`} onClick={() => setParent(s, null)}>
                            <Unlink className="w-4 h-4" />
                            Détacher
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="attach_client">Rattacher un client existant comme site</Label>
                    {attachable.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Aucun autre client à rattacher.</p>
                    ) : (
                      <div className="flex gap-2">
                        <Select value={attachId} onValueChange={setAttachId}>
                          <SelectTrigger id="attach_client" className="flex-1"><SelectValue placeholder="Choisir un client…" /></SelectTrigger>
                          <SelectContent>
                            {attachable.map((a) => (
                              <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          type="button"
                          variant="secondary"
                          className="gap-2"
                          disabled={!attachId || linking}
                          onClick={() => setPendingAttach(attachable.find((a) => a.id === attachId) ?? null)}
                        >
                          <Link2 className="w-4 h-4" />
                          Rattacher
                        </Button>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Les livraisons des sites sont facturées sur ce compte, avec ses conditions et son plafond de crédit.
                    </p>
                  </div>
                </div>
              )}

              <GpsFields
                idPrefix="client"
                title="Coordonnées GPS du site de livraison"
                lat={gps.lat}
                lng={gps.lng}
                onChange={(lat, lng) => setGps({ lat, lng })}
              />

              <div className="space-y-2">
                <Label htmlFor="notes">Notes (optionnel)</Label>
                <Textarea
                  id="notes"
                  value={formData.notes || ""}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={2}
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="is_active"
                  type="checkbox"
                  checked={formData.is_active ?? true}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  className="h-4 w-4"
                />
                <Label htmlFor="is_active">{formData.parent_client_id ? "Site actif" : "Client actif"}</Label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  {editingId ? "Enregistrer" : "Ajouter"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Clients ({accountClients(clients).length}) et sites de livraison ({clients.length - accountClients(clients).length})</CardTitle>
        </CardHeader>
        <CardContent>
          {clients.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Aucun client enregistré</p>
              <p className="text-sm">Cliquez sur « Nouveau client » pour commencer</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Téléphone</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>IFU</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead className="w-[130px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">
                        <span className={c.isSite ? "flex items-center gap-2 pl-4 font-normal" : "flex flex-wrap items-center gap-2"}>
                          {c.isSite && <CornerDownRight className="w-4 h-4 text-muted-foreground" />}
                          {c.name}
                          {c.isSite && <Badge variant="outline">Site</Badge>}
                          {c.siteCount > 0 && <Badge variant="secondary">{c.siteCount} site{c.siteCount > 1 ? "s" : ""}</Badge>}
                        </span>
                      </TableCell>
                      <TableCell>{c.contact_name || "—"}</TableCell>
                      <TableCell>{c.phone || "—"}</TableCell>
                      <TableCell>{c.email || "—"}</TableCell>
                      <TableCell>{c.tax_id || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={c.is_active ? "default" : "secondary"}>
                          {c.is_active ? "Actif" : "Inactif"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {!c.isSite && (
                            <Button variant="ghost" size="icon" aria-label={`Ajouter un site à ${c.name}`} title="Ajouter un site de livraison" onClick={() => openCreateSite(c)}>
                              <MapPin className="w-4 h-4" />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" aria-label={`Modifier ${c.name}`} onClick={() => openEdit(c)}>
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            aria-label={`Supprimer ${c.name}`}
                            onClick={() => setDeleting(c)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!pendingAttach} onOpenChange={(open) => !open && setPendingAttach(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rattacher ce client comme site ?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{pendingAttach?.name}</strong> <span>deviendra un site de livraison de</span> <strong>{editing?.name}</strong>. <span>Ses livraisons non encore facturées seront facturées sur le compte principal.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const target = pendingAttach;
                setPendingAttach(null);
                setAttachId("");
                if (target && editingId) await setParent(target, editingId);
              }}
            >
              Rattacher
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Supprimer le client
            </AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir supprimer définitivement le client <strong>{deleting?.name}</strong> ? Cette action est irréversible et les données associées ne pourront pas être récupérées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deleting) await deleteClient(deleting.id);
                setDeleting(null);
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
