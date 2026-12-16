import { useState } from "react";
import type { FormEvent } from "react";
import {
  Link,
  useLocation,
  useNavigate
} from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../hooks/redux";
import { login } from "../store/slices/authSlice";
import { fetchTenant } from "../store/slices/tenantSlice";
import AuthLayout from "../components/layout/AuthLayout";
import Alert from "../components/ui/Alert";
import Button from "../components/ui/Button";
import Input from "../components/ui/Input";

export default function Login() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  const { loading, error } = useAppSelector(
    (state) => state.auth
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const result = await dispatch(
      login({
        email,
        password
      })
    );

    if (login.fulfilled.match(result)) {
      await dispatch(fetchTenant());

      const defaultPath =
        result.payload.user.role !== "EMPLOYEE"
          ? "/dashboard"
          : "/me";

      const from =
        location.state &&
        typeof location.state === "object" &&
        "from" in location.state
          ? (
              location.state.from as {
                pathname?: string;
              }
            ).pathname
          : defaultPath;

      navigate(from || defaultPath);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your VeriDesk workspace."
      footer={
        <>
          New organization?{" "}
          <Link
            to="/register"
            className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
          >
            Create a workspace
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input
          id="email"
          type="email"
          label="Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@company.com"
          autoComplete="email"
          required
        />

        <Input
          id="password"
          type="password"
          label="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••••••"
          autoComplete="current-password"
          required
        />

        {(error) && <Alert>{error}</Alert>}

        <Button
          type="submit"
          size="lg"
          loading={loading}
          className="w-full"
        >
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}
