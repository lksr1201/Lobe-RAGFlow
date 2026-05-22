import type { RAGFlowSearchResult } from '@lobechat/prompts';
import { Center, Flexbox, Text, Tooltip } from '@lobehub/ui';
import { createStaticStyles, cx } from 'antd-style';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsDark } from '@/hooks/useIsDark';

import { styles } from './style';

const expandStyles = createStaticStyles(({ css, cssVar }) => ({
  contentBox: css`
    cursor: default;

    padding-block: 8px;
    padding-inline: 12px;
    border-radius: 6px;

    font-size: 12px;
    line-height: 1.6;
    color: ${cssVar.colorTextSecondary};

    background: ${cssVar.colorFillQuaternary};
  `,
  contentExpanded: css`
    word-break: break-word;
    white-space: pre-wrap;
  `,
}));

export interface ChunkItemProps extends RAGFlowSearchResult {
  index: number;
}

const ChunkItem = memo<ChunkItemProps>(({ index, docName, similarity, content }) => {
  const isDarkMode = useIsDark();
  const { t } = useTranslation('chat');
  const [expanded, setExpanded] = useState(false);

  return (
    <Flexbox
      className={cx(styles.container, isDarkMode ? styles.containerDark : styles.containerLight)}
      gap={4}
      style={{ maxWidth: 260 }}
      onClick={(e) => {
        e.stopPropagation();
        setExpanded(!expanded);
      }}
    >
      <Flexbox horizontal align={'center'} gap={4}>
        <Text ellipsis className={styles.filename} style={{ maxWidth: 160 }}>
          [{index + 1}] {docName}
        </Text>
        <Tooltip title={`${t('ragflow.similarity')}: ${similarity.toFixed(4)}`}>
          <Center className={styles.badge}>{similarity.toFixed(2)}</Center>
        </Tooltip>
      </Flexbox>
      {expanded ? (
        <div className={expandStyles.contentBox} onClick={(e) => e.stopPropagation()}>
          <div className={expandStyles.contentExpanded}>{content}</div>
        </div>
      ) : (
        <Text className={styles.content}>{content}</Text>
      )}
    </Flexbox>
  );
});

export default ChunkItem;
