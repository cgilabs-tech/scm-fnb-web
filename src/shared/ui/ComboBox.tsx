import {
  Button,
  ComboBox as AriaComboBox,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Text,
} from 'react-aria-components/ComboBox';
import { SearchIcon } from '../SearchIcon';

export interface ComboBoxOption {
  id: string;
  label: string;
  isDisabled?: boolean;
}

interface ComboBoxProps {
  label: string;
  inputId?: string;
  value: string;
  onChange: (value: string, option: ComboBoxOption | undefined) => void;
  options: readonly ComboBoxOption[];
  inputValue: string;
  onInputChange: (value: string) => void;
  placeholder?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  isInvalid?: boolean;
  errorId?: string;
  isLoading?: boolean;
  description?: string;
  errorMessage?: string;
  emptyMessage?: string;
}

export function ComboBox({
  label,
  inputId,
  value,
  onChange,
  options,
  inputValue,
  onInputChange,
  placeholder,
  isRequired,
  isDisabled,
  isInvalid,
  errorId,
  isLoading,
  description,
  errorMessage,
  emptyMessage = 'Pilihan tidak ditemukan.',
}: ComboBoxProps) {
  return <AriaComboBox
    value={value || null}
    inputValue={inputValue}
    onInputChange={onInputChange}
    onChange={(key) => {
      const next = key == null ? '' : String(key);
      onChange(next, options.find((option) => option.id === next));
    }}
    items={options}
    isRequired={isRequired}
    isDisabled={isDisabled}
    isInvalid={Boolean(errorMessage) || isInvalid}
    allowsEmptyCollection
    menuTrigger="focus"
    className="scm-combobox"
  >
    <Label>{label}</Label>
    <div className="scm-combobox-control">
      <SearchIcon />
      <Input id={inputId} aria-describedby={isInvalid ? errorId : undefined} placeholder={isLoading ? 'Memuat pilihan...' : placeholder} />
      <Button aria-label="Buka pilihan">⌄</Button>
    </div>
    {description && <Text slot="description" className="field-help">{description}</Text>}
    <FieldError className="field-error">{errorMessage}</FieldError>
    <Popover className="scm-combobox-popover">
      <ListBox<ComboBoxOption> renderEmptyState={() => isLoading ? 'Memuat pilihan...' : emptyMessage}>
        {(option) => <ListBoxItem id={option.id} textValue={option.label} isDisabled={option.isDisabled}>{option.label}</ListBoxItem>}
      </ListBox>
    </Popover>
  </AriaComboBox>;
}
