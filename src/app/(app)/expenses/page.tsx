import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/expenses");

export const metadata = {
  title: item.label,
};

export default function ExpensesPage() {
  return <PlaceholderPage item={item} />;
}
