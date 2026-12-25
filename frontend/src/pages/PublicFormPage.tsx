import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { ApiError, api } from "../api/client";
import { FormFill } from "../form/FormFill";

export function PublicFormPage() {
  const { publicId = "" } = useParams();
  // One token per visit, so that a repeated request cannot save the answers twice.
  const [token] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState(false);
  const [closed, setClosed] = useState(false);
  const { data: form, error } = useQuery({
    queryKey: ["public", publicId],
    queryFn: () => api.getPublicForm(publicId),
    // The questions must not change while someone is answering them.
    staleTime: Infinity,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });

  const title = form?.title || "Form";
  useEffect(() => {
    if (form) document.title = title;
  }, [form, title]);

  if (error) {
    const missing = error instanceof ApiError && error.status === 404;
    return missing ? (
      <Message title="We can't find this form" text="Check that the link is complete, or ask the person who sent it." />
    ) : (
      <Message title="The form didn't load" text={error.message} />
    );
  }
  if (!form) return null;
  if (done) return <Message title="Thank you" text="Your answers have been sent." />;
  if (closed || form.status === "closed") {
    return <Message title="This form is closed" text="It isn't accepting answers any more." />;
  }

  return (
    <main>
      <FormFill
        title={form.title}
        doc={form.doc}
        onSubmit={async (answers, trap) => {
          try {
            await api.submitForm(publicId, { version_id: form.version_id, token, answers, website: trap });
            setDone(true);
            window.scrollTo(0, 0);
          } catch (error) {
            if (error instanceof ApiError && error.code === "form_closed") setClosed(true);
            else throw error;
          }
        }}
      />
    </main>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <main className="form-message">
      <h1>{title}</h1>
      <p>{text}</p>
    </main>
  );
}
