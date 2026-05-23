import { css, cssVar, cx } from 'antd-style';
import { Database, Languages } from 'lucide-react';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { RAGFLOW_CROSS_LANGUAGES, ragFlowSelectors, useRagFlowStore } from '@/store/ragflow';

import CheckboxItem from '../components/CheckboxWithLoading';

const labelMaxWidth = 'min(400px, 56vw)';

const crossLangContainer = css`
  display: flex;
  flex-direction: column;
  gap: 6px;

  padding-block: 8px;
  padding-inline: 12px;
  border-block-start: 1px solid ${cssVar.colorBorderSecondary};
`;

const crossLangLabel = css`
  display: flex;
  gap: 6px;
  align-items: center;

  font-size: 12px;
  color: ${cssVar.colorTextDescription};
`;

const crossLangChips = css`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

const chip = css`
  cursor: pointer;

  display: inline-flex;
  align-items: center;

  height: 24px;
  padding-block: 0;
  padding-inline: 8px;
  border: 1px solid ${cssVar.colorBorderSecondary};
  border-radius: 12px;

  font-size: 12px;
  color: ${cssVar.colorTextSecondary};

  background: transparent;

  transition: all 0.2s;

  &:hover {
    border-color: ${cssVar.colorInfo};
    color: ${cssVar.colorInfo};
  }
`;

const chipActive = css`
  border-color: ${cssVar.colorInfo};
  color: ${cssVar.colorInfo};
  background: ${cssVar.colorInfoBg};
`;

const CrossLanguageFooter = memo(() => {
  const { t } = useTranslation('chat');
  const crossLanguages = useRagFlowStore((s) => s.crossLanguages);
  const toggleCrossLanguage = useRagFlowStore((s) => s.toggleCrossLanguage);

  return (
    <div className={cx(crossLangContainer)}>
      <div className={cx(crossLangLabel)}>
        <Languages size={13} />
        <span>{t('ragflow.crossLanguage')}</span>
      </div>
      <div className={cx(crossLangChips)}>
        {RAGFLOW_CROSS_LANGUAGES.map((lang) => {
          const isActive = crossLanguages.includes(lang.code);
          return (
            <span
              className={cx(chip, isActive && chipActive)}
              key={lang.code}
              onClick={() => toggleCrossLanguage(lang.code, !isActive)}
            >
              {lang.label}
            </span>
          );
        })}
      </div>
    </div>
  );
});

CrossLanguageFooter.displayName = 'CrossLanguageFooter';

export const useControls = () => {
  const { t } = useTranslation('chat');

  const { data: datasets } = useRagFlowStore((s) => s.useFetchRagFlowDatasets());
  const datasetList = datasets ?? [];
  const selectedIds = useRagFlowStore((s) => s.ragFlowSelectedIds);
  const toggleRagFlowDataset = useRagFlowStore((s) => s.toggleRagFlowDataset);
  const enabledCount = useRagFlowStore(ragFlowSelectors.ragFlowSelectedCount);

  const items = useMemo(() => {
    if (datasetList.length === 0) {
      return [
        {
          key: 'ragflow-empty',
          label: t('ragflow.noDatasets'),
          disabled: true,
        },
      ];
    }

    return datasetList.map((dataset) => ({
      icon: <Database size={16} />,
      key: dataset.id,
      label: (
        <CheckboxItem
          checked={selectedIds.includes(dataset.id)}
          id={dataset.id}
          label={dataset.name}
          labelMaxWidth={labelMaxWidth}
          onUpdate={async (id, enabled) => {
            toggleRagFlowDataset(id, enabled);
          }}
        />
      ),
    }));
  }, [datasetList, selectedIds, toggleRagFlowDataset, t]);

  const footer = useMemo(() => <CrossLanguageFooter />, []);

  return { enabledCount, footer, items };
};
