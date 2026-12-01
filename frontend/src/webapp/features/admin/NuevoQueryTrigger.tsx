import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

export function NuevoQueryTrigger({
  onOpenCreate,
  path,
}: {
  onOpenCreate: () => void;
  path: string;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const nuevoParam = searchParams.get("nuevo");

  useEffect(() => {
    if (nuevoParam === "1") {
      onOpenCreate();
      router.replace(path, { scroll: false });
    }
  }, [nuevoParam, onOpenCreate, path, router]);

  return null;
}
