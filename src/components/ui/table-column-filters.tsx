import * as React from "react";
import { createPortal } from "react-dom";
import { Filter } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const EMPTY = "(Vide)";
const cellText = (row: HTMLTableRowElement, i: number) => (row.cells[i]?.textContent ?? "").trim() || EMPTY;

/**
 * Filtres « façon Excel » injectés dans chaque en-tête d'un <table> : liste des valeurs
 * présentes dans la colonne, recherche, cases à cocher. Filtre purement visuel (lignes masquées).
 */
export const TableColumnFilters = ({ table }: { table: HTMLTableElement }) => {
  const [slots, setSlots] = React.useState<{ el: HTMLElement; index: number; label: string }[]>([]);
  const [filters, setFilters] = React.useState<Record<number, Set<string>>>({});

  const bodyRows = React.useCallback(
    () => Array.from(table.tBodies).flatMap((b) => Array.from(b.rows)).filter((r) => r.cells.length > 1),
    [table],
  );

  // Crée un emplacement dans chaque titre de colonne (dernière ligne d'en-tête).
  React.useEffect(() => {
    const head = table.tHead?.rows[table.tHead.rows.length - 1];
    if (!head) return;
    const created: { el: HTMLElement; index: number; label: string }[] = [];
    Array.from(head.cells).forEach((th, index) => {
      const label = (th.textContent ?? "").trim();
      if (!label || th.colSpan > 1 || th.querySelector("[role=checkbox],input,button")) return;
      const el = document.createElement("span");
      el.className = "ml-1 inline-flex align-middle";
      el.dataset.colFilter = "";
      th.appendChild(el);
      created.push({ el, index, label });
    });
    setSlots(created);
    return () => created.forEach((s) => s.el.remove());
  }, [table]);

  // Réapplique le filtre à chaque rendu des lignes.
  React.useEffect(() => {
    const apply = () => {
      const active = Object.entries(filters);
      bodyRows().forEach((row) => {
        const hide = active.some(([i, set]) => !set.has(cellText(row, Number(i))));
        const want = hide ? "none" : "";
        if (row.style.display !== want) row.style.display = want;
      });
    };
    apply();
    if (!Object.keys(filters).length) return;
    // Uniquement quand un filtre est actif, regroupé par image : aucun état React modifié (évite les boucles de rendu).
    let raf = 0;
    const obs = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; apply(); }); });
    Array.from(table.tBodies).forEach((b) => obs.observe(b, { childList: true }));
    return () => { obs.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [filters, table, bodyRows]);

  return (
    <>
      {slots.map((s) =>
        createPortal(
          <ColumnFilter
            key={s.index}
            label={s.label}
            values={() => [...new Set(bodyRows().map((r) => cellText(r, s.index)))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))}
            selected={filters[s.index]}
            onChange={(set) => setFilters((f) => { const n = { ...f }; if (set) n[s.index] = set; else delete n[s.index]; return n; })}
          />,
          s.el,
        ),
      )}
    </>
  );
};

const ColumnFilter = ({ label, values, selected, onChange }: {
  label: string; values: () => string[]; selected?: Set<string>; onChange: (s?: Set<string>) => void;
}) => {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const all = open ? values() : [];
  const shown = all.filter((v) => v.toLowerCase().includes(q.toLowerCase()));
  const isOn = (v: string) => !selected || selected.has(v);
  const toggle = (v: string) => {
    const next = new Set(selected ?? all);
    if (next.has(v)) next.delete(v); else next.add(v);
    onChange(next.size === all.length ? undefined : next);
  };
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filtrer ${label}`}
          className={cn("rounded p-0.5 hover:bg-muted", selected ? "text-primary" : "text-muted-foreground/60")}
          onClick={(e) => e.stopPropagation()}
        >
          <Filter className={cn("h-3.5 w-3.5", selected && "fill-current")} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2 text-sm font-normal normal-case" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher…"
          className="mb-2 h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
        />
        <div className="mb-1 flex justify-between text-xs">
          <button type="button" className="text-primary hover:underline" onClick={() => onChange(undefined)}>Tout sélectionner</button>
          <button type="button" className="text-primary hover:underline" onClick={() => onChange(new Set())}>Tout désélectionner</button>
        </div>
        <div className="max-h-56 space-y-0.5 overflow-auto">
          {shown.map((v) => (
            <label key={v} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-muted">
              <input type="checkbox" className="accent-[hsl(var(--primary))]" checked={isOn(v)} onChange={() => toggle(v)} />
              <span className="truncate">{v}</span>
            </label>
          ))}
          {!shown.length && <p className="py-2 text-center text-xs text-muted-foreground">Aucune valeur</p>}
        </div>
        {q && shown.length > 0 && (
          <button type="button" className="mt-2 w-full rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground" onClick={() => { onChange(new Set(shown)); setOpen(false); }}>
            Afficher uniquement ces {shown.length} valeur(s)
          </button>
        )}
        {selected && (
          <button type="button" className="mt-2 w-full rounded-md border px-2 py-1 text-xs" onClick={() => { onChange(undefined); setOpen(false); }}>
            Effacer le filtre
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
};
