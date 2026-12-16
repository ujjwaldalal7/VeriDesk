import { useState } from "react";
import type {
  ChangeEvent,
  FormEvent
} from "react";
import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import AuthLayout from "../components/layout/AuthLayout";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";
import {
  useAppDispatch,
  useAppSelector
} from "../hooks/redux";
import { register } from "../store/slices/authSlice";
import { fetchTenant } from "../store/slices/tenantSlice";

interface RegisterForm {
  organizationName: string;
  domain: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

const initialForm: RegisterForm = {
  organizationName: "",
  domain: "",
  email: "",
  password: "",
  firstName: "",
  lastName: ""
};

const normalizeDomain = (value: string) =>
  value.trim().toLowerCase();

export default function RegisterOrganization() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const { loading, error } = useAppSelector(
    (state) => state.auth
  );

  const [form, setForm] =
    useState<RegisterForm>(initialForm);
  const [formError, setFormError] =
    useState<string | null>(null);

  const handleChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const validate = () => {
    if (
      !form.organizationName.trim() ||
      !form.domain.trim() ||
      !form.email.trim() ||
      !form.password ||
      !form.firstName.trim() ||
      !form.lastName.trim()
    ) {
      return "Please complete all fields.";
    }

    if (form.password.length < 8) {
      return "Password must be at least 8 characters.";
    }

    if (
      !/^[a-z0-9.-]+$/.test(
        normalizeDomain(form.domain)
      )
    ) {
      return "Domain can contain lowercase letters, numbers, dots, and hyphens.";
    }

    return null;
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const validationError = validate();
    setFormError(validationError);

    if (validationError) {
      return;
    }

    const result = await dispatch(
      register({
        organizationName:
          form.organizationName.trim(),
        domain: normalizeDomain(form.domain),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim()
      })
    );

    if (register.fulfilled.match(result)) {
      await dispatch(fetchTenant());
      navigate("/dashboard");
    }
  };

  return (
    <AuthLayout
      wide
      title="Create your workspace"
      subtitle="Set up your organization and first super admin in under a minute."
      footer={
        <>
          Already have a workspace?{" "}
          <Link
            to="/login"
            className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input
                    id="organizationName"
                    name="organizationName"
                    label="Organization Name"
                    value={form.organizationName}
                    onChange={handleChange}
                    placeholder="Acme Operations Pvt Ltd"
                    required
                  />
                </div>

                <Input
                  id="domain"
                  name="domain"
                  label="Domain"
                  value={form.domain}
                  onChange={handleChange}
                  placeholder="acme.com"
                  required
                />

                <Input
                  id="email"
                  name="email"
                  type="email"
                  label="Admin Email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="admin@acme.com"
                  required
                />

                <Input
                  id="firstName"
                  name="firstName"
                  label="First Name"
                  value={form.firstName}
                  onChange={handleChange}
                  placeholder="Aarav"
                  required
                />

                <Input
                  id="lastName"
                  name="lastName"
                  label="Last Name"
                  value={form.lastName}
                  onChange={handleChange}
                  placeholder="Mehta"
                  required
                />

                <div className="sm:col-span-2">
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    label="Password"
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    required
                  />
                </div>
              </div>

        {(formError || error) && <Alert>{formError || error}</Alert>}

        <Button type="submit" size="lg" loading={loading} className="w-full">
          {loading ? "Creating workspace..." : "Create Organization"}
          <ArrowRight size={18} />
        </Button>
      </form>
    </AuthLayout>
  );
}
