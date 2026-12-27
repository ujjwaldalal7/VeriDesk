import { useState } from "react";
import type {
  ChangeEvent,
  FormEvent
} from "react";
import {
  ImageUp,
  Save,
  Upload
} from "lucide-react";

import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import PageHeader from "../components/ui/PageHeader";
import Card from "../components/ui/Card";
import Input from "../components/ui/Input";
import {
  useAppDispatch,
  useAppSelector
} from "../hooks/redux";
import {
  updateTenantBranding,
  uploadBrandingAsset
} from "../services/tenantApi";
import { setTenant } from "../store/slices/tenantSlice";
import type { TenantBranding } from "../types/tenant";
import { getApiErrorMessage } from "../utils/apiError";
import { resolvePrimary, resolveSecondary } from "../utils/brand";

interface BrandingForm {
  name: string;
  domain: string;
  primaryColor: string;
  secondaryColor: string;
  footerAddress: string;
}

const toForm = (
  tenant: TenantBranding | null
): BrandingForm => ({
  name: tenant?.name || "",
  domain: tenant?.domain || "",
  primaryColor: resolvePrimary(tenant?.primaryColor),
  secondaryColor: resolveSecondary(tenant?.secondaryColor),
  footerAddress: tenant?.footerAddress || ""
});

export default function Settings() {
  const dispatch = useAppDispatch();
  const tenant = useAppSelector(
    (state) => state.tenant.current
  );

  const [form, setForm] =
    useState<BrandingForm>(() => toForm(tenant));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] =
    useState<string | null>(null);
  const [message, setMessage] =
    useState<string | null>(null);
  const [error, setError] =
    useState<string | null>(null);

  // Reset the form during render when the tenant record changes.
  const [formSource, setFormSource] = useState(tenant);
  if (tenant !== formSource) {
    setFormSource(tenant);
    setForm(toForm(tenant));
  }

  const handleChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError(null);
      setMessage(null);

      const response = await updateTenantBranding({
        name: form.name.trim(),
        primaryColor: form.primaryColor,
        secondaryColor: form.secondaryColor,
        footerAddress: form.footerAddress.trim()
      });

      dispatch(setTenant(response.data));
      setMessage("Branding updated successfully.");
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to update tenant branding."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (
    assetType: "logo" | "watermark" | "signature",
    file: File | undefined
  ) => {
    if (!file) {
      return;
    }

    try {
      setUploading(assetType);
      setError(null);
      setMessage(null);

      const response = await uploadBrandingAsset(
        assetType,
        file
      );

      dispatch(setTenant(response.data.tenant));
      setMessage(`${assetType} uploaded successfully.`);
    } catch (err: unknown) {
      setError(
        getApiErrorMessage(
          err,
          `Unable to upload ${assetType}.`
        )
      );
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          eyebrow="Administration"
          title="Settings"
          description="Your company details and brand. Colours and logo flow through the whole app and every generated PDF."
        />

        {(message || error) && (
          <div className="mb-6">
            <Alert tone={error ? "error" : "success"}>{error || message}</Alert>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="p-6">
            <form
              onSubmit={handleSubmit}
              className="space-y-5"
            >
              <Input
                name="name"
                label="Company Name"
                value={form.name}
                onChange={handleChange}
                required
              />

              <Input
                name="domain"
                label="Domain"
                value={form.domain}
                disabled
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  name="primaryColor"
                  type="color"
                  label="Primary Color"
                  value={form.primaryColor}
                  onChange={handleChange}
                  required
                />

                <Input
                  name="secondaryColor"
                  type="color"
                  label="Secondary Color"
                  value={form.secondaryColor}
                  onChange={handleChange}
                  required
                />
              </div>

              <Input
                name="footerAddress"
                label="Footer Address"
                value={form.footerAddress}
                onChange={handleChange}
                placeholder="Registered office address"
              />

              <div
                className="flex items-center gap-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                aria-label="Brand preview"
              >
                <span
                  className="h-12 w-12 shrink-0 rounded-2xl shadow-soft"
                  style={{ background: `linear-gradient(135deg, ${form.primaryColor}, ${form.secondaryColor})` }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold text-slate-900 dark:text-white">Live preview</p>
                  <p className="text-xs text-slate-500">How your two colours blend across the app.</p>
                </div>
                <span
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-soft"
                  style={{ background: form.primaryColor }}
                >
                  Button
                </span>
              </div>

              <Button type="submit" loading={saving}>
                {!saving && <Save size={17} />}
                {saving ? "Saving..." : "Save Branding"}
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Brand assets
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Used on letters, payslips and the sidebar.
            </p>

            <div className="mt-5 space-y-5">
              {[
                {
                  label: "Logo",
                  type: "logo" as const,
                  url: tenant?.logoUrl
                },
                {
                  label: "Watermark",
                  type: "watermark" as const,
                  url: tenant?.watermarkUrl
                },
                {
                  label: "Authorized Signature",
                  type: "signature" as const,
                  url: tenant?.authorizedSignUrl
                }
              ].map((item) => (
                <div
                  key={item.type}
                  className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {item.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        JPG, PNG or WEBP up to 5 MB
                      </p>
                    </div>

                    {item.url ? (
                      <img
                        src={item.url}
                        alt={item.label}
                        className="h-10 max-w-24 object-contain"
                      />
                    ) : (
                      <ImageUp
                        size={22}
                        className="text-slate-400"
                      />
                    )}
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-soft transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    <Upload size={16} />
                    {uploading === item.type
                      ? "Uploading..."
                      : "Upload"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={Boolean(uploading)}
                      onChange={(event) =>
                        void handleUpload(
                          item.type,
                          event.target.files?.[0]
                        )
                      }
                    />
                  </label>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
