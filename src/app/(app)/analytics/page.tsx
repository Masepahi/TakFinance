import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/analytics");

export const metadata = {
  title: item.label,
};

export default function AnalyticsPage() {
  return <PlaceholderPage item={item} />;
}
