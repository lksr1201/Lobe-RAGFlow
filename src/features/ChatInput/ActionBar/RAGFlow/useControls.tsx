import { Database } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { ragFlowSelectors, useRagFlowStore } from '@/store/ragflow';

import CheckboxItem from '../components/CheckboxWithLoading';

const labelMaxWidth = 'min(400px, 56vw)';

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

  return { enabledCount, items };
};
