package com.smartstock.smartstock_api.item;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface ItemRepository extends JpaRepository<Item, Long> {

    boolean existsBySku(String sku);

    boolean existsBySkuAndIdNot(String sku, Long id);

    Optional<Item> findBySku(String sku);

    // R9: SELECT ... FOR UPDATE, so concurrent stock changes queue instead of racing.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Item i where i.id = :id")
    Optional<Item> findByIdForUpdate(@Param("id") Long id);

    // A to-one fetch join keeps the category name available for the DTO without extra queries.
    @Query(value = """
            select i from Item i
            left join fetch i.category
            where (:active is null or i.active = :active)
              and (:term is null
                   or lower(i.sku) like :term
                   or lower(i.nameEn) like :term
                   or lower(i.nameMs) like :term)
            """,
            countQuery = """
            select count(i) from Item i
            where (:active is null or i.active = :active)
              and (:term is null
                   or lower(i.sku) like :term
                   or lower(i.nameEn) like :term
                   or lower(i.nameMs) like :term)
            """)
    Page<Item> search(@Param("term") String term,
                      @Param("active") Boolean active,
                      Pageable pageable);
}
