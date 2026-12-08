import { parseResponse } from "hono/client";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { ARTICLE_SLUG_MAX_LENGTH, ARTICLE_SLUG_PATTERN } from "../../site-renderer/news/article-slug";
import { builderApiClient } from "../builder-api/builder-api-client";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { Button } from "../builder-ui/Button";
import { Notice } from "../builder-ui/Notice";
import { useOpenSite } from "../open-site/open-site-context";

/** The slug a title suggests, kept to the slug rule: `Spring Open Day!` → `spring-open-day`. */
function suggestedArticleSlug(articleTitle: string): string {
  return articleTitle
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, ARTICLE_SLUG_MAX_LENGTH);
}

/**
 * Hosted's "New article": a small form for the title and the slug, which
 * follows the title until it's edited. `POST /api/builder/sites/:id/news`
 * makes the article with starter front matter, then Files opens it.
 */
export function NewArticleButton() {
  const { site, refreshOpenSite } = useOpenSite();
  const navigate = useNavigate();
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  function changeTitle(nextTitle: string) {
    setTitle(nextTitle);
    if (!slugEdited) setSlug(suggestedArticleSlug(nextTitle));
  }

  async function createArticle(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault();
    setSubmitting(true);
    setCreateError(null);
    try {
      const createdArticle = await parseResponse(
        builderApiClient.sites[":siteId"].news.$post({ param: { siteId: site.id }, json: { title: title.trim(), slug: slug.trim() } }),
      );
      // The article may have opened the site's draft.
      void refreshOpenSite();
      navigate(`/sites/${site.id}/files?path=${encodeURIComponent(createdArticle.path)}`);
    } catch (createFailure) {
      setCreateError(builderApiErrorMessage(createFailure));
      setSubmitting(false);
    }
  }

  if (!formOpen) {
    return (
      <Button onClick={() => setFormOpen(true)} size="sm">
        <Plus className="mr-1 h-4 w-4" />
        New article
      </Button>
    );
  }

  return (
    <form onSubmit={createArticle} className="flex flex-col gap-2 rounded border border-neutral-200 bg-white p-3 shadow-sm">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          type="text"
          placeholder="Title"
          value={title}
          onChange={(changeEvent) => changeTitle(changeEvent.target.value)}
          required
          className="w-56 rounded border border-neutral-300 px-2 py-1 text-sm focus:border-neutral-900 focus:outline-none"
          disabled={submitting}
        />
        <input
          type="text"
          placeholder="slug"
          value={slug}
          onChange={(changeEvent) => {
            setSlug(changeEvent.target.value);
            setSlugEdited(true);
          }}
          required
          pattern={ARTICLE_SLUG_PATTERN}
          maxLength={ARTICLE_SLUG_MAX_LENGTH}
          className="w-44 rounded border border-neutral-300 px-2 py-1 font-mono text-xs focus:border-neutral-900 focus:outline-none"
          disabled={submitting}
        />
        <Button type="submit" size="sm" disabled={submitting || !title || !slug}>
          {submitting ? "Creating…" : "Create"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            setFormOpen(false);
            setCreateError(null);
          }}
          disabled={submitting}
        >
          Cancel
        </Button>
      </div>
      {createError && <Notice tone="error">{createError}</Notice>}
    </form>
  );
}
