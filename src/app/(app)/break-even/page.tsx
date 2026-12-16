import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/break-even");

export const metadata = {
  title: item.label,
};

export default function BreakEvenPage() {
  return <PlaceholderPage item={item} />;
}
