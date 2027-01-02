import type { Client } from "./client.type";
import type { FactureResume } from "./facture.type";
import { MotifResiliation, StatutContrat, TypeContrat } from "./enum";

export interface LigneContrat {
  id: string;
  designation: string;
  quantite: number;
  prixUnitaire: number;
  contratId: string;
}
export interface CreateLigneContratDto {
  designation: string;
  quantite: number;
  prixUnitaire: number;
}

export interface Contrat {
  id: string;

  type: TypeContrat;
  statut: StatutContrat;
  motifResiliation: MotifResiliation | null;

  montant: number;

  dateSignature: string | null;
  dureeMois: number | null;
  dateEcheance: string | null;
  /** Fin de validité : un brouillon non facturé passe alors à EXPIRE. */
  dateExpiration?: string | null;

  /** Numéro de proforma attribué par l'API à la création (01STS2026…), non modifiable. */
  numero?: string | null;

  /** Options du proforma, enregistrées en base. */
  objet?: string | null;
  service?: string | null;
  conditionsPaiement?: string | null;
  notes?: string | null;

  createdAt: string;
  updatedAt: string;

  clientId: string;

  client?: Client;
  lignes?: LigneContrat[];
  factures?: FactureResume[];
}

export interface CreateContratDto {
  type: TypeContrat;
  clientId: string;
  montant: number;

  statut?: StatutContrat;

  dateSignature?: string;
  dateEcheance?: string;
  dureeMois?: number;

  objet?: string;
  service?: string;
  conditionsPaiement?: string;
  notes?: string;

  lignes?: CreateLigneContratDto[];
}

export type PeriodiciteEntretien = "MENSUELLE" | "TRIMESTRIELLE" | "SEMESTRIELLE" | "ANNUELLE";

/** Contrat d'entretien généré à partir d'un devis. */
export interface ContratEntretien {
  id: string;
  contratId: string;
  titre: string;
  service: string;
  siteDescription: string | null;
  frequence: string;
  periodicite: PeriodiciteEntretien;
  montantPeriode: number;
  dureeMois: number;
  dateDebut: string;
  reconductionTacite: boolean;
  fraisHorsContrat: number;
  createdAt: string;
  createdById: string | null;
}

export type CreateContratEntretienDto = Omit<
  ContratEntretien,
  "id" | "contratId" | "createdAt" | "createdById" | "siteDescription"
> & { siteDescription?: string };

export interface UpdateContratDto {
  type?: TypeContrat;
  montant?: number;
  clientId?: string;

  dateSignature?: string | null;
  dureeMois?: number | null;

  statut?: StatutContrat;
  motifResiliation?: MotifResiliation | null;
}
