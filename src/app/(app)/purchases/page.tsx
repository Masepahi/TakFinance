import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/purchases");

export const metadata = {
  title: item.label,
};

export default function PurchasesPage() {
  return <PlaceholderPage item={item} />;
}
