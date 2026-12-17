import { z } from "zod";
import { emailSchema, passwordSchema, personalNameSchema } from "@/lib/validation/primitives";

export const signInSchema = z.object({
  email: emailSchema,
  // Sign-in only checks that something was typed; the strength rules apply when the password is created.
  password: z.string().min(1, "Enter your password"),
});

export type SignInFormValues = z.infer<typeof signInSchema>;

// The API stores one full name, up to 120 characters: the form's two fields joined with a space.
export const FULL_NAME_MAX = 120;
export const normalizePersonalName = (name: string) =>
  name
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s'-])([a-z])/g, (_match, separator: string, letter: string) => `${separator}${letter.toUpperCase()}`);
export const toFullName = (firstName: string, lastName: string) =>
  `${normalizePersonalName(firstName)} ${normalizePersonalName(lastName)}`;

export const signUpSchema = z
  .object({
    firstName: personalNameSchema("First name"),
    lastName: personalNameSchema("Last name"),
    email: emailSchema,
    password: passwordSchema,
    // A boolean refined to true (not z.literal(true)) so the form can start with the box unticked.
    termsAccepted: z.boolean().refine((accepted) => accepted, "Agree to the Terms and Privacy notice to continue"),
  })
  .refine((values) => toFullName(values.firstName, values.lastName).length <= FULL_NAME_MAX, {
    path: ["lastName"],
    message: `First and last name together must be ${FULL_NAME_MAX} characters or fewer`,
  });

export type SignUpFormValues = z.infer<typeof signUpSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const changePasswordSchema = z
  .object({
    // Only checked for being filled in here; the server checks it's right.
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordSchema,
  })
  .refine((values) => !values.currentPassword || values.newPassword !== values.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password you haven't used before",
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

// The reset-password page: the new password (the token comes from the link).
export const resetPasswordSchema = z.object({
  password: passwordSchema,
});

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

// "Send me a new link" on the verify-email page.
export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export type ResendVerificationFormValues = z.infer<typeof resendVerificationSchema>;
