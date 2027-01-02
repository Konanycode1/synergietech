import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

import { nomClient } from "@/features/clients/nom";
import { drawCompanyFooter } from "@/features/contrats/maintenance-contract-pdf";
import {
  dessinerCachet,
  montantEnLettresFCFA,
  numeroProforma,
  proformaOptionsFromContrat,
} from "@/features/contrats/proforma-pdf";
import {
  BLEU_CLAIR,
  COLONNES,
  dessinerDirection,
  dessinerHaut,
  dessinerTotal,
  hauteurTotal,
  nombre,
  NOIR,
  TITRES_COLONNES,
  TRAIT,
} from "@/features/contrats/style-document";
import { chargerCachet } from "@/features/factures/cachet";
import { dejaVerse, resteAPayer } from "@/features/factures/versements";
import type { Client } from "@/features/interface/client.type";
import type { Contrat } from "@/features/interface/contrats.type";
import type { Facture } from "@/features/interface/facture.type";
import { apiRequest, getApiErrorMessage } from "@/lib/api/client";
import { apiEndpoints } from "@/lib/api/endpoints";
import { formatDate, formatFCFA } from "@/lib/formatters";

interface LigneRecapitulatif {
  designation: string;
  montant: number;
  /** Sommes déjà reçues. */
  verse: number;
}

interface Recapitulatif {
  titre: string;
  client?: Client;
  lignes: LigneRecapitulatif[];
}

/** Numéro et cachet, obtenus de l'API au moment de l'export. */
export interface OptionsRecapitulatif {
  numero: string;
  cachet?: string;
}

const somme = (documents: { montant: number }[]) =>
  documents.reduce((total, document) => total + document.montant, 0);

/** Les factures annulées ne sont pas dues : elles sont exclues du récapitulatif. */
export const facturesARecapituler = (factures: Facture[]) =>
  factures.filter((f) => f.statut !== "ANNULEE");

/** Les devis résiliés ou expirés ne sont plus proposés au client : ils sont exclus. */
export const devisARecapituler = (devis: Contrat[]) =>
  devis.filter((c) => c.statut !== "RESILIE" && c.statut !== "EXPIRE");

export const totauxFactures = (factures: Facture[]) => {
  const retenues = facturesARecapituler(factures);
  return {
    facture: somme(retenues),
    paye: retenues.reduce((total, f) => total + dejaVerse(f), 0),
    reste: retenues.reduce((total, f) => total + resteAPayer(f), 0),
  };
};

export function buildRecapFactures(
  client: Client | undefined,
  factures: Facture[],
  options: OptionsRecapitulatif,
) {
  const retenues = facturesARecapituler(factures).sort(
    (a, b) => +new Date(a.dateEmission) - +new Date(b.dateEmission),
  );
  return renderRecapitulatif(
    {
      titre: "RÉCAPITULATIF DES FACTURES",
      client,
      lignes: retenues.map((f) => ({
        designation: `${f.objet || "Facture"}\nFacture ${f.numero} du ${formatDate(f.dateEmission)}`,
        montant: f.montant,
        verse: dejaVerse(f),
      })),
    },
    options,
  );
}

/** `tous` sert au calcul du numéro des anciens devis. */
export function buildRecapDevis(
  client: Client | undefined,
  devis: Contrat[],
  tous: Contrat[],
  options: OptionsRecapitulatif,
) {
  const retenus = devisARecapituler(devis).sort(
    (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
  );
  return renderRecapitulatif(
    {
      titre: "RÉCAPITULATIF DES DEVIS",
      client,
      lignes: retenus.map((c) => {
        const { objet, service } = proformaOptionsFromContrat(c);
        const libelle = objet.trim() || [c.type, service].filter(Boolean).join(" / ");
        return {
          designation: `${libelle}\nDevis ${numeroProforma(c, tous)} du ${formatDate(c.dateSignature || c.createdAt)}`,
          montant: c.montant,
          verse: 0,
        };
      }),
    },
    options,
  );
}

/** Lignes du tableau : chaque document, puis son avance et son reste si le client a versé. */
function corpsDuTableau(lignes: LigneRecapitulatif[]) {
  const avecVersements = lignes.some((l) => l.verse > 0);
  return lignes.flatMap(({ designation, montant, verse }, index) => {
    const document = [String(index + 1), designation, "1", "Ens", nombre(montant), nombre(montant)];
    if (!avecVersements) return [document];
    const total = (libelle: string, valeur: number) => ["", libelle, "", "", "", nombre(valeur)];
    return verse > 0
      ? [document, total("DÉJÀ VERSÉ", verse), total("RESTE À PAYER", montant - verse)]
      : [document, total("SOUS-TOTAL", montant)];
  });
}

function renderRecapitulatif(
  { titre, client, lignes }: Recapitulatif,
  { numero, cachet }: OptionsRecapitulatif,
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const marge = 14;
  const largeurPage = doc.internal.pageSize.getWidth();
  const margin = { left: marge, right: marge, top: 16, bottom: 28 };
  const basContenu = doc.internal.pageSize.getHeight() - margin.bottom;
  const finTableau = () =>
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;

  const basHaut = dessinerHaut(doc, marge, {
    objet: titre,
    libelleNumero: "RECAP N°",
    numero,
    date: new Date().toLocaleDateString("fr-FR"),
    client,
  });

  // Documents du client : traits horizontaux seulement autour des sous-totaux
  const corps = corpsDuTableau(lignes);
  const estTotal = (index: number) => corps[index]?.[0] === "";
  autoTable(doc, {
    startY: basHaut + 4,
    margin,
    head: [TITRES_COLONNES],
    body: corps,
    theme: "plain",
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: 1.8,
      textColor: NOIR,
      lineColor: NOIR,
      lineWidth: TRAIT,
    },
    headStyles: { fillColor: BLEU_CLAIR, fontStyle: "bold", halign: "center" },
    tableLineColor: NOIR,
    tableLineWidth: TRAIT,
    columnStyles: COLONNES,
    didParseCell: ({ section, row, column, cell }) => {
      if (section !== "body") return;
      if (!estTotal(row.index)) {
        cell.styles.lineWidth = { left: TRAIT, right: TRAIT, top: 0, bottom: 0 };
        cell.styles.cellPadding = { top: 2, bottom: 3.5, left: 1.8, right: 1.8 };
        return;
      }
      cell.styles.fontStyle = "bold";
      if (column.index === 1) cell.styles.halign = "right";
      if (corps[row.index][1] !== "DÉJÀ VERSÉ") cell.styles.fillColor = BLEU_CLAIR;
    },
  });

  // Total, montant en lettres et signature restent ensemble
  const total = lignes.reduce((t, l) => t + l.montant - l.verse, 0);
  const enLettres = montantEnLettresFCFA(total);
  let y = finTableau();
  if (y + hauteurTotal(doc, marge, enLettres) + 42 > basContenu) {
    doc.addPage();
    y = margin.top;
  }
  y = dessinerTotal(doc, marge, y, {
    total,
    phrase: "Arrêté le présent récapitulatif à la somme de :",
    enLettres,
  });
  const centreSignature = largeurPage - marge - 33;
  dessinerDirection(doc, centreSignature, y + 9);
  if (cachet) dessinerCachet(doc, cachet, centreSignature, y + 11);

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawCompanyFooter(doc, marge, page, totalPages);
  }
  return doc;
}

async function enregistrer(
  type: "FACTURES" | "DEVIS",
  client: Client | undefined,
  avecCachet: boolean,
  construire: (options: OptionsRecapitulatif) => jsPDF,
) {
  try {
    // Le cachet d'abord : s'il manque, aucun numéro n'est réservé pour rien.
    const cachet = avecCachet ? await chargerCachet() : undefined;
    const { numero } = await apiRequest<{ numero: string }>(apiEndpoints.numeroRecapitulatif, {
      method: "POST",
      body: { type },
    });
    const nom = (nomClient(client) || "client").replace(/[\\/:*?"<>|]/g, "-").trim();
    construire({ numero, cachet }).save(`recapitulatif-${type.toLowerCase()}-${nom}.pdf`);
  } catch (error) {
    console.error("Erreur lors de l'export PDF :", error);
    toast.error(getApiErrorMessage(error, "Impossible de générer le récapitulatif."));
  }
}

export const exportRecapFactures = (
  client: Client | undefined,
  factures: Facture[],
  avecCachet: boolean,
) =>
  enregistrer("FACTURES", client, avecCachet, (options) =>
    buildRecapFactures(client, factures, options),
  );

export const exportRecapDevis = (
  client: Client | undefined,
  devis: Contrat[],
  tous: Contrat[],
  avecCachet: boolean,
) =>
  enregistrer("DEVIS", client, avecCachet, (options) =>
    buildRecapDevis(client, devis, tous, options),
  );
