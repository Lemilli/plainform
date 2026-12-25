import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from "react-router";
import { ApiError, api } from "./api/client";
import { AuthPage } from "./pages/AuthPage";
import { FormsPage } from "./pages/FormsPage";
import { PublicFormPage } from "./pages/PublicFormPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Only a lost connection or a server fault is worth another try.
      retry: (count, error) => count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
    },
  },
});

function RequireUser() {
  const location = useLocation();
  const { data, error } = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: Infinity });
  if (error) return <p className="page-message">{error.message}</p>;
  if (!data) return null;
  if (!data.user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

const router = createBrowserRouter([
  { path: "/f/:publicId", element: <PublicFormPage /> },
  { path: "/login", element: <AuthPage key="login" mode="login" /> },
  { path: "/signup", element: <AuthPage key="signup" mode="signup" /> },
  {
    element: <RequireUser />,
    children: [
      { path: "/", element: <FormsPage /> },
      {
        path: "/forms/:id/edit",
        // The editor is most of the code. People filling in a form never need it.
        lazy: () => import("./pages/EditorPage").then(({ EditorPage }) => ({ Component: EditorPage })),
      },
    ],
  },
  { path: "*", element: <p className="page-message">This page doesn't exist.</p> },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
