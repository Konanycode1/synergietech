import { toast } from "sonner";

// Sans I, O, l, 0, 1 : caractères faciles à confondre quand on dicte ou recopie le mot de passe.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#";

/** Génère un mot de passe initial lisible, ex. « STS-k7Hm@P2x ». */
export function generatePassword(length = 8, prefix = "STS-"): string {
  const values = crypto.getRandomValues(new Uint32Array(length));
  let password = prefix;
  for (const value of values) password += ALPHABET[value % ALPHABET.length];
  return password;
}

/** Copie le mot de passe dans le presse-papiers et prévient l'utilisateur. */
export async function copyPassword(password: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(password);
    toast.success("Mot de passe copié dans le presse-papiers");
  } catch {
    toast.info("Copie automatique impossible : notez le mot de passe affiché.");
  }
}
