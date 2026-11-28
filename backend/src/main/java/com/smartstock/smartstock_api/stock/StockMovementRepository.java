package com.smartstock.smartstock_api.stock;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {
    List<StockMovement> findByItemIdOrderByIdDesc(Long itemId);

    List<StockMovement> findByTypeAndCreatedAtBetween(
            StockMovementType type, OffsetDateTime from, OffsetDateTime to);

    interface ItemUsageTotal {
        Long getItemId();
        BigDecimal getUsageQty();
    }

    interface ItemExpiry {
        Long getItemId();
        LocalDate getExpiry();
    }

    @Query("""
            select m.item.id as itemId, sum(-m.quantity) as usageQty
            from StockMovement m
            where m.type = :type and m.createdAt >= :from and m.createdAt < :to
            group by m.item.id
            """)
    List<ItemUsageTotal> sumByItemBetween(
            @Param("type") StockMovementType type,
            @Param("from") OffsetDateTime from,
            @Param("to") OffsetDateTime to);

    // R12/R19: the first date the shelf at this stock will expire.
    @Query("""
            select m.item.id as itemId, min(m.expiryDate) as expiry
            from StockMovement m
            where m.type = :type and m.expiryDate is not null and m.expiryDate >= :today
            group by m.item.id
            """)
    List<ItemExpiry> findEarliestExpiry(
            @Param("type") StockMovementType type,
            @Param("today") LocalDate today);

    @Query("""
            select m from StockMovement m
            join fetch m.item
            join fetch m.user
            where (:itemId is null or m.item.id = :itemId)
              and (:type is null or m.type = :type)
              and (:userId is null or m.user.id = :userId)
            order by m.id desc
            """)
    List<StockMovement> findRecent(@Param("itemId") Long itemId,
                                   @Param("type") StockMovementType type,
                                   @Param("userId") Long userId,
                                   Pageable pageable);

    @Query("""
            select m from StockMovement m
            join fetch m.item
            where m.type = :type and m.expiryDate between :from and :to
            order by m.expiryDate asc
            """)
    List<StockMovement> findExpiring(@Param("type") StockMovementType type,
                                     @Param("from") LocalDate from,
                                     @Param("to") LocalDate to);
}
