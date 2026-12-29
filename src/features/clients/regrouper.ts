import { nomClient } from "@/features/clients/nom";
import type { Client } from "@/features/interface/client.type";

export interface GroupeClient<T> {
  clientId: string;
  client?: Client;
  documents: T[];
}

/** Regroupe devis ou factures par client, clients triés par nom ; l'ordre des documents est gardé. */
export function regrouperParClient<T extends { clientId: string }>(
  documents: T[],
  clientDe: (document: T) => Client | undefined,
): GroupeClient<T>[] {
  const groupes = new Map<string, GroupeClient<T>>();
  for (const document of documents) {
    const groupe = groupes.get(document.clientId);
    if (groupe) groupe.documents.push(document);
    else {
      groupes.set(document.clientId, {
        clientId: document.clientId,
        client: clientDe(document),
        documents: [document],
      });
    }
  }
  return [...groupes.values()].sort((a, b) =>
    nomClient(a.client).localeCompare(nomClient(b.client), "fr"),
  );
}
