import Link from "next/link";
import Dialog from "../ui/Dialog";
import { primaryButton, secondaryButton } from "../ui/styles";

interface RemoveBlockedProps {
  title: string;
  description: string;
  // The Sermons list, filtered to what's in the way.
  href: string;
  linkLabel: string;
  onBack: () => void;
  onClose: () => void;
}

// The API only removes a category or speaker no sermon uses, so this says what to move first and links to it.
export default function RemoveBlocked({ title, description, href, linkLabel, onBack, onClose }: RemoveBlockedProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onBack}>
            Back
          </button>
          <Link href={href} className={primaryButton} onClick={onClose}>
            {linkLabel}
          </Link>
        </>
      }
    >
      <div className="pb-2" />
    </Dialog>
  );
}
