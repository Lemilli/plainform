import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError, api } from "../api/client";

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const isLogin = mode === "login";

  const submit = useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      await api.me(); // makes sure the CSRF cookie is set
      return isLogin ? api.login(email, password) : api.signup(email, password);
    },
    onSuccess: ({ user }) => {
      queryClient.clear(); // nothing from an earlier account may stay
      queryClient.setQueryData(["me"], { user });
      navigate((location.state as { from?: string } | null)?.from ?? "/", { replace: true });
    },
  });
  const errors = submit.error instanceof ApiError ? submit.error.errors : {};

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit.mutate({ email: String(data.get("email")), password: String(data.get("password")) });
  };

  return (
    <main className="auth-page">
      <h1>{isLogin ? "Log in" : "Create your account"}</h1>
      <form onSubmit={onSubmit}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required autoFocus />
        </label>
        {errors.email && <p className="field-error">{errors.email}</p>}
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={isLogin ? "current-password" : "new-password"}
            minLength={isLogin ? undefined : 8}
            required
          />
        </label>
        {errors.password && <p className="field-error">{errors.password}</p>}
        {submit.error && !errors.email && !errors.password && (
          <p className="field-error" role="alert">
            {submit.error.message}
          </p>
        )}
        <button type="submit" className="button-primary" disabled={submit.isPending}>
          {isLogin ? "Log in" : "Sign up"}
        </button>
      </form>
      <p>
        {isLogin ? "New here? " : "Already have an account? "}
        <Link to={isLogin ? "/signup" : "/login"} state={location.state}>
          {isLogin ? "Create an account" : "Log in"}
        </Link>
      </p>
    </main>
  );
}
