import { useState } from "react";
import { Loader2, LocateFixed } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface GpsFieldsProps {
  idPrefix: string;
  title: string;
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string) => void;
}

/** Saisie des coordonnées GPS d'une station ou d'un site, avec relevé de la position de l'appareil. */
export const GpsFields = ({ idPrefix, title, lat, lng, onChange }: GpsFieldsProps) => {
  const [locating, setLocating] = useState(false);

  const locate = () => {
    if (!navigator.geolocation) {
      toast.error("Cet appareil ne permet pas de relever la position.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange(pos.coords.latitude.toFixed(6), pos.coords.longitude.toFixed(6));
        toast.success(`Position relevée (précision ± ${Math.round(pos.coords.accuracy)} m)`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED
          ? "Autorisez l'accès à la position pour ce site, puis réessayez."
          : "Position introuvable. Réessayez à l'extérieur ou saisissez les coordonnées.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={locate} disabled={locating}>
          {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5" />}
          Position actuelle
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-gps-lat`}>Latitude</Label>
          <Input id={`${idPrefix}-gps-lat`} inputMode="decimal" placeholder="Ex: 6.365400" value={lat}
            onChange={(e) => onChange(e.target.value, lng)} maxLength={20} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-gps-lng`}>Longitude</Label>
          <Input id={`${idPrefix}-gps-lng`} inputMode="decimal" placeholder="Ex: 2.418300" value={lng}
            onChange={(e) => onChange(lat, e.target.value)} maxLength={20} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Point de référence du contrôle de présence : la réception mobile est bloquée au-delà de 50 m.
      </p>
    </div>
  );
};
