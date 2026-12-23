import { Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode, type SelectHTMLAttributes } from 'react';
import { SearchIcon } from '../SearchIcon';

interface SelectOption {
  value: string;
  label: string;
  disabled: boolean;
}

type OptionElement = ReactElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>;

interface SearchableSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
}

function optionText(option: OptionElement): string {
  return Children.toArray(option.props.children)
    .filter((part): part is string | number => typeof part === 'string' || typeof part === 'number')
    .join('')
    .replace(/\s+/g, ' ')
    .trim() || String(option.props.value ?? '');
}

function optionsFrom(children: ReactNode): SelectOption[] {
  const options: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === 'option') {
      const option = child as OptionElement;
      const label = optionText(option);
      options.push({ value: String(option.props.value ?? label), label, disabled: Boolean(option.props.disabled) });
      return;
    }
    options.push(...optionsFrom((child.props as { children?: ReactNode }).children));
  });
  return options;
}

function normalize(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('id-ID').trim();
}

export function SearchableSelect({ children, disabled, multiple, value, defaultValue, onChange, onSearchChange, searchPlaceholder, id, 'aria-label': ariaLabel, ...props }: SearchableSelectProps) {
  const generatedId = useId().replace(/:/g, '');
  const selectId = id ?? `searchable-select-${generatedId}`;
  const listId = `${selectId}-options`;
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const nativeRef = useRef<HTMLSelectElement>(null);
  const options = optionsFrom(children);
  const selectedValue = String(Array.isArray(value) ? value[0] ?? '' : value ?? defaultValue ?? '');
  const selected = options.find((option) => option.value === selectedValue);
  const selectedLabel = selectedValue ? selected?.label ?? '' : '';
  const [inputValue, setInputValue] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [inferredLabel, setInferredLabel] = useState('');
  const accessibleLabel = ariaLabel ?? inferredLabel;
  const query = normalize(inputValue === selectedLabel ? '' : inputValue);
  const filtered = options.filter((option) => !query || normalize(option.label).includes(query) || normalize(option.value).includes(query));

  useEffect(() => {
    if (!open) setInputValue(selectedLabel);
  }, [selectedLabel, open]);

  useLayoutEffect(() => {
    if (ariaLabel) return;
    const label = wrapperRef.current?.closest('label');
    if (!label) return;
    const directDescription = Array.from(label.children).find((child) => child !== wrapperRef.current && child.tagName === 'SPAN');
    const directText = Array.from(label.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent ?? '')
      .join(' ');
    setInferredLabel((directDescription?.textContent ?? directText).replace(/\s+/g, ' ').trim());
  }, [ariaLabel]);

  if (multiple) {
    return <select {...props} ref={nativeRef} id={selectId} aria-label={ariaLabel} disabled={disabled} multiple value={value} defaultValue={defaultValue} onChange={onChange}>{children}</select>;
  }

  function commit(nextValue: string) {
    const native = nativeRef.current;
    if (!native) return;
    const option = options.find((item) => item.value === nextValue);
    native.value = nextValue;
    native.dispatchEvent(new Event('change', { bubbles: true }));
    setInputValue(nextValue ? option?.label ?? '' : '');
    onSearchChange?.('');
    setOpen(false);
  }

  function closeWithTypedValue() {
    const exact = options.find((option) => normalize(option.label) === normalize(inputValue));
    if (exact && !exact.disabled) commit(exact.value);
    else setInputValue(selectedLabel);
    onSearchChange?.('');
    setOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((current) => Math.max(0, Math.min(filtered.length - 1, current + direction)));
    } else if (event.key === 'Enter' && open && filtered[activeIndex]) {
      event.preventDefault();
      if (!filtered[activeIndex].disabled) commit(filtered[activeIndex].value);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setInputValue(selectedLabel);
      onSearchChange?.('');
      setOpen(false);
    }
  }

  return <span className="searchable-select" ref={wrapperRef} onBlur={(event) => {
    if (!wrapperRef.current?.contains(event.relatedTarget as Node | null)) closeWithTypedValue();
  }}>
    <select
      {...props}
      ref={nativeRef}
      className="searchable-select-native"
      id={selectId}
      aria-label={ariaLabel}
      aria-hidden="true"
      disabled={disabled}
      value={value}
      defaultValue={defaultValue}
      onChange={onChange}
      tabIndex={-1}
    >{children}</select>
    <span className="searchable-select-control">
      <SearchIcon />
      <input
        type="text"
        role="combobox"
        aria-label={accessibleLabel ? `Cari dan pilih ${accessibleLabel}` : undefined}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={open}
        aria-required={props.required || undefined}
        aria-invalid={props['aria-invalid']}
        aria-describedby={props['aria-describedby']}
        aria-activedescendant={open && filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        placeholder={searchPlaceholder ?? (selectedValue ? selected?.label : options.find((option) => option.value === '')?.label) ?? 'Ketik untuk mencari...'}
        autoComplete="off"
        required={props.required}
        disabled={disabled}
        value={inputValue}
        onFocus={(event) => { setOpen(true); setActiveIndex(0); event.currentTarget.select(); }}
        onClick={() => setOpen(true)}
        onChange={(event) => { setInputValue(event.target.value); onSearchChange?.(event.target.value); setOpen(true); setActiveIndex(0); }}
        onKeyDown={handleKeyDown}
      />
      <button type="button" aria-label="Buka pilihan" disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => setOpen((current) => !current)}>⌄</button>
    </span>
    {open && !disabled && <span className="searchable-select-popover" id={listId} role="listbox">
      {filtered.length ? filtered.map((option, index) => <button
        type="button"
        id={`${listId}-${index}`}
        role="option"
        aria-selected={option.value === selectedValue}
        disabled={option.disabled}
        className={index === activeIndex ? 'active' : ''}
        key={`${option.value}-${index}`}
        onMouseEnter={() => setActiveIndex(index)}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => commit(option.value)}
      >{option.label}</button>) : <small className="searchable-select-empty">Pilihan tidak ditemukan.</small>}
    </span>}
  </span>;
}
