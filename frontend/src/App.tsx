import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  type RouteObject,
  RouterProvider,
  useLocation,
} from "react-router";
import { ApiError, api } from "./api/client";
import { AuthPage } from "./pages/AuthPage";
import { FormsPage } from "./pages/FormsPage";
import { ResponsesPage } from "./pages/ResponsesPage";
import { PublicFormPage } from "./pages/PublicFormPage";
import { Loading, Message } from "./ui/Message";
import { Toaster } from "./ui/toast";

/** When the session has ended, forget the user. RequireUser then shows the login page. */
function onError(error: Error) {
  if (error instanceof ApiError && error.code === "not_authenticated") {
    queryClient.setQueryData(["me"], { user: null, demo_available: false });
    void queryClient.invalidateQueries({ queryKey: ["me"] });
  }
}

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({
    // The editor stays open, because leaving it would lose unsaved text.
    onError: (error, _variables, _result, mutation) => !mutation.meta?.keepPage && onError(error),
  }),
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
  if (error) {
    return (
      <Message title="Plainform didn't load">
        <p>{error.message}</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          Try again
        </button>
      </Message>
    );
  }
  if (!data) return <Loading />;
  if (!data.user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Shown when a page crashes, or when an update replaced files that an open page still needs. */
function PageError() {
  return (
    <Message title="Something went wrong">
      <p>Reload the page to continue. If you were editing a form, everything up to the last save is safe.</p>
      <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
        Reload
      </button>
    </Message>
  );
}

const pages: RouteObject[] = [
  { path: "/f/:publicId", element: <PublicFormPage /> },
  { path: "/login", element: <AuthPage key="login" mode="login" /> },
  { path: "/signup", element: <AuthPage key="signup" mode="signup" /> },
  {
    element: <RequireUser />,
    children: [
      { path: "/", element: <FormsPage /> },
      { path: "/forms/:id/responses", element: <ResponsesPage /> },
      {
        path: "/forms/:id/edit",
        // The editor is most of the code. People filling in a form never need it.
        lazy: () => import("./pages/EditorPage").then(({ EditorPage }) => ({ Component: EditorPage })),
      },
    ],
  },
  {
    path: "*",
    element: (
      <Message title="This page doesn't exist">
        <Link className="btn" to="/">
          Go to my forms
        </Link>
      </Message>
    ),
  },
];

const router = createBrowserRouter([
  { errorElement: <PageError />, HydrateFallback: Loading, children: pages },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  );
}
