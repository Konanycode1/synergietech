import type { Facture } from "@/features/interface/facture.type";

type Reglable = Pick<Facture, "statut" | "montant" | "versements" | "echeances" | "dateEcheance">;

/** Somme reçue. Une facture marquée payée est soldée même sans versement saisi. */
export const dejaVerse = ({ statut, montant, versements }: Reglable) =>
  statut === "PAYEE" ? montant : (versements ?? []).reduce((total, v) => total + v.montant, 0);

/** Une facture annulée n'est plus due. */
export const resteAPayer = (facture: Reglable) =>
  facture.statut === "ANNULEE" ? 0 : facture.montant - dejaVerse(facture);

/** Prochaine échéance prévue, sinon l'échéance de la facture. */
export const prochaineEcheance = ({ echeances, dateEcheance }: Reglable) =>
  echeances?.[0]?.dateEcheance ?? dateEcheance;

/** Échue : encore due alors que sa prochaine échéance est passée. */
export const estEchue = (facture: Reglable, aujourdhui = new Date()) => {
  const echeance = prochaineEcheance(facture);
  return (
    facture.statut === "EMISE" &&
    !!echeance &&
    echeance.slice(0, 10) < aujourdhui.toISOString().slice(0, 10)
  );
};

export type UniteEcart = "JOURS" | "MOIS";

/** Date (AAAA-MM-JJ) décalée ; en mois, ramenée au dernier jour d'un mois plus court. */
export function decalerDate(date: string, nombre: number, unite: UniteEcart): string {
  const resultat = new Date(`${date}T00:00:00Z`);
  if (unite === "JOURS") resultat.setUTCDate(resultat.getUTCDate() + nombre);
  else {
    const jour = resultat.getUTCDate();
    resultat.setUTCMonth(resultat.getUTCMonth() + nombre);
    if (resultat.getUTCDate() !== jour) resultat.setUTCDate(0);
  }
  return resultat.toISOString().slice(0, 10);
}

/** Répartit le reste à payer en parts arrondies au millier ; la dernière prend le solde. */
export function genererEcheances(
  reste: number,
  nombre: number,
  premiere: string,
  ecart: number,
  unite: UniteEcart,
): { montant: number; dateEcheance: string }[] {
  const exacte = Math.floor(reste / nombre);
  const part = exacte >= 1000 ? Math.floor(exacte / 1000) * 1000 : exacte;
  return Array.from({ length: nombre }, (_, index) => ({
    montant: index === nombre - 1 ? reste - part * (nombre - 1) : part,
    dateEcheance: decalerDate(premiere, index * ecart, unite),
  }));
}
