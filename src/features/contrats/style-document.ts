import type jsPDF from "jspdf";

import { nomClient } from "@/features/clients/nom";
import type { Client } from "@/features/interface/client.type";
import { formatFCFA } from "@/lib/formatters";

// Style des documents papier de STS, commun au proforma, à la facture et aux récapitulatifs.

type Couleur = [number, number, number];
export const ROUGE: Couleur = [200, 16, 16];
export const BLEU: Couleur = [189, 215, 238];
export const BLEU_CLAIR: Couleur = [221, 235, 247];
export const NOIR: Couleur = [0, 0, 0];
export const TRAIT = 0.3;

/** Colonnes Réf, Désignations, Qté, U, Prix unitaire et Montant, sur les 182 mm utiles. */
export const COLONNES = {
  0: { cellWidth: 12, halign: "center" },
  1: { cellWidth: 78 },
  2: { cellWidth: 13, halign: "center" },
  3: { cellWidth: 13, halign: "center" },
  4: { cellWidth: 32, halign: "right" },
  5: { cellWidth: 34, halign: "right" },
} as const;
export const TITRES_COLONNES = ["Réf", "Désignations", "Qté", "U", "Prix Unitaire", "Montant TTC"];

/** Montant sans l'unité, comme dans les colonnes des documents papier. */
export const nombre = (montant: number) => formatFCFA(montant).replace(" FCFA", "");

function texteSouligne(doc: jsPDF, texte: string, x: number, y: number) {
  doc.text(texte, x, y);
  doc.setLineWidth(0.25);
  doc.line(x, y + 0.8, x + doc.getTextWidth(texte), y + 0.8);
  doc.setLineWidth(TRAIT);
}

interface Haut {
  objet: string;
  /** Titre de la première case : « PROFORMA N° ». */
  libelleNumero: string;
  numero: string;
  date: string;
  /** Imprimée en grand à droite, par exemple « FACTURE ANNULÉE ». */
  mention?: string;
  client?: Client;
}

/** En-tête, identité fiscale, objet, numéro et adresse de facturation ; renvoie le bas du bloc. */
export function dessinerHaut(
  doc: jsPDF,
  marge: number,
  { objet, libelleNumero, numero, date, mention, client }: Haut,
): number {
  const largeurPage = doc.internal.pageSize.getWidth();
  const droite = largeurPage - marge;
  const centre = largeurPage / 2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(26);
  doc.setTextColor(...ROUGE);
  doc.text("STS SARL", centre, 14, { align: "center" });
  doc.setFontSize(20);
  doc.setTextColor(...NOIR);
  doc.text("Sécurité électronique, informatique et services", centre, 22.5, { align: "center" });
  doc.setDrawColor(...ROUGE);
  doc.setLineWidth(0.6);
  doc.line(marge, 26, droite, 26);
  doc.setLineWidth(TRAIT);

  doc.roundedRect(marge, 28.5, 50, 15.5, 3, 3);
  doc.setFontSize(8.5);
  doc.text(
    ["C.C N° : 2300926 G", "Régime d'Imposition : TEE", "Centre d'impôt : Angré"],
    marge + 4,
    33.5,
  );

  if (mention) {
    doc.setTextColor(...ROUGE);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(mention, droite, 39, { align: "right" });
    doc.setTextColor(...NOIR);
  }

  // Objet : le cadre suit la longueur du texte
  const largeurGauche = 90;
  doc.setDrawColor(...NOIR);
  doc.setFont("courier", "bold");
  doc.setFontSize(9);
  texteSouligne(doc, "OBJET:", marge, 49.5);
  doc.setFontSize(10.5);
  const lignesObjet: string[] = doc.splitTextToSize(objet, largeurGauche - 6);
  const hauteurObjet = Math.max(14, lignesObjet.length * 4.6 + 5);
  doc.rect(marge, 52, largeurGauche, hauteurObjet);
  doc.text(
    lignesObjet,
    marge + largeurGauche / 2,
    52 + hauteurObjet / 2 - ((lignesObjet.length - 1) * 4.6) / 2 + 1.2,
    { align: "center", lineHeightFactor: 4.6 / (10.5 / doc.internal.scaleFactor) },
  );

  // Numéro, date et page
  const yNumero = 52 + hauteurObjet + 2.5;
  const largeurCase = largeurGauche / 3;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  [
    [libelleNumero, numero],
    ["DATE", date],
    ["PAGE N°", "1"],
  ].forEach(([libelle, valeur], index) => {
    const x = marge + index * largeurCase;
    doc.setFillColor(...BLEU_CLAIR);
    doc.rect(x, yNumero, largeurCase, 6.5, "FD");
    doc.rect(x, yNumero + 6.5, largeurCase, 6.5);
    doc.setFont("helvetica", "bold");
    doc.text(libelle, x + largeurCase / 2, yNumero + 4.4, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.text(valeur, x + largeurCase / 2, yNumero + 10.9, { align: "center" });
  });
  const basGauche = yNumero + 13;

  // Adresse de facturation
  const xClient = 114;
  const largeurClient = droite - xClient;
  doc.setTextColor(...ROUGE);
  doc.setDrawColor(...ROUGE);
  doc.setFont("courier", "bold");
  doc.setFontSize(11);
  const titre = "ADRESSE DE FACTURATION";
  texteSouligne(doc, titre, xClient + (largeurClient - doc.getTextWidth(titre)) / 2, 53);
  doc.setTextColor(...NOIR);
  doc.setFontSize(10);
  let y = 61;
  const champs: [string, string | null | undefined][] = [
    ["Client: ", nomClient(client) || "-"],
    ["Adresse: ", client?.address],
    ["Tel: ", client?.phone],
  ];
  if (client?.email) champs.push(["Email: ", client.email]);
  for (const [libelle, valeur] of champs) {
    doc.setFont("courier", "bold");
    doc.text(libelle, xClient + 2, y);
    const decalage = doc.getTextWidth(libelle);
    doc.setFont("helvetica", libelle === "Client: " ? "bold" : "normal");
    const texte = (
      doc.splitTextToSize(valeur || "", largeurClient - 4 - decalage) as string[]
    ).slice(0, 3);
    doc.text(texte, xClient + 2 + decalage, y);
    y += Math.max(texte.length, 1) * 4.5;
  }
  const bas = Math.max(basGauche, y);
  doc.rect(xClient, 48, largeurClient, bas - 48);
  doc.setDrawColor(...NOIR);
  return bas;
}

const LARGEUR_MONTANT = COLONNES[5].cellWidth;
const X_TOTAL = COLONNES[0].cellWidth + COLONNES[1].cellWidth;

const lignesLettres = (doc: jsPDF, marge: number, enLettres: string): string[] => {
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  return doc.splitTextToSize(
    `${enLettres}.`,
    doc.internal.pageSize.getWidth() - marge * 2 - 4,
  ) as string[];
};

/** Hauteur occupée par `dessinerTotal`. */
export const hauteurTotal = (doc: jsPDF, marge: number, enLettres: string) =>
  8 + 6 + 8 + lignesLettres(doc, marge, enLettres).length * 4.6;

/** Total collé au tableau, puis le montant en lettres ; renvoie le bas du bloc. */
export function dessinerTotal(
  doc: jsPDF,
  marge: number,
  y: number,
  { total, phrase, enLettres }: { total: number; phrase: string; enLettres: string },
): number {
  const droite = doc.internal.pageSize.getWidth() - marge;
  const xTotal = marge + X_TOTAL;
  doc.setLineWidth(TRAIT);
  doc.setDrawColor(...NOIR);
  doc.setFillColor(...BLEU);
  doc.rect(xTotal, y, droite - xTotal, 8, "FD");
  doc.line(droite - LARGEUR_MONTANT, y, droite - LARGEUR_MONTANT, y + 8);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...ROUGE);
  doc.text("TOTAL TTC", xTotal + 2, y + 5.4);
  doc.text(nombre(total), droite - 1.8, y + 5.4, { align: "right" });

  doc.setTextColor(...NOIR);
  doc.setFont("courier", "italic");
  doc.setFontSize(8.5);
  doc.text("Sauf erreur ou omission de notre part:", marge, y + 12);

  const lettres = lignesLettres(doc, marge, enLettres);
  const yCadre = y + 14;
  const hauteur = 8 + lettres.length * 4.6;
  doc.setFillColor(...BLEU);
  doc.rect(marge, yCadre, droite - marge, hauteur, "FD");
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  texteSouligne(doc, phrase, marge + 2, yCadre + 4.8);
  doc.setFont("times", "bold");
  doc.text(lettres, marge + 2, yCadre + 9.8);
  return yCadre + hauteur;
}

/** « La Direction », souligné et centré au-dessus de la signature. */
export function dessinerDirection(doc: jsPDF, centre: number, y: number) {
  doc.setTextColor(...NOIR);
  doc.setDrawColor(...NOIR);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  texteSouligne(doc, "La Direction", centre - doc.getTextWidth("La Direction") / 2, y);
}
