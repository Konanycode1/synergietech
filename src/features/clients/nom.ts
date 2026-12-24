type ClientNomme = { name: string; companyName?: string | null };

/** Entreprise du client, ou "" si elle est vide ou vaut « Particulier » (quelle que soit la casse). */
export function entrepriseClient(client?: ClientNomme | null): string {
  const entreprise = client?.companyName?.trim() ?? "";
  return entreprise.toLowerCase() === "particulier" ? "" : entreprise;
}

/** Nom imprimé sur les documents : l'entreprise, sinon le client lui-même. */
export function nomClient(client?: ClientNomme | null): string {
  return entrepriseClient(client) || client?.name || "";
}

/** « Nom — Entreprise » : le nom du client d'abord, l'entreprise ensuite si elle est connue. */
export function libelleAvecEntreprise(client: ClientNomme): string {
  const entreprise = entrepriseClient(client);
  return entreprise ? `${client.name} — ${entreprise}` : client.name;
}
