import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/orders");

export const metadata = {
  title: item.label,
};

export default function OrdersPage() {
  return <PlaceholderPage item={item} />;
}
