"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { CircleCheck, Mail } from "lucide-react";
import SignInGate from "@/features/auth/components/account-prompt/SignInGate";
import { useSession } from "@/features/auth/hooks/useSession";
import SermonSummary from "@/features/sermons/components/SermonSummary";
import type { Sermon } from "@/features/sermons/types";
import { toApiError } from "@/lib/api/apiError";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/contact";
import { ROUTES } from "@/lib/routes";
import PageHeader from "@/shared/layouts/PageHeader";
import Button from "@/shared/ui/button/Button";
import Container from "@/shared/ui/container/Container";
import FormAlert from "@/shared/ui/form/FormAlert";
import RadioGroupField from "@/shared/ui/form/RadioGroupField";
import TextAreaField from "@/shared/ui/form/TextAreaField";
import { Skeleton, SkeletonGroup } from "@/shared/ui/skeleton/Skeleton";
import { useSubmitReportMutation } from "../api/reportsApi";
import { REPORT_DETAILS_MAX, REPORT_REASONS } from "../lib/reasons";
import { reportSchema, type ReportFormValues } from "../schemas/report.schema";

interface ReportIssueScreenProps {
  // The sermon being reported (/report?sermon=<id>), or null when there's none or it can't be found.
  sermon: Sermon | null;
}

export default function ReportIssueScreen({ sermon }: ReportIssueScreenProps) {
  if (!sermon) return <EmailUs />;
  return <ReportSermon sermon={sermon} />;
}

// Once it's done: sent (with the account email a reply would go to), or this listener had already reported it.
type Done = { kind: "sent"; replyTo: string } | { kind: "already" };

// Reporting a sermon needs an account: the API takes it from a signed-in listener, once per sermon.
function ReportSermon({ sermon }: { sermon: Sermon }) {
  const { session, isSignedIn, isLoading: sessionLoading } = useSession();
  const [submitReport] = useSubmitReportMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ReportFormValues, unknown, z.output<typeof reportSchema>>({
    resolver: zodResolver(reportSchema),
    defaultValues: { reason: undefined, details: "" },
  });

  const onSubmit = handleSubmit(async ({ reason, details }) => {
    setFormError(null);
    try {
      await submitReport({ sermonId: sermon.id, reason, details }).unwrap();
      setDone({ kind: "sent", replyTo: session?.email ?? "" });
    } catch (error) {
      const { status, code } = toApiError(error);
      if (status === 409) setDone({ kind: "already" });
      else setFormError(sendFailure(status, code));
    }
  });

  const backHref = ROUTES.sermon(sermon.id);

  return (
    <Container className="py-4 md:py-8">
      <div className="mx-auto max-w-xl">
        <PageHeader title="Report an issue" backHref={backHref} variant="compact" />

        {done ? (
          <div role="status" className="mt-10 flex flex-col items-center text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-brand-500/10 text-brand-500">
              <CircleCheck className="size-7" aria-hidden />
            </span>
            <p className="mt-5 text-xl font-semibold text-foreground">
              {done.kind === "already" ? "You've already reported this sermon" : "Thanks for letting us know"}
            </p>
            <p className="mt-2 max-w-sm text-muted">
              {done.kind === "already" ? (
                "We have your earlier report, and the team is looking into it."
              ) : (
                <>
                  We read every report.
                  {done.replyTo ? (
                    <>
                      {" "}If we need more detail, we&rsquo;ll write to <span className="text-foreground">{done.replyTo}</span>.
                    </>
                  ) : null}
                </>
              )}
            </p>
            <Button href={backHref} size="lg" className="mt-8 w-full py-3 text-[0.9375rem] sm:py-4 sm:text-base">
              Back to sermon
            </Button>
          </div>
        ) : sessionLoading ? (
          <FormSkeleton />
        ) : !isSignedIn ? (
          <div className="mt-6 flex flex-col gap-6">
            <SermonSummary sermon={sermon} />
            <SignInGate kind="report" returnTo={ROUTES.reportSermon(sermon.id)} />
          </div>
        ) : (
          <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-6">
            <SermonSummary sermon={sermon} />
            {formError && <FormAlert>{formError}</FormAlert>}

            <RadioGroupField
              id="report-reason"
              legend="What is the issue?"
              options={REPORT_REASONS}
              error={errors.reason?.message}
              {...register("reason")}
            />
            <TextAreaField
              id="report-details"
              label="Details"
              placeholder="Tell us more about the issue"
              maxLength={REPORT_DETAILS_MAX}
              error={errors.details?.message}
              {...register("details")}
            />
            {session?.email && (
              <p className="text-sm text-muted">
                Sent from your account. If we need more detail, we&rsquo;ll write to{" "}
                <span className="text-foreground">{session.email}</span>.
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="w-full py-3 text-[0.9375rem] sm:py-4 sm:text-base"
            >
              {isSubmitting ? "Sending…" : "Submit report"}
            </Button>
          </form>
        )}
      </div>
    </Container>
  );
}

// /report with no sermon (an old link, or one that's gone): anything else goes to the team by email.
function EmailUs() {
  return (
    <Container className="py-4 md:py-8">
      <div className="mx-auto max-w-xl">
        <PageHeader title="Report an issue" backHref={ROUTES.settings} variant="compact" />
        <div className="mt-6 flex flex-col items-center rounded-3xl border border-border bg-surface px-5 py-10 text-center sm:px-10">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-500/10 text-brand-500">
            <Mail className="size-5" aria-hidden />
          </span>
          <h2 className="mt-4 text-xl font-semibold text-foreground">Email the GodsWheel team</h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            For a problem with a sermon, use &ldquo;Report an issue with this sermon&rdquo; on its page. For anything else,
            write to <span className="text-foreground">{SUPPORT_EMAIL}</span>.
          </p>
          <Button href={supportMailto("Report an issue")} size="lg" className="mt-6 w-full max-w-sm py-3 text-[0.9375rem] sm:py-4 sm:text-base">
            Email us
          </Button>
        </div>
      </div>
    </Container>
  );
}

function sendFailure(status: number | string, code: string): string {
  if (code === "network_error") return "We couldn't reach GodsWheel. Check your connection and try again.";
  if (status === 401) return "You've been signed out. Sign in again to send your report.";
  if (status === 404) return "This sermon can't be reported right now. It may no longer be published.";
  if (status === 422) return "We couldn't send that. Check the details and try again.";
  return "Something went wrong sending your report. Please try again.";
}

function FormSkeleton() {
  return (
    <SkeletonGroup label="Loading" className="mt-6 flex flex-col gap-5">
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-3.5 w-40" />
      {Array.from({ length: 4 }, (_, index) => (
        <Skeleton key={index} className="h-5 w-3/5" />
      ))}
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="mt-1 h-12 w-full rounded-xl" />
    </SkeletonGroup>
  );
}
