import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/inventory");

export const metadata = {
  title: item.label,
};

export default function InventoryPage() {
  return <PlaceholderPage item={item} />;
}
