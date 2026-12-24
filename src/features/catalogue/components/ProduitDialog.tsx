import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { FieldError } from "@/components/PhoneField";
import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCatalogue, useCatalogueActions } from "@/features/catalogue/api/use-catalogue";
import type { ProduitCatalogue } from "@/features/interface/catalogue.type";
import { getApiErrorMessage } from "@/lib/api/client";

const LONGUEUR_MAX = 191;
const PRIX_MAX = 2_147_483_647;

const schema = z.object({
  designation: z
    .string()
    .trim()
    .min(1, "La désignation est obligatoire")
    .max(LONGUEUR_MAX, `${LONGUEUR_MAX} caractères maximum`),
  categorie: z.string().trim().max(LONGUEUR_MAX, `${LONGUEUR_MAX} caractères maximum`),
  prixUnitaire: z
    .number({ message: "Le prix est obligatoire" })
    .int("Nombre entier")
    .min(0, "Le prix ne peut pas être négatif")
    .max(PRIX_MAX, "Le prix est trop élevé"),
});

/** Ajout ou modification d'un produit du catalogue. */
export function ProduitDialog({
  produit,
  designationInitiale = "",
  onSaved,
  onClose,
}: {
  produit?: ProduitCatalogue;
  designationInitiale?: string;
  onSaved?: (produit: ProduitCatalogue) => void;
  onClose: () => void;
}) {
  const { produits } = useCatalogue();
  const { addProduit, updateProduit } = useCatalogueActions();
  const categories = [...new Set(produits.map((p) => p.categorie).filter((c) => c !== null))];
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      designation: produit?.designation ?? designationInitiale,
      categorie: produit?.categorie ?? "",
      prixUnitaire: produit?.prixUnitaire,
    },
  });

  const submit = async (values: z.infer<typeof schema>) => {
    const payload = { ...values, categorie: values.categorie || null };
    try {
      const enregistre = produit
        ? await updateProduit(produit.id, payload)
        : await addProduit(payload);
      toast.success(produit ? "Produit modifié" : "Produit ajouté au catalogue");
      onSaved?.(enregistre);
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "L'enregistrement du produit a échoué."));
    }
  };

  return (
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>{produit ? "Modifier le produit" : "Ajouter au catalogue"}</DialogTitle>
        <DialogDescription>
          Ce produit sera proposé dans les devis. Les devis existants ne changent pas.
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          // Ce formulaire peut être ouvert depuis la création d'un devis.
          event.stopPropagation();
          void handleSubmit(submit)(event);
        }}
      >
        <div>
          <Label htmlFor="produit-designation">Désignation *</Label>
          <Input
            id="produit-designation"
            placeholder="Ex : Caméra IP dôme 4MP"
            {...register("designation")}
          />
          <FieldError message={errors.designation?.message} />
        </div>
        <div>
          <Label htmlFor="produit-categorie">Catégorie (facultatif)</Label>
          <Input
            id="produit-categorie"
            list="produit-categories"
            placeholder="Ex : Vidéosurveillance"
            {...register("categorie")}
          />
          <datalist id="produit-categories">
            {categories.map((categorie) => (
              <option key={categorie} value={categorie} />
            ))}
          </datalist>
          <FieldError message={errors.categorie?.message} />
        </div>
        <div>
          <Label htmlFor="produit-prix">Prix de vente unitaire (FCFA) *</Label>
          <Input
            id="produit-prix"
            type="number"
            min={0}
            {...register("prixUnitaire", { valueAsNumber: true })}
          />
          <FieldError message={errors.prixUnitaire?.message} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
