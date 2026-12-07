import { Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** Publisher notice is distinct from the tenant's legal identity. */
export function IntellectualPropertyDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="link"
          className="h-auto max-w-full whitespace-normal px-2 py-2 text-xs text-muted-foreground"
        >
          <Scale aria-hidden="true" />
          Propriété intellectuelle & Mentions légales
        </Button>
      </DialogTrigger>
      <DialogContent
        lang="fr"
        translate="no"
        className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-lg"
      >
        <DialogHeader className="text-left">
          <DialogDescription className="pr-6 font-medium text-foreground">
            © 2026 LUMATEK TECHNOLOGY
          </DialogDescription>
          <DialogTitle className="pr-6 text-base leading-relaxed tracking-normal">
            PROPRIÉTÉ INTELLECTUELLE – LOGICIEL PROPRIÉTAIRE
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Ce logiciel et ses composants originaux, notamment son code source,
            son architecture, ses interfaces, ses documentations et ses
            développements spécifiques appartenant à LUMATEK TECHNOLOGY, sont
            protégés par les dispositions applicables en matière de propriété
            intellectuelle.
          </p>
          <p>
            Tous droits patrimoniaux détenus par LUMATEK TECHNOLOGY sont réservés.
          </p>
          <p>
            Toute reproduction, modification, extraction, distribution ou
            exploitation non autorisée des éléments protégés est interdite.
          </p>
          <p>
            Les composants tiers restent soumis à leurs licences respectives.
            Les données des clients ne sont pas revendiquées comme propriété de
            LUMATEK.
          </p>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">Fermer</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}