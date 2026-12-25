import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError, api } from "../api/client";
import type { User } from "../api/types";
import { ErrorText } from "../ui/ErrorText";

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const isLogin = mode === "login";
  // Also sets the CSRF cookie that the requests below need.
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: Infinity });

  const onSuccess = ({ user }: { user: User }) => {
    queryClient.clear(); // nothing from an earlier account may stay
    queryClient.setQueryData(["me"], { user, demo_available: false });
    navigate((location.state as { from?: string } | null)?.from ?? "/", { replace: true });
  };
  const submit = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      isLogin ? api.login(email, password) : api.signup(email, password),
    onSuccess,
  });
  const demo = useMutation({ mutationFn: api.demo, onSuccess });
  const errors = submit.error instanceof ApiError ? submit.error.errors : {};
  const busy = submit.isPending || demo.isPending;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit.mutate({ email: String(data.get("email")), password: String(data.get("password")) });
  };

  return (
    <main className="auth">
      <p className="wordmark auth__brand">Plainform</p>
      <h1 className="auth__title">{isLogin ? "Log in" : "Create your account"}</h1>
      <p className="auth__lead">Write a form like a document, share the link, and read the answers.</p>

      <form className="auth__form" onSubmit={onSubmit}>
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className="field"
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email && <ErrorText>{errors.email}</ErrorText>}
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className="field"
            name="password"
            type="password"
            autoComplete={isLogin ? "current-password" : "new-password"}
            minLength={isLogin ? undefined : 8}
            required
            aria-invalid={Boolean(errors.password)}
          />
          {errors.password ? (
            <ErrorText>{errors.password}</ErrorText>
          ) : (
            !isLogin && <p className="hint">At least 8 characters.</p>
          )}
        </div>
        {submit.error && !errors.email && !errors.password && <ErrorText>{submit.error.message}</ErrorText>}
        <button type="submit" className="btn btn--large btn--primary btn--wide" disabled={busy}>
          {isLogin ? "Log in" : "Create account"}
        </button>
      </form>

      <p className="auth__switch">
        {isLogin ? "New here? " : "Already have an account? "}
        <Link to={isLogin ? "/signup" : "/login"} state={location.state}>
          {isLogin ? "Create an account" : "Log in"}
        </Link>
      </p>
      {isLogin && me.data?.demo_available && (
        <div className="auth__demo">
          <button type="button" className="btn btn--large btn--wide" disabled={busy} onClick={() => demo.mutate()}>
            Try the demo account
          </button>
          {demo.error && <ErrorText>{demo.error.message}</ErrorText>}
        </div>
      )}
    </main>
  );
}
