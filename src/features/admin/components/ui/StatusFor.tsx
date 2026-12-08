import type { SermonStatus } from "../../types";
import StatusBadge from "./StatusBadge";

const LABELS: Record<SermonStatus, { label: string; tone: "success" | "warning" | "neutral" }> = {
  published: { label: "Published", tone: "success" },
  scheduled: { label: "Scheduled", tone: "warning" },
  draft: { label: "Draft", tone: "neutral" },
};

export default function SermonStatusBadge({ status }: { status: SermonStatus }) {
  const { label, tone } = LABELS[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
