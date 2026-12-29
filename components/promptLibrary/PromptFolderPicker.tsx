import React, { useMemo } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import type { PromptFolder } from '../../types';
import { compareFolderOrder } from '../../services/promptLibrary/core.mjs';
import { folderPath, groupFolders } from '../../services/promptLibrary/folderTree.mjs';
import { fieldClass } from './PromptVariables';

export default function PromptFolderPicker({ folders, value, onChange, disabled, label, rootLabel, placeholder }: {
  folders: PromptFolder[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  rootLabel?: string;
  placeholder?: string;
}) {
  const { t } = useTranslation();
  const options = useMemo(() => {
    const byId = new Map(folders.map(folder => [folder.id, folder]));
    const children = groupFolders([...folders].sort(compareFolderOrder));
    const ordered: { id: string; label: string }[] = [];
    const stack = [...(children.get('') ?? [])].reverse();
    while (stack.length) {
      const folder = stack.pop()!;
      ordered.push({ id: folder.id, label: folderPath(byId, folder.id).map(entry => entry.name).join(' / ') });
      stack.push(...[...(children.get(folder.id) ?? [])].reverse());
    }
    return ordered;
  }, [folders]);
  return (
    <label className="block min-w-0 text-xs">
      {label ?? t('promptLibrary.promptFolder')}
      <select className={fieldClass} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
        {placeholder && <option value="none" disabled>{placeholder}</option>}
        <option value="">{rootLabel ?? t('promptLibrary.unfiled')}</option>
        {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
  );
}
