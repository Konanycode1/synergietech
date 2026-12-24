import type { Client } from "@/features/interface/client.type";

type ClientNomme = Pick<Client, "name" | "companyName">;

/** Entreprise du client, ou "" si elle est vide ou vaut « Particulier » (quelle que soit la casse). */
export function entrepriseClient(client?: ClientNomme | null): string {
  const entreprise = client?.companyName?.trim() ?? "";
  return entreprise.toLowerCase() === "particulier" ? "" : entreprise;
}

/** Nom imprimé sur les documents : l'entreprise, sinon le client lui-même. */
export function nomClient(client?: ClientNomme | null): string {
  return entrepriseClient(client) || client?.name || "";
}
