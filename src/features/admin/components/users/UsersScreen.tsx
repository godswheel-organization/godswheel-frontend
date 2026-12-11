"use client";

import { useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils/cn";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import { useGetListenerQuery, useGetListenersQuery, useListenerActionMutation } from "../../api/adminApi";
import { formatDate, formatDay, initials } from "../../lib/format";
import type { Listener, ListenerAction, ListenerStatus } from "../../types";
import Dialog from "../ui/Dialog";
import PageHeader from "../ui/PageHeader";
import Pagination from "../ui/Pagination";
import { PillButtons } from "../ui/Pills";
import StatusBadge from "../ui/StatusBadge";
import { adminErrorMessage, EmptyState, ErrorPanel, RowSkeletons } from "../ui/states";
import { dangerButton, dangerSolidButton, inputBase, primaryButton, secondaryButton, smallButton } from "../ui/styles";

const STATUS: Record<ListenerStatus, { label: string; tone: "success" | "warning" | "neutral" }> = {
  verified: { label: "Verified", tone: "success" },
  unverified: { label: "Unverified", tone: "warning" },
  deactivated: { label: "Deactivated", tone: "neutral" },
};

// Helping listeners with their accounts: find someone, see their account's state, and act on it.
export default function UsersScreen() {
  const [typed, setTyped] = useState("");
  const q = useDebouncedValue(typed, 300);
  const [status, setStatus] = useState<"all" | ListenerStatus>("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data, isLoading, isFetching, error, refetch } = useGetListenersQuery({ q, status, page });
  const listeners = data?.items ?? [];
  const selected = listeners.find((l) => l.id === selectedId) ?? listeners[0];

  return (
    <>
      <PageHeader title="Users" subtitle="Help listeners with their accounts." />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className="relative md:w-[26rem]">
          <span className="sr-only">Search users</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-gray-500" aria-hidden />
          <input type="search" value={typed} onChange={(event) => {
              setTyped(event.target.value);
              setPage(1);
            }} placeholder="Search by name or email" className={cn(inputBase, "pl-11")} />
        </label>
        <PillButtons
          label="Account status"
          active={status}
          onChange={(next) => {
            setStatus(next);
            setPage(1);
          }}
          pills={[
            { value: "all", label: "All", count: data?.counts.all },
            { value: "verified", label: "Verified", count: data?.counts.verified },
            { value: "unverified", label: "Unverified", count: data?.counts.unverified },
            { value: "deactivated", label: "Deactivated", count: data?.counts.deactivated },
          ]}
        />
      </div>

      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="overflow-hidden rounded-[20px] border border-border bg-surface">
            {isLoading ? (
              <RowSkeletons rows={4} />
            ) : listeners.length === 0 ? (
              <EmptyState title="No one matches">Try another name or email, or another status.</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium uppercase tracking-[0.08em] text-muted">
                      <th scope="col" className="px-6 py-3.5 font-medium">Listener</th>
                      <th scope="col" className="px-3 py-3.5 font-medium">Status</th>
                      <th scope="col" className="px-3 py-3.5 font-medium">Joined</th>
                      <th scope="col" className="px-3 py-3.5 pr-6 font-medium">Last active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listeners.map((listener) => {
                      const isSelected = listener.id === selected?.id;
                      return (
                        <tr key={listener.id} className={cn("border-b border-border last:border-b-0", isSelected ? "bg-brand-25" : "hover:bg-gray-25")}>
                          <td className="px-6 py-3">
                            <button type="button" onClick={() => setSelectedId(listener.id)} aria-pressed={isSelected} className="flex w-full items-center gap-3 text-left">
                              <Avatar name={listener.fullName} />
                              <span className="min-w-0">
                                <span className="block truncate font-semibold text-foreground">{listener.fullName}</span>
                                <span className="block truncate text-sm text-muted">{listener.email}</span>
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge tone={STATUS[listener.status].tone}>{STATUS[listener.status].label}</StatusBadge>
                          </td>
                          <td className="px-3 py-3 text-sm whitespace-nowrap text-muted">{formatDate(listener.joinedAt)}</td>
                          <td className="px-3 py-3 pr-6 text-sm whitespace-nowrap text-muted">{lastSeen(listener)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {data && !isLoading && (
              <Pagination
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                totalPages={data.totalPages}
                updating={isFetching}
                onPage={setPage}
              />
            )}
          </div>
          {selected && <ListenerPanel key={selected.id} listener={selected} />}
        </div>
      )}
    </>
  );
}

// When they were last seen: their last activity, or failing that their last sign-in.
function lastSeen(listener: Listener) {
  const at = listener.lastActiveAt ?? listener.lastSignedInAt;
  return at ? formatDay(at) : "Never signed in";
}

function Avatar({ name, large }: { name: string; large?: boolean }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-700", large ? "size-12 text-base" : "size-10 text-sm")}>
      {initials(name)}
    </span>
  );
}

const CONFIRM: Partial<Record<ListenerAction, { title: string; body: string; button: string }>> = {
  sign_out_everywhere: {
    title: "Sign out on all devices?",
    body: "Every device signed in to this account is signed out. Useful when someone has lost a phone. They can sign straight back in.",
    button: "Sign out everywhere",
  },
  deactivate: {
    title: "Deactivate this account?",
    body: "They're signed out everywhere and can't sign in until an admin reactivates the account. Their saved sermons and notes are kept.",
    button: "Deactivate account",
  },
};

const DONE: Record<ListenerAction, string> = {
  resend_verification: "Verification email sent",
  sign_out_everywhere: "Signed out on all devices",
  deactivate: "Account deactivated",
  reactivate: "Account reactivated",
};

// One account in full (GET /admin/users/:id), fetched fresh when it's picked; the list's copy shows meanwhile.
function ListenerPanel({ listener: fromList }: { listener: Listener }) {
  const { data: fresh, isFetching } = useGetListenerQuery(fromList.id);
  const listener = fresh ?? fromList;
  const [act, { isLoading }] = useListenerActionMutation();
  const [confirming, setConfirming] = useState<ListenerAction | null>(null);

  const run = async (action: ListenerAction) => {
    try {
      await act({ id: listener.id, action }).unwrap();
      toast.success(DONE[action]);
    } catch (failure) {
      toast.error(adminErrorMessage(failure));
    } finally {
      setConfirming(null);
    }
  };

  const verified = listener.status !== "unverified";
  const facts: [string, string][] = [
    ["Email", verified ? (listener.emailVerifiedAt ? `Verified ${formatDate(listener.emailVerifiedAt)}` : "Verified") : "Not verified"],
    ["Signed-in devices", String(listener.deviceCount)],
    ["Saved sermons", String(listener.savedCount)],
    ["Joined", formatDate(listener.joinedAt)],
    ["Last active", lastSeen(listener)],
  ];
  const confirm = confirming ? CONFIRM[confirming] : undefined;

  return (
    <aside aria-labelledby="user-title" aria-busy={isFetching} className="flex flex-col gap-5 rounded-[20px] border border-border bg-surface p-5 sm:p-6 xl:sticky xl:top-8">
      <div className="flex items-center gap-3.5">
        <Avatar name={listener.fullName} large />
        <div className="min-w-0">
          <h2 id="user-title" className="truncate text-lg font-semibold text-foreground">
            {listener.fullName}
          </h2>
          <p className="truncate text-sm text-muted">{listener.email}</p>
        </div>
      </div>
      <dl className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {facts.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className={cn("text-right font-medium", label === "Email" && !verified ? "text-warning-700" : "text-foreground")}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-2.5">
        {listener.status === "unverified" && (
          <button type="button" className={`${smallButton} w-full`} disabled={isLoading} onClick={() => void run("resend_verification")}>
            Resend verification email
          </button>
        )}
        {listener.status !== "deactivated" && (
          <button type="button" className={`${smallButton} w-full`} disabled={isLoading || listener.deviceCount === 0} onClick={() => setConfirming("sign_out_everywhere")}>
            Sign out on all devices
          </button>
        )}
        {listener.status === "deactivated" ? (
          <>
            {listener.deactivatedAt && <p className="text-sm text-muted">Deactivated {formatDate(listener.deactivatedAt)}. They can&rsquo;t sign in.</p>}
            <button type="button" className={`${smallButton} w-full`} disabled={isLoading} onClick={() => void run("reactivate")}>
              Reactivate account
            </button>
          </>
        ) : (
          <button type="button" className={`${dangerButton} w-full`} disabled={isLoading} onClick={() => setConfirming("deactivate")}>
            Deactivate account
          </button>
        )}
      </div>
      <p className="flex gap-2.5 rounded-xl bg-gray-50 p-3.5 text-xs leading-relaxed text-muted">
        <ShieldCheck className="size-4 shrink-0 text-success-600" aria-hidden />
        A listener&rsquo;s notes stay private. Admins see account details and counts, never what someone wrote.
      </p>

      {confirm && confirming && (
        <Dialog
          open
          onOpenChange={(open) => !open && setConfirming(null)}
          title={confirm.title}
          description={`${listener.fullName} · ${listener.email}`}
          footer={
            <>
              <button type="button" className={secondaryButton} onClick={() => setConfirming(null)}>
                Cancel
              </button>
              <button type="button" className={confirming === "deactivate" ? dangerSolidButton : primaryButton} disabled={isLoading} onClick={() => void run(confirming)}>
                {isLoading ? "Working…" : confirm.button}
              </button>
            </>
          }
        >
          <p className="pb-2 text-sm text-gray-700">{confirm.body}</p>
        </Dialog>
      )}
    </aside>
  );
}
