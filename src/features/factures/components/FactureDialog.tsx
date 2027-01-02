import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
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
import { Textarea } from "@/components/ui/textarea";
import { estLigneAnnexe, proformaOptionsFromContrat } from "@/features/contrats/proforma-pdf";
import { chargerProposition, useFactureActions } from "@/features/factures/api/use-factures";
import { exportFacturePDF } from "@/features/factures/facture-pdf";
import type { Contrat } from "@/features/interface/contrats.type";
import type {
  Facture,
  FactureOptionsDto,
  LigneFactureDto,
} from "@/features/interface/facture.type";
import { getApiErrorMessage } from "@/lib/api/client";
import { formatFCFA } from "@/lib/formatters";

const NOTES_PAR_DEFAUT =
  "NB : Tous nos appareils sont garantis 01 an, exclus : choc, chute, surtension, foudre.";

const schema = z.object({
  objet: z.string().trim(),
  dateEcheance: z.string(),
  conditions: z.string().trim(),
  notes: z.string().trim(),
  lignes: z.array(
    z.object({
      designation: z.string().trim().min(1, "La désignation est obligatoire"),
      quantite: z.number({ message: "Quantité invalide" }).int("Nombre entier").min(1, "Minimum 1"),
      prixUnitaire: z.number({ message: "Prix invalide" }).int("Nombre entier").min(0, "Minimum 0"),
    }),
  ),
});

type FormValues = z.infer<typeof schema>;

const total = (lignes: LigneFactureDto[]) =>
  lignes.reduce((somme, l) => somme + (l.quantite || 0) * (l.prixUnitaire || 0), 0);

/** Convertit un devis : ses lignes sont reprises telles quelles par l'API. */
export function FactureDevisDialog({
  contrat,
  onClose,
}: {
  contrat: Contrat;
  onClose: () => void;
}) {
  const { facturerDevis } = useFactureActions();
  const options = proformaOptionsFromContrat(contrat);
  const lignes = contrat.lignes ?? [];

  return (
    <FactureForm
      titre="Convertir le devis en facture"
      description={`${contrat.numero ?? "Devis"} · ${contrat.client?.name ?? ""} · ${lignes.length} ligne(s). La facture ne changera plus, même si le devis est modifié.`}
      initial={{
        objet: options.objet || [contrat.type, options.service].filter(Boolean).join(" / "),
        dateEcheance: "",
        conditions: options.conditions,
        notes: NOTES_PAR_DEFAUT,
        lignes: [],
      }}
      montantFixe={lignes.length > 0 ? total(lignes) : contrat.montant}
      onSubmit={(payload) => facturerDevis(contrat.id, payload)}
      onClose={onClose}
    />
  );
}

/** Facture une intervention terminée : lignes proposées depuis le stock, puis ajustées. */
export function FactureInterventionDialog({
  interventionId,
  clientNom,
  onClose,
}: {
  interventionId: string;
  clientNom: string;
  onClose: () => void;
}) {
  const { facturerIntervention } = useFactureActions();
  const [initial, setInitial] = useState<FormValues | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    chargerProposition(interventionId).then(
      (proposition) => {
        if (!actif) return;
        setInitial({
          objet: proposition.objet,
          dateEcheance: "",
          conditions: "",
          notes: "",
          lignes: [
            ...proposition.lignes,
            { designation: "Main d'œuvre", quantite: 1, prixUnitaire: 0 },
          ],
        });
      },
      (error) => {
        if (actif) setErreur(getApiErrorMessage(error, "Le chargement du matériel a échoué."));
      },
    );
    return () => {
      actif = false;
    };
  }, [interventionId]);

  const titre = "Facturer l'intervention";
  if (!initial) {
    return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titre}</DialogTitle>
          <DialogDescription>{erreur ?? "Chargement du matériel utilisé…"}</DialogDescription>
        </DialogHeader>
      </DialogContent>
    );
  }

  return (
    <FactureForm
      titre={titre}
      description={`${clientNom} · Matériel repris du stock au prix de la fiche article : vérifiez les prix de vente et ajoutez la main d'œuvre.`}
      initial={initial}
      onSubmit={(payload, lignes) => facturerIntervention(interventionId, { ...payload, lignes })}
      onClose={onClose}
    />
  );
}

function FactureForm({
  titre,
  description,
  initial,
  montantFixe,
  onSubmit,
  onClose,
}: {
  titre: string;
  description: string;
  initial: FormValues;
  /** Montant du devis converti ; absent quand les lignes sont saisies ici. */
  montantFixe?: number;
  onSubmit: (payload: FactureOptionsDto, lignes: LigneFactureDto[]) => Promise<Facture>;
  onClose: () => void;
}) {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: initial });
  const { fields, append, remove } = useFieldArray({ control, name: "lignes" });
  const lignes = useWatch({ control, name: "lignes" });
  const montant = montantFixe ?? total(lignes);

  const submit = async (values: FormValues) => {
    // Main d'œuvre ou consommables laissés à 0 : non facturés, comme sur un devis.
    const lignesFacturees = values.lignes.filter(
      (l) => l.prixUnitaire > 0 || !estLigneAnnexe(l.designation),
    );
    try {
      const facture = await onSubmit(
        {
          objet: values.objet || undefined,
          conditionsPaiement: values.conditions,
          notes: values.notes,
          dateEcheance: values.dateEcheance || undefined,
        },
        lignesFacturees,
      );
      toast.success(`Facture ${facture.numero} créée`, {
        duration: 10_000,
        action: { label: "Télécharger le PDF", onClick: () => void exportFacturePDF(facture) },
      });
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La création de la facture a échoué."));
    }
  };

  return (
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{titre}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          // Ce formulaire peut être ouvert depuis le détail d'un devis.
          event.stopPropagation();
          void handleSubmit(submit)(event);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
          <div>
            <Label htmlFor="facture-objet">Objet</Label>
            <Input id="facture-objet" {...register("objet")} />
          </div>
          <div>
            <Label htmlFor="facture-echeance">Échéance (facultatif)</Label>
            <Input id="facture-echeance" type="date" {...register("dateEcheance")} />
          </div>
        </div>

        {montantFixe === undefined && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Lignes de la facture</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => append({ designation: "", quantite: 1, prixUnitaire: 0 })}
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> Ajouter une ligne
              </Button>
            </div>
            {fields.map((field, index) => (
              <div
                key={field.id}
                className="grid grid-cols-[1fr_70px_110px_28px] items-start gap-2"
              >
                <div>
                  <Input
                    aria-label="Désignation"
                    placeholder="Désignation"
                    {...register(`lignes.${index}.designation`)}
                  />
                  <FieldError message={errors.lignes?.[index]?.designation?.message} />
                </div>
                <div>
                  <Input
                    type="number"
                    min={1}
                    aria-label="Quantité"
                    {...register(`lignes.${index}.quantite`, { valueAsNumber: true })}
                  />
                  <FieldError message={errors.lignes?.[index]?.quantite?.message} />
                </div>
                <div>
                  <Input
                    type="number"
                    min={0}
                    aria-label="Prix unitaire"
                    className="text-right"
                    {...register(`lignes.${index}.prixUnitaire`, { valueAsNumber: true })}
                  />
                  <FieldError message={errors.lignes?.[index]?.prixUnitaire?.message} />
                </div>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  className="mt-2.5 justify-self-center text-muted-foreground hover:text-destructive"
                  aria-label="Supprimer la ligne"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div>
          <Label htmlFor="facture-conditions">Condition de règlement (une par ligne)</Label>
          <Textarea id="facture-conditions" rows={2} {...register("conditions")} />
        </div>
        <div>
          <Label htmlFor="facture-notes">Notes</Label>
          <Textarea id="facture-notes" rows={2} {...register("notes")} />
        </div>

        <div className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 font-medium">
          <span className="text-sm">Total TTC</span>
          <span className="font-mono text-primary">{formatFCFA(montant)}</span>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={isSubmitting || !(montant > 0)}>
            {isSubmitting ? "Création..." : "Créer la facture"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
