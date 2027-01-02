import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { nomClient as nomDuClient } from "@/features/clients/nom";
import { drawCompanyFooter } from "@/features/contrats/maintenance-contract-pdf";
import { chargerCachet } from "@/features/factures/cachet";
import type { Contrat } from "@/features/interface/contrats.type";
import { formatDate, formatFCFA } from "@/lib/formatters";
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

    let texte = milliers === 1 ? "mille" : `${nombreEnLettres(milliers)} mille`;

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
  /** Titre du cartouche. */
  titre: string;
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
    titre: "FACTURE PROFORMA",
    designation: "FACTURE PROFORMA",
    numero: numero ?? contrat.id.slice(0, 8).toUpperCase(),
    date: formatDate(contrat.dateSignature || new Date().toISOString()),
    objet: options.objet.trim() || objetParDefaut(contrat.type, options.service),
    client: contrat.client,
    lignes: contrat.lignes ?? [],
    conditions: options.conditions,
    notes: options.notes,
    cachet,
  });
}

/** En-tête de la société, commun aux devis, factures et récapitulatifs. */
export function dessinerEntete(doc: jsPDF, marge: number) {
  const rouge: [number, number, number] = [200, 16, 16];
  const gris: [number, number, number] = [70, 70, 70];
  const largeurPage = doc.internal.pageSize.getWidth();

  // En-tête centré, sans logo : raison sociale puis activité (jamais plus grande que STS SARL)
  const centrePage = largeurPage / 2;
  doc.setTextColor(...rouge);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("STS SARL", centrePage, 19, { align: "center" });

  // Activité : plus grande et légèrement espacée, mais toujours plus petite que STS SARL
  const activite = "Sécurité électronique, informatique et services";
  const espacement = 0.35;
  doc.setTextColor(...gris);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  const largeurActivite = doc.getTextWidth(activite) + espacement * (activite.length - 1);
  doc.text(activite, centrePage - largeurActivite / 2, 29.5, { charSpace: espacement });

  doc.setDrawColor(...rouge);
  doc.setLineWidth(0.7);
  doc.line(marge, 39, largeurPage - marge, 39);
}

const LARGEUR_CACHET = 46;
const HAUTEUR_CACHET = (LARGEUR_CACHET * 152) / 241; // proportions de l'image

/** Appose le cachet de la direction, centré sous le point donné. */
export function dessinerCachet(doc: jsPDF, cachet: string, centre: number, y: number) {
  doc.addImage(cachet, "PNG", centre - LARGEUR_CACHET / 2, y, LARGEUR_CACHET, HAUTEUR_CACHET);
}

function renderDocument(
  contenu: DocumentCommercial,
  densite: (typeof DENSITES_TABLEAU)[number],
  lignesVides = 0,
) {
  const { client, lignes } = contenu;
  const clientName = nomDuClient(client) || "-";
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  const rouge: [number, number, number] = [200, 16, 16];
  const gris: [number, number, number] = [70, 70, 70];

  const largeurPage = doc.internal.pageSize.getWidth();
  const hauteurPage = doc.internal.pageSize.getHeight();
  const marge = 14;
  const largeurContenu = largeurPage - marge * 2;
  const margeHautSuite = 16;
  // Le pied de page occupe les 24 derniers millimètres, la clause est juste au-dessus.
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const lignesClause: string[] = doc.splitTextToSize(CLAUSE_RESERVE_PROPRIETE, largeurContenu);
  const interligneClause = 3.6;
  const hautClause = hauteurPage - 26 - lignesClause.length * interligneClause;
  const basContenu = hautClause - 3;

  const total = lignes.reduce((somme, ligne) => somme + ligne.quantite * ligne.prixUnitaire, 0);

  dessinerEntete(doc, marge);
  const centrePage = largeurPage / 2;

  // Sous le trait : cadre du titre à gauche, client à droite
  const yBloc = 43;
  const largeurCartouche = 62;
  const xClient = marge + largeurCartouche + 3;
  const largeurClient = 88;

  const lignesClient: [string, string][] = [
    ["Tél. :", client?.phone || "-"],
    ["Adresse :", client?.address || "-"],
    ["Email :", client?.email || "-"],
  ];
  doc.setFontSize(9);
  const largeurValeurClient = largeurClient - 26;
  const valeursClient = lignesClient.map(([, valeur]) =>
    (doc.splitTextToSize(valeur, largeurValeurClient) as string[]).slice(0, 3),
  );
  doc.setFont("helvetica", "bold");
  const nomClient = (doc.splitTextToSize(clientName, largeurClient - 8) as string[]).slice(0, 2);
  const hauteurNom = nomClient.length * 4.3;
  const hauteurClient = Math.max(
    30,
    10.7 + hauteurNom + valeursClient.reduce((somme, valeur) => somme + valeur.length * 4.3, 0) + 1,
  );

  // Cadre du titre
  const hauteurCartouche = hauteurClient;
  const hauteurTitre = 10;
  doc.setFillColor(...rouge);
  doc.rect(marge, yBloc, largeurCartouche, hauteurTitre, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(contenu.titre, marge + largeurCartouche / 2, yBloc + 6.7, { align: "center" });

  doc.setDrawColor(...rouge);
  doc.setLineWidth(0.3);
  doc.rect(marge, yBloc, largeurCartouche, hauteurCartouche);
  const yMilieu = yBloc + hauteurTitre + (hauteurCartouche - hauteurTitre) / 2;
  doc.line(marge, yMilieu, marge + largeurCartouche, yMilieu);

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(9);
  const yNumero = (yBloc + hauteurTitre + yMilieu) / 2 + 1.5;
  const yDate = (yMilieu + yBloc + hauteurCartouche) / 2 + 1.5;
  // La valeur suit directement son libellé : « N°: 30STS2026 »
  const champs: [string, string, number][] = [
    ["N°: ", contenu.numero, yNumero],
    ["Date: ", contenu.date, yDate],
  ];
  champs.forEach(([libelle, valeur, yChamp]) => {
    doc.setFont("helvetica", "normal");
    doc.text(libelle, marge + 3, yChamp);
    const xValeur = marge + 3 + doc.getTextWidth(libelle);
    doc.setFont("helvetica", "bold");
    doc.text(valeur, xValeur, yChamp);
  });

  // Cadre CLIENT
  doc.setFillColor(245, 245, 245);
  doc.setDrawColor(210, 210, 210);
  doc.setLineWidth(0.2);
  doc.roundedRect(xClient, yBloc, largeurClient, hauteurClient, 2, 2, "FD");

  doc.setTextColor(...rouge);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("CLIENT", xClient + 4, yBloc + 5.5);

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(9);
  doc.text(nomClient, xClient + 4, yBloc + 11);

  let yLigneClient = yBloc + 11.7 + hauteurNom;
  lignesClient.forEach(([libelle], index) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...gris);
    doc.text(libelle, xClient + 4, yLigneClient);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 0, 0);
    doc.text(valeursClient[index], xClient + 22, yLigneClient);
    yLigneClient += valeursClient[index].length * 4.3;
  });

  // OBJET sous les deux cadres
  const yObjet = yBloc + hauteurClient + 8;
  doc.setTextColor(...rouge);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("OBJET :", marge, yObjet);
  const xObjet = marge + doc.getTextWidth("OBJET :") + 3;
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  const objet: string[] = doc.splitTextToSize(contenu.objet, largeurPage - marge - xObjet);
  doc.text(objet, xObjet, yObjet);
  const finEntete = yObjet + (objet.length - 1) * 4 + 1;

  // Matériel numéroté en premier ; consommables et main d'œuvre en bas, sans numéro
  const materiel = lignes.filter((ligne) => !estLigneAnnexe(ligne.designation));
  // Consommables avant la main d'œuvre
  const annexes = lignes
    .filter((ligne) => estLigneAnnexe(ligne.designation))
    .sort(
      (a, b) =>
        Number(/consommable/i.test(b.designation)) - Number(/consommable/i.test(a.designation)),
    );
  const versLigne = (ligne: (typeof lignes)[number], ref: string, unite: string) => [
    ref,
    ligne.designation,
    String(ligne.quantite),
    unite,
    formatFCFA(ligne.prixUnitaire),
    formatFCFA(ligne.quantite * ligne.prixUnitaire),
  ];

  // Tableau des lignes
  autoTable(doc, {
    startY: finEntete + 4,
    margin: { left: marge, right: marge, top: margeHautSuite, bottom: hauteurPage - basContenu },
    head: [["Réf", "Désignation", "Qté", "U", "Prix unitaire", "Montant TTC"]],
    body: [
      ...materiel.map((ligne, index) => versLigne(ligne, String(index + 1), "U")),
      ...annexes.map((ligne) => versLigne(ligne, "", "Ff")),
      ...Array.from({ length: lignesVides }, () => ["", "", "", "", "", ""]),
    ],
    foot: [["", "", "", "", "TOTAL TTC", formatFCFA(total)]],
    showFoot: "lastPage",
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: densite.fontSize,
      cellPadding: densite.cellPadding,
      textColor: [0, 0, 0],
      lineColor: [190, 190, 190],
      lineWidth: 0.2,
      valign: "middle",
    },
    headStyles: {
      fillColor: rouge,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "center",
    },
    footStyles: {
      fillColor: [245, 220, 220],
      textColor: rouge,
      fontStyle: "bold",
    },
    columnStyles: {
      0: { cellWidth: 13, halign: "center" },
      1: { cellWidth: 75 },
      2: { cellWidth: 17, halign: "center" },
      3: { cellWidth: 12, halign: "center" },
      4: { cellWidth: 32, halign: "right" },
      5: { cellWidth: 33, halign: "right" },
    },
    didParseCell: (data) => {
      // Lignes annexes en italique sur fond légèrement grisé
      if (
        data.section === "body" &&
        data.row.index >= materiel.length &&
        data.row.index < lignes.length
      ) {
        data.cell.styles.fontStyle = "italic";
        data.cell.styles.fillColor = [250, 250, 250];
      }
    },
  });

  let y =
    ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 6;

  /** Passe à la page suivante si le bloc ne tient pas au-dessus du pied de page. */
  const reserver = (hauteur: number) => {
    if (y + hauteur > basContenu) {
      doc.addPage();
      y = margeHautSuite;
    }
  };

  // Montant en lettres
  const texteMontant: string[] = doc.splitTextToSize(montantEnLettresFCFA(total), largeurContenu);
  reserver(5 + texteMontant.length * 4);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text(`ARRÊTÉE LA PRÉSENTE ${contenu.designation} À LA SOMME DE :`, marge, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(...rouge);
  doc.text(texteMontant, marge, y);
  y += texteMontant.length * 4;

  // Conditions de règlement
  const conditions = (contenu.conditions ?? "")
    .split("\n")
    .map((ligne) => ligne.trim())
    .filter(Boolean)
    .flatMap((ligne) => doc.splitTextToSize(`• ${ligne}`, largeurContenu - 8) as string[]);

  if (conditions.length > 0) {
    const hauteurCadre = 9 + conditions.length * 4.5;
    reserver(hauteurCadre);

    doc.setFillColor(248, 248, 248);
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.2);
    doc.roundedRect(marge, y, largeurContenu, hauteurCadre, 2, 2, "FD");

    doc.setTextColor(...rouge);
    doc.setFont("helvetica", "bold");
    doc.text("CONDITION DE RÈGLEMENT", 18, y + 5);

    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");
    conditions.forEach((ligne, index) => doc.text(ligne, 18, y + 10 + index * 4.5));
    y += hauteurCadre + 4;
  }

  // NB à gauche, place de la signature et du cachet de la direction à droite
  const largeurSignature = 70;
  const largeurNotes = largeurContenu - largeurSignature - 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const lignesNotes = contenu.notes
    .trim()
    .split("\n")
    .flatMap((ligne) =>
      ligne.trim() ? (doc.splitTextToSize(ligne.trim(), largeurNotes) as string[]) : [""],
    );
  const hauteurSignature = Math.max(
    lignesNotes.length * 4.5,
    contenu.cachet ? 5 + HAUTEUR_CACHET : 30,
  );
  reserver(hauteurSignature);
  const espaceLibre = basContenu - (y + hauteurSignature);

  doc.setTextColor(0, 0, 0);
  lignesNotes.forEach((ligne, index) => doc.text(ligne, marge, y + 3 + index * 4.5));

  const centreSignature = largeurPage - marge - largeurSignature / 2;
  doc.setFontSize(10);
  doc.text("LA DIRECTION", centreSignature, y + 3, { align: "center" });
  if (contenu.cachet) {
    dessinerCachet(doc, contenu.cachet, centreSignature, y + 5);
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...gris);
    doc.text("Signature et cachet", centreSignature, y + 8, { align: "center" });
  }

  // Clause puis pied de page (identique à celui du contrat d'entretien) sur chaque page
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    lignesClause.forEach((ligne, index) =>
      doc.text(ligne, centrePage, hautClause + 3 + index * interligneClause, { align: "center" }),
    );
    drawCompanyFooter(doc, marge, page, totalPages);
  }

  // Hauteur d'une ligne de tableau d'une seule ligne de texte (points convertis en mm)
  const hauteurLigne =
    (densite.fontSize * doc.getLineHeightFactor()) / doc.internal.scaleFactor +
    densite.cellPadding * 2;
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
