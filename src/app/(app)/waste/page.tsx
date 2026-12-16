import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/waste");

export const metadata = {
  title: item.label,
};

export default function WastePage() {
  return <PlaceholderPage item={item} />;
}
