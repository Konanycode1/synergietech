export interface Client {
  id: string;
  /** Nom du client : particulier ou entreprise. */
  name: string;
  /** Ancien champ entreprise, plus saisi dans le formulaire. */
  companyName: string | null;
  /** Personne qui a amené le client. */
  apporteurAffaires?: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  prospectId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClientDto {
  name: string;
  companyName?: string;
  apporteurAffaires?: string;
  phone?: string;
  email?: string;
  address?: string;
  prospectId?: string;
}

/** null efface un champ facultatif (entreprise, téléphone, e-mail, adresse). */
export type UpdateClientDto = Partial<
  Omit<CreateClientDto, "companyName" | "apporteurAffaires" | "email" | "phone" | "address">
> & {
  companyName?: string | null;
  apporteurAffaires?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
};
