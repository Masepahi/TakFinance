import { PlaceholderPage } from "@/components/ui/placeholder-page";
import { requireNavItem } from "@/lib/navigation";

const item = requireNavItem("/users");

export const metadata = {
  title: item.label,
};

export default function UsersPage() {
  return <PlaceholderPage item={item} />;
}
