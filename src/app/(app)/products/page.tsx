import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/products");

export const metadata = {
  title: item.label,
};

export default function ProductsPage() {
  return <PlaceholderPage item={item} />;
}
