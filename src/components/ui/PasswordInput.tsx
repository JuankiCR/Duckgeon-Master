"use client";

import { useState, type ChangeEventHandler } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  className?: string;
}

export function PasswordInput({
  id,
  name,
  value,
  onChange,
  placeholder,
  required,
  minLength,
  autoComplete,
  className = "",
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 pr-10 text-sm text-white outline-none transition-[border-color,box-shadow] duration-150 focus:border-amber-500 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
        aria-pressed={visible}
        className="dm-btn-press absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-slate-400 hover:text-amber-300"
      >
        <span className="dm-icon-swap text-base">
          <span data-active={visible ? "false" : "true"}>
            <Eye className="h-4 w-4" />
          </span>
          <span data-active={visible ? "true" : "false"}>
            <EyeOff className="h-4 w-4" />
          </span>
        </span>
      </button>
    </div>
  );
}
