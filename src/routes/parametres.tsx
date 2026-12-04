import { useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useSWRConfig } from "swr";
import { toast } from "sonner";

import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEquipeActions } from "@/features/equipe/api/use-equipe";
import useAuth from "@/hooks/authUser";
import { ApiError, getApiErrorMessage } from "@/lib/api/client";
import { copyPassword, generatePassword } from "@/lib/password";
import { validateName } from "@/lib/validation";

const ROLE_LABEL: Record<string, string> = {
  SUPERADMIN: "Super administrateur",
  ADMIN: "Administrateur",
  SECRETAIRE: "Secrétaire",
  COMMERCIAL: "Commercial",
  TECHNICIEN: "Technicien",
  USER: "Utilisateur",
};

export function ParametresPage() {
  return (
    <div className="p-6 lg:p-8">
      <PageHeader title="Paramètres" subtitle="Votre profil, votre mot de passe et votre session" />
      <div className="grid gap-6 lg:grid-cols-2">
        <ProfilCard />
        <MotDePasseCard />
        <SessionCard />
      </div>
    </div>
  );
}

function ProfilCard() {
  const user = useAuth((state) => state.user);
  const token = useAuth((state) => state.token);
  const fetchUser = useAuth((state) => state.fetchUser);
  const { updateMembre } = useEquipeActions();
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nameError = validateName(name, "Nom");
    if (nameError) {
      toast.error(nameError);
      return;
    }
    if (!user?.id) return;

    setSaving(true);
    try {
      await updateMembre(user.id, { name: name.trim(), phone: phone.trim() || undefined });
      await fetchUser(token);
      toast.success("Profil mis à jour");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "La mise à jour du profil a échoué."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <UserRound className="h-4 w-4 text-primary" /> Mon profil
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-3">
          <div>
            <Label htmlFor="profil-email">E-mail de connexion</Label>
            <Input id="profil-email" value={user?.email ?? ""} disabled className="mt-1.5" />
          </div>
          <div>
            <Label htmlFor="profil-role">Rôle</Label>
            <Input
              id="profil-role"
              value={ROLE_LABEL[user?.role ?? ""] ?? user?.role ?? ""}
              disabled
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="profil-nom">Nom complet</Label>
            <Input
              id="profil-nom"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="profil-tel">Téléphone</Label>
            <Input
              id="profil-tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+225 07 00 00 00 00"
              className="mt-1.5"
            />
          </div>
          <Button type="submit" disabled={saving} className="mt-1 w-fit">
            {saving ? "Enregistrement…" : "Enregistrer le profil"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function MotDePasseCard() {
  const { changeMyPassword } = useEquipeActions();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (next.length < 6)
      return setError("Le nouveau mot de passe doit contenir au moins 6 caractères.");
    if (next !== confirm) return setError("Les deux nouveaux mots de passe ne correspondent pas.");
    if (next === current)
      return setError("Le nouveau mot de passe doit être différent de l'actuel.");

    setSaving(true);
    try {
      await changeMyPassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setShow(false);
      toast.success("Mot de passe modifié");
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? "Le serveur ne propose pas encore le changement de mot de passe. Il faut d'abord mettre à jour l'API."
          : getApiErrorMessage(err, "Le changement de mot de passe a échoué."),
      );
    } finally {
      setSaving(false);
    }
  };

  const generate = () => {
    const password = generatePassword();
    setNext(password);
    setConfirm(password);
    setShow(true);
    void copyPassword(password);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-primary" /> Mot de passe
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-3">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </div>
          )}
          <div>
            <Label htmlFor="mdp-actuel">Mot de passe actuel *</Label>
            <Input
              id="mdp-actuel"
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="mdp-nouveau">Nouveau mot de passe * (6 caractères min.)</Label>
              <button
                type="button"
                onClick={generate}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <KeyRound className="h-3 w-3" /> Générer
              </button>
            </div>
            <div className="relative mt-1.5">
              <Input
                id="mdp-nouveau"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                maxLength={128}
                value={next}
                onChange={(event) => setNext(event.target.value)}
                className="pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-9 w-9 text-muted-foreground"
                onClick={() => setShow((visible) => !visible)}
                aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <div>
            <Label htmlFor="mdp-confirmation">Confirmer le nouveau mot de passe *</Label>
            <Input
              id="mdp-confirmation"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              className="mt-1.5"
            />
          </div>
          <Button type="submit" disabled={saving} className="mt-1 w-fit">
            {saving ? "Modification…" : "Changer le mot de passe"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function SessionCard() {
  const navigate = useNavigate();
  const { mutate } = useSWRConfig();
  const logout = useAuth((state) => state.logout);

  const handleLogout = () => {
    logout();
    void mutate(() => true, undefined, { revalidate: false });
    navigate("/", { replace: true });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <LogOut className="h-4 w-4 text-primary" /> Session
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>
          Sur un appareil partagé, pensez à vous déconnecter après utilisation. Si vous pensez que
          votre mot de passe a été vu par quelqu'un, changez-le ci-contre.
        </p>
        <Button variant="outline" onClick={handleLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Se déconnecter
        </Button>
      </CardContent>
    </Card>
  );
}
