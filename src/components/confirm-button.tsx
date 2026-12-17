"use client";

export function ConfirmButton({
  action,
  id,
  label,
  message,
  className,
}: {
  action: (formData: FormData) => void | Promise<void>;
  id: string;
  label: string;
  message: string;
  className?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className={className ?? "btn btn-quiet"} type="submit">
        {label}
      </button>
    </form>
  );
}
