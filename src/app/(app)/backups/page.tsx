import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/backups");

export const metadata = {
  title: item.label,
};

export default function BackupsPage() {
  return <PlaceholderPage item={item} />;
}
