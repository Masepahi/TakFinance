import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/recipes");

export const metadata = {
  title: item.label,
};

export default function RecipesPage() {
  return <PlaceholderPage item={item} />;
}
