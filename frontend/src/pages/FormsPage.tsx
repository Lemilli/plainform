import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { api } from "../api/client";

const STATUS = { draft: "Draft", published: "Published", closed: "Closed" };

export function FormsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const forms = useQuery({ queryKey: ["forms"], queryFn: api.listForms });
  const create = useMutation({
    mutationFn: api.createForm,
    onSuccess: (form) => {
      queryClient.setQueryData(["form", form.id], form);
      void queryClient.invalidateQueries({ queryKey: ["forms"] });
      navigate(`/forms/${form.id}/edit`);
    },
  });
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      queryClient.clear();
      navigate("/login");
    },
  });
  const error = forms.error ?? create.error ?? logout.error;

  return (
    <main className="forms-page">
      <header>
        <h1>My forms</h1>
        <button type="button" className="button-quiet" onClick={() => logout.mutate()}>
          Log out
        </button>
        <button type="button" className="button-primary" disabled={create.isPending} onClick={() => create.mutate()}>
          New form
        </button>
      </header>
      {error && <p className="field-error">{error.message}</p>}
      {forms.data?.items.length === 0 && <p>No forms yet. Create your first one.</p>}
      <ul>
        {forms.data?.items.map((form) => (
          <li key={form.id}>
            <Link to={`/forms/${form.id}/edit`}>{form.title || "Untitled"}</Link>
            <span>{STATUS[form.status]}</span>
            <span>
              {form.response_count} {form.response_count === 1 ? "response" : "responses"}
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
