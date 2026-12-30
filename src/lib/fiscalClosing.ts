/** Checklist de clôture annuelle : définition des points et règle de blocage (miroir de fiscal_year_ready_internal). */

export type ClosingSection = "A" | "B" | "C" | "D" | "E" | "F" | "G";

export interface ClosingItem {
  n: number;
  section: ClosingSection;
  label: string;
  /** Onglet à ouvrir pour corriger ou valider. */
  tab?: string;
  /** Le compteur ne bloque pas : justification (5) ou point sans anomalie possible (8). */
  noCount?: boolean;
  /** Point d'une section bloquante ramené à un simple avertissement. */
  warnOnly?: boolean;
}

export const CLOSING_SECTIONS: { id: ClosingSection; label: string; blocking: boolean }[] = [
  { id: "A", label: "Saisies journalières & clôtures", blocking: true },
  { id: "B", label: "Stocks & arrêtés des comptes", blocking: true },
  { id: "C", label: "Approvisionnement, logistique & dépotages", blocking: true },
  { id: "D", label: "Commerce B2B & cartes carburant", blocking: false },
  { id: "E", label: "Péréquation transport", blocking: false },
  { id: "F", label: "Contrôle, réconciliations & anti-fraude", blocking: false },
  { id: "G", label: "Transition, prix & conformité", blocking: false },
];

export const CLOSING_ITEMS: ClosingItem[] = [
  { n: 1, section: "A", label: "Aucune saisie d'index rejetée", tab: "historique" },
  { n: 2, section: "A", label: "Aucune saisie d'index en attente de validation", tab: "historique" },
  { n: 3, section: "A", label: "Tous les jours saisis jusqu'au 31 décembre", tab: "ventes" },
  { n: 4, section: "A", label: "Aucune clôture journalière non validée", tab: "ventes_cloture" },
  { n: 5, section: "A", label: "Stations actives sans saisie dans l'année justifiées", tab: "stations", noCount: true },
  { n: 6, section: "B", label: "Aucun mouvement de stock en attente", tab: "moteur_stock" },
  { n: 7, section: "B", label: "Aucun stock théorique négatif ni dépassement de capacité", tab: "moteur_stock" },
  { n: 8, section: "B", label: "Arrêtés des comptes de l'année archivés", tab: "etats_synthese", noCount: true },
  { n: 9, section: "B", label: "Jauges physiques du 31 décembre validées", tab: "historique" },
  { n: 10, section: "C", label: "Aucun camion arrivé ou en déchargement", tab: "depotage" },
  { n: 11, section: "C", label: "Aucune demande d'approvisionnement ouverte", tab: "logistique_avancee" },
  { n: 12, section: "C", label: "Aucun bon d'enlèvement non signé", tab: "logistique_avancee" },
  { n: 13, section: "C", label: "Bons de livraison signés par le destinataire", tab: "logistique_avancee", warnOnly: true },
  { n: 14, section: "C", label: "Dépotages annulés repris", tab: "depotage" },
  { n: 15, section: "C", label: "Documents camions et chauffeurs à jour", tab: "logistique_avancee" },
  { n: 16, section: "D", label: "Livraisons et consommations B2B facturées", tab: "clients" },
  { n: 17, section: "D", label: "Alertes de crédit B2B examinées", tab: "clients" },
  { n: 18, section: "D", label: "Bons de commande clients actifs revus", tab: "commandes" },
  { n: 19, section: "D", label: "Proformas clients en attente traitées", tab: "commandes" },
  { n: 20, section: "D", label: "Alertes des cartes carburant examinées", tab: "fuel_cards" },
  { n: 21, section: "E", label: "Entrées de péréquation en attente de dossier", tab: "perequation" },
  { n: 22, section: "F", label: "Réconciliations de l'année passées en revue", tab: "reconciliation" },
  { n: 23, section: "F", label: "Alertes anti-fraude traitées ou justifiées", tab: "anti_fraude" },
  { n: 24, section: "F", label: "Aucune demande de validation en attente", tab: "workflows" },
  { n: 25, section: "G", label: "Exercice suivant créé et ouvert" },
  { n: 26, section: "G", label: "Structure de prix active vérifiée", tab: "structure_prix" },
  { n: 27, section: "G", label: "Licence valide" },
  { n: 28, section: "G", label: "Maintenance et HSE : aucun dossier ouvert", tab: "maintenance" },
  { n: 29, section: "G", label: "Dossier de clôture téléchargé et archivé" },
];

export interface ClosingSummary {
  counts: Record<string, number>;
  stations_without_entries: { id: string; name: string }[];
  documents_due_soon?: number;
  evaluated_at?: string;
  year_end?: string;
  end_reached: boolean;
}

export interface ClosingChecklist {
  checked: Record<string, boolean>;
  notes: Record<string, string>;
}

export const emptyChecklist = (): ClosingChecklist => ({ checked: {}, notes: {} });

export const normalizeChecklist = (raw: unknown): ClosingChecklist => {
  const r = (raw ?? {}) as Partial<ClosingChecklist>;
  return { checked: { ...(r.checked ?? {}) }, notes: { ...(r.notes ?? {}) } };
};

export const isBlockingItem = (item: ClosingItem) =>
  !item.warnOnly && CLOSING_SECTIONS.find((s) => s.id === item.section)!.blocking;

export const itemCount = (summary: ClosingSummary, n: number) => Number(summary.counts?.[String(n)] ?? 0);

export const MIN_STATION_NOTE = 10;

/** Raisons qui empêchent la clôture ; liste vide = clôture possible. */
export function closingBlockers(summary: ClosingSummary, checklist: ClosingChecklist): string[] {
  const out: string[] = [];
  if (!summary.end_reached) out.push("La clôture annuelle est possible après le 31 décembre.");
  for (const item of CLOSING_ITEMS.filter(isBlockingItem)) {
    const count = itemCount(summary, item.n);
    if (!item.noCount && count > 0) out.push(`Point ${item.n} : ${count} anomalie(s) à corriger — ${item.label}`);
    else if (!checklist.checked[String(item.n)]) out.push(`Point ${item.n} à confirmer — ${item.label}`);
  }
  for (const s of summary.stations_without_entries ?? []) {
    if ((checklist.notes[`station_${s.id}`] ?? "").trim().length < MIN_STATION_NOTE) out.push(`Station sans saisie à justifier : ${s.name}`);
  }
  return out;
}
