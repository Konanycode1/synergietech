import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { nomClient as nomDuClient } from "@/features/clients/nom";
import { drawCompanyFooter } from "@/features/contrats/maintenance-contract-pdf";
import { chargerCachet } from "@/features/factures/cachet";
import type { Contrat } from "@/features/interface/contrats.type";
import {
  BLEU,
  BLEU_CLAIR,
  COLONNES,
  dessinerDirection,
  dessinerHaut,
  dessinerTotal,
  hauteurTotal,
  nombre,
  NOIR,
  ROUGE,
  TITRES_COLONNES,
  TRAIT,
} from "@/features/contrats/style-document";
import type { ServiceType } from "@/types";

/** Textes propres à chaque proforma, modifiables avant l'impression. */
export interface ProformaOptions {
  /** Objet libre ; vide, il est déduit du type et du service. */
  objet: string;
  service: ServiceType | "";
  /** Une condition par ligne. */
  conditions: string;
  notes: string;
}

export const DEFAULT_PROFORMA_OPTIONS: ProformaOptions = {
  objet: "",
  service: "",
  conditions: "80% à la commande\n20% à la fin des travaux",
  notes:
    "NB : Tous nos appareils sont garantis 01 an, exclus : choc, chute, surtension, foudre.\n" +
    "Un contrat d'entretien vous sera soumis après la garantie.\n" +
    "\n" +
    "Proforma valable 01 mois",
};

/** Mention légale imprimée au-dessus du pied de page, sur chaque page des devis et factures. */
const CLAUSE_RESERVE_PROPRIETE =
  "Clause de réservation de propriété : les marchandises présentement vendues restent la propriété " +
  "du vendeur jusqu'au paiement complet du prix. Le vendeur se réserve le droit de les reprendre au " +
  "cas où elles ne seraient pas payées à l'échéance prévue. Pénalité de retard de règlement de 10% " +
  "loi du 31/12/92";

const storageKey = (contratId: string) => `sts:proforma:${contratId}`;

export function loadProformaOptions(contratId: string): ProformaOptions {
  try {
    const stored = localStorage.getItem(storageKey(contratId));
    return stored
      ? { ...DEFAULT_PROFORMA_OPTIONS, ...(JSON.parse(stored) as Partial<ProformaOptions>) }
      : DEFAULT_PROFORMA_OPTIONS;
  } catch {
    return DEFAULT_PROFORMA_OPTIONS;
  }
}

/**
 * Options du proforma d'un devis : celles enregistrées en base en priorité, puis celles
 * saisies avant la mise à jour de l'API (gardées dans ce navigateur), puis les valeurs par défaut.
 */
export function proformaOptionsFromContrat(
  contrat: Pick<Contrat, "id" | "objet" | "service" | "conditionsPaiement" | "notes">,
): ProformaOptions {
  const local = loadProformaOptions(contrat.id);
  return {
    objet: contrat.objet ?? local.objet,
    service: (contrat.service as ServiceType | null | undefined) || local.service,
    conditions: contrat.conditionsPaiement ?? local.conditions,
    notes: contrat.notes ?? local.notes,
  };
}

function nombreEnLettres(nombre: number): string {
  const unites = [
    "",
    "un",
    "deux",
    "trois",
    "quatre",
    "cinq",
    "six",
    "sept",
    "huit",
    "neuf",
    "dix",
    "onze",
    "douze",
    "treize",
    "quatorze",
    "quinze",
    "seize",
  ];

  const dizaines = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

  if (nombre === 0) return "zéro";

  if (nombre < 17) {
    return unites[nombre];
  }

  if (nombre < 20) {
    return `dix-${unites[nombre - 10]}`;
  }

  if (nombre < 70) {
    const dizaine = Math.floor(nombre / 10);
    const unite = nombre % 10;

    if (unite === 0) {
      return dizaines[dizaine];
    }

    if (unite === 1) {
      return `${dizaines[dizaine]} et un`;
    }

    return `${dizaines[dizaine]}-${unites[unite]}`;
  }

  if (nombre < 80) {
    if (nombre === 71) {
      return "soixante et onze";
    }

    return `soixante-${nombreEnLettres(nombre - 60)}`;
  }

  if (nombre < 100) {
    const reste = nombre - 80;

    if (reste === 0) {
      return "quatre-vingts";
    }

    return `quatre-vingt-${nombreEnLettres(reste)}`;
  }

  if (nombre < 200) {
    const reste = nombre - 100;

    if (reste === 0) {
      return "cent";
    }

    return `cent ${nombreEnLettres(reste)}`;
  }

  if (nombre < 1000) {
    const centaines = Math.floor(nombre / 100);
    const reste = nombre % 100;

    let texte = centaines === 1 ? "cent" : `${nombreEnLettres(centaines)} cent`;

    if (reste > 0) {
      texte += ` ${nombreEnLettres(reste)}`;
    }

    return texte;
  }

  if (nombre < 1000000) {
    const milliers = Math.floor(nombre / 1000);
    const reste = nombre % 1000;

    // « vingt » est invariable devant « mille » : quatre-vingt mille
    let texte =
      milliers === 1 ? "mille" : `${nombreEnLettres(milliers).replace(/vingts$/, "vingt")} mille`;

    if (reste > 0) {
      texte += ` ${nombreEnLettres(reste)}`;
    }

    return texte;
  }

  if (nombre < 1000000000) {
    const millions = Math.floor(nombre / 1000000);
    const reste = nombre % 1000000;

    let texte = millions === 1 ? "un million" : `${nombreEnLettres(millions)} millions`;

    if (reste > 0) {
      texte += ` ${nombreEnLettres(reste)}`;
    }

    return texte;
  }

  return nombre.toString();
}

export function montantEnLettresFCFA(value: number): string {
  return `${nombreEnLettres(Math.round(value))} francs CFA`.toUpperCase();
}

export function formatClientReference(clientId: string): string {
  const segments = clientId.split("-");
  if (segments.length >= 4) {
    return `#RC-${segments[2]}-${segments[3]}`;
  }

  return `#RC-${clientId}`;
}

/**
 * Numéro de proforma (01STS2026, 02STS2026…). L'API l'attribue à la création et ne le modifie
 * jamais : on l'utilise dès qu'il est présent. À défaut (réponse ancienne, devis pas encore
 * renvoyé), on le recalcule comme l'API : rang du devis dans son année de création.
 */
export function numeroProforma(
  contrat: Pick<Contrat, "id" | "createdAt" | "numero">,
  tous: Pick<Contrat, "id" | "createdAt">[],
): string {
  if (contrat.numero) return contrat.numero;
  const date = new Date(contrat.createdAt);
  const annee = Number.isNaN(date.getTime()) ? new Date().getFullYear() : date.getFullYear();
  const memeAnnee = tous
    .filter((c) => new Date(c.createdAt).getFullYear() === annee)
    .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt) || a.id.localeCompare(b.id));
  const index = memeAnnee.findIndex((c) => c.id === contrat.id);
  const rang = index === -1 ? memeAnnee.length + 1 : index + 1;
  return `${String(rang).padStart(2, "0")}STS${annee}`;
}

/** Consommables, petit matériel et main d'œuvre : listés en bas du tableau, sans numéro. */
export function estLigneAnnexe(designation: string): boolean {
  const texte = designation
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .toLowerCase();
  return /\b(consommables?|petits? materiels?|pose|parametrages?|mise en service|main d.?oeuvre)\b/.test(
    texte,
  );
}

/** Lignes proposées par défaut sur chaque nouveau devis ; le prix reste à saisir. */
export const LIGNES_ANNEXES_PAR_DEFAUT = [
  "Consommables : tire-fond, chevilles, vis, attaches et petit matériel de pose",
  "Pose et mise en service",
];

/** Du plus aéré au plus serré : on garde le premier réglage qui tient sur une page. */
const DENSITES_TABLEAU = [
  { fontSize: 8.5, cellPadding: 2 },
  { fontSize: 8, cellPadding: 1.2 },
  { fontSize: 7, cellPadding: 0.7 },
];

/** Objet imprimé quand aucun objet n'est saisi sur le devis. */
export const objetParDefaut = (type: string, service: string) =>
  ["DEVIS", type, service].filter(Boolean).join(" / ");

/** Contenu commun au proforma et à la facture, qui partagent la même mise en page. */
export interface DocumentCommercial {
  /** Titre de la case du numéro : « PROFORMA N° » ou « FACTURE N° ». */
  libelleNumero: string;
  /** Mention imprimée en grand en haut du document, par exemple « FACTURE ANNULÉE ». */
  mention?: string;
  /** « Arrêtée la présente … à la somme de ». */
  designation: string;
  numero: string;
  date: string;
  objet: string;
  client?: Contrat["client"];
  lignes: { designation: string; quantite: number; prixUnitaire: number }[];
  /** Une condition par ligne ; sans condition, le cadre n'est pas imprimé. */
  conditions?: string;
  notes: string;
  /** Image du cachet, imprimée sous « LA DIRECTION ». */
  cachet?: string;
}

/** Construit le document sans l'enregistrer. */
export function buildDocumentCommercial(contenu: DocumentCommercial) {
  let densite = DENSITES_TABLEAU[0];
  let rendu = renderDocument(contenu, densite);
  for (const suivante of DENSITES_TABLEAU.slice(1)) {
    if (rendu.doc.getNumberOfPages() === 1) break;
    densite = suivante;
    rendu = renderDocument(contenu, densite);
  }
  if (rendu.doc.getNumberOfPages() > 1) return rendu.doc;

  // Peu de désignations : des lignes vides descendent le total et la signature en bas de page.
  const vides = Math.floor(rendu.espaceLibre / rendu.hauteurLigne);
  for (let nombre = vides; nombre > 0; nombre -= 1) {
    const { doc } = renderDocument(contenu, densite, nombre);
    if (doc.getNumberOfPages() === 1) return doc;
  }
  return rendu.doc;
}

export function buildProformaDoc(
  contrat: Contrat,
  options: ProformaOptions,
  numero?: string,
  cachet?: string,
) {
  return buildDocumentCommercial({
    libelleNumero: "PROFORMA N°",
    designation: "FACTURE PROFORMA",
    numero: numero ?? contrat.id.slice(0, 8).toUpperCase(),
    date: new Date(contrat.dateSignature || Date.now()).toLocaleDateString("fr-FR"),
    objet: options.objet.trim() || objetParDefaut(contrat.type, options.service),
    client: contrat.client,
    lignes: contrat.lignes ?? [],
    conditions: options.conditions,
    notes: options.notes,
    cachet,
  });
}

/** Matériel numéroté en premier ; consommables puis main d'œuvre en bas, sans numéro. */
function separerAnnexes(lignes: DocumentCommercial["lignes"]) {
  return {
    materiel: lignes.filter((ligne) => !estLigneAnnexe(ligne.designation)),
    annexes: lignes
      .filter((ligne) => estLigneAnnexe(ligne.designation))
      .sort(
        (a, b) =>
          Number(/consommable/i.test(b.designation)) - Number(/consommable/i.test(a.designation)),
      ),
  };
}

const LARGEUR_CACHET = 46;
const HAUTEUR_CACHET = (LARGEUR_CACHET * 152) / 241; // proportions de l'image

/** Appose le cachet de la direction, centré sous le point donné. */
export function dessinerCachet(doc: jsPDF, cachet: string, centre: number, y: number) {
  doc.addImage(cachet, "PNG", centre - LARGEUR_CACHET / 2, y, LARGEUR_CACHET, HAUTEUR_CACHET);
}

/** Proforma et facture, au style des documents papier de STS. */
function renderDocument(
  contenu: DocumentCommercial,
  densite: (typeof DENSITES_TABLEAU)[number],
  lignesVides = 0,
) {
  const { lignes } = contenu;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const marge = 14;
  const margeHautSuite = 16;
  const largeurPage = doc.internal.pageSize.getWidth();
  const hauteurPage = doc.internal.pageSize.getHeight();
  const largeurContenu = largeurPage - marge * 2;

  // La clause tient juste au-dessus du pied de page (24 derniers millimètres)
  const policeClause = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
  };
  policeClause();
  const clause: string[] = doc.splitTextToSize(CLAUSE_RESERVE_PROPRIETE, largeurContenu);
  const hautClause = hauteurPage - 25 - clause.length * 3.2;
  const basContenu = hautClause - 3;

  const basHaut = dessinerHaut(doc, marge, {
    objet: contenu.objet.toLocaleUpperCase("fr-FR"),
    libelleNumero: contenu.libelleNumero,
    mention: contenu.mention,
    numero: contenu.numero,
    date: contenu.date,
    client: contenu.client,
  });

  // Les lignes vides séparent le matériel des consommables et de la pose
  const { materiel, annexes } = separerAnnexes(lignes);
  const versLigne = (ligne: (typeof lignes)[number], ref: string, unite: string) => [
    ref,
    ligne.designation,
    nombre(ligne.quantite),
    unite,
    nombre(ligne.prixUnitaire),
    nombre(ligne.quantite * ligne.prixUnitaire),
  ];
  const fontSize = densite.fontSize + 0.5;
  const vertical = densite.cellPadding * 0.6;
  autoTable(doc, {
    startY: basHaut + 4,
    margin: { left: marge, right: marge, top: margeHautSuite, bottom: hauteurPage - basContenu },
    head: [TITRES_COLONNES],
    body: [
      ...materiel.map((ligne, index) => versLigne(ligne, String(index + 1), "U")),
      ...Array.from({ length: lignesVides }, () => ["", "", "", "", "", ""]),
      ...annexes.map((ligne) => versLigne(ligne, "", "Ens")),
    ],
    theme: "plain",
    rowPageBreak: "avoid",
    tableLineColor: NOIR,
    tableLineWidth: TRAIT,
    styles: {
      font: "helvetica",
      fontSize,
      cellPadding: { top: vertical, bottom: vertical, left: 1.8, right: 1.8 },
      textColor: NOIR,
      lineColor: NOIR,
      lineWidth: { left: TRAIT, right: TRAIT, top: 0, bottom: 0 },
    },
    headStyles: {
      fillColor: BLEU,
      fontStyle: "bold",
      halign: "center",
      lineWidth: TRAIT,
      cellPadding: 1.5,
    },
    columnStyles: COLONNES,
  });
  let y = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;

  const reserver = (hauteur: number) => {
    if (y + hauteur > basContenu) {
      doc.addPage();
      y = margeHautSuite;
    }
  };

  const total = lignes.reduce((somme, l) => somme + l.quantite * l.prixUnitaire, 0);
  const enLettres = montantEnLettresFCFA(total);
  reserver(hauteurTotal(doc, marge, enLettres));
  y = dessinerTotal(doc, marge, y, {
    total,
    phrase: `Arrêtée la présente ${contenu.designation.toLowerCase()} à la somme de :`,
    enLettres,
  });

  // Conditions et NB à gauche, signature à droite
  const largeurGauche = 102;
  const interligne = 4.3;
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  const conditions = (contenu.conditions ?? "")
    .split("\n")
    .map((ligne) => ligne.trim())
    .filter(Boolean)
    .flatMap((ligne) => doc.splitTextToSize(`* ${ligne}`, largeurGauche) as string[]);
  const notes = contenu.notes
    .trim()
    .split("\n")
    .flatMap((ligne) =>
      ligne.trim() ? (doc.splitTextToSize(ligne.trim(), largeurGauche - 5) as string[]) : [""],
    );
  const avecNotes = contenu.notes.trim() !== "";
  const hauteurConditions = conditions.length > 0 ? 7 + conditions.length * interligne : 0;
  const hauteurNotes = avecNotes ? 4 + notes.length * interligne : 0;
  const hauteurBas = 3 + Math.max(hauteurConditions + hauteurNotes, 8 + HAUTEUR_CACHET);
  reserver(hauteurBas);
  const espaceLibre = basContenu - (y + hauteurBas);
  y += 3;

  const centreSignature = largeurPage - marge - 33;
  dessinerDirection(doc, centreSignature, y + 4);
  if (contenu.cachet) dessinerCachet(doc, contenu.cachet, centreSignature, y + 6);

  if (conditions.length > 0) {
    doc.setFont("times", "bold");
    doc.setFontSize(10.5);
    doc.text("Condition de Règlement:", marge, y + 3.5);
    doc.line(marge, y + 4.3, marge + doc.getTextWidth("Condition de Règlement:"), y + 4.3);
    doc.setFont("times", "normal");
    doc.setFontSize(10);
    conditions.forEach((ligne, index) => doc.text(ligne, marge, y + 8.3 + index * interligne));
    y += hauteurConditions;
  }
  if (avecNotes) {
    doc.setFillColor(...BLEU_CLAIR);
    doc.setDrawColor(170, 170, 170);
    doc.setLineWidth(0.2);
    doc.rect(marge, y, largeurGauche, hauteurNotes, "FD");
    doc.setFont("times", "normal");
    doc.setFontSize(10);
    notes.forEach((ligne, index) => {
      const yLigne = y + 5 + index * interligne;
      const prefixe = /^NB\s*:\s*/i.exec(ligne)?.[0] ?? "";
      doc.setTextColor(...ROUGE);
      doc.text(prefixe, marge + 2.5, yLigne);
      doc.setTextColor(...NOIR);
      doc.text(
        ligne.slice(prefixe.length),
        marge + 2.5 + (prefixe ? doc.getTextWidth(prefixe) : 0),
        yLigne,
      );
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    policeClause();
    doc.setTextColor(...NOIR);
    clause.forEach((ligne, index) =>
      doc.text(ligne, largeurPage / 2, hautClause + 2.5 + index * 3.2, { align: "center" }),
    );
    drawCompanyFooter(doc, marge, page, totalPages);
  }

  const hauteurLigne =
    (fontSize * doc.getLineHeightFactor()) / doc.internal.scaleFactor + vertical * 2;
  return { doc, espaceLibre, hauteurLigne };
}

export async function exportProformaPDF(
  contrat: Contrat,
  options: ProformaOptions,
  numero: string | undefined,
  avecCachet: boolean,
) {
  try {
    const cachet = avecCachet ? await chargerCachet() : undefined;
    const clientName = nomDuClient(contrat.client);
    const nomClient = (clientName || contrat.id).replace(/[\\/:*?"<>|]/g, "-").trim();
    const prefixe = numero ? `proforma-${numero}` : "proforma";
    buildProformaDoc(contrat, options, numero, cachet).save(
      `${prefixe}-${nomClient || contrat.id}.pdf`,
    );
  } catch (error) {
    console.error("Erreur lors de l'export PDF :", error);
    alert(
      `Impossible de générer le PDF : ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
