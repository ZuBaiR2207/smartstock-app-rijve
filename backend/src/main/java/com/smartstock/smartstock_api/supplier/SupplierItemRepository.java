package com.smartstock.smartstock_api.supplier;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SupplierItemRepository extends JpaRepository<SupplierItem, Long> {

    @Query("""
            select si from SupplierItem si
            join fetch si.supplier
            join fetch si.item
            order by si.preferred desc, si.unitPrice asc
            """)
    List<SupplierItem> findAllOrdered();

    @Query("""
            select si from SupplierItem si
            join fetch si.supplier
            join fetch si.item
            where si.item.id = :itemId
            order by si.preferred desc, si.unitPrice asc
            """)
    List<SupplierItem> findByItemIdOrdered(@Param("itemId") Long itemId);

    Optional<SupplierItem> findBySupplierIdAndItemId(Long supplierId, Long itemId);

    boolean existsBySupplierIdAndItemId(Long supplierId, Long itemId);
}
