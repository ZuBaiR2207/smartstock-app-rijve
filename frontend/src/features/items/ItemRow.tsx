import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { Item, ReorderOverview } from '../../api/types';
import { LevelGauge } from '../../components/LevelGauge';
import { StockStateText } from '../../components/StockStateText';
import { formatDate } from '../../format';
import { formatQuantity, reorderPointFor, stockTone, toneWordKey } from './stock';

export function ItemRow({
  item,
  editable,
  overview,
}: {
  item: Item;
  editable: boolean;
  overview?: ReorderOverview;
}) {
  const { t } = useTranslation();
  const tone = stockTone(item, overview);
  const reorderPoint = reorderPointFor(item, overview);
  const stateWord = t(`items.state.${toneWordKey(tone)}`);

  const content = (
    <>
      <div className="item-row__head">
        <div>
          <p className="item-row__name">{item.nameEn}</p>
          {item.nameMs ? <p className="item-row__name-ms">{item.nameMs}</p> : null}
        </div>
        <p className="item-row__qty">
          <span className="numeric">{formatQuantity(item.quantity)}</span>{' '}
          <span className="item-row__unit">{item.unit}</span>
        </p>
      </div>
      <LevelGauge
        label={item.nameEn}
        quantity={item.quantity}
        unit={item.unit}
        safetyStock={item.safetyStock}
        reorderPoint={reorderPoint}
        targetLevel={item.targetLevel}
        onOrder={overview?.onOrder}
        tone={tone}
        stateWord={stateWord}
      />
      <StockStateText>
        {tone === 'fine'
          ? stateWord
          : `${stateWord}. ${t('items.reorderAt', {
              qty: formatQuantity(reorderPoint),
              unit: item.unit,
            })}`}
        {overview?.expiringSoon && overview.nextExpiry
          ? ` · ${t('items.useFirst', { date: formatDate(overview.nextExpiry) })}`
          : ''}
      </StockStateText>
    </>
  );

  // Rows are fully tappable; without the edit form they stay plain text.
  return (
    <li className="item-row">
      {editable ? (
        <Link className="item-row__link" to={`/items/${item.id}/edit`}>
          {content}
        </Link>
      ) : (
        content
      )}
    </li>
  );
}
