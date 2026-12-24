import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/PageHeader";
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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getAppSection } from "@/config/navigation";
import { useCatalogue, useCatalogueActions } from "@/features/catalogue/api/use-catalogue";
import { ProduitDialog } from "@/features/catalogue/components/ProduitDialog";
import { filtrerProduits } from "@/features/catalogue/recherche";
import type { ProduitCatalogue } from "@/features/interface/catalogue.type";
import { getApiErrorMessage } from "@/lib/api/client";
import { formatFCFA } from "@/lib/formatters";

export function CataloguePage() {
  const { pathname } = useLocation();
  // L'API réserve la suppression à l'administration et au secrétariat.
  const peutSupprimer = getAppSection(pathname) !== "commercial";
  const { produits, error, isLoading } = useCatalogue();
  const { deleteProduit } = useCatalogueActions();
  const [recherche, setRecherche] = useState("");
  const [edition, setEdition] = useState<ProduitCatalogue | "nouveau" | null>(null);
  const [aSupprimer, setASupprimer] = useState<ProduitCatalogue | null>(null);
  const visibles = filtrerProduits(produits, recherche);

  const supprimer = async (produit: ProduitCatalogue) => {
    try {
      await deleteProduit(produit.id);
      toast.success("Produit supprimé du catalogue");
    } catch (erreur) {
      toast.error(getApiErrorMessage(erreur, "La suppression du produit a échoué."));
    }
  };

  const messageVide = error
    ? getApiErrorMessage(error, "Le chargement du catalogue a échoué.")
    : isLoading
      ? "Chargement…"
      : produits.length === 0
        ? "Le catalogue est vide. Ajoutez un premier produit."
        : "Aucun produit trouvé.";

  return (
    <div className="p-6 lg:p-8">
      <PageHeader
        title="Catalogue"
        subtitle={`${produits.length} produit(s) proposés dans les devis, sans lien avec le stock`}
        actions={
          <Button onClick={() => setEdition("nouveau")}>
            <Plus className="mr-1.5 h-4 w-4" /> Nouveau produit
          </Button>
        }
      />

      <div className="relative mb-4 w-full sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={recherche}
          onChange={(event) => setRecherche(event.target.value)}
          placeholder="Désignation, catégorie…"
          className="pl-9"
        />
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Désignation</TableHead>
              <TableHead>Catégorie</TableHead>
              <TableHead className="text-right">Prix unitaire</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  {messageVide}
                </TableCell>
              </TableRow>
            )}
            {visibles.map((produit) => (
              <TableRow key={produit.id}>
                <TableCell className="font-medium">{produit.designation}</TableCell>
                <TableCell className="text-xs">{produit.categorie ?? "-"}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-mono text-xs">
                  {formatFCFA(produit.prixUnitaire)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Modifier ${produit.designation}`}
                    onClick={() => setEdition(produit)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  {peutSupprimer && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      aria-label={`Supprimer ${produit.designation}`}
                      onClick={() => setASupprimer(produit)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={!!edition} onOpenChange={(o) => !o && setEdition(null)}>
        {edition && (
          <ProduitDialog
            produit={edition === "nouveau" ? undefined : edition}
            onClose={() => setEdition(null)}
          />
        )}
      </Dialog>

      <AlertDialog open={!!aSupprimer} onOpenChange={(o) => !o && setASupprimer(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce produit du catalogue ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {aSupprimer?.designation} » ne sera plus proposé. Les devis existants ne changent
              pas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => aSupprimer && void supprimer(aSupprimer)}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
