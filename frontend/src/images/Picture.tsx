import { api } from "../api/client";

/** A picture in a form. Keeps its place if the file cannot be loaded. */
export function Picture({ id, alt = "" }: { id: string; alt?: string }) {
  return <img className="picture" src={api.imageUrl(id)} alt={alt} loading="lazy" draggable={false} />;
}

/** The cover across the top of a form, and the logo above its title. */
export function Cover({ id }: { id: string | null | undefined }) {
  return id ? <img className="cover" src={api.imageUrl(id)} alt="" draggable={false} /> : null;
}

export function Logo({ id, onCover }: { id: string | null | undefined; onCover?: boolean }) {
  return id ? (
    <img className={`logo ${onCover ? "logo--on-cover" : ""}`} src={api.imageUrl(id)} alt="Logo" draggable={false} />
  ) : null;
}
