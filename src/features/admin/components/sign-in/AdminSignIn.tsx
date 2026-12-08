"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { z } from "zod";
import { safeRedirect } from "@/features/auth/lib/safeRedirect";
import { toApiError } from "@/lib/api/apiError";
import { DEMO_ADMIN } from "@/lib/api/mock/demoAccount";
import { env } from "@/lib/env";
import { emailSchema } from "@/lib/validation/primitives";
import { useHydrated } from "@/shared/hooks/useHydrated";
import { useAdminSignInMutation, useGetAdminSessionQuery } from "../../api/adminApi";
import { ADMIN_PREFIX, ADMIN_ROUTES } from "../../lib/routes";
import AdminBrand from "../shell/AdminBrand";
import { describedBy, Field, Input } from "../ui/fields";
import { adminErrorMessage, FormError } from "../ui/states";
import { iconButton, primaryButton, textLink } from "../ui/styles";

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password"),
});

type Values = z.infer<typeof schema>;

// Only admin pages: a crafted ?redirectTo= can't send a freshly signed-in admin anywhere else.
function adminRedirect(target: string | null): string {
  const path = safeRedirect(target, ADMIN_ROUTES.dashboard);
  return path === ADMIN_PREFIX || path.startsWith(`${ADMIN_PREFIX}/`) ? path : ADMIN_ROUTES.dashboard;
}

function signInErrorMessage(error: unknown): string {
  const { status } = toApiError(error);
  if (status === 401) return "That email and password don't match an admin account.";
  if (status === 403) return "This account can't use the admin side.";
  if (status === 404) return "The admin sign-in isn't available on this server yet.";
  return adminErrorMessage(error, "Couldn't sign you in. Try again.");
}

export default function AdminSignIn() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hydrated = useHydrated();
  const destination = adminRedirect(searchParams.get("redirectTo"));
  const { data: admin } = useGetAdminSessionQuery(undefined, { skip: !hydrated });
  const [signIn] = useAdminSignInMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  // Already signed in (e.g. the hint cookie had gone): straight on.
  useEffect(() => {
    if (admin) router.replace(destination);
  }, [admin, destination, router]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signIn(values).unwrap();
      router.replace(destination);
    } catch (error) {
      setFormError(signInErrorMessage(error));
    }
  });

  const fillDemo = () => {
    setValue("email", DEMO_ADMIN.email, { shouldValidate: true });
    setValue("password", DEMO_ADMIN.password, { shouldValidate: true });
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[26rem]">
        <div className="mb-8 flex justify-center">
          <AdminBrand />
        </div>

        <div className="rounded-[20px] border border-border bg-white p-6 shadow-theme-sm sm:p-8">
          <h1 className="text-xl font-semibold text-foreground sm:text-2xl">Sign in to the admin</h1>
          <p className="mt-1.5 text-sm text-muted">For the GodsWheel team. Listeners sign in on the app.</p>

          <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-5">
            {formError && <FormError>{formError}</FormError>}

            <Field id="admin-email" label="Email" error={errors.email?.message}>
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                inputMode="email"
                placeholder="you@example.com"
                invalid={Boolean(errors.email)}
                aria-describedby={describedBy("admin-email", errors.email?.message)}
                {...register("email")}
              />
            </Field>

            <Field id="admin-password" label="Password" error={errors.password?.message}>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="pr-12"
                  invalid={Boolean(errors.password)}
                  aria-describedby={describedBy("admin-password", errors.password?.message)}
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-controls="admin-password"
                  className={`${iconButton} absolute right-1.5 top-1/2 -translate-y-1/2`}
                >
                  {showPassword ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                </button>
              </div>
            </Field>

            <button type="submit" disabled={isSubmitting} className={`${primaryButton} mt-1 w-full`}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          {env.NEXT_PUBLIC_USE_MOCK_API && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-25 p-4 text-sm">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">Demo admin (mock mode)</p>
                <p className="mt-0.5 break-all text-muted">
                  {DEMO_ADMIN.email} · {DEMO_ADMIN.password}
                </p>
                <button type="button" onClick={fillDemo} className={`${textLink} mt-2 text-sm`}>
                  Fill in
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-sm text-muted">
          Forgot your password? Ask another admin to reset it.
        </p>
        <p className="mt-2 text-center text-sm">
          <a href="/home" className={textLink}>
            Go to the listener app
          </a>
        </p>
      </div>
    </main>
  );
}
