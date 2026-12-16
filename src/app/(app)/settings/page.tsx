import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/settings");

export const metadata = {
  title: item.label,
};

export default function SettingsPage() {
  return <PlaceholderPage item={item} />;
}
