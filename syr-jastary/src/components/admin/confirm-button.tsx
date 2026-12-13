"use client";

export function ConfirmButton({ className, children, message }: { className?: string; children: React.ReactNode; message: string }) {
  return (
    <button
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
