import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, value, placeholder, ...props }, ref) => {
    // Un champ numérique à 0 s'affiche vide (0 en grisé) : l'utilisateur saisit
    // directement sa valeur sans devoir effacer le zéro.
    const vide = type === "number" && value === 0;
    return (
      <input
        type={type}
        value={vide ? "" : value}
        placeholder={vide ? (placeholder ?? "0") : placeholder}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
