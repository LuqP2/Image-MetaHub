import React from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import type { PromptFolder } from '../../types';
import { fieldClass } from './PromptVariables';

export default function PromptFolderPicker({ folders, value, onChange, disabled }: {
  folders: PromptFolder[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <label className="block text-xs">
      {t('promptLibrary.promptFolder')}
      <select className={fieldClass} value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
        <option value="">{t('promptLibrary.unfiled')}</option>
        {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
      </select>
    </label>
  );
}
