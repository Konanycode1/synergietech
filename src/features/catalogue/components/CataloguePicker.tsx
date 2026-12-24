import { BookOpen, Plus, Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useCatalogue } from "@/features/catalogue/api/use-catalogue";
import { ProduitDialog } from "@/features/catalogue/components/ProduitDialog";
import { filtrerProduits } from "@/features/catalogue/recherche";
import type { CreateLigneContratDto } from "@/features/interface/contrats.type";
import { getApiErrorMessage } from "@/lib/api/client";
import { formatFCFA } from "@/lib/formatters";

/** Bouton « Catalogue » : choix d'un ou plusieurs produits à ajouter au devis. */
export function CataloguePicker({
  onAjouter,
}: {
  onAjouter: (lignes: CreateLigneContratDto[]) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        <BookOpen className="mr-1 h-3.5 w-3.5" /> Catalogue
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && <SelectionProduits onAjouter={onAjouter} onClose={() => setOpen(false)} />}
      </Dialog>
    </>
  );
}

function SelectionProduits({
  onAjouter,
  onClose,
}: {
  onAjouter: (lignes: CreateLigneContratDto[]) => void;
  onClose: () => void;
}) {
  const { produits, error, isLoading } = useCatalogue();
  const [recherche, setRecherche] = useState("");
  const [nouveau, setNouveau] = useState(false);
  /** Quantité par produit coché. */
  const [quantites, setQuantites] = useState<Record<string, number>>({});

  const visibles = filtrerProduits(produits, recherche);
  const choisis = produits.filter((p) => p.id in quantites);
  const quantitesValides = choisis.every(
    (p) => Number.isInteger(quantites[p.id]) && quantites[p.id] >= 1,
  );

  const basculer = (id: string) =>
    setQuantites(({ [id]: actuelle, ...autres }) =>
      actuelle === undefined ? { ...autres, [id]: 1 } : autres,
    );

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Choisir dans le catalogue</DialogTitle>
        <DialogDescription>
          Cochez les produits à ajouter. Le prix reste modifiable dans le devis.
        </DialogDescription>
      </DialogHeader>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder="Rechercher un produit…"
            className="pl-9"
          />
        </div>
        <Button type="button" variant="outline" onClick={() => setNouveau(true)}>
          <Plus className="mr-1 h-4 w-4" /> Nouveau produit
        </Button>
      </div>

      <ul className="max-h-[50vh] divide-y overflow-y-auto rounded-md border">
        {visibles.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-muted-foreground">
            {error
              ? getApiErrorMessage(error, "Le chargement du catalogue a échoué.")
              : isLoading
                ? "Chargement…"
                : produits.length === 0
                  ? "Le catalogue est vide. Ajoutez un premier produit."
                  : "Aucun produit trouvé."}
          </li>
        )}
        {visibles.map((produit) => (
          <li key={produit.id} className="flex items-center gap-3 px-3 py-2">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
              <Checkbox
                checked={produit.id in quantites}
                onCheckedChange={() => basculer(produit.id)}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{produit.designation}</span>
                {produit.categorie && (
                  <span className="block text-xs text-muted-foreground">{produit.categorie}</span>
                )}
              </span>
              <span className="whitespace-nowrap font-mono text-xs">
                {formatFCFA(produit.prixUnitaire)}
              </span>
            </label>
            {/* Emplacement réservé pour que les prix restent alignés. */}
            <div className="w-20">
              {produit.id in quantites && (
                <Input
                  type="number"
                  min={1}
                  className="h-8 text-center"
                  aria-label={`Quantité : ${produit.designation}`}
                  value={quantites[produit.id] || ""}
                  onChange={(event) =>
                    setQuantites({ ...quantites, [produit.id]: Number(event.target.value) })
                  }
                />
              )}
            </div>
          </li>
        ))}
      </ul>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button
          type="button"
          disabled={choisis.length === 0 || !quantitesValides}
          onClick={() => {
            onAjouter(
              choisis.map((p) => ({
                designation: p.designation,
                quantite: quantites[p.id],
                prixUnitaire: p.prixUnitaire,
              })),
            );
            onClose();
          }}
        >
          Ajouter au devis{choisis.length > 0 && ` (${choisis.length})`}
        </Button>
      </DialogFooter>

      <Dialog open={nouveau} onOpenChange={setNouveau}>
        {nouveau && (
          <ProduitDialog
            designationInitiale={visibles.length === 0 ? recherche.trim() : ""}
            onSaved={(produit) => {
              setRecherche("");
              setQuantites((actuelles) => ({ ...actuelles, [produit.id]: 1 }));
            }}
            onClose={() => setNouveau(false)}
          />
        )}
      </Dialog>
    </DialogContent>
  );
}
