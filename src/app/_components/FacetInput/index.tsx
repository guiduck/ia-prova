"use client";

import { useEffect, useMemo, useRef, useState, type InputHTMLAttributes } from "react";
import type { StudyFacetKind, StudyFacetOption } from "@/study/question-facets";

type FacetInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "list" | "onChange"> & {
  facetKind: StudyFacetKind;
  inputId: string;
  options: StudyFacetOption[];
};

type FacetResponse = {
  ok: boolean;
  items?: StudyFacetOption[];
};

const MIN_QUERY_LENGTH = 2;

export function FacetInput({ facetKind, inputId, options, defaultValue, ...inputProps }: FacetInputProps) {
  const [value, setValue] = useState(String(defaultValue ?? ""));
  const [dynamicOptions, setDynamicOptions] = useState<StudyFacetOption[]>(options);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const requestIdRef = useRef(0);
  const visibleOptions = useMemo(() => mergeOptions(dynamicOptions, options).slice(0, 30), [dynamicOptions, options]);

  useEffect(() => {
    const query = value.trim();

    if (query.length < MIN_QUERY_LENGTH) {
      setDynamicOptions(options);
      setLoading(false);
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);

    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/study/facets?kind=${encodeURIComponent(facetKind)}&q=${encodeURIComponent(query)}&limit=30`, {
          headers: { Accept: "application/json" }
        });
        const payload = (await response.json()) as FacetResponse;

        if (requestIdRef.current === requestId && payload.ok) {
          setDynamicOptions(payload.items ?? []);
        }
      } catch {
        if (requestIdRef.current === requestId) {
          setDynamicOptions([]);
        }
      } finally {
        if (requestIdRef.current === requestId) {
          setLoading(false);
        }
      }
    }, 180);

    return () => window.clearTimeout(timeout);
  }, [facetKind, options, value]);

  const shouldShowMenu = open && hasFocus && (visibleOptions.length > 0 || loading || value.trim().length >= MIN_QUERY_LENGTH);

  return (
    <div className="facet-combobox">
      <input
        {...inputProps}
        autoComplete="off"
        id={inputId}
        onBlur={() => {
          setHasFocus(false);
          window.setTimeout(() => setOpen(false), 120);
        }}
        onChange={(event) => {
          setValue(event.currentTarget.value);
          setOpen(true);
        }}
        onFocus={() => {
          setHasFocus(true);
          setOpen(true);
        }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shouldShowMenu}
        value={value}
      />
      {shouldShowMenu && (
        <div className="facet-combobox-menu" role="listbox" aria-label={`Opcoes de ${facetKind}`}>
          {loading && <div className="facet-combobox-status">Buscando...</div>}
          {!loading && visibleOptions.length === 0 && <div className="facet-combobox-status">Nenhum facet encontrado. Voce ainda pode digitar livremente.</div>}
          {visibleOptions.map((option) => (
            <button
              className="facet-combobox-option"
              key={option.value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setValue(option.value);
                setOpen(false);
              }}
              role="option"
              type="button"
            >
              <span>{option.value}</span>
              <small>{option.count > 0 ? `${option.count.toLocaleString("pt-BR")} questoes` : "curado"}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function mergeOptions(primary: StudyFacetOption[], fallback: StudyFacetOption[]) {
  const values = new Map<string, StudyFacetOption>();

  for (const option of [...primary, ...fallback]) {
    const key = option.value.toLocaleLowerCase("pt-BR");
    if (!values.has(key)) {
      values.set(key, option);
    }
  }

  return [...values.values()];
}
