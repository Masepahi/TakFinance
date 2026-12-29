import { Alert, AlertDescription } from "./alert";
import { CircleAlertIcon } from "lucide-react";
import { cn } from "cn";

/**
 * هشدار خطای فرم (role="alert") — جایگزین ۸ کپی دستی
 * `border-danger/20 bg-danger-soft …` در فرم‌های useActionState.
 */
export function FormError({
  message,
  className,
}: {
  message?: string | null;
  className?: string;
}) {
  if (!message) return null;

  return (
    <Alert variant="destructive" className={cn("bg-danger-soft", className)}>
      <CircleAlertIcon aria-hidden />
      <AlertDescription className="text-xs leading-5 text-danger">
        {message}
      </AlertDescription>
    </Alert>
  );
}
