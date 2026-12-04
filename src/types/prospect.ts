export type BesoinType =
  | "vidéosurveillance"
  | "contrôle d'accès"
  | "clôture électrique"
  | "motorisation"
  | "incendie"
  | "alarme"
  | "radio";

export const BESOINS: BesoinType[] = [
  "vidéosurveillance",
  "contrôle d'accès",
  "clôture électrique",
  "motorisation",
  "incendie",
  "alarme",
  "radio",
];

export type ProspectStatut =
  "Nouveau" | "Contacté" | "Devis envoyé" | "Négociation" | "Gagné" | "Converti" | "Perdu";

export const PROSPECT_STATUTS: ProspectStatut[] = [
  "Nouveau",
  "Contacté",
  "Devis envoyé",
  "Négociation",
  "Gagné",
  "Converti",
  "Perdu",
];

export type Source = "recommandation" | "site web" | "appel direct" | "réseaux sociaux" | "autre";

export interface Note {
  id: string;
  date: string;
  texte: string;
}

export interface Prospect {
  id: string;
  nom: string;
  entreprise?: string;
  telephone: string;
  email: string;
  adresse: string;
  besoin: BesoinType;
  source: Source;
  commercial: string;
  /** Identifiant du commercial assigné (pour le formulaire de modification). */
  commercialId?: string;
  notes: Note[];
  statut: ProspectStatut;
  dateCreation: string;
  derniereRelance?: string;
}
