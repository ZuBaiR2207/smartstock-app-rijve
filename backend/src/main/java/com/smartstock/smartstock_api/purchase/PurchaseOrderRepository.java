package com.smartstock.smartstock_api.purchase;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {

    @Query("""
            select distinct po from PurchaseOrder po
            join fetch po.supplier
            join fetch po.createdBy
            left join fetch po.items i
            left join fetch i.item
            where po.id = :id
            """)
    Optional<PurchaseOrder> findDetailById(@Param("id") Long id);

    @Query("""
            select distinct po from PurchaseOrder po
            join fetch po.supplier
            join fetch po.createdBy
            left join fetch po.items i
            left join fetch i.item
            order by po.id desc
            """)
    List<PurchaseOrder> findAllDetailed();

    List<PurchaseOrder> findByStatusOrderByIdDesc(PurchaseOrderStatus status);

    long countByStatus(PurchaseOrderStatus status);

    long countByStatusIn(Collection<PurchaseOrderStatus> statuses);
}
