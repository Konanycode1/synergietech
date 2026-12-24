import type { ProduitCatalogue } from "@/features/interface/catalogue.type";

const normaliser = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Recherche sans tenir compte des accents, sur la désignation et la catégorie. */
export function filtrerProduits(produits: ProduitCatalogue[], recherche: string) {
  const mots = normaliser(recherche).split(/\s+/).filter(Boolean);
  return produits.filter((produit) => {
    const texte = normaliser(`${produit.designation} ${produit.categorie ?? ""}`);
    return mots.every((mot) => texte.includes(mot));
  });
}
