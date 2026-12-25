import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { ApiError, api } from "../api/client";
import { designClass } from "../design/design";
import { FormFill } from "../form/FormFill";
import { Loading, Message } from "../ui/Message";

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
      <Message title="We can't find this form">
        <p>Check that the link is complete, or ask the person who sent it.</p>
      </Message>
    ) : (
      <Message title="The form didn't load">
        <p>{error.message}</p>
      </Message>
    );
  }
  if (!form) return <Loading />;
  if (done) {
    return (
      <div className={`fill ${designClass(form.design)}`}>
        <Message form={form.title} title="Thank you" announce>
          <p>Your answers have been sent.</p>
        </Message>
      </div>
    );
  }
  if (closed || form.status === "closed") {
    return (
      <div className={`fill ${designClass(form.design)}`}>
        <Message form={form.title} title="This form is closed" announce={closed}>
          <p>It isn't accepting answers any more.</p>
        </Message>
      </div>
    );
  }

  return (
    <main className={`fill ${designClass(form.design)}`}>
      <FormFill
        title={form.title}
        doc={form.doc}
        design={form.design}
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
