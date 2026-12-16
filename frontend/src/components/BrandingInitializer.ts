import { useEffect } from "react";

import { useAppSelector } from "../hooks/redux";
import { resolvePrimary, resolveSecondary } from "../utils/brand";

export default function BrandingInitializer() {
  const tenant = useAppSelector((state) => state.tenant.current);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--tenant-primary-color", resolvePrimary(tenant?.primaryColor));
    root.style.setProperty("--tenant-secondary-color", resolveSecondary(tenant?.secondaryColor));
  }, [tenant]);

  return null;
}
