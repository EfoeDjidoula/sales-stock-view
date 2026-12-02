import { useEffect, useState } from "react";
import ExcelJS from "exceljs";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useScope } from "@/hooks/useScope";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Upload, Download, Loader2 } from "lucide-react";
import { parseGridWorkbook, type GridParse } from "@/lib/perequationGrid";

interface Locality { name: string; distance_km: number | null; rate_per_liter: number; tier: string | null; effective_from: string }
interface Props { stations: { id: string; name: string; zone_id?: string | null; perequation_locality?: string | null }[]; zones: { id: string; name: string }[]; canEdit: boolean; onChanged: () => void }

const isXlsx = async (f: File) => { const b = new Uint8Array(await f.slice(0, 4).arrayBuffer()); return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04; };

export const PerequationGridImport = ({ stations, zones, canEdit, onChanged }: Props) => {
  const { tenantId, countryId } = useScope();
  const [grid, setGrid] = useState<Locality[]>([]);
  const [preview, setPreview] = useState<GridParse | null>(null);
  const [effective, setEffective] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!tenantId || !countryId) return;
    const { data } = await (supabase as any).from("perequation_localities").select("name,distance_km,rate_per_liter,tier,effective_from")
      .eq("tenant_id", tenantId).eq("country_id", countryId).order("name");
    setGrid((data ?? []) as Locality[]);
  };
  useEffect(() => { load(); }, [tenantId, countryId]); // eslint-disable-line react-hooks/exhaustive-deps

  const onFile = async (f?: File) => {
    if (!f) return;
    if (!(await isXlsx(f))) return toast({ variant: "destructive", title: "Fichier refusé", description: "Seul le format .xlsx est accepté." });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await f.arrayBuffer());
    const res = parseGridWorkbook(wb, stations.map((s) => ({ id: s.id, name: s.name, currentLocality: s.perequation_locality ?? null })));
    if (!res.grid.length) return toast({ variant: "destructive", title: "Grille introuvable", description: "Aucune ligne Localité / Tarif détectée." });
    setPreview(res);
  };

  const apply = async () => {
    if (!preview || !tenantId || !countryId) return;
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("perequation_import_grid", {
      _tenant: tenantId, _country: countryId, _effective: effective,
      _grid: preview.grid, _stations: preview.stations.filter((s) => s.locality && s.found).map((s) => ({ station_id: s.station_id, locality: s.locality })),
    });
    setBusy(false);
    if (error) return toast({ variant: "destructive", title: "Import refusé", description: error.message });
    toast({ title: "Grille importée", description: `${data.localities} localités, ${data.zones} zones, ${data.stations} stations rattachées, taux en vigueur au ${effective.split("-").reverse().join("/")}. Lignes à recouvrer recalculées.` });
    setPreview(null); load(); onChanged();
  };

  const exportTemplate = async () => {
    const wb = new ExcelJS.Workbook();
    const g = wb.addWorksheet("Grille");
    g.addRow(["N°", "Localité", "Distance (km)", "Tarif (F/L)", "Zone"]).font = { bold: true };
    grid.forEach((l, i) => g.addRow([i + 1, l.name, l.distance_km, Number(l.rate_per_liter), l.tier]));
    const r = wb.addWorksheet("Rapprochement stations");
    r.addRow(["Station", "Localisation actuelle", "Localité retenue (grille)", "Zone"]).font = { bold: true };
    stations.forEach((s) => { const l = s.perequation_locality ?? ""; r.addRow([s.name, l, l, zones.find((x) => x.id === s.zone_id)?.name ?? ""]); });
    [g, r].forEach((w) => w.columns.forEach((c) => { c.width = 24; }));
    const blob = new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "grille-perequation.xlsx"; a.click(); URL.revokeObjectURL(a.href);
  };

  const invalid = preview?.stations.filter((s) => s.locality && !s.found) ?? [];

  return (
    <Card className="glass-card">
      <CardHeader className="flex flex-row items-center justify-between gap-2 flex-wrap">
        <CardTitle className="text-base">Grille officielle ({grid.length} localités{grid[0] ? ` — en vigueur au ${grid[0].effective_from.split("-").reverse().join("/")}` : ""})</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={exportTemplate}><Download className="h-4 w-4 mr-1" />Télécharger la grille</Button>
          {canEdit && (
            <Button size="sm" asChild><label className="cursor-pointer"><Upload className="h-4 w-4 mr-1" />Importer une nouvelle grille
              <input type="file" accept=".xlsx" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} /></label></Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="max-h-96 overflow-auto">
        <Table>
          <TableHeader><TableRow><TableHead>Localité</TableHead><TableHead className="text-right">Distance (km)</TableHead><TableHead className="text-right">Tarif (F/L)</TableHead><TableHead>Classe</TableHead></TableRow></TableHeader>
          <TableBody>
            {grid.map((l) => <TableRow key={l.name}><TableCell>{l.name}</TableCell><TableCell className="text-right">{l.distance_km ?? "—"}</TableCell><TableCell className="text-right">{Number(l.rate_per_liter)}</TableCell><TableCell>{l.tier ?? "—"}</TableCell></TableRow>)}
            {!grid.length && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Aucune grille importée.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Vérifier la nouvelle grille</DialogTitle></DialogHeader>
          {preview && (
            <div className="space-y-3 text-sm">
              <p>{preview.grid.length} localités lues. {preview.warnings.map((w) => <span key={w} className="block text-amber-500">{w}</span>)}</p>
              <div className="space-y-1"><Label>Date d'effet des nouveaux tarifs</Label><Input type="date" value={effective} onChange={(e) => setEffective(e.target.value)} /></div>
              <div className="max-h-64 overflow-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Station</TableHead><TableHead>Localité</TableHead><TableHead className="text-right">Tarif (F/L)</TableHead></TableRow></TableHeader>
                  <TableBody>{preview.stations.map((s) => (
                    <TableRow key={s.station_id}><TableCell>{s.station_name}</TableCell>
                      <TableCell className={s.found ? "" : "text-destructive"}>{s.locality ?? "Non rattachée"}{s.locality && !s.found ? " (absente de la grille)" : ""}</TableCell>
                      <TableCell className="text-right">{s.rate ?? "—"}</TableCell></TableRow>))}
                  </TableBody>
                </Table>
              </div>
              <p className="text-muted-foreground">Les tarifs s'appliquent aux dépotages à partir de la date d'effet ; les lignes déjà reçues ne changent pas.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreview(null)}>Annuler</Button>
            <Button onClick={apply} disabled={busy || invalid.length > 0}>{busy && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Appliquer la grille</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};
