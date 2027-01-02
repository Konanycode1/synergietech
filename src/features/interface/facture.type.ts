import type { Client } from "./client.type";
import type { TypeContrat, TypeIntervention } from "./enum";

export type StatutFacture = "EMISE" | "PAYEE" | "ANNULEE";
export type OrigineFacture = "DEVIS" | "INTERVENTION";

/** Résumé joint aux devis et aux interventions pour savoir s'ils sont déjà facturés. */
export interface FactureResume {
  id: string;
  numero: string;
  statut: StatutFacture;
}

export interface LigneFactureDto {
  designation: string;
  quantite: number;
  prixUnitaire: number;
}

export interface LigneFacture extends LigneFactureDto {
  id: string;
  position: number;
}

/** Somme reçue du client. */
export interface Versement {
  id: string;
  montant: number;
  datePaiement: string;
}

export interface EcheanceFactureDto {
  montant: number;
  dateEcheance: string;
}

/** Somme encore attendue ; l'API la diminue à chaque versement. */
export interface EcheanceFacture extends EcheanceFactureDto {
  id: string;
}

export interface Facture extends FactureResume {
  origine: OrigineFacture;
  /** Total TTC. */
  montant: number;
  objet: string | null;
  conditionsPaiement: string | null;
  notes: string | null;
  dateEmission: string;
  dateEcheance: string | null;
  datePaiement: string | null;
  createdAt: string;
  clientId: string;
  client: Client;
  lignes: LigneFacture[];
  versements?: Versement[];
  /** De la plus proche à la plus lointaine. */
  echeances?: EcheanceFacture[];
  contrat: {
    id: string;
    numero: string | null;
    type: TypeContrat;
    service: string | null;
  } | null;
  intervention: {
    id: string;
    type: TypeIntervention;
    dateHeurePrevue: string;
    technicien: { id: string; name: string } | null;
  } | null;
}

export interface FactureOptionsDto {
  objet?: string;
  conditionsPaiement?: string;
  notes?: string;
  dateEcheance?: string;
}

export interface FactureInterventionDto extends FactureOptionsDto {
  lignes: LigneFactureDto[];
}

/** Lignes pré-remplies par l'API à partir du matériel sorti du stock ; rien n'est enregistré. */
export interface PropositionFacture {
  interventionId: string;
  objet: string;
  lignes: LigneFactureDto[];
}

/** Facture en vigueur : une facture annulée n'empêche pas d'en créer une nouvelle. */
export const factureActive = (factures?: FactureResume[]) =>
  factures?.find((facture) => facture.statut !== "ANNULEE");
