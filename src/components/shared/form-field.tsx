import type { ComponentProps, ReactNode } from "react";

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type BaseProps = {
  label: string;
  error?: string;
  description?: ReactNode;
};

export function TextField({
  label,
  error,
  description,
  id,
  name,
  ...props
}: BaseProps & ComponentProps<typeof Input>) {
  const fieldId = id ?? name;
  const descriptionId = description ? `${fieldId}-description` : undefined;
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
      <Input
        id={fieldId}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionId}
        {...props}
      />
      {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
      <FieldError>{error}</FieldError>
    </Field>
  );
}

export function TextAreaField({
  label,
  error,
  description,
  id,
  name,
  ...props
}: BaseProps & ComponentProps<typeof Textarea>) {
  const fieldId = id ?? name;
  const descriptionId = description ? `${fieldId}-description` : undefined;
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
      <Textarea
        id={fieldId}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionId}
        {...props}
      />
      {description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
      <FieldError>{error}</FieldError>
    </Field>
  );
}
