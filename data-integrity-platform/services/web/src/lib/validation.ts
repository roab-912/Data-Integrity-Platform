import { z } from "zod";
import { WORKSPACE_IDS } from "./templates";

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse email invalide"),
  password: z
    .string()
    .min(8, "Le mot de passe doit contenir au moins 8 caractères")
    .max(200),
});

export const signupSchema = credentialsSchema.extend({
  workspace: z.enum(WORKSPACE_IDS, {
    errorMap: () => ({ message: "Choisissez un espace de travail" }),
  }),
});

export const changeEmailSchema = z.object({
  new_email: z.string().trim().toLowerCase().email("Adresse email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Mot de passe actuel requis"),
  new_password: z
    .string()
    .min(8, "Le nouveau mot de passe doit contenir au moins 8 caractères")
    .max(200),
});

/** Parses JSON body with a zod schema; returns either data or a 400-style message. */
export function formatZodError(error: z.ZodError): string {
  return error.errors.map((e) => e.message).join(", ");
}
