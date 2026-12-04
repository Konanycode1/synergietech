import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import logoSts from "@/assets/logo.png";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/client";
import { getAuthToken } from "@/lib/auth/token-storage";
import useAuth from "@/hooks/authUser";
import axios from "axios";
import { api } from "@/features/util/url";

export function ConnexionPage() {
  const login = useAuth((state) => state.login);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (getAuthToken()) {
      navigate("/");
    }
  }, [navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Renseignez votre adresse e-mail et votre mot de passe.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await axios.post(`${api}user/login`, {
        email,
        password,
      });

      if (res.data.success !== true) {
        toast.error(res.data.message);
        return;
      }

      toast.success(res.data.message);
      await login(res.data.token);
      localStorage.removeItem("redirectPath");

      const auth = useAuth.getState();
      if (auth.isSuperAdmin || auth.isAdmin) {
        navigate("/admin/home", { replace: true });
      } else if (auth.isCommercial) {
        navigate("/commercial/home", { replace: true });
      } else if (auth.isComptable) {
        navigate("/comptable/home", { replace: true });
      } else if (auth.isTechnicien) {
        navigate("/technicien/interventions", { replace: true });
      } else if (auth.isSecretaire) {
        navigate("/secretaire/home", { replace: true });
      }
    } catch (caughtError) {
      const message = axios.isAxiosError(caughtError)
        ? caughtError.response?.data?.message || caughtError.message
        : caughtError instanceof ApiError
          ? caughtError.message
          : "Connexion impossible. Vérifiez vos identifiants.";
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-primary px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-8 flex flex-col items-center text-center">
          <img src={logoSts} alt="STS SARL" className="h-16 w-16 object-contain" />
          <h1 className="mt-4 text-xl font-semibold text-slate-900">Connexion</h1>
          <p className="mt-1 text-sm text-slate-500">Espace de gestion STS SARL</p>
        </div>

        <form className="space-y-5" onSubmit={handleSubmit}>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">Adresse e-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="vous@sts.ci"
              className="h-11"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Mot de passe</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Votre mot de passe"
                className="h-11 pr-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-11 w-full text-base font-semibold"
          >
            {isSubmitting && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
            {isSubmitting ? "Connexion..." : "Se connecter"}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} STS SARL · Accès réservé au personnel
        </p>
      </div>
    </main>
  );
}
