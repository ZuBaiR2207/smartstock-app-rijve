package com.smartstock.smartstock_api.purchase;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

public interface PurchaseOrderItemRepository extends JpaRepository<PurchaseOrderItem, Long> {

    interface ItemOnOrder {
        Long getItemId();
        BigDecimal getOnOrder();
    }

    // R15: stock already ordered but not yet received must not be ordered twice.
    @Query("""
            select poi.item.id as itemId, sum(poi.qtyOrdered - poi.qtyReceived) as onOrder
            from PurchaseOrderItem poi
            where poi.purchaseOrder.status in :statuses
            group by poi.item.id
            """)
    List<ItemOnOrder> sumOnOrderByItem(
            @Param("statuses") Collection<PurchaseOrderStatus> statuses);

    // Items already covered by an open order, so a nightly draft does not repeat them.
    @Query("""
            select distinct poi.item.id
            from PurchaseOrderItem poi
            where poi.purchaseOrder.status in :statuses
            """)
    List<Long> findItemIdsInOpenOrders(
            @Param("statuses") Collection<PurchaseOrderStatus> statuses);
}
