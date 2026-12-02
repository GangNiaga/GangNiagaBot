import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { SkillFields } from "@/components/skills/skill-fields";
import { saveSkillMutationOptions } from "@/lib/plugins/mutations";
import { type SkillFormValues, emptySkillForm } from "@/lib/skills/form";

/**
 * Writing a skill, in the detail panel beside the list.
 *
 * The panel rather than a page of its own, so the skills you already have stay on screen while you
 * write the next one — the usual reason to open this is to make a variant of one that exists.
 */
export function NewSkill({
  template,
}: {
  template?: SkillFormValues & { reference?: string };
} = {}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const createSkill = useMutation(saveSkillMutationOptions(queryClient));

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4 sm:p-8">
      <header>
        <h1 className="text-2xl font-semibold">New skill</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          An instruction you start with <code>/</code>. Only you see it, and it
          works on Bots you own.
        </p>
      </header>

      {template?.reference && (
        <p className="text-sm text-muted-foreground">
          Original GANGNIAGA adaptation.{" "}
          <a
            href={template.reference}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            Upstream reference
          </a>
          . Review instructions and tools before saving.
        </p>
      )}
      <SkillFields
        defaultValues={
          template
            ? {
                slug: template.slug,
                title: template.title,
                summary: template.summary,
                instructions: template.instructions,
                tools: template.tools,
              }
            : emptySkillForm
        }
        error={createSkill.error}
        onSubmit={async (values) => {
          await createSkill.mutateAsync(values);
          // Panel closed rather than swapped for a detail view: there is nothing more to say about a
          // skill than the form just said, and the new row is already behind it in the list.
          await navigate({ search: {}, to: "/capabilities/skills" });
        }}
        submitLabel="Save skill"
      />
    </div>
  );
}
